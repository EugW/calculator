/**
 * Nicole capture adapter.
 *
 * Tracks:
 * - Grace of Kenosis vs Guidance of Theosis (`Avatar_Nicole_ElementalArt`
 *   `UNIQUE_Avatar_Nicole_AttackUp_Lv1#14` / `UNIQUE_Avatar_Nicole_AttackUp_Lv2#15`)
 *   per party member (off-field members can expire staggered by up to ~1s)
 * - C4 Pathfinder's Blessing (`UNIQUE_Avatar_Nicole_Constellation_4_Buff#24`) with
 *   per-character 8-hit consumption quota matching the exact `attackTags` whitelist
 *   from `ConfigAbility_Avatar_Nicole.json` (so direct Lunar/Stellar reaction hits
 *   and Arcane Projections do not consume charges).
 * - C6 40% DEF ignore (`Avatar_Nicole_Constellation_6`
 *   `UNIQUE_Avatar_Nicole_Constellation_6_IgnoreDefenseBuff#3`) per party member,
 *   deferred for Nicole herself until after her triggering Elemental Skill hit.
 */

const C4_ATTACK_TAGS = new Set([
    'NormalAttack_01',
    'NormalAttack_02',
    'NormalAttack_03',
    'NormalAttack_04',
    'NormalAttack_05',
    'NormalAttack_06',
    'ExtraAttack',
    'FallingAttack',
    'Elemental_Art',
    'Elemental_Art_Hold',
    'Elemental_Art_Extra',
    'Elemental_Burst',
]);

const C2_RES_DEBUFF_MODS = {
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Electric_Debuff#17': 'electro',
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Fire_Debuff#18': 'pyro',
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Grass_Debuff#19': 'dendro',
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Ice_Debuff#20': 'cryo',
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Rock_Debuff#21': 'geo',
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Water_Debuff#22': 'hydro',
    'UNIQUE_Avatar_Nicole_Constellation_1_Lv2_Wind_Debuff#23': 'anemo',
};

export default function createNicoleAdapter(ctx) {
    const guidanceTargets = new Set();
    const resShredElements = new Set();
    const c4Targets = new Set();
    const c6Targets = new Set();
    let c4PendingSelf = false;
    let c6PendingSelf = false;
    const c4Hits = new Map();

    function enableC4For(charId, deferSelf) {
        c4Hits.delete(charId);
        if (deferSelf && charId === ctx.charId) {
            // Client sends `UNIQUE_Avatar_Nicole_Constellation_4_Buff` 1-2ms
            // before the server's `EvtBeingHit` for Nicole's own triggering
            // Elemental Skill cast; enable for Nicole right after that hit.
            c4PendingSelf = true;
            ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 0, {
                receiverId: charId,
            });
        } else {
            ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 1, {
                receiverId: charId,
            });
        }
    }

    function enableC6For(charId, deferSelf) {
        if (deferSelf && charId === ctx.charId) {
            // Like C4, `UNIQUE_Avatar_Nicole_Constellation_6_IgnoreDefenseBuff`
            // arrives at the same millisecond as Nicole's triggering Elemental
            // Skill hit, after its damage has already been evaluated.
            c6PendingSelf = true;
            ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 0, {
                receiverId: charId,
            });
        } else {
            ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 1);
            ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 1, {
                receiverId: charId,
            });
        }
    }

    function flushPendingSelf() {
        if (c4PendingSelf) {
            c4PendingSelf = false;
            if (c4Targets.has(ctx.charId)) {
                ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 1, {
                    receiverId: ctx.charId,
                });
            }
        }
        if (c6PendingSelf) {
            c6PendingSelf = false;
            if (c6Targets.has(ctx.charId)) {
                ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 1);
                ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 1, {
                    receiverId: ctx.charId,
                });
            }
        }
    }

    return {
        init() {
            ctx.setCondition('nicole_witch_homework', 1);
            ctx.setCondition('nicole_grace_of_kenosis', 0);
            ctx.setCondition('nicole_c2_res_shred', 0);
            ctx.setConditionForAll('nicole_whether_left_or_right_no_matter_which_way_you_turn', 0);
            ctx.setConditionForAll('nicole_this_is_the_path_walk_it_without_delay', 0);
        },

        onSwitch() {
            flushPendingSelf();
        },

        modifiers: {
            'Avatar_Nicole_ElementalArt': {
                'Avatar_Nicole_ElementalArt_Attack#8'(act, ev) {
                    if (act === 'del' && ctx.isSelf(ev.target)) {
                        flushPendingSelf();
                    }
                },
                'UNIQUE_Avatar_Nicole_AttackUp_Lv1#14'(act, ev) {
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') {
                        guidanceTargets.delete(info.charId);
                        if (info.charId === ctx.charId) {
                            ctx.setCondition('nicole_grace_of_kenosis', 'grace');
                            ctx.captureEffectSnapshot('grace_atk');
                        }
                        ctx.setCondition('nicole_grace_of_kenosis', 'grace', {receiverId: info.charId});
                    } else if (act === 'del' && !guidanceTargets.has(info.charId)) {
                        ctx.setCondition('nicole_grace_of_kenosis', 0, {receiverId: info.charId});
                        if (info.charId === ctx.charId && guidanceTargets.size === 0) {
                            ctx.setCondition('nicole_grace_of_kenosis', 0);
                            ctx.clearEffectSnapshot('grace_atk');
                        }
                    }
                },
                'UNIQUE_Avatar_Nicole_AttackUp_Lv2#15'(act, ev) {
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') {
                        let wasEmpty = guidanceTargets.size === 0;
                        guidanceTargets.add(info.charId);
                        if (wasEmpty) {
                            ctx.setCondition('nicole_grace_of_kenosis', 'guidance');
                        }
                        ctx.setCondition('nicole_grace_of_kenosis', 'guidance', {receiverId: info.charId});
                        if (info.charId === ctx.charId) {
                            ctx.captureEffectSnapshot('grace_atk');
                        }
                        if (c4Targets.has(info.charId)) {
                            enableC4For(info.charId, true);
                        }
                    } else if (act === 'del') {
                        guidanceTargets.delete(info.charId);
                        ctx.setCondition('nicole_grace_of_kenosis', 0, {receiverId: info.charId});
                        if (guidanceTargets.size === 0) {
                            ctx.setCondition('nicole_grace_of_kenosis', 0);
                            ctx.clearEffectSnapshot('grace_atk');
                        }
                    }
                },
                'UNIQUE_Avatar_Nicole_Constellation_4_Buff#24'(act, ev) {
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') {
                        let wasEmpty = c4Targets.size === 0;
                        c4Targets.add(info.charId);
                        if (wasEmpty) {
                            ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 1);
                        }
                        if (info.charId === ctx.charId) {
                            for (const memberInfo of ctx.teamMembers) {
                                c4Targets.add(memberInfo.charId);
                                enableC4For(memberInfo.charId, true);
                            }
                        } else {
                            enableC4For(info.charId, false);
                        }
                    } else if (act === 'del') {
                        c4Targets.delete(info.charId);
                        c4Hits.delete(info.charId);
                        if (info.charId === ctx.charId) c4PendingSelf = false;
                        ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 0, {
                            receiverId: info.charId,
                        });
                        if (c4Targets.size === 0) {
                            ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 0);
                        }
                    }
                },
                ...Object.fromEntries(Object.entries(C2_RES_DEBUFF_MODS).map(([spec, element]) => [
                    spec,
                    (act, ev) => {
                        if (ev.target !== 'monster') return;
                        if (act === 'add') {
                            resShredElements.add(element);
                        } else if (act === 'del') {
                            resShredElements.delete(element);
                        }
                        ctx.setCondition('nicole_c2_res_shred', Array.from(resShredElements));
                    },
                ])),
            },
            'Avatar_Nicole_Constellation_6': {
                'UNIQUE_Avatar_Nicole_Constellation_6_IgnoreDefenseBuff#3'(act, ev) {
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') {
                        let hadSelf = c6Targets.has(info.charId);
                        c6Targets.add(info.charId);
                        let deferSelf = typeof ev.t === 'number' && !hadSelf;
                        enableC6For(info.charId, deferSelf);
                    } else if (act === 'del') {
                        c6Targets.delete(info.charId);
                        if (info.charId === ctx.charId) c6PendingSelf = false;
                        ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 0, {
                            receiverId: info.charId,
                        });
                        if (c6Targets.size === 0) {
                            ctx.setCondition('nicole_this_is_the_path_walk_it_without_delay', 0);
                        }
                    }
                },
            },
        },

        onHitAfter(hit, feature) {
            if (!feature) return;
            if (feature === 'skill.nicole_uncreated_light') {
                flushPendingSelf();
                return;
            }
            if (guidanceTargets.size === 0 || !c4Targets.has(hit.charId)) return;

            if (hit.tag) {
                if (!C4_ATTACK_TAGS.has(hit.tag)) return;
            } else {
                let cat = feature.split('.')[0];
                if (cat !== 'attack' && cat !== 'skill' && cat !== 'burst') return;
                if (/_(stellar|stellarswirl|stellarconduct)$/.test(feature)) return;
            }

            let used = (c4Hits.get(hit.charId) || 0) + 1;
            c4Hits.set(hit.charId, used);
            if (used >= 8) {
                ctx.setCondition('nicole_whether_left_or_right_no_matter_which_way_you_turn', 0, {
                    receiverId: hit.charId,
                });
            }
        },
    };
}
