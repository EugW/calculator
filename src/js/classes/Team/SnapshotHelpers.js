import { getUsedStats } from "../Feature2/Compile/Stats";
import { CMulti } from "../Feature2/Compile/Types/Block";
import { Stats } from "../Stats";
import { ENEMY_PREFIX } from "./EnemyStats";
import { memberPrefix } from "./Namespace";

const MEMBER_ADDR_RE = /^m(\d+)__/;

/**
 * Determine which team slot owns an addressed stat name in `viewSlot`'s view.
 * Returns `'enemy'` for enemy stats (`enemy__*`), or the 0-based member slot.
 *
 * @param {string} stat
 * @param {number} viewSlot
 * @returns {number|string}
 */
export function statOwnerSlot(stat, viewSlot) {
    if (!stat) return -1;
    if (stat.startsWith(ENEMY_PREFIX)) return 'enemy';
    let match = MEMBER_ADDR_RE.exec(stat);
    if (match) return Number(match[1]) - 1;
    return viewSlot;
}

/**
 * Strip any `m<k>__` member prefix from a stat name.
 *
 * @param {string} stat
 * @returns {string}
 */
export function stripMemberPrefix(stat) {
    return stat ? stat.replace(MEMBER_ADDR_RE, '') : '';
}

/**
 * Whether a bare (unprefixed) caster stat belongs to the snapshottable
 * `FightProp` sheet (as opposed to hit-time enemy/ModifyDamageMixin stats
 * like `def_ignore*`, `crit_rate_enemy`, `dmg_reaction_*`).
 *
 * @param {string} bareStat
 * @returns {boolean}
 */
export function isSnapshottableCasterStat(bareStat) {
    if (!bareStat) return false;
    if (bareStat.startsWith('text_')) return false;
    if (bareStat.startsWith('def_ignore')) return false;
    if (bareStat === 'crit_rate_enemy') return false;
    if (bareStat === 'royal_crit_rate') return false;
    if (bareStat.startsWith('dmg_reaction_')) return false;
    if (bareStat.endsWith('_extra')) return false;

    return /^(atk|hp|def)(_base|_percent)?$/.test(bareStat)
        || bareStat === 'mastery'
        || bareStat === 'recharge'
        || /^crit_(rate|dmg)(_base|_.*)?$/.test(bareStat)
        || /^dmg_/.test(bareStat)
        || /^base_dmg_bonus_/.test(bareStat);
}

/**
 * Check whether a PostEffect (possibly wrapped in MemberPostEffect or
 * SnapshottedPostEffect) represents a `ModifyDamageMixin` dynamic hit-time buff.
 *
 * @param {Object} postEffect
 * @returns {boolean}
 */
export function isDynamicPostEffect(postEffect) {
    let raw = postEffect && (postEffect.rawEffect || postEffect.effect || postEffect);
    return !!(raw && raw.params && raw.params.dynamic);
}

/**
 * Evaluate a member's `BuildData` (stage-0 stats + all its active post-effects
 * in priority order) into a finalized numeric `Stats` object.
 * Used by `editorHitData` for ability-snapshot parity with `Feature2RotationTree`.
 *
 * @param {BuildData} data
 * @returns {Stats}
 */
export function evaluateMemberPostStats(data) {
    let evalData = data.clone();
    evalData.applyPostEffects();
    return evalData.stats;
}

/**
 * Evaluate ONLY `dynamic: true` post-effects writing to `slot`'s stats in `data`
 * (where `data` is in `slot`'s own namespace), returning a map of `bareStat -> delta`.
 *
 * @param {BuildData} data member's own-view BuildData at hitState
 * @param {number} slot
 * @returns {Stats}
 */
export function evaluateDynamicPostDeltas(data, slot) {
    let result = new Stats();

    for (let post of data.getActivePostEffects()) {
        if (!post.getTree || !isDynamicPostEffect(post)) continue;
        for (let pt of post.getTree(data)) {
            if (!pt.stat || statOwnerSlot(pt.stat, slot) !== slot) continue;
            let bare = stripMemberPrefix(pt.stat);
            if (!isSnapshottableCasterStat(bare)) continue;

            let expr = new CMulti(pt.items);
            let priority = pt.priority !== undefined ? pt.priority : post.getPriority();
            let evalData = data.clone();
            evalData.applyPostEffects({maxPriority: priority - 1});
            evalData.stats.ensure(getUsedStats(expr));
            let val = Number(expr.execute(evalData)) || 0;
            if (val) {
                result.add(bare, val);
            }
        }
    }

    return result;
}

/**
 * Build an evaluated `BuildData` for single-hit display (`editorResults` /
 * `RotationStops`) when a hit has an ability `castSnapshotId`.
 *
 * Keeps `hitState`'s enemy stats, `def_ignore*`, `crit_rate_enemy`, and live
 * `DeliveredMultiplier`s, while replacing `hit.slot`'s snapshottable
 * `FightProp` stats with `castStaticEvaluated + hitDynamicFlat + hitDynamicPost`.
 *
 * @param {Object} hit compiled hit item
 * @param {BuildData} baseHitData result of `hitData(hit)`
 * @returns {BuildData}
 */
export function mergeAbilitySnapshotEditorData(hit, baseHitData) {
    if (!hit || !hit.castSnapEntry) {
        return baseHitData;
    }

    let castSnap = hit.castSnapEntry;
    let slot = hit.slot;
    let castStats = castSnap.getStaticEvaluatedStats(slot);
    if (!castStats) {
        return baseHitData;
    }

    let dynFlat = hit.hitDynamicFlat || new Stats();
    let dynPost = hit.getHitDynamicPostDeltas ? hit.getHitDynamicPostDeltas() : evaluateDynamicPostDeltas(baseHitData, slot);

    let merged = baseHitData.clone();
    let stats = new Stats(baseHitData.stats);

    // Clear all existing snapshottable caster stats on `slot` (bare names, since baseHitData is in slot's view).
    let casterStatKeys = new Set();
    for (let k of Object.keys(stats)) {
        if (statOwnerSlot(k, slot) === slot && isSnapshottableCasterStat(k)) {
            casterStatKeys.add(k);
        }
    }
    for (let k of Object.keys(castStats)) {
        if (statOwnerSlot(k, slot) === slot && isSnapshottableCasterStat(k)) {
            casterStatKeys.add(k);
        }
    }
    for (let k of Object.keys(dynFlat)) {
        if (isSnapshottableCasterStat(k)) casterStatKeys.add(k);
    }
    for (let k of Object.keys(dynPost)) {
        if (isSnapshottableCasterStat(k)) casterStatKeys.add(k);
    }

    for (let k of casterStatKeys) {
        stats[k] = (castStats.get(k) || 0) + (dynFlat.get(k) || 0) + (dynPost.get(k) || 0);
    }
    merged.stats = stats;

    // Drop postEffects that write to `slot`'s own snapshottable stats (already baked into `merged.stats`),
    // while preserving enemy postEffects, def_ignore/crit_rate_enemy, and teammate postEffects (for live DeliveredMultipliers).
    let selfPrefix = memberPrefix(slot, slot);
    merged.postEffects = merged.postEffects.filter((pe) => {
        if (!pe.getTree) return true;
        let trees = pe.getTree(baseHitData);
        if (!trees.length) return false;
        let writesOnlyCasterFightProp = trees.every((t) => {
            if (!t.stat) return false;
            if (statOwnerSlot(t.stat, slot) !== slot) return false;
            return isSnapshottableCasterStat(selfPrefix ? stripMemberPrefix(t.stat) : t.stat);
        });
        return !writesOnlyCasterFightProp;
    });

    return merged;
}
