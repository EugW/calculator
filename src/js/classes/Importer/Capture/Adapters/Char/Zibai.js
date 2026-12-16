/**
 * Zibai capture adapter.
 *
 * Tracks:
 * - Lunar Phase Shift stance (`Avatar_Zibai_ElementalArt`
 *   `UNIQUE_Avatar_Zibai_MoonRock_State#8`)
 * - A1 Moonfall (`Avatar_Zibai_PermanentSkill_1`
 *   `UNIQUE_Avatar_Zibai_P1_Buff#0`)
 * - C1 first Spirit Steed's Stride 2nd hit +220% reaction bonus
 *   (`Avatar_Zibai_ElementalArt_Ghost_Energy_Driver` `ZibaiT1FirstDamageUp#4`
 *   stays attached for the whole stance; we consume it after the first Spirit
 *   Steed 2nd hit while preserving AoE multi-target hits from the same cast)
 * - C2 party Lunar-Crystallize +30% (`Avatar_Zibai_Talent_2`
 *   `AvatarZibaiT2MoonCryDamageUp#0`)
 * - C4 Scattermoon Splendor (`Avatar_Zibai_ElementalArt_Extra`
 *   `UNIQUE_Avatar_Zibai_T4_AtkUp#0`)
 * - C6 Radiance consumed (`Avatar_Zibai_ElementalArt_Extra`
 *   `UNIQUE_Avatar_Zibai_T6_Buff#1` sampled from `_ABILITY_Avatar_Zibai_Ghost_Energy`)
 */

export default function createZibaiAdapter(ctx) {
    let c1Active = false;
    let c1Used = false;
    let c1UsedAt = null;
    let ghostEnergy = 0;

    function clearC1() {
        c1Active = false;
        c1Used = false;
        c1UsedAt = null;
        ctx.setCondition('zibai_c1_first_spirit_steed', 0);
    }

    return {
        init() {
            ctx.setCondition('zibai_lunar_phase_shift', 0);
            ctx.setCondition('zibai_a1_moonfall', 0);
            ctx.setCondition('zibai_c1_first_spirit_steed', 0);
            ctx.setCondition('zibai_c2_party_lunar_crystallize', 0);
            ctx.setCondition('zibai_c4_scattermoon', 0);
            ctx.setCondition('zibai_c6_radiance_consumed', 70);
        },

        modifiers: {
            'Avatar_Zibai_ElementalArt': {
                'UNIQUE_Avatar_Zibai_MoonRock_State#8'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('zibai_lunar_phase_shift', act === 'add' ? 1 : 0);
                },
            },

            'Avatar_Zibai_PermanentSkill_1': {
                'UNIQUE_Avatar_Zibai_P1_Buff#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('zibai_a1_moonfall', act === 'add' ? 1 : 0);
                },
            },

            'Avatar_Zibai_ElementalArt_Ghost_Energy_Driver': {
                'ZibaiT1FirstDamageUp#4'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        c1Active = true;
                        c1Used = false;
                        c1UsedAt = null;
                        ctx.setCondition('zibai_c1_first_spirit_steed', 1);
                    } else if (act === 'del') {
                        clearC1();
                    }
                },
            },

            'Avatar_Zibai_ElementalArt_Extra': {
                'Zibai_ElementalArt_Extra_Attack#5'(act, ev) {
                    if (act === 'add' && ctx.isSelf(ev.target) && c1Active && c1Used) {
                        clearC1();
                    }
                },
                'UNIQUE_Avatar_Zibai_T4_AtkUp#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('zibai_c4_scattermoon', act === 'add' ? 1 : 0);
                },
                'UNIQUE_Avatar_Zibai_T6_Buff#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        let consumed = Math.round(Math.max(70, Math.min(100, ghostEnergy)));
                        ctx.setCondition('zibai_c6_radiance_consumed', consumed);
                    } else if (act === 'del') {
                        ctx.setCondition('zibai_c6_radiance_consumed', 70);
                    }
                },
            },

            'Avatar_Zibai_Talent_2': {
                'AvatarZibaiT2MoonCryDamageUp#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('zibai_c2_party_lunar_crystallize', act === 'add' ? 1 : 0);
                },
            },
        },

        globalValues: {
            '*': {
                '_ABILITY_Avatar_Zibai_Ghost_Energy'(val, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ghostEnergy = val === null || val === undefined ? 0 : val;
                },
            },
        },

        resolveHit(hit, defaultFeature) {
            if (c1Active && c1Used && hit.charId === ctx.charId && defaultFeature === 'skill.zibai_spirit_steed_hit_2') {
                if (c1UsedAt === null || typeof hit.t !== 'number' || hit.t - c1UsedAt > 0.1) {
                    clearC1();
                }
            }
            return defaultFeature;
        },

        onHitAfter(hit, feature) {
            if (!c1Active || hit.charId !== ctx.charId) return;
            if (feature !== 'skill.zibai_spirit_steed_hit_2') return;
            if (typeof hit.t === 'number') {
                if (!c1Used) {
                    c1Used = true;
                    c1UsedAt = hit.t;
                }
            } else {
                clearC1();
            }
        },
    };
}
