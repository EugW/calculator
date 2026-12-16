/**
 * Linnea capture adapter.
 *
 * Tracks:
 * - A1 Field Observation Notes Geo RES shred (`Linnea_Partner_Handler`
 *   `UNIQUE_Linnea_Partner_RockSubHurtDelta_OnMonster_Level_01#26` / `02#27`,
 *   monster ref-counted)
 * - A4 Universal Naturalist Archive EM (`Avatar_Linnea_PermanentSkill_2`
 *   `Avatar_Linnea_PermanentSkill_2_MasteryUp#2`, anyMember)
 * - C1/C6 Provisional Classification stack exhaustion
 *   (`Avatar_Linnea_Constellation_1`
 *   `UNIQUE_Avatar_Linnea_Constellation_1_BuffHandler#5` / `_C6#6`):
 *   when the final stack is consumed, the client emits `BuffCountConsume_*`
 *   and `del BuffHandler(_C6)` ~15-35ms before the server's `EvtBeingHit`
 *   for that consuming hit; we defer `linnea_c1_exhausted = 1` until after
 *   that hit (or 80ms timeout), while duration expiries disable immediately.
 * - C2 Tidings of Joy and Sorrow CRIT DMG (`Avatar_Linnea_Constellation_2`
 *   `UNIQUE_Avatar_Linnea_Constellation_2_Buff#0`, per-receiver)
 * - C4 Expert Instinct DEF% (`Avatar_Linnea_Constellation_4`
 *   `Avatar_Linnea_Constellation_4_Buff#0` + `_CurLocalAvatar#1`, self)
 */

const LUNAR_CRYSTALLIZE_FEATURES = new Set([
    'reaction.lunarcrystallize',
    'skill.lumi_heavy_overdrive_hammer_dmg',
    'skill.lumi_million_ton_crush_dmg',
    'skill.columbina_lunar_crystallize_dmg',
    'skill.zibai_spirit_steed_hit_2',
    'skill.zibai_lunar_phase_shift_4th_additional',
    'burst.zibai_burst_hit_2',
]);

export default function createLinneaAdapter(ctx) {
    const a1MonsterCounts = new Map();
    const a4ActiveTargets = new Set();
    const c2Targets = new Set();

    let c1HandlerCount = 0;
    let lastConsumeAt = null;
    let c1PendingDefer = false;
    let c1DelAt = null;

    function onA1Mod(spec, act, ev) {
        if (ev.target !== 'monster') return;
        let prev = a1MonsterCounts.get(spec) || 0;
        if (act === 'add') a1MonsterCounts.set(spec, prev + 1);
        else if (act === 'del') {
            if (prev <= 1) a1MonsterCounts.delete(spec);
            else a1MonsterCounts.set(spec, prev - 1);
        } else return;
        ctx.setCondition('linnea_field_observation_notes', a1MonsterCounts.size > 0 ? 1 : 0);
    }

    function onConsumeMod(act, ev) {
        if (act === 'add' && ctx.isSelf(ev.target)) {
            lastConsumeAt = typeof ev.t === 'number' ? ev.t : 0;
        }
    }

    function onC1Handler(act, ev) {
        if (!ctx.isSelf(ev.target)) return;
        if (act === 'add') {
            ++c1HandlerCount;
            c1PendingDefer = false;
            c1DelAt = null;
            ctx.setCondition('linnea_c1_exhausted', 0);
        } else if (act === 'del') {
            c1HandlerCount = Math.max(0, c1HandlerCount - 1);
            if (c1HandlerCount > 0) return;
            let recentlyConsumed = lastConsumeAt !== null
                && typeof ev.t === 'number'
                && (ev.t - lastConsumeAt) >= 0
                && (ev.t - lastConsumeAt) <= 0.05;
            if (recentlyConsumed) {
                c1PendingDefer = true;
                c1DelAt = ev.t;
            } else {
                c1PendingDefer = false;
                c1DelAt = null;
                ctx.setCondition('linnea_c1_exhausted', 1);
            }
        }
    }

    function flushC1Defer() {
        if (!c1PendingDefer) return;
        c1PendingDefer = false;
        c1DelAt = null;
        if (c1HandlerCount === 0) {
            ctx.setCondition('linnea_c1_exhausted', 1);
        }
    }

    return {
        init() {
            ctx.setCondition('linnea_field_observation_notes', 0);
            ctx.setCondition('linnea_universal_naturalist_archive', 0);
            ctx.setCondition('linnea_c1_exhausted', 1);
            ctx.setConditionForAll('linnea_tidings_of_joy_and_sorrow', 0);
            ctx.setCondition('linnea_expert_instinct', 0);
            ctx.setCondition('linnea_expert_instinct_stack', 0);
        },

        modifiers: {
            'Linnea_Partner_Handler': {
                'UNIQUE_Linnea_Partner_RockSubHurtDelta_OnMonster_Level_01#26'(act, ev) {
                    onA1Mod('lv1', act, ev);
                },
                'UNIQUE_Linnea_Partner_RockSubHurtDelta_OnMonster_Level_02#27'(act, ev) {
                    onA1Mod('lv2', act, ev);
                },
            },

            'Avatar_Linnea_PermanentSkill_2': {
                'Avatar_Linnea_PermanentSkill_2_MasteryUp#2'(act, ev) {
                    if (!ctx.isSelf(ev.target) && !ctx.isTeammate(ev.target)) return;
                    if (act === 'add') a4ActiveTargets.add(ev.target);
                    else if (act === 'del') a4ActiveTargets.delete(ev.target);
                    else return;
                    ctx.setCondition('linnea_universal_naturalist_archive', a4ActiveTargets.size > 0 ? 1 : 0);
                },
            },

            'Avatar_Linnea_Constellation_1': {
                'Avatar_Linnea_Constellation_1_BuffCountConsume_1#0': onConsumeMod,
                'Avatar_Linnea_Constellation_1_BuffCountConsume_Cola#1': onConsumeMod,
                'Avatar_Linnea_Constellation_1_BuffCountConsume_ColaFactor#2': onConsumeMod,
                'Avatar_Linnea_Constellation_1_BuffCountConsume_Factor#3': onConsumeMod,
                'UNIQUE_Avatar_Linnea_Constellation_1_BuffHandler#5': onC1Handler,
                'UNIQUE_Avatar_Linnea_Constellation_1_BuffHandler_C6#6': onC1Handler,
            },

            'Avatar_Linnea_Constellation_2': {
                'UNIQUE_Avatar_Linnea_Constellation_2_Buff#0'(act, ev) {
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') c2Targets.add(info.charId);
                    else if (act === 'del') c2Targets.delete(info.charId);
                    else return;
                    ctx.setCondition('linnea_tidings_of_joy_and_sorrow', c2Targets.size > 0 ? 1 : 0);
                    ctx.setCondition('linnea_tidings_of_joy_and_sorrow', c2Targets.has(info.charId) ? 1 : 0, {
                        receiverId: info.charId,
                    });
                },
            },

            'Avatar_Linnea_Constellation_4': {
                'Avatar_Linnea_Constellation_4_Buff#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('linnea_expert_instinct', act === 'add' ? 1 : 0);
                },
                'Avatar_Linnea_Constellation_4_Buff_CurLocalAvatar#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('linnea_expert_instinct_stack', act === 'add' ? 1 : 0);
                },
            },
        },

        onHitBefore(hit) {
            if (c1PendingDefer && typeof hit.t === 'number' && typeof c1DelAt === 'number' && hit.t - c1DelAt > 0.08) {
                flushC1Defer();
            }
        },

        onHitAfter(hit, feature) {
            if (!c1PendingDefer) return;
            if (LUNAR_CRYSTALLIZE_FEATURES.has(feature) || hit.tag === 'MoonCrystallizeWaterDamage') {
                flushC1Defer();
            }
        },
    };
}
