import { Serializer } from "../Serializer";
import { Team, TEAM_SIZE } from "../Team";
import { compositionFillers } from "../Team/Legacy";

export { PRESET_KINDS } from "./Kinds";

/**
 * What is published for a team: the team as it is, packed, and beside it
 * what the server lists and filters presets by, since it never unpacks one:
 * the members' characters and weapons, and the member the preset is shown
 * by.
 *
 * @param {Team} team
 * @param {CalcSet} member the member the preset is shown by: the viewed one
 * @param {Object} [opts] {only: true} publishes that member without its
 *     teammates: a team of one with the team's enemy, toggles and
 *     additional buffs (Team.withOnly), as a character is saved
 * @returns {{char_id: number, char_ids: Array.<number>, weapon_ids: Array.<number>, data_blob: string}|null}
 */
export function teamPresetRecord(team, member, opts) {
    const published = opts && opts.only ? team.withOnly(member) : team;
    const data = Serializer.pack(published);
    if (!data) return null;

    const members = published.getMembers();
    return {
        char_id: member.char.getId(),
        char_ids: members.map((item) => item.char.getId()),
        weapon_ids: members.map((item) => item.weapon.getId()),
        data_blob: data,
    };
}

/**
 * @param {Object} record a preset as its endpoint lists it
 * @returns {Team|null} a new team of what the preset holds: the team of a
 *     team preset; for a character preset its character with its enemy, and
 *     its party and buff rows as additional buffs (Team.fromSerialized)
 */
export function presetTeam(record) {
    if (!record || typeof record.data_blob != 'string') return null;

    try {
        return Team.fromSerialized(Serializer.unpack(record.data_blob));
    } catch (error) {
        // A preset this version cannot read.
        return null;
    }
}

/**
 * A published preset as a list shows it.
 *
 * @param {string} kind one of PRESET_KINDS
 * @param {Object} record the preset as its endpoint lists it
 * @returns {{key: string, kind: string, record: Object, team: Team, main: CalcSet, beta: boolean}|null}
 *     null for a preset that cannot be read. `team` is for showing: a load
 *     makes its own (presetTeam). `main` is the member the preset is shown
 *     by: the one it was published from, or the first member.
 */
export function readPreset(kind, record) {
    const team = presetTeam(record);
    if (!team) return null;

    const members = team.getMembers();
    return {
        // The two kinds number their presets separately.
        key: kind + '-' + record.id,
        kind,
        record,
        team,
        main: members.find((member) => member.char.getId() == record.char_id) || members[0],
        beta: team.hasBetaContent(),
    };
}

/**
 * Who a preset's team is made of besides the member it is shown by: its
 * other members, then the virtual characters that fill its free slots, as
 * its composition counts them (compositionFillers).
 *
 * @param {Team} team
 * @param {CalcSet} main
 * @returns {Array.<CalcSet|VirtualCharacter>} at most three
 */
export function presetParty(team, main) {
    const members = team.getMembers();
    const fillers = compositionFillers(team.legacy.active(members), TEAM_SIZE - members.length);

    return members.filter((member) => member !== main).concat(fillers);
}
