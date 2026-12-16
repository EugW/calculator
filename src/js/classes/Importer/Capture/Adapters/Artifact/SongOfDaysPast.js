/**
 * Song of Days Past (4-Piece) capture adapter.
 *
 * Tracks:
 * - `UNIQUE_Relic_HealToDamageExtra_DamageExtraBuff_Handler#2` (team): starts
 *   each 5-hit Yearning wave (`remaining = 5`) and clears on expiry.
 * - `UNIQUE_Relic_HealToDamageExtra_DamageExtraBuff#1` (applied via
 *   `CurLocalAvatarMixinV2` to the active character only) -> per-receiver
 *   `set.song_of_days_past_4`.
 * - `_HealSumToBuff` GFV -> `days_past_healing_recorded` (clamped 0..15000).
 * - 5-hit `ModifyDamageCountMixin` quota + `UNIQUE_Relic_Buff_Remover#0`
 *   fallback: each eligible hit (`normal`/`charged`/`plunge`/`skill`/`burst`,
 *   excluding reaction / Stellar-Conduct / Lunar hits) of the buffed active
 *   character consumes 1 charge. Once the 5th charge is consumed, clear
 *   `set.song_of_days_past_4` immediately in `onHitAfter` so hits arriving
 *   during the 0.1s `UNIQUE_Relic_Buff_Remover` delay do not get phantom flat DMG.
 */
const MAX_QUOTA = 5;
const ELIGIBLE_DAMAGE_TYPES = new Set(['normal', 'charged', 'plunge', 'skill', 'burst']);

export default function createSongOfDaysPastAdapter(ctx) {
    if (ctx.setCount < 4) return null;

    const activeTargets = new Set();
    let handlerSeen = false;
    let remaining = 0;
    let exhausted = false;

    function isEligibleHit(charId, featureName) {
        if (!featureName || featureName.startsWith('reaction.')) return false;
        let info = ctx.teamMembers.find((m) => m.charId === charId);
        if (!info || !info.member) return false;
        let feats = info.member.getAllFeaturesByName(featureName, {ignoreRotation: true});
        if (!feats || !feats.length) return false;
        return feats.some((f) => f && ELIGIBLE_DAMAGE_TYPES.has(f.damageType));
    }

    return {
        init() {
            ctx.setConditionForAll('set.song_of_days_past_4', 0);
        },

        modifiers: {
            'Relic_HealToDamageExtra': {
                'UNIQUE_Relic_HealToDamageExtra_DamageExtraBuff_Handler#2'(act, ev) {
                    if (!ctx.isTeam(ev.target)) return;
                    if (act === 'add') {
                        handlerSeen = true;
                        remaining = MAX_QUOTA;
                        exhausted = false;
                    } else if (act === 'del') {
                        handlerSeen = false;
                        remaining = 0;
                        exhausted = false;
                        activeTargets.clear();
                        ctx.setConditionForAll('set.song_of_days_past_4', 0);
                    }
                },
                'UNIQUE_Relic_HealToDamageExtra_DamageExtraBuff#1'(act, ev) {
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') {
                        if (!activeTargets.size && !handlerSeen && !exhausted) {
                            remaining = MAX_QUOTA;
                        }
                        activeTargets.add(ev.target);
                        if (!exhausted && remaining > 0) {
                            ctx.setCondition('set.song_of_days_past_4', 1, {receiverId: info.charId});
                        }
                    } else if (act === 'del') {
                        activeTargets.delete(ev.target);
                        ctx.setCondition('set.song_of_days_past_4', 0, {receiverId: info.charId});
                    }
                },
                'UNIQUE_Relic_Buff_Remover#0'(act, ev) {
                    if (!ctx.isTeam(ev.target)) return;
                    if (act === 'add') {
                        // Mid-wave capture fallback when Handler#2 add was missed:
                        // at least the final hit of this tick still gets the buff.
                        if (!handlerSeen && !exhausted) {
                            remaining = Math.min(remaining || 1, 1);
                        }
                    } else if (act === 'del') {
                        exhausted = false;
                    }
                },
            },
        },

        globalValues: {
            'Relic_HealToDamageExtra': {
                '_HealSumToBuff'(val) {
                    let num = Math.max(0, Math.min(15000, Math.round(Number(val) || 0)));
                    ctx.setCondition('days_past_healing_recorded', num);
                },
            },
        },

        onHitAfter(hit, feature) {
            if (exhausted || remaining <= 0) return;
            let buffed = false;
            for (const target of activeTargets) {
                let info = ctx.memberForAvatar(target);
                if (info && info.charId === hit.charId) {
                    buffed = true;
                    break;
                }
            }
            if (!buffed || !isEligibleHit(hit.charId, feature)) return;
            remaining = Math.max(0, remaining - 1);
            if (remaining === 0) {
                exhausted = true;
                ctx.setConditionForAll('set.song_of_days_past_4', 0);
            }
        },
    };
}
