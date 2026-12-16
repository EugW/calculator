import { makeRoyalAverageCrit, makeStatItem, makeStatTotalItem, variableName } from "../Compile/Helpers";
import { getUsedStats } from "../Compile/Stats";
import { CIsolatedBlock, CMulti, CStatIncrease, CSubtract, CSum, CVar, CVarIncrease } from "../Compile/Types/Block";
import { CDamageRotation } from "../Compile/Types/Damage";
import { CConst, CStatTotal, CVarValue } from "../Compile/Types/Item";
import { FeatureCompiler } from "../Compiler";
import { Stats } from "../../Stats";
import { moveTree } from "../../Team/Namespace";
import {
    isDynamicPostEffect,
    isSnapshottableCasterStat,
    mergeAbilitySnapshotEditorData,
    statOwnerSlot,
    stripMemberPrefix,
} from "../../Team/SnapshotHelpers";

const reactions = ['', 'melt', 'vaporize', 'quicken'];

/**
 * The program of a compiled team rotation (RotationCompiler) for one
 * member, the viewer.
 *
 * The program's input is the viewer's data at the start of the rotation. At
 * each state the viewer's stats change to the state's (the difference is
 * added to the program's stats, so the stats the optimizer varies stay
 * variables), and the state's post-effects apply to the hits after it. A hit
 * is built with its member's data at its state and moved into the viewer's
 * program namespace (Team/Namespace.moveTree).
 */
export class Feature2RotationTree {
    /**
     * @param {Array} items compiled items
     * @param {Object} opts {viewerSlot, counts: function(hit): boolean, ignoreSideEffects}
     */
    constructor(items, opts) {
        this.items = items;
        this.opts = Object.assign({}, opts);
        this.viewerSlot = this.opts.viewerSlot;
        this.counts = this.opts.counts || (() => true);
        this.snapshots = this.opts.snapshots || null;
        this.snapshotOrder = Array.isArray(this.opts.snapshotOrder) ? this.opts.snapshotOrder : [];
    }

    getTree(origData, usedStats) {
        // Only hits of this element or damage type (a Features tab row).
        this.filter = origData.settings ? origData.settings.rotation_include : '';

        let snapVars = new Map();
        let castVars = new Map();
        let preamble = this.buildSnapshotPreamble(origData, {
            usedStats: usedStats,
            snapVars: snapVars,
            castVars: castVars,
        });

        let [blocks, totalNormal, totalCrit, totalAverage] = this.processBlock(this.items, origData, {
            usedStats: usedStats,
            snapVars: snapVars,
            castVars: castVars,
        }, null);

        return new CDamageRotation([...preamble, ...blocks], {vars: [
            new CVarValue({ref: totalNormal}),
            new CVarValue({ref: totalCrit}),
            new CVarValue({ref: totalAverage})
        ]});
    }

    /**
     * Collect all caster FightProp stats needed from each ability `castSnapshotId`
     * across counted hits in this rotation.
     *
     * @returns {Map.<number, Map.<string, {kind: string, stat: string}>>}
     */
    collectNeededCastCaptures() {
        let needed = new Map();
        forEachHit(this.items, (hit) => {
            if (!hit.castSnapEntry || !this.counts(hit)) return;
            let memberData = hitData(hit);
            let activeFeature = getActiveFeature(hit.feature, memberData);
            if (!activeFeature) return;
            if (this.filter) {
                let element = activeFeature.getElement(memberData);
                let damageType = activeFeature.getDamageType();
                if (this.filter != element && this.filter != damageType) return;
            }
            let preview = moveTree(activeFeature.getTree(memberData), hit.slot, this.viewerSlot);
            let snapId = hit.castSnapshotId;
            if (!needed.has(snapId)) needed.set(snapId, new Map());
            let map = needed.get(snapId);

            preview.walk((node) => {
                let type = node.getType ? node.getType() : '';
                if (type !== 'item_stat' && type !== 'item_stat_total') return;
                if (statOwnerSlot(node.stat, this.viewerSlot) !== hit.slot) return;
                let bare = stripMemberPrefix(node.stat);
                if (!isSnapshottableCasterStat(bare)) return;
                let kind = type === 'item_stat_total' ? 'total' : 'stat';
                let key = castCaptureKey(snapId, kind, node.stat);
                if (!map.has(key)) {
                    map.set(key, {kind, stat: node.stat});
                }
            });
        });
        return needed;
    }

    /**
     * Emit top-level SSA CVar definitions for every snapshotted PostEffect
     * (Mechanism 1) and snapshotted ability FightProp sheet (Mechanism 2)
     * referenced by hits in this rotation, in topological DAG order of
     * `snapshotOrder`. Uses isolated `copyOptsStats` renames so `origData`'s
     * stats remain untouched for the main rotation walk.
     *
     * @param {BuildData} origData
     * @param {Object} opts
     * @returns {Array.<CBlock>}
     */
    buildSnapshotPreamble(origData, opts) {
        if (!this.snapshots || !this.snapshotOrder.length) {
            return [];
        }

        let neededCast = this.collectNeededCastCaptures();
        let blocks = [];

        for (let snapId of this.snapshotOrder) {
            let snapEntry = this.snapshots.get(snapId);
            if (!snapEntry) continue;

            // Mechanism 1: Buff / PostEffect carrier snapshots
            if (snapEntry.effectCaptures && snapEntry.effectCaptures.size > 0) {
                let snapViewerData = snapEntry.state.members.get(this.viewerSlot);
                if (snapViewerData) {
                    let snapOpts = copyOptsStats(opts);
                    let changes = Stats.diff(origData.stats, snapViewerData.stats);
                    let snapCondItems = [];

                    for (let stat of Object.keys(changes)) {
                        if (/^text_/.test(stat) || typeof changes[stat] != 'number') continue;
                        let newStat = getNewStatName(stat);
                        snapOpts.stats[stat] = newStat;
                        snapCondItems.push(new CStatIncrease([
                            new CConst({value: changes[stat]}),
                        ], {stat: stat, newName: newStat}));
                    }

                    let changeStats = Object.keys(snapOpts.stats);
                    let allSnapPost = [];
                    for (let postItem of snapViewerData.getActivePostEffects()) {
                        if (!postItem.getTree) continue;
                        let prio = postItem.getPriority();
                        for (let itemTree of postItem.getTree(snapViewerData, snapOpts)) {
                            if (changeStats.includes(itemTree.stat)) {
                                itemTree.stat = snapOpts.stats[itemTree.stat];
                            }
                            statReplace(itemTree, snapOpts);
                            allSnapPost.push({tree: itemTree, priority: prio});
                        }
                    }

                    // Group captures by priority ascending so each capture sees only
                    // strictly earlier priority stages from `snapViewerData`.
                    let byPriority = new Map();
                    for (let [captureKey, wrapped] of snapEntry.effectCaptures.entries()) {
                        let prio = wrapped.getCapturePriority();
                        if (!byPriority.has(prio)) byPriority.set(prio, []);
                        byPriority.get(prio).push([captureKey, wrapped]);
                    }

                    let subBlocks = [];
                    let sortedPrios = [...byPriority.keys()].sort((a, b) => a - b);
                    for (let prio of sortedPrios) {
                        let groupVars = [];
                        for (let [captureKey, wrapped] of byPriority.get(prio)) {
                            let srcTrees = wrapped.buildSourceTrees(this.viewerSlot);
                            let varRefs = [];
                            for (let srcTree of srcTrees) {
                                statReplace(srcTree, snapOpts);
                                let v = new CVar([new CMulti(srcTree.items)], {name: 'snap_pe_' + snapId});
                                groupVars.push(v);
                                varRefs.push(v);
                            }
                            opts.snapVars.set(captureKey, varRefs);
                        }

                        if (!groupVars.length) continue;
                        let prereqPost = allSnapPost
                            .filter((item) => item.priority < prio)
                            .map((item) => item.tree);
                        let isolated = createIsolatedBlock(groupVars, [], prereqPost, snapOpts);
                        if (isolated) {
                            subBlocks.push(isolated);
                        }
                    }

                    if (subBlocks.length) {
                        let neededStats = new Set(getUsedStats(...subBlocks));
                        let neededConds = snapCondItems.filter((inc) => (
                            neededStats.has(inc.stat) || neededStats.has(inc.newName)
                        ));
                        blocks.push(new CIsolatedBlock([
                            ...neededConds,
                            ...subBlocks,
                        ]));
                    }
                }
            }

            // Mechanism 2: Ability / Gadget FightProp snapshots (excluding `dynamic: true`)
            let castMap = neededCast.get(snapId);
            if (castMap && castMap.size > 0) {
                let staticState = snapEntry.getStaticState();
                let castViewerData = staticState && staticState.members.get(this.viewerSlot);
                if (castViewerData) {
                    let castOpts = copyOptsStats(opts);
                    let changes = Stats.diff(origData.stats, castViewerData.stats);
                    let castCondItems = [];

                    for (let stat of Object.keys(changes)) {
                        if (/^text_/.test(stat) || typeof changes[stat] != 'number') continue;
                        let newStat = getNewStatName(stat);
                        castOpts.stats[stat] = newStat;
                        castCondItems.push(new CStatIncrease([
                            new CConst({value: changes[stat]}),
                        ], {stat: stat, newName: newStat}));
                    }

                    let changeStats = Object.keys(castOpts.stats);
                    let castPost = [];
                    for (let postItem of castViewerData.getActivePostEffects()) {
                        if (!postItem.getTree) continue;
                        for (let itemTree of postItem.getTree(castViewerData, castOpts)) {
                            if (changeStats.includes(itemTree.stat)) {
                                itemTree.stat = castOpts.stats[itemTree.stat];
                            }
                            statReplace(itemTree, castOpts);
                            castPost.push(itemTree);
                        }
                    }

                    let castVarNodes = [];
                    for (let [key, spec] of castMap.entries()) {
                        let node = spec.kind === 'total'
                            ? new CStatTotal({
                                stat: spec.stat,
                                value: castViewerData.stats.get(spec.stat + '_base')
                                    * (1 + castViewerData.stats.get(spec.stat + '_percent'))
                                    + castViewerData.stats.get(spec.stat),
                                baseBalue: castViewerData.stats.get(spec.stat + '_base'),
                                percentValue: castViewerData.stats.get(spec.stat + '_percent'),
                                flatValue: castViewerData.stats.get(spec.stat),
                            })
                            : makeStatItem(spec.stat, castViewerData.stats);
                        let v = new CVar([node], {name: 'snap_cast_' + snapId + '_' + spec.stat});
                        statReplace(v, castOpts);
                        castVarNodes.push(v);
                        opts.castVars.set(key, v);
                    }

                    if (castVarNodes.length) {
                        let isolated = createIsolatedBlock(castVarNodes, [], castPost, castOpts);
                        if (isolated) {
                            let neededStats = new Set(getUsedStats(isolated));
                            let neededConds = castCondItems.filter((inc) => (
                                neededStats.has(inc.stat) || neededStats.has(inc.newName)
                            ));
                            blocks.push(new CIsolatedBlock([
                                ...neededConds,
                                isolated,
                            ]));
                        }
                    }
                }
            }
        }

        return blocks;
    }

    /**
     * @param {Array} items
     * @param {BuildData} origData the viewer's data where the block starts
     * @param {Object} opts
     * @param {BuildData|null} entry the viewer's data in the state the block starts in
     */
    processBlock(items, origData, opts, entry) {
        let totalNormal = new CVar([new CConst({value: 0})], {name: 'total_normal'});
        let totalCrit = new CVar([new CConst({value: 0})], {name: 'total_crit'});
        let totalAverage = new CVar([new CConst({value: 0})], {name: 'total_average'});

        let blocks = [
            totalNormal,
            totalCrit,
            totalAverage,
        ];

        let data = origData.clone();
        let current = entry;
        let filter = this.filter;
        let curentItems = [];
        let curentCondItems = [];
        let currentPost = [];

        items = reorderItems(items);

        if (!this.opts.ignoreSideEffects) {
            opts = copyOptsStats(opts);
        }

        for (let item of items) {
            if (item.type == 'feature') {
                if (!this.counts(item)) { continue; }

                let memberData = hitData(item);
                let activeFeature = getActiveFeature(item.feature, memberData);
                if (!activeFeature) { continue; }

                if (filter) {
                    let element = activeFeature.getElement(memberData);
                    let damageType = activeFeature.getDamageType();

                    if (filter != element && filter != damageType) {
                        continue;
                    }
                }

                let featureTree = moveTree(activeFeature.getTree(memberData), item.slot, this.viewerSlot);
                if (item.castSnapEntry && opts.castVars && opts.castVars.size > 0) {
                    substituteAbilitySnapshot(featureTree, item, this.viewerSlot, data, opts);
                }
                statReplace(featureTree, opts);

                if (featureTree.getType() == 'damage_contribution_result') {
                    // A hit the team deals together: its three results are
                    // ranked inside it (CDamageContribution).
                    let vars = featureTree.makeVars();
                    curentItems = curentItems.concat(vars.blocks);
                    for (let [value, total] of [[vars.normal, totalNormal], [vars.crit, totalCrit], [vars.average, totalAverage]]) {
                        curentItems.push(new CVarIncrease([
                            new CMulti([
                                new CConst({value: item.count, comment: 'rotation_hit_count'}),
                                new CVarValue({ref: value}),
                            ]),
                        ], {ref: total}));
                    }
                    continue;
                }

                let normalDmgItems = [
                    new CConst({value: item.count, comment: 'rotation_hit_count'}),
                    new CMulti(featureTree.items),
                ];

                let hitMulti = activeFeature.getRotationHitMiltiplier(memberData);
                if (typeof hitMulti === 'object') {
                    let hitTree = moveTree(hitMulti, item.slot, this.viewerSlot);
                    statReplace(hitTree, opts);
                    normalDmgItems.push(hitTree);
                } else if (hitMulti != 1) {
                    normalDmgItems.push(
                        new CConst({value: hitMulti, comment: 'rotation_hit_multi'})
                    );
                }

                let varNormal = new CVar([new CMulti(normalDmgItems)], {name: 'normal'});
                let varChance = new CVar([featureTree.critRate], {name: 'crit_rate'});
                let varCdmg = new CVar([featureTree.critDmg], {name: 'crit_dmg'});
                let varCritHit = new CVar([
                    new CMulti([
                        new CVarValue({ref: varNormal}),
                        new CVarValue({ref: varCdmg}),
                    ])
                ], {name: 'crit_hit'});

                let varsBlock = [];
                if (featureTree.royalCrit) {
                    [varsBlock, varChance] = makeRoyalAverageCrit(varChance, featureTree.royalCrit);
                }

                if (varsBlock.length > 0) {
                    curentItems = curentItems.concat(varsBlock);
                }

                curentItems.push(varNormal);
                curentItems.push(varChance);
                curentItems.push(varCdmg);
                curentItems.push(varCritHit);

                curentItems.push(new CVarIncrease([
                    new CVarValue({ref: varNormal}),
                ], {ref: totalNormal}));

                curentItems.push(new CVarIncrease([
                    new CVarValue({ref: varCritHit}),
                ], {ref: totalCrit}));

                curentItems.push(new CVarIncrease([
                    new CMulti([
                        new CVarValue({ref: varNormal}),
                        new CSubtract([
                            new CConst({value: 1}),
                            new CVarValue({ref: varChance}),
                        ]),
                    ]),
                    new CMulti([
                        new CVarValue({ref: varCritHit}),
                        new CVarValue({ref: varChance}),
                    ]),
                ], {ref: totalAverage}));
            } else if (item.type == 'state') {
                if (curentItems.length || curentCondItems.length || currentPost.length) {
                    let isolated = createIsolatedBlock(curentItems, curentCondItems, currentPost, opts);
                    if (isolated) {
                        blocks.push(isolated);
                    }
                    curentItems = [];
                    curentCondItems = [];
                    currentPost = [];
                }

                // The viewer's stats change to the state's.
                let next = item.members.get(this.viewerSlot);
                let changes = current ? Stats.diff(current.stats, next.stats) : new Stats();
                for (let stat of Object.keys(changes)) {
                    if (/^text_/.test(stat) || typeof changes[stat] != 'number') continue;

                    let statOpts = {stat: stat};

                    if (opts.copyStats) {
                        let oldStat = getOldStatName(opts, stat);
                        let newStat = getNewStatName(stat);
                        statOpts = {stat: oldStat, newName: newStat};
                        opts.stats[stat] = newStat;
                    }

                    curentCondItems.push(
                        new CStatIncrease([
                            new CConst({value: changes[stat]})
                        ], statOpts)
                    );
                }

                current = next;
                data = next.clone();
                let changeStats = opts && opts.stats ? Object.keys(opts.stats) : [];

                // The state's post-effects apply to the hits after it.
                for (let postItem of data.getActivePostEffects()) {
                    if (!postItem.getTree) {
                        continue;
                    }

                    for (let itemTree of postItem.getTree(data, opts)) {
                        if (changeStats.includes(itemTree.stat)) {
                            itemTree.stat = opts.stats[itemTree.stat];
                        }

                        statReplace(itemTree, opts);
                        currentPost.push(itemTree);
                    }
                }
            } else if (item.type == 'repeat') {
                if (curentItems.length || curentCondItems.length || currentPost.length) {
                    let isolated = createIsolatedBlock(curentItems, curentCondItems, currentPost, opts);
                    if (isolated) {
                        blocks.push(isolated);
                    }
                    curentItems = [];
                    curentCondItems = [];
                    currentPost = [];
                }

                let [repBlocks, repNormal, repCrit, repAverage] = this.processBlock(item.items, data, copyOptsStats(opts), current);

                curentItems.push(createIsolatedBlock([
                    ...repBlocks,
                    ...[[repNormal, totalNormal], [repCrit, totalCrit], [repAverage, totalAverage]].map((i) => {
                        let [rep, total] = i;
                        return new CVarIncrease([
                            new CMulti([
                                new CConst({value: item.count}),
                                new CVarValue({ref: rep}),
                            ]),
                        ], {ref: total});
                    }),
                ], [], [], opts));
            } else if (item.type == 'uptime') {
                if (curentItems.length || curentCondItems.length || currentPost.length) {
                    let isolated = createIsolatedBlock(curentItems, curentCondItems, currentPost, opts);
                    if (isolated) {
                        blocks.push(isolated);
                    }
                    curentItems = [];
                    curentCondItems = [];
                    currentPost = [];
                }

                // The block's hits with its conditions for the uptime, and
                // without them for the rest.
                for (let [branch, ratio] of [[item.on, item.percent / 100], [item.off, 1 - item.percent / 100]]) {
                    if (ratio <= 0) continue;

                    let [repBlocks, repNormal, repCrit, repAverage] = this.processBlock(branch, data, copyOptsStats(opts), current);

                    curentItems.push(createIsolatedBlock([
                        ...repBlocks,
                        ...[[repNormal, totalNormal], [repCrit, totalCrit], [repAverage, totalAverage]].map((i) => {
                            let [rep, total] = i;
                            return new CVarIncrease([
                                new CMulti([
                                    new CConst({value: ratio}),
                                    new CVarValue({ref: rep}),
                                ]),
                            ], {ref: total});
                        }),
                    ], [], [], opts));
                }
            }
        }

        if (curentItems.length || curentCondItems.length || currentPost.length) {
            let isolated = createIsolatedBlock(curentItems, curentCondItems, currentPost, opts);
            if (isolated) {
                blocks.push(isolated);
            }
        }

        return [blocks, totalNormal, totalCrit, totalAverage];
    }
}

/**
 * A hit's data: its member's data at its state, with the hit's reaction.
 *
 * @param {Object} hit a compiled hit
 * @returns {BuildData} a copy
 */
export function hitData(hit) {
    let data = hit.state.members.get(hit.slot).clone();
    data.settings.reaction = getReactionName(hit);
    if (hit.insideBlock) {
        data.settings.inside_rotation_block = 1;
    }
    return data;
}

/**
 * A hit's evaluated data for single-hit display (`editorResults` /
 * `RotationStops`), merging ability `castSnapshotId` FightProp stats when
 * present so single-hit values match `Feature2RotationTree` exactly.
 *
 * @param {Object} hit
 * @returns {BuildData}
 */
export function editorHitData(hit) {
    let base = hitData(hit);
    return hit.castSnapEntry ? mergeAbilitySnapshotEditorData(hit, base) : base;
}

function castCaptureKey(snapId, kind, addressedStat) {
    return `${snapId}|${kind}|${addressedStat}`;
}

function markSkipSnapshot(tree) {
    if (!tree) return;
    tree._skipSnapshot = true;
    if (tree.walk) {
        tree.walk((item) => { item._skipSnapshot = true; });
    }
}

/**
 * Rewrite caster `FightProp` stat nodes in `featureTree` to read their
 * cast-time SSA `CVar`s plus any live `dynamic: true` flat/PostEffect
 * contributions at `hitState` (zero double-counting).
 *
 * @param {CBlock} featureTree
 * @param {Object} hit
 * @param {number} viewerSlot
 * @param {BuildData} viewerStateData viewer's BuildData at hitState
 * @param {Object} opts
 */
function substituteAbilitySnapshot(featureTree, hit, viewerSlot, viewerStateData, opts) {
    let snapId = hit.castSnapshotId;
    let dynPosts = [];
    if (viewerStateData) {
        for (let postItem of viewerStateData.getActivePostEffects()) {
            if (postItem.getTree && isDynamicPostEffect(postItem)) {
                dynPosts.push(postItem);
            }
        }
    }

    featureTree.walkReplace((node) => {
        if (node._skipSnapshot) return node;
        let type = node.getType ? node.getType() : '';
        if (type !== 'item_stat' && type !== 'item_stat_total') return node;
        if (statOwnerSlot(node.stat, viewerSlot) !== hit.slot) return node;
        let bare = stripMemberPrefix(node.stat);
        if (!isSnapshottableCasterStat(bare)) return node;

        let kind = type === 'item_stat_total' ? 'total' : 'stat';
        let castVar = opts.castVars.get(castCaptureKey(snapId, kind, node.stat));
        if (!castVar) return node;

        if (kind === 'total') {
            let refNode = new CVarValue({ref: castVar});
            refNode._skipSnapshot = true;
            return refNode;
        }

        let terms = [new CVarValue({ref: castVar})];
        let dynFlat = hit.hitDynamicFlat ? hit.hitDynamicFlat.get(bare) : 0;
        if (dynFlat) {
            terms.push(new CConst({value: dynFlat}));
        }

        for (let postItem of dynPosts) {
            for (let pt of postItem.getTree(viewerStateData, opts)) {
                if (pt.stat === node.stat) {
                    let expr = new CMulti(pt.items);
                    terms.push(expr);
                }
            }
        }

        let replacement = terms.length === 1 ? terms[0] : new CSum(terms);
        markSkipSnapshot(replacement);
        return replacement;
    });
}

/**
 * A hit the whole team deals (Feature2/Reaction/Team): it counts in the
 * team's total and in no member's own.
 *
 * @param {Array.<Feature2>} features the features of a hit
 * @returns {boolean}
 */
export function isTeamHit(features) {
    return features.some((feature) => feature.isTeamHit());
}

/**
 * Call a function for every hit of compiled items, blocks included.
 *
 * @param {Array} items
 * @param {function(Object)} callback
 */
export function forEachHit(items, callback) {
    for (let item of items) {
        if (item.type == 'feature') {
            callback(item);
        } else if (item.type == 'repeat') {
            forEachHit(item.items, callback);
        } else if (item.type == 'uptime') {
            forEachHit(item.on, callback);
            forEachHit(item.off, callback);
        }
    }
}

function createIsolatedBlock(features, cond, post, opts) {
    if (features.length == 0 && cond.length == 0) {
        return null;
    }

    let usedStats = getUsedStats(...features);
    let result = features;

    let filtered = FeatureCompiler.filterPostByStats(post, usedStats);
    if (filtered.length) {
        let [assign, revert] = FeatureCompiler.postTreeBlocks(filtered);
        result = [
            ...assign,
            new CIsolatedBlock(result),
            ...revert,
        ];
    }

    if (cond.length) {
        result = [
            ...cond,
            ...result,
        ];
    }

    return new CIsolatedBlock(result);
}


export function getReactionName(item) {
    return reactions[item.reaction || 0];
}

export function getActiveFeature(features, data) {
    features = Array.isArray(features) ? features : [features];

    for (let feature of features) {
        if (feature.isActive(data) && feature.usedInRotation()) {
            return feature;
        }
    }
}

function reorderItems(items) {
    let result = [];
    let accum = [];

    for (let item of items) {
        if (item.type == 'feature') {
            result.push(item);
        } else if (item.type == 'state') {
            if (accum) {
                result = result.concat(accum);
                accum = [];
            }
            result.push(item);
        } else if (item.type == 'repeat') {
            // push all blocks after single features
            accum.push(item);
        } else if (item.type == 'uptime') {
            // push all blocks after single features
            accum.push(item);
        }
    }

    if (accum) {
        result = result.concat(accum);
    }

    return result;
}

function copyOptsStats(opts) {
    let n = Object.assign({}, opts);
    n.stats = {};
    n.copyStats = true;

    if (opts.stats) {
        for (let stat of Object.keys(opts.stats)) {
            n.stats[stat] = opts.stats[stat];
        }
    }

    return n;
}

function getOldStatName(opts, stat) {
    if (!opts.stats) return stat;
    return opts.stats[stat] || stat;
}

function getNewStatName(stat) {
    return variableName(stat);
}

function statReplace(tree, opts) {
    if (opts.stats) {
        let changeStats = Object.keys(opts.stats);
        tree.walk((item) => {
            if (item.getType() == 'item_stat_total') {
                for (let stat of [item.stat, item.stat +'_base', item.stat +'_percent']) {
                    if (changeStats.includes(stat)) {
                        if (!item.replace) item.replace = {};
                        item.replace[stat] = opts.stats[stat];
                    }
                }
            } else if (item.stat) {
                if (changeStats.includes(item.stat)) {
                    item.stat = opts.stats[item.stat];
                }
            }
        });
    }
}
