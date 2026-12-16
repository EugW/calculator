/**
 * Sandrone capture adapter.
 *
 * Tracks:
 * - Decoding state (`Avatar_MarionetteNew_ElementalArt` `MarionetteNew_ElementalArt_CanShoot#1`)
 * - Power Overdrive (`Avatar_Marionette_FrostValue_Driver` `Marionette_FrostValue_Overload#4`)
 * - Radiance: Stellar-Conduct (`Avatar_StarSuperconductor_Field_Checker` `#0`/`#4`)
 * - C1 Morrow After the Golden Dusk (`Avatar_MarionetteNew_T1` `MarionetteNew_Talent_1_Buff#0`)
 * - Hit disambiguation: switches Prism Shot Stellar hits to Refined Prism Shot
 *   when live Decoding Power exceeds 50.
 */
export default function createSandroneAdapter(ctx) {
    let decodingPower = 0;
    let powerOverdrive = false;
    let refinedPrismActive = false;
    const polestarIn = new Set();
    const polestarTimer = new Set();

    function syncPolestar() {
        ctx.setCondition('sandrone_radiance_stellarconduct', (polestarIn.size > 0 || polestarTimer.size > 0) ? 1 : 0);
    }

    return {
        modifiers: {
            'Avatar_MarionetteNew_ElementalArt': {
                'MarionetteNew_ElementalArt_CanShoot#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('sandrone_decoding', act === 'add' ? 1 : 0);
                },
                'MarionetteNew_ElementalArt_ReduceFrostAtk#4'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        refinedPrismActive = powerOverdrive || decodingPower >= 50;
                        if (refinedPrismActive) {
                            ctx.setCondition('sandrone_decoding_power', 100);
                        }
                    } else if (act === 'del') {
                        refinedPrismActive = false;
                        ctx.setCondition('sandrone_decoding_power', Math.max(0, Math.min(100, Math.round(decodingPower))));
                    }
                },
            },
            'Avatar_Marionette_FrostValue_Driver': {
                'Marionette_FrostValue_Overload#4'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    powerOverdrive = act === 'add';
                    ctx.setCondition('sandrone_power_overdrive', powerOverdrive ? 1 : 0);
                },
            },
            'Avatar_StarSuperconductor_Field_Checker': {
                'Avatar_StarSuperconductor_Field_In#0'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') polestarIn.add(ev.target);
                    else if (act === 'del') polestarIn.delete(ev.target);
                    else return;
                    syncPolestar();
                },
                'UNIQUE_Avatar_StarSuperconductor_StarMode_Timer#4'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') polestarTimer.add(ev.target);
                    else if (act === 'del') polestarTimer.delete(ev.target);
                    else return;
                    syncPolestar();
                },
            },
            'Avatar_MarionetteNew_T1': {
                'MarionetteNew_Talent_1_Buff#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('sandrone_morrow_after_the_golden_dusk', act === 'add' ? 1 : 0);
                },
            },
        },

        globalValues: {
            '*': {
                '_ABILITY_Marionette_FrostValue'(val, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    decodingPower = Number(val) || 0;
                    if (!refinedPrismActive) {
                        ctx.setCondition('sandrone_decoding_power', Math.max(0, Math.min(100, Math.round(decodingPower))));
                    }
                },
            },
        },

        resolveHit(hit, defaultFeature) {
            if (hit.charId !== ctx.charId) return defaultFeature;
            // A Sweeping Fire / Condensed Beam hit proves Decoding is active even
            // when the fight started mid-Decoding without an initial snapshot.
            if (defaultFeature === 'attack.sandrone_sweeping_fire'
                || defaultFeature === 'attack.sandrone_condensed_beam'
                || defaultFeature === 'attack.sandrone_condensed_beam_stellarconduct'
                || defaultFeature === 'attack.sandrone_condensed_beam_stellarswirl') {
                ctx.setCondition('sandrone_decoding', 1);
            }
            if (defaultFeature === 'attack.sandrone_power_overdrive') {
                ctx.setCondition('sandrone_power_overdrive', 1);
            }
            if (defaultFeature && /_stellarconduct$/.test(defaultFeature)) {
                ctx.setCondition('sandrone_radiance_stellarconduct', 1);
            }
            if (refinedPrismActive || decodingPower > 50) {
                if (defaultFeature === 'skill.sandrone_prism_shot_stellarconduct') {
                    ctx.setCondition('sandrone_decoding_power', 100);
                    return 'skill.sandrone_refined_prism_shot_stellarconduct';
                }
                if (defaultFeature === 'skill.sandrone_prism_shot_stellarswirl') {
                    ctx.setCondition('sandrone_decoding_power', 100);
                    return 'skill.sandrone_refined_prism_shot_stellarswirl';
                }
            }
            return defaultFeature;
        },
    };
}
