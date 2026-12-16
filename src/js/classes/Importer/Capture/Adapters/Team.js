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
 */

export default function createTeamAdapter(ctx) {
    const geoShieldTargets = new Set();
    let geoShredCount = 0;
    const dendroBasicTargets = new Set();
    const dendroAdvTargets = new Set();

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
        },
    };
}
