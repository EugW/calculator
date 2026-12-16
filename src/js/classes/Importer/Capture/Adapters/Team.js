/**
 * Global team-level capture adapter.
 *
 * Tracks party-wide mechanics that do not belong to any single character,
 * weapon, or artifact set:
 * - Geo Resonance (`TeamResonance_Rock_Lv2`):
 *   - `UNIQUE_TeamResonance_Rock_Lv2_BuffTriggerHandler#0` (on active member
 *     when shielded or near a Lunar-Crystallize Moondrift) -> `on_field_shield`
 *   - `UNIQUE_TeamResonance_Rock_Lv2_RockSubHurtDelta#2` (on monster) ->
 *     `buffs.resonance_geo_attack` (-20% Geo RES)
 * - Dendro Resonance (`TeamResonance_Grass_Lv2`):
 *   - `UNIQUE_TeamResonance_Grass_Lv2_MasteryUp_Basic#2` -> `buffs.resonance_dendro_1`
 *   - `UNIQUE_TeamResonance_Grass_Lv2_MasteryUp_Advanced#1` -> `buffs.resonance_dendro_2`
 * - Moonsign: Ascendant Gleam non-Moonsign Lunar Reaction DMG bonus
 *   (`TeamAbility_MoonPhase`):
 *   - `UNIQUE_TeamAbility_MoonPhase_NotMoonAvatarBuff_PropCopy#7` (on the
 *     non-Moonsign source avatar) -> `ascendant_gleam_source = info.charId`
 *   - `UNIQUE_TeamAbility_MoonPhase_NotMoonAvatarBuff_OnTeam#6` `del` (on team) ->
 *     `ascendant_gleam_source = 0`
 * - Polestar Field (`Avatar_StarSuperconductor_Field_Checker` &
 *   `TeamAbility_StarSuperconductor`):
 *   - `Avatar_StarSuperconductor_Field_In#0` / `UNIQUE_Avatar_StarSuperconductor_StarMode_Timer#4`
 *     on any party member -> `polestar_field`
 *   - `TeamAbility_StarSuperconductor_Listen#9` + `TeamAbility_StarSuperconductor_Buff#3`
 *     (plus `StarSuperconductor_Debuff#1` lifecycle) reconstruct `polestar_included_hits`
 *     by counting Cryo/Electro elemental applications (`hit.app` with per-attacker ICD
 *     and 0.1s per-attacker gate) per window, adding Anastasya's A4 InitStack / ExtraStack
 *     (+1) when `Avatar_Anastasya_PermanentSkill_2_TeamMark#1` or A4+ Anastasya is present.
 */

const POLESTAR_MAX_INCLUDED_HITS = 12;
const POLESTAR_ATTACKER_CD = 0.1;

export default function createTeamAdapter(ctx) {
    const geoShieldTargets = new Set();
    let geoShredCount = 0;
    const dendroBasicTargets = new Set();
    const dendroAdvTargets = new Set();
    const polestarInTargets = new Set();
    const polestarTimerTargets = new Set();

    // Polestar Field included-hit counter (`TeamAbility_StarSuperconductor`)
    let polestarListening = false;
    let polestarPendingInit = false;
    let polestarWindowApps = 0;
    let polestarLastBuffT = -1;
    let polestarDebuffCount = 0;
    let anastasyaA4Mark = false;
    const icdState = new Map();
    const lastAppByAttacker = new Map();

    function syncPolestarField() {
        ctx.setTeamCondition('polestar_field', (polestarInTargets.size > 0 || polestarTimerTargets.size > 0) ? 1 : 0);
    }

    function hasAnastasyaA4() {
        if (anastasyaA4Mark) return true;
        return ctx.teamMembers.some(
            (m) => m.key === 'Anastasya' && m.member && ((m.member.char.levels && m.member.char.levels.ascension) || 0) >= 4,
        );
    }

    function resetPolestarCounter() {
        polestarListening = false;
        polestarPendingInit = false;
        polestarWindowApps = 0;
        polestarLastBuffT = -1;
        ctx.setTeamCondition('polestar_included_hits', 0);
    }

    return {
        init() {
            ctx.setTeamCondition('on_field_shield', 0);
            ctx.setTeamCondition('buffs.resonance_geo_attack', 0);
            ctx.setTeamCondition('buffs.resonance_dendro_1', 0);
            ctx.setTeamCondition('buffs.resonance_dendro_2', 0);
            ctx.setTeamCondition('ascendant_gleam_source', 0);
        },

        modifiers: {
            'TeamResonance_Rock_Lv2': {
                'UNIQUE_TeamResonance_Rock_Lv2_BuffTriggerHandler#0'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') geoShieldTargets.add(ev.target);
                    else if (act === 'del') geoShieldTargets.delete(ev.target);
                    else return;
                    ctx.setTeamCondition('on_field_shield', geoShieldTargets.size > 0 ? 1 : 0);
                },
                'UNIQUE_TeamResonance_Rock_Lv2_RockSubHurtDelta#2'(act, ev) {
                    if (ev.target !== 'monster') return;
                    if (act === 'add') ++geoShredCount;
                    else if (act === 'del') geoShredCount = Math.max(0, geoShredCount - 1);
                    else return;
                    ctx.setTeamCondition('buffs.resonance_geo_attack', geoShredCount > 0 ? 1 : 0);
                },
            },

            'TeamResonance_Grass_Lv2': {
                'UNIQUE_TeamResonance_Grass_Lv2_MasteryUp_Basic#2'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') dendroBasicTargets.add(ev.target);
                    else if (act === 'del') dendroBasicTargets.delete(ev.target);
                    else return;
                    ctx.setTeamCondition('buffs.resonance_dendro_1', dendroBasicTargets.size > 0 ? 1 : 0);
                },
                'UNIQUE_TeamResonance_Grass_Lv2_MasteryUp_Advanced#1'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') dendroAdvTargets.add(ev.target);
                    else if (act === 'del') dendroAdvTargets.delete(ev.target);
                    else return;
                    ctx.setTeamCondition('buffs.resonance_dendro_2', dendroAdvTargets.size > 0 ? 1 : 0);
                },
            },

            'TeamAbility_MoonPhase': {
                'UNIQUE_TeamAbility_MoonPhase_NotMoonAvatarBuff_PropCopy#7'(act, ev) {
                    if (act !== 'add') return;
                    let info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    ctx.setTeamCondition('ascendant_gleam_source', info.charId);
                },
                'UNIQUE_TeamAbility_MoonPhase_NotMoonAvatarBuff_OnTeam#6'(act, ev) {
                    if (act !== 'del' || !ctx.isTeam(ev.target)) return;
                    ctx.setTeamCondition('ascendant_gleam_source', 0);
                },
            },

            'Avatar_StarSuperconductor_Field_Checker': {
                'Avatar_StarSuperconductor_Field_In#0'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') polestarInTargets.add(ev.target);
                    else if (act === 'del') polestarInTargets.delete(ev.target);
                    else return;
                    syncPolestarField();
                },
                'UNIQUE_Avatar_StarSuperconductor_StarMode_Timer#4'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') polestarTimerTargets.add(ev.target);
                    else if (act === 'del') polestarTimerTargets.delete(ev.target);
                    else return;
                    syncPolestarField();
                },
            },

            'Avatar_Anastasya_PermanentSkill_2': {
                'Avatar_Anastasya_PermanentSkill_2_TeamMark#1'(act) {
                    if (act === 'add') anastasyaA4Mark = true;
                    else if (act === 'del') anastasyaA4Mark = false;
                },
            },

            'TeamAbility_StarSuperconductor': {
                'TeamAbility_StarSuperconductor_Listen#9'(act, ev) {
                    if (!ctx.isTeam(ev.target)) return;
                    if (act === 'add') {
                        const t = ev.t || 0;
                        if (polestarLastBuffT >= 0 && Math.abs(t - polestarLastBuffT) < 0.05) {
                            polestarListening = true;
                            return;
                        }
                        polestarListening = true;
                        polestarPendingInit = true;
                        polestarWindowApps = 0;
                        polestarLastBuffT = -1;
                    } else if (act === 'del') {
                        resetPolestarCounter();
                    }
                },
                'TeamAbility_StarSuperconductor_Buff#3'(act, ev) {
                    if (act !== 'add' || !ctx.memberForAvatar(ev.target)) return;
                    const t = ev.t || 0;
                    if (polestarLastBuffT >= 0 && Math.abs(t - polestarLastBuffT) < 0.05) return;
                    polestarLastBuffT = t;
                    const extra = hasAnastasyaA4() ? 1 : 0;
                    if (!polestarListening || polestarPendingInit) {
                        polestarListening = true;
                        polestarPendingInit = false;
                        ctx.setTeamCondition('polestar_included_hits', extra);
                    } else {
                        const count = Math.min(POLESTAR_MAX_INCLUDED_HITS, polestarWindowApps + extra);
                        ctx.setTeamCondition('polestar_included_hits', count);
                        polestarWindowApps = 0;
                    }
                },
                'StarSuperconductor_Debuff#1'(act, ev) {
                    if (ev.target !== 'monster') return;
                    if (act === 'add') {
                        ++polestarDebuffCount;
                    } else if (act === 'del') {
                        polestarDebuffCount = Math.max(0, polestarDebuffCount - 1);
                        if (polestarDebuffCount === 0 && (polestarListening || polestarLastBuffT >= 0)) {
                            resetPolestarCounter();
                        }
                    }
                },
            },
        },

        onHitAfter(hit) {
            if (hit.element !== 'Cryo' && hit.element !== 'Electro') return;
            if (!hit.app) return;
            const t = hit.t || 0;
            const attacker = hit.avatar || hit.charId || 0;
            let applies = true;
            if (hit.app.tag && hit.app.cycle > 0 && hit.app.seq) {
                const key = `${attacker}:${hit.app.tag}`;
                let state = icdState.get(key);
                if (!state || t - state.start >= hit.app.cycle - 1e-6) {
                    state = {start: t, count: 0};
                    icdState.set(key, state);
                }
                const idx = Math.min(state.count, hit.app.seq.length - 1);
                applies = hit.app.seq[idx] === '1';
                state.count += 1;
            }
            if (!applies || !polestarListening) return;
            const prevT = lastAppByAttacker.get(attacker);
            if (prevT !== undefined && t - prevT < POLESTAR_ATTACKER_CD - 1e-6) return;
            lastAppByAttacker.set(attacker, t);
            polestarWindowApps += 1;
        },
    };
}
