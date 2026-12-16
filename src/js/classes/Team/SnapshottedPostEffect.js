import { getUsedStats } from "../Feature2/Compile/Stats";
import { CMulti, CPostEffect } from "../Feature2/Compile/Types/Block";
import { CConst, CVarValue } from "../Feature2/Compile/Types/Item";
import { addressTree } from "./Namespace";

/**
 * Priority for already-frozen snapshotted post-effects applied in later states.
 * Because the effect's value was captured at an earlier timestamp (emitted as
 * a CVarValue or CConst with no live stat reads), running it before all live
 * stages lets later casts see earlier frozen buffs in exact cast order (even
 * across real-game SCCs like Danica <-> Nicole/Iansan) while preserving
 * premod/extra isolation through the `extra` flag on each CPostEffect.
 */
export const SNAPSHOTTED_PRIORITY = 0;

/**
 * A PostEffect whose carrier-stat evaluation was frozen in an earlier
 * rotation snapshot (`snapId`).
 *
 * - Inside `Feature2RotationTree` (when `opts.snapVars` is provided), emits a
 *   `CPostEffect` reading the symbolic SSA `CVar` captured in the rotation's
 *   snapshot preamble — keeping viewer/carrier stats 100% symbolic for both
 *   the JS and WebGPU Artifact Optimizers.
 * - Outside `Feature2RotationTree` (in `editorResults`, `RotationStops`, or
 *   `ArtifactsSuggest.addDynamicStatsFromItems`), evaluates the source effect
 *   once against `snapState` (including strictly earlier stage post-effects)
 *   and emits a constant `CPostEffect` preserving `stat`, `extra`, and
 *   `priority`.
 */
export class SnapshottedPostEffect {
    /**
     * @param {Object} params
     * @param {PostEffect|MemberPostEffect} params.orig original effect in hitState
     * @param {PostEffect} params.rawEffect underlying DB PostEffect instance
     * @param {number} params.snapId snapshot ID in compiled.snapshots
     * @param {Object} params.snapEntry compiled snapshot entry `{id, state, numericCache}`
     * @param {number} params.sourceSlot slot of the carrier member
     * @param {number} params.writeSlot slot of the receiver member
     * @param {number} params.viewSlot slot of the viewed program
     * @param {string} params.captureKey unique key for preamble CVar sharing
     */
    constructor(params) {
        this.orig = params.orig;
        this.rawEffect = params.rawEffect;
        this.snapId = params.snapId;
        this.snapEntry = params.snapEntry;
        this.sourceSlot = params.sourceSlot;
        this.writeSlot = params.writeSlot;
        this.viewSlot = params.viewSlot;
        this.captureKey = params.captureKey;
        this.params = params.rawEffect.params;
        this.effect = params.rawEffect;
        this.slots = {read: params.sourceSlot, write: params.writeSlot, receiver: params.writeSlot};
        this.isSnapshotted = true;
    }

    isActive() {
        return true;
    }

    getPriority() {
        return SNAPSHOTTED_PRIORITY;
    }

    /**
     * Live dependency stage at which `rawEffect` is evaluated when being
     * captured inside its own snapshot state.
     *
     * @returns {number}
     */
    getCapturePriority() {
        return this.orig.getPriority();
    }

    /**
     * Build the source effect's raw expression trees evaluated in `snapEntry`'s
     * carrier state and addressed into `targetViewSlot`.
     *
     * @param {number} targetViewSlot
     * @returns {Array.<CPostEffect>}
     */
    buildSourceTrees(targetViewSlot) {
        let sourceData = this.snapEntry.state.members.get(this.sourceSlot);
        if (!sourceData) return [];

        let trees = this.rawEffect.getTree(sourceData);
        return trees.map((tree) => addressTree(tree, {
            read: this.sourceSlot,
            write: this.writeSlot,
            receiver: this.writeSlot,
        }, targetViewSlot));
    }

    /**
     * Evaluate the source effect numerically against `snapEntry.state`,
     * including strictly earlier stage post-effects on the snapshot state.
     * Cached on `snapEntry.numericCache` by `captureKey`.
     *
     * @returns {Array.<number>}
     */
    evaluateNumeric() {
        let cache = this.snapEntry.numericCache;
        if (!cache) {
            cache = this.snapEntry.numericCache = new Map();
        }
        if (cache.has(this.captureKey)) {
            return cache.get(this.captureKey);
        }

        let sourceData = this.snapEntry.state.members.get(this.sourceSlot);
        if (!sourceData) {
            cache.set(this.captureKey, []);
            return [];
        }

        let rawTrees = this.rawEffect.getTree(sourceData);
        let values = rawTrees.map((rawTree) => {
            let expr = new CMulti(rawTree.items);
            let priority = rawTree.priority !== undefined ? rawTree.priority : this.rawEffect.getPriority();
            let evalData = sourceData.clone();
            evalData.applyPostEffects({maxPriority: priority - 1});
            evalData.stats.ensure(getUsedStats(expr));
            return Number(expr.execute(evalData)) || 0;
        });

        cache.set(this.captureKey, values);
        return values;
    }

    /**
     * @param {BuildData} data
     * @param {Object} [opts]
     * @returns {Array.<CPostEffect>}
     */
    getTree(data, opts) {
        let origTrees = this.orig.getTree(data, opts);
        if (!origTrees.length) return [];

        let snapVars = opts && opts.snapVars ? opts.snapVars.get(this.captureKey) : null;
        if (snapVars && snapVars.length === origTrees.length) {
            return origTrees.map((t, idx) => new CPostEffect([
                new CVarValue({ref: snapVars[idx]}),
            ], {
                stat: t.stat,
                priority: SNAPSHOTTED_PRIORITY,
                extra: t.extra,
            }));
        }

        let values = this.evaluateNumeric();
        return origTrees.map((t, idx) => new CPostEffect([
            new CConst({value: values[idx] || 0}),
        ], {
            stat: t.stat,
            priority: SNAPSHOTTED_PRIORITY,
            extra: t.extra,
        }));
    }

    getData(stats, settings) {
        let sourceData = this.snapEntry.state.members.get(this.sourceSlot);
        if (!sourceData) return this.orig.getData(stats, settings);
        return this.rawEffect.getData(sourceData.stats, sourceData.settings);
    }
}
