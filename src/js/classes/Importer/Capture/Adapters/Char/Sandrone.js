/**
 * Sandrone capture adapter.
 *
 * Tracks:
 * - Decoding state (`Avatar_MarionetteNew_ElementalArt` `MarionetteNew_ElementalArt_CanShoot#1`)
 * - C1 Morrow After the Golden Dusk (`Avatar_MarionetteNew_T1` `MarionetteNew_Talent_1_Buff#0`)
 * - Hit disambiguation: switches Prism Shot Stellar hits to Refined Prism Shot
 *   when live Decoding Power exceeds 50.
 */
export default function createSandroneAdapter(ctx) {
    let decodingPower = 0;

    return {
        modifiers: {
            'Avatar_MarionetteNew_ElementalArt': {
                'MarionetteNew_ElementalArt_CanShoot#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('sandrone_decoding', act === 'add' ? 1 : 0);
                },
            },
            'Avatar_MarionetteNew_T1': {
                'MarionetteNew_Talent_1_Buff#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('sandrone_morrow_after_the_golden_dusk', act === 'add' ? 1 : 0);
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
            if (decodingPower > 50) {
                if (defaultFeature === 'skill.sandrone_prism_shot_stellarconduct') {
                    return 'skill.sandrone_refined_prism_shot_stellarconduct';
                }
                if (defaultFeature === 'skill.sandrone_prism_shot_stellarswirl') {
                    return 'skill.sandrone_refined_prism_shot_stellarswirl';
                }
            }
            return defaultFeature;
        },
    };
}
