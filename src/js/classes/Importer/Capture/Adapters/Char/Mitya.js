/**
 * Mitya capture adapter.
 *
 * Tracks:
 * - Detection Core mode (`mitya_detection_core`: `'steady'` / `'overloaded'` / `0`)
 *   from `Avatar_Mitya_ElementalArt` (`Mitya_ElementalArt_Trigger#6` / `ChangeSkill_Mode1#1`,
 *   `Mitya_ElementalArt_Hold#4` / `ChangeSkill_Mode2#2`, `UNIQUE_Mitya_Partner_LifeTimer#8` del)
 *   and `Avatar_Mitya_Constellation_2` (`StableTeamMasteryCarrier#2` / `ExplodeFrontMasteryCarrier#0`)
 * - Gradient Beacons (`mitya_gradient_beacons`: `0..4` C0, `0..5` C1+) from
 *   `Avatar_Mitya_Shard_CreateShard` (`Mitya_ShardCreateSign#1`, `UNIQUE_Mitya_Shard_LifeTimer#3`)
 *   and `PS1_MasteryValue` GlobalValue (`Math.round(val / 30)`). Preserves the consumed
 *   beacon count across the brief gap between `PS1_MasteryValue -> 0` / `LifeTimer del`
 *   and the Detonation hit (`skill.mitya_steady_state_core_detonation_stellarconduct` and
 *   `attack.mitya_gradient_detonation*`).
 * - A4 Safe Limits Exceeded CRIT Rate stacks (`mitya_safe_limits_exceeded`: `0..4`,
 *   `MultipleRefresh` `Avatar_Mitya_PermanentSkill_2` `Mitya_T2_CritBuff#0`)
 * - C1 active-character CRIT DMG (`mitya_the_observer_seeking_what_is_missing` via
 *   `Avatar_Mitya_Constellation_1` `UNIQUE_Mitya_C1_FrontCritHurt_Effect#3`)
 * - C2 Overloaded active-character EM (`mitya_the_matter_that_slumbers_beyond_inertness`
 *   via `Avatar_Mitya_Constellation_2` `UNIQUE_Mitya_C2_FrontMastery_Effect#1`)
 */
const A4_MAX_STACKS = 4;
const A1_MASTERY_PER_BEACON = 30;
const DETONATION_STEADY_FEATURE = 'skill.mitya_steady_state_core_detonation_stellarconduct';
const DETONATION_OVERLOADED_FEATURES = new Set([
    'attack.mitya_gradient_detonation',
    'attack.mitya_gradient_detonation_stellarconduct',
]);

export default function createMityaAdapter(ctx) {
    const maxBeacons = ctx.constellation >= 1 ? 5 : 4;
    let beacons = 0;
    let detonationBeacons = 0;
    let restoredForHit = false;
    let a4Stacks = 0;
    const c1Targets = new Set();
    const c2FrontTargets = new Set();

    function setBeacons(next) {
        beacons = Math.max(0, Math.min(maxBeacons, next));
        ctx.setCondition('mitya_gradient_beacons', beacons);
    }

    function clearBeaconsForDetonation() {
        if (beacons > 0) {
            detonationBeacons = beacons;
        }
        setBeacons(0);
    }

    return {
        init() {
            ctx.setCondition('mitya_detection_core', 0);
            ctx.setCondition('mitya_gradient_beacons', 0);
            ctx.setCondition('mitya_safe_limits_exceeded', 0);
            ctx.setCondition('mitya_the_observer_seeking_what_is_missing', 0);
            ctx.setCondition('mitya_the_matter_that_slumbers_beyond_inertness', 0);
        },

        modifiers: {
            'Avatar_Mitya_ElementalArt': {
                'Mitya_ElementalArt_Trigger#6'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('mitya_detection_core', 'steady');
                    }
                },
                'Mitya_ElementalArt_ChangeSkill_Mode1#1'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('mitya_detection_core', 'steady');
                    }
                },
                'Mitya_ElementalArt_Hold#4'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('mitya_detection_core', 'overloaded');
                    }
                },
                'Mitya_ElementalArt_ChangeSkill_Mode2#2'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('mitya_detection_core', 'overloaded');
                    }
                },
                'UNIQUE_Mitya_Partner_LifeTimer#8'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'del') {
                        ctx.setCondition('mitya_detection_core', 0);
                    }
                },
            },

            'Avatar_Mitya_Shard_CreateShard': {
                'Mitya_ShardCreateSign#1'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        setBeacons(beacons + 1);
                    }
                },
                'UNIQUE_Mitya_Shard_LifeTimer#3'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'del') {
                        clearBeaconsForDetonation();
                    }
                },
            },

            'Avatar_Mitya_PermanentSkill_2': {
                'Mitya_T2_CritBuff#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        a4Stacks = Math.min(A4_MAX_STACKS, a4Stacks + 1);
                    } else if (act === 'del') {
                        a4Stacks = Math.max(0, a4Stacks - 1);
                    } else {
                        return;
                    }
                    ctx.setCondition('mitya_safe_limits_exceeded', a4Stacks);
                },
            },

            'Avatar_Mitya_Constellation_1': {
                'UNIQUE_Mitya_C1_FrontCritHurt_Effect#3'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') c1Targets.add(ev.target);
                    else if (act === 'del') c1Targets.delete(ev.target);
                    else return;
                    ctx.setCondition('mitya_the_observer_seeking_what_is_missing', c1Targets.size > 0 ? 1 : 0);
                },
            },

            'Avatar_Mitya_Constellation_2': {
                'UNIQUE_Mitya_C2_StableTeamMasteryCarrier#2'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('mitya_detection_core', 'steady');
                    }
                },
                'UNIQUE_Mitya_C2_ExplodeFrontMasteryCarrier#0'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('mitya_detection_core', 'overloaded');
                    }
                },
                'UNIQUE_Mitya_C2_FrontMastery_Effect#1'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') c2FrontTargets.add(ev.target);
                    else if (act === 'del') c2FrontTargets.delete(ev.target);
                    else return;
                    ctx.setCondition('mitya_the_matter_that_slumbers_beyond_inertness', c2FrontTargets.size > 0 ? 1 : 0);
                },
            },
        },

        globalValues: {
            '*': {
                'PS1_MasteryValue'(val, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    const next = Math.round((Number(val) || 0) / A1_MASTERY_PER_BEACON);
                    if (next === 0 && beacons > 0) {
                        clearBeaconsForDetonation();
                    } else {
                        setBeacons(next);
                    }
                },
            },
        },

        onHitBefore(hit, feature) {
            if (hit.charId !== ctx.charId || detonationBeacons <= 0) return;
            if (feature === DETONATION_STEADY_FEATURE
                || (beacons === 0 && DETONATION_OVERLOADED_FEATURES.has(feature))) {
                ctx.setCondition('mitya_gradient_beacons', detonationBeacons);
                restoredForHit = true;
            }
        },

        onHitAfter(hit, feature) {
            if (!restoredForHit || hit.charId !== ctx.charId) return;
            restoredForHit = false;
            ctx.setCondition('mitya_gradient_beacons', beacons);
            if (feature === DETONATION_STEADY_FEATURE) {
                detonationBeacons = 0;
            }
        },
    };
}
