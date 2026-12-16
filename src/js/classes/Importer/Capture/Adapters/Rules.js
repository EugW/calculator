/**
 * Declarative capture adapter rule compiler.
 *
 * Converts compact data-driven rule specs into the standard `{init, modifiers,
 * globalValues}` adapter shape expected by `AdapterRunner` (`Context.js`).
 *
 * Supported rule kinds:
 * - `modBool`: modifier add/del -> boolean condition (0/1). Supports single or
 *   multiple modifiers, `invert`, `target` filtering, and optional `effectSnapshot`.
 * - `modCount`: stackable modifier add/del -> clamped integer `0..max`.
 * - `modLevels`: map of `{modSpec: numericLevel}` -> highest active level
 *   (`mode: 'max'`) or last-added value (`mode: 'last'`).
 * - `modDropdown`: map of `{modSpec: optionValue}` -> single-select dropdown
 *   value (most recently activated active modifier, or `empty` / `0` when none).
 * - `modMulti`: map of `{modSpec: optionValue}` -> `dropdown_multiple` array.
 * - `gfv`: GlobalFloatValue -> boolean (`threshold`) or clamped number (`min..max`).
 * - `effectSnapshot`: PostEffect SSA snapshot capture/clear on modifier add/del.
 * - `castSnapshot`: Ability FightProp cast snapshot capture on modifier add/del.
 */

function emitCond(ctx, condSpec, val, teamCond) {
    if (Array.isArray(condSpec)) {
        for (let i = 0; i < condSpec.length; ++i) {
            if (teamCond) ctx.setTeamCondition(condSpec[i], val);
            else ctx.setCondition(condSpec[i], val);
        }
    } else if (teamCond) {
        ctx.setTeamCondition(condSpec, val);
    } else {
        ctx.setCondition(condSpec, val);
    }
}

function pushInit(initEntries, condSpec, val, teamCond, perReceiver) {
    if (Array.isArray(condSpec)) {
        for (let i = 0; i < condSpec.length; ++i) {
            initEntries.push([condSpec[i], val, !!teamCond, !!perReceiver]);
        }
    } else {
        initEntries.push([condSpec, val, !!teamCond, !!perReceiver]);
    }
}

function emitCondForReceiver(ctx, condSpec, val, receiverId) {
    let opts = receiverId ? {receiverId} : {};
    if (Array.isArray(condSpec)) {
        for (let i = 0; i < condSpec.length; ++i) {
            ctx.setCondition(condSpec[i], val, opts);
        }
    } else {
        ctx.setCondition(condSpec, val, opts);
    }
}

function matchesTarget(ctx, targetSpec, target) {
    switch (targetSpec || 'self') {
        case 'self':
            return ctx.isSelf(target);
        case 'team':
            return ctx.isTeam(target);
        case 'monster':
            return target === 'monster';
        case 'teammate':
            return ctx.isTeammate(target);
        case 'anyMember':
            return ctx.isSelf(target) || ctx.isTeammate(target);
        case 'any':
            return true;
        default:
            return ctx.isSelf(target);
    }
}

function addHandler(map, ability, spec, fn) {
    let bucket = map[ability];
    if (!bucket) {
        bucket = {};
        map[ability] = bucket;
    }
    let existing = bucket[spec];
    if (!existing) {
        bucket[spec] = fn;
    } else if (existing._multi) {
        existing._multi.push(fn);
    } else {
        let list = [existing, fn];
        let combined = function(a, b) {
            for (let i = 0; i < list.length; ++i) {
                list[i](a, b);
            }
        };
        combined._multi = list;
        bucket[spec] = combined;
    }
}

/**
 * Compile a declarative adapter spec `{minSetCount?, init?, rules?}` into a
 * live adapter instance bound to `ctx`.
 *
 * @param {Object} spec
 * @param {AdapterContext} ctx
 * @param {number} [setCount]
 * @returns {Object}
 */
export function buildRuleAdapter(spec, ctx, setCount = 0) {
    if (!spec || typeof spec !== 'object') return {};
    if (spec.minSetCount && setCount < spec.minSetCount) return {};

    let initEntries = [];
    if (spec.init && typeof spec.init === 'object') {
        for (const [cond, val] of Object.entries(spec.init)) {
            initEntries.push([cond, val, false]);
        }
    }

    let modifiers = {};
    let globalValues = {};

    for (const rule of Array.isArray(spec.rules) ? spec.rules : []) {
        if (!rule || !rule.kind) continue;
        if (rule.minSetCount && setCount < rule.minSetCount) continue;

        let targetSpec = rule.target || 'self';
        let teamCond = !!rule.teamCond;

        switch (rule.kind) {
            case 'modBool': {
                let perReceiver = !!rule.perReceiver && !teamCond;
                if (rule.init !== false) {
                    pushInit(initEntries, rule.cond, rule.init !== undefined ? rule.init : (rule.invert ? 1 : 0), teamCond, perReceiver);
                }
                let mods = Array.isArray(rule.mod) ? rule.mod : [rule.mod];
                if (perReceiver) {
                    let activeByChar = new Map();
                    for (const modSpec of mods) {
                        addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                            if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                            let info = ctx.memberForAvatar(ev.target);
                            if (!info) return;
                            if (act !== 'add' && act !== 'del') return;
                            let set = activeByChar.get(info.charId);
                            if (act === 'add') {
                                if (!set) {
                                    set = new Set();
                                    activeByChar.set(info.charId, set);
                                }
                                set.add(modSpec);
                            } else if (set) {
                                set.delete(modSpec);
                                if (set.size === 0) activeByChar.delete(info.charId);
                            }
                            let memberOn = activeByChar.has(info.charId);
                            let anyOn = activeByChar.size > 0;
                            let memberVal = rule.invert ? (memberOn ? 0 : 1) : (memberOn ? 1 : 0);
                            let anyVal = rule.invert ? (anyOn ? 0 : 1) : (anyOn ? 1 : 0);
                            emitCondForReceiver(ctx, rule.cond, anyVal, 0);
                            emitCondForReceiver(ctx, rule.cond, memberVal, info.charId);
                            if (rule.effectSnapshot !== undefined && info.charId === ctx.charId) {
                                let snapKeys = Array.isArray(rule.effectSnapshot) ? rule.effectSnapshot : [rule.effectSnapshot];
                                for (const sk of snapKeys) {
                                    if (act === 'add' && memberOn) ctx.captureEffectSnapshot(sk);
                                    else if (!memberOn) ctx.clearEffectSnapshot(sk);
                                }
                            }
                        });
                    }
                    break;
                }
                let refCount = targetSpec === 'monster';
                let multiKey = !refCount && (mods.length > 1 || targetSpec === 'anyMember' || targetSpec === 'any' || targetSpec === 'teammate');
                let counts = refCount ? new Map() : null;
                let activeKeys = multiKey ? new Set() : null;

                for (const modSpec of mods) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        let isOn;
                        if (counts) {
                            let prev = counts.get(modSpec) || 0;
                            if (act === 'add') counts.set(modSpec, prev + 1);
                            else if (act === 'del') {
                                if (prev <= 1) counts.delete(modSpec);
                                else counts.set(modSpec, prev - 1);
                            } else return;
                            isOn = counts.size > 0;
                        } else if (activeKeys) {
                            let key = `${modSpec}|${ev.target}`;
                            if (act === 'add') activeKeys.add(key);
                            else if (act === 'del') activeKeys.delete(key);
                            else return;
                            isOn = activeKeys.size > 0;
                        } else {
                            if (act !== 'add' && act !== 'del') return;
                            isOn = act === 'add';
                        }
                        let val = rule.invert ? (isOn ? 0 : 1) : (isOn ? 1 : 0);
                        emitCond(ctx, rule.cond, val, teamCond);
                        if (rule.effectSnapshot !== undefined) {
                            let snapKeys = Array.isArray(rule.effectSnapshot) ? rule.effectSnapshot : [rule.effectSnapshot];
                            for (const sk of snapKeys) {
                                if (act === 'add' && isOn) ctx.captureEffectSnapshot(sk);
                                else if (!isOn) ctx.clearEffectSnapshot(sk);
                            }
                        }
                    });
                }
                break;
            }

            case 'modCount': {
                if (rule.init !== false) {
                    pushInit(initEntries, rule.cond, rule.init !== undefined ? rule.init : 0, teamCond);
                }
                let stacks = 0;
                let max = rule.max || 1;
                let mods = Array.isArray(rule.mod) ? rule.mod : [rule.mod];
                for (const modSpec of mods) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        if (act === 'add') stacks = Math.min(max, stacks + 1);
                        else if (act === 'del') stacks = Math.max(0, stacks - 1);
                        else return;
                        emitCond(ctx, rule.cond, stacks, teamCond);
                    });
                }
                break;
            }

            case 'modLevels': {
                if (rule.init !== false && rule.init !== undefined) {
                    pushInit(initEntries, rule.cond, rule.init, teamCond);
                }
                let mode = rule.mode || 'max';
                let activeLevels = mode === 'max' ? new Map() : null;
                for (const [modSpec, level] of Object.entries(rule.mods || {})) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        if (mode === 'last') {
                            if (act === 'add') {
                                emitCond(ctx, rule.cond, level, teamCond);
                            }
                            return;
                        }
                        let key = `${modSpec}|${ev.target}`;
                        if (act === 'add') activeLevels.set(key, level);
                        else if (act === 'del') activeLevels.delete(key);
                        else return;
                        let best = 0;
                        for (const lv of activeLevels.values()) {
                            if (lv > best) best = lv;
                        }
                        emitCond(ctx, rule.cond, best, teamCond);
                    });
                }
                break;
            }

            case 'modDropdown': {
                let emptyVal = rule.empty !== undefined ? rule.empty : 0;
                if (rule.init !== false) {
                    pushInit(initEntries, rule.cond, rule.init !== undefined ? rule.init : emptyVal, teamCond);
                }
                let refCount = targetSpec === 'monster';
                let active = new Map();
                for (const [modSpec, optionVal] of Object.entries(rule.mods || {})) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        let key = refCount ? modSpec : `${modSpec}|${ev.target}`;
                        if (act === 'add') {
                            let prev = active.get(key);
                            let count = refCount ? ((prev ? prev.count : 0) + 1) : 1;
                            // Re-insert so the most recently activated modifier is last.
                            active.delete(key);
                            active.set(key, {val: optionVal, count});
                        } else if (act === 'del') {
                            let prev = active.get(key);
                            if (!prev) return;
                            if (refCount && prev.count > 1) {
                                prev.count -= 1;
                            } else {
                                active.delete(key);
                            }
                        } else return;
                        let chosen = emptyVal;
                        for (const entry of active.values()) {
                            chosen = entry.val;
                        }
                        emitCond(ctx, rule.cond, chosen, teamCond);
                    });
                }
                break;
            }

            case 'modMulti': {
                if (rule.init !== false) {
                    pushInit(initEntries, rule.cond, rule.init !== undefined ? rule.init : 0, teamCond);
                }
                let refCount = targetSpec === 'monster';
                let counts = refCount ? new Map() : null;
                let active = refCount ? null : new Set();
                for (const [modSpec, optionVal] of Object.entries(rule.mods || {})) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        if (counts) {
                            let prev = counts.get(optionVal) || 0;
                            if (act === 'add') counts.set(optionVal, prev + 1);
                            else if (act === 'del') {
                                if (prev <= 1) counts.delete(optionVal);
                                else counts.set(optionVal, prev - 1);
                            } else return;
                            emitCond(ctx, rule.cond, Array.from(counts.keys()), teamCond);
                        } else {
                            if (act === 'add') active.add(optionVal);
                            else if (act === 'del') active.delete(optionVal);
                            else return;
                            emitCond(ctx, rule.cond, Array.from(active), teamCond);
                        }
                    });
                }
                break;
            }

            case 'gfv': {
                if (rule.init !== false) {
                    let defInit = rule.threshold !== undefined && rule.invert ? 1 : 0;
                    pushInit(initEntries, rule.cond, rule.init !== undefined ? rule.init : defInit, teamCond);
                }
                let ability = rule.ability || '*';
                let scale = rule.scale !== undefined ? rule.scale : 1;
                addHandler(globalValues, ability, String(rule.key), (val, ev) => {
                    if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                    let num = val === null || val === undefined ? 0 : val * scale;
                    let out;
                    if (rule.threshold !== undefined) {
                        out = num >= rule.threshold ? (rule.invert ? 0 : 1) : (rule.invert ? 1 : 0);
                    } else {
                        if (rule.round !== false) num = Math.round(num);
                        if (rule.min !== undefined) num = Math.max(rule.min, num);
                        if (rule.max !== undefined) num = Math.min(rule.max, num);
                        out = num;
                    }
                    emitCond(ctx, rule.cond, out, teamCond);
                });
                break;
            }

            case 'effectSnapshot': {
                let mods = Array.isArray(rule.mod) ? rule.mod : [rule.mod];
                let keys = Array.isArray(rule.effectKey) ? rule.effectKey : [rule.effectKey || ''];
                for (const modSpec of mods) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        for (const key of keys) {
                            if (act === 'add') ctx.captureEffectSnapshot(key);
                            else if (act === 'del') ctx.clearEffectSnapshot(key);
                        }
                    });
                }
                break;
            }

            case 'castSnapshot': {
                let mods = Array.isArray(rule.mod) ? rule.mod : [rule.mod];
                let features = Array.isArray(rule.feature) ? rule.feature : [rule.feature];
                let onMode = rule.on || 'add';
                for (const modSpec of mods) {
                    addHandler(modifiers, rule.ability, modSpec, (act, ev) => {
                        if (!matchesTarget(ctx, targetSpec, ev.target)) return;
                        let shouldCapture = (act === 'add' && (onMode === 'add' || onMode === 'addAndDel'))
                            || (act === 'del' && (onMode === 'del' || onMode === 'addAndDel'));
                        if (shouldCapture) {
                            for (const feat of features) ctx.captureAbilitySnapshot(feat);
                        } else if (act === 'del' && rule.clearOnDel) {
                            for (const feat of features) ctx.clearAbilitySnapshot(feat);
                        }
                    });
                }
                break;
            }
        }
    }

    let result = {};
    if (initEntries.length) {
        result.init = function() {
            for (let i = 0; i < initEntries.length; ++i) {
                if (initEntries[i][2]) ctx.setTeamCondition(initEntries[i][0], initEntries[i][1]);
                else if (initEntries[i][3]) ctx.setConditionForAll(initEntries[i][0], initEntries[i][1]);
                else ctx.setCondition(initEntries[i][0], initEntries[i][1]);
            }
        };
    }
    if (Object.keys(modifiers).length) {
        result.modifiers = modifiers;
    }
    if (Object.keys(globalValues).length) {
        result.globalValues = globalValues;
    }
    return result;
}
