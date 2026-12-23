/**
 * Yae Miko capture adapter.
 *
 * Tracks:
 * - C1 Yakan Offering (one team buff, announced separately on each member)
 * - C4 Sakura Channeling (`Avatar_Yae_Constellation_4` `UNIQUE_Yae_Constellation_ElecAddHurt#0`)
 * - C2 Sesshou Sakura Level (`Avatar_Yae_PermanentSkill_3` `UNIQUE_Yae_Constellation2_FoxCountBuff_LocalAvatar_1..4#5..8`)
 * - Edict of Cleansing (`Avatar_Yae_PermanentSkill_3` `UNIQUE_Yae_EnhanceEAReady#12` /
 *   `UNIQUE_Yae_EnhanceEAReady_Star#13`): enables `yae_miko_edict_of_cleansing` and upgrades
 *   enhanced Sesshou Sakura bolts (`skill.miko_sesshou_sakura_N_dmg` -> `skill.yae_miko_enhanced_sesshou_sakura_N`).
 * - Radiance: Stellar-Conduct (`Avatar_StarSuperconductor_Field_Checker` `#0`/`#4`)
 */
const SAKURA_RE = /^skill\.miko_sesshou_sakura_([1-4])_dmg$/;

export default function createYaeMikoAdapter(ctx) {
    let c4Active = false;
    // `UNIQUE_Yae_EnhanceEAReady` / `UNIQUE_Yae_EnhanceEAReady_Star` use
    // `ModifyDamageCountMixin` (`maxModifyCount: 1`), adding the CD modifier
    // immediately on the enhanced strike while only removing the Ready modifier
    // ~0.1-0.6s later. Track the single available charge so normal Sakura bolts
    // firing before `del` are not falsely upgraded.
    let enhanceCharges = 0;
    const polestarIn = new Set();
    const polestarTimer = new Set();

    function syncPolestar() {
        ctx.setCondition('yae_miko_radiance_stellarconduct', (polestarIn.size > 0 || polestarTimer.size > 0) ? 1 : 0);
    }

    function onEnhanceReady(act, ev) {
        if (!ctx.isSelf(ev.target)) return;
        if (act === 'add') {
            enhanceCharges = 1;
            ctx.setCondition('yae_miko_edict_of_cleansing', 1);
        } else if (act === 'del') {
            enhanceCharges = 0;
        }
    }

    function onFoxCount(level) {
        return function(act, ev) {
            if (!ctx.isSelf(ev.target)) return;
            if (act === 'add') {
                ctx.setCondition('yae_miko_sesshou_sakura_level', level);
            }
        };
    }

    return {
        modifiers: {
            'Avatar_Yae_Constellation_4': {
                'UNIQUE_Yae_Constellation_ElecAddHurt#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c4Active = act === 'add';
                    ctx.setCondition('miko_sakura_channeling', c4Active ? 1 : 0);
                },
            },
            'Avatar_Yae_PermanentSkill_3': {
                'UNIQUE_Yae_Constellation_1_Buff#10'(act, ev) {
                    if (ctx.isSelf(ev.target)) ctx.setCondition('yae_miko_yakan_offering_buff', act === 'add' ? 1 : 0);
                },
                'UNIQUE_Yae_Constellation2_FoxCountBuff_LocalAvatar_1#5': onFoxCount(1),
                'UNIQUE_Yae_Constellation2_FoxCountBuff_LocalAvatar_2#6': onFoxCount(2),
                'UNIQUE_Yae_Constellation2_FoxCountBuff_LocalAvatar_3#7': onFoxCount(3),
                'UNIQUE_Yae_Constellation2_FoxCountBuff_LocalAvatar_4#8': onFoxCount(4),
                'UNIQUE_Yae_EnhanceEAReady#12': onEnhanceReady,
                'UNIQUE_Yae_EnhanceEAReady_Star#13': onEnhanceReady,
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
        },

        resolveHit(hit, defaultFeature) {
            if (hit.charId !== ctx.charId || !defaultFeature) return defaultFeature;
            if (defaultFeature === 'skill.yae_miko_radiance_sesshou_sakura_stellarconduct') {
                ctx.setCondition('yae_miko_edict_of_cleansing', 1);
                ctx.setCondition('yae_miko_radiance_stellarconduct', 1);
                return defaultFeature;
            }
            if (enhanceCharges > 0) {
                let m = SAKURA_RE.exec(defaultFeature);
                if (m) {
                    enhanceCharges = 0;
                    return `skill.yae_miko_enhanced_sesshou_sakura_${m[1]}`;
                }
            }
            return defaultFeature;
        },
    };
}
