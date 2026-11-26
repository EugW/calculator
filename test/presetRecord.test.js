import { CalcSet } from "../src/js/classes/CalcSet";
import { PRESET_KINDS, presetParty, presetTeam, readPreset, teamPresetRecord } from "../src/js/classes/Preset/Record";
import { Rotation } from "../src/js/classes/Rotation";
import { Serializer } from "../src/js/classes/Serializer";
import { Team, TEAM_FORMAT } from "../src/js/classes/Team";
import { FloatingSet, VirtualCharacter } from "../src/js/classes/Team/Legacy";
import { DB } from "../src/js/db/DB";
import { makeSetArtifacts } from "./support/baseline";
import { makeBuild } from "./support/team";
import released from "./fixtures/public-main-builds.json";

global.DB = DB;

// A published preset is a team: a team preset holds one, as this version
// packs it, and a character preset of the released calculator is read as its
// link is: its character with its party rows as virtual characters.

const charId = (key) => DB.Chars.get(key).getId();
const id = (source) => source.getSourceId();
const ids = (team) => team.getSlots().map((member) => member ? member.char.getId() : 0);

/** Hu Tao and, in the third slot, Xingqiu, with a virtual Bennett and a floating set. */
function makeTeam() {
    const hutao = makeBuild('Hutao');
    const xingqiu = makeBuild('Xingqiu');
    const team = Team.fromMember(hutao);
    team.setMember(2, xingqiu);
    for (const artifact of makeSetArtifacts('NoblesseOblige')) {
        xingqiu.setArtifact(artifact);
    }

    const bennett = team.addLegacy(new VirtualCharacter(DB.Chars.get('Bennet')));
    bennett.setStated('atk_base', 800);
    team.addLegacy(new FloatingSet('NoblesseOblige'));
    team.enemy.setLevels({level: 95});
    team.setRotation(new Rotation({items: [
        {type: 'feature', charId: id(hutao), feature: 'attack.normal_hit_1', count: 1, reaction: 0},
        {type: 'feature', charId: id(xingqiu), feature: 'attack.normal_hit_1', count: 1, reaction: 0},
    ]}));
    return {team, hutao, xingqiu, bennett};
}

/** A preset as its endpoint lists it. */
function listed(record, more) {
    return Object.assign({id: 7, title: 'A preset', description: '', likes: 0, submitter: 'someone'}, record, more);
}

describe("what is published for a team", () => {
    test("the team as it is, with what the server filters by beside it", () => {
        const {team, hutao, xingqiu} = makeTeam();
        const before = team.serialize();
        const record = teamPresetRecord(team, xingqiu);

        // Shown by the viewed member; the members in slot order, without the empty slots.
        expect(record.char_id).toBe(id(xingqiu));
        expect(record.char_ids).toEqual([id(hutao), id(xingqiu)]);
        expect(record.weapon_ids).toEqual([hutao.weapon.getId(), xingqiu.weapon.getId()]);

        const input = Serializer.unpack(record.data_blob);
        expect(input[0]).toBe(TEAM_FORMAT);
        expect(input).toEqual(before);
        expect(/^[A-Za-z]+$/.test(record.data_blob)).toBe(true);

        // Nothing is taken off the members: a teammate's set is the team's buff.
        const read = Team.deserialize(input);
        expect(read.getMember(2).artifacts.bonusSets()).toEqual(xingqiu.artifacts.bonusSets());
        expect(xingqiu.artifacts.bonusSets().map((item) => item.set)).toEqual(['NoblesseOblige']);
        expect(team.serialize()).toEqual(before);
    });

    test("a member without its teammates is a team of one, with the enemy and the additional buffs", () => {
        const {team, hutao, xingqiu, bennett} = makeTeam();
        const before = team.serialize();
        const record = teamPresetRecord(team, xingqiu, {only: true});

        expect(record.char_id).toBe(id(xingqiu));
        expect(record.char_ids).toEqual([id(xingqiu)]);
        expect(record.weapon_ids).toEqual([xingqiu.weapon.getId()]);

        const read = Team.deserialize(Serializer.unpack(record.data_blob));
        expect(ids(read)).toEqual([id(xingqiu), 0, 0, 0]);
        expect(read.legacy.getEntries().map(id)).toEqual(team.legacy.getEntries().map(id));
        expect(read.legacy.getBySourceId(id(bennett)).stated).toEqual({atk_base: 800});
        expect(read.enemy.getLevels().level).toBe(95);
        // Its own hits of the rotation.
        expect(read.getRotation().getItems().map((item) => item.charId)).toEqual([id(xingqiu)]);

        // The team it is published from stays whole.
        expect(team.serialize()).toEqual(before);
        expect(hutao.team).toBe(team);
    });
});

describe("a team preset", () => {
    test("is read as its team, shown by the member it was published from", () => {
        const {team, xingqiu} = makeTeam();
        const record = listed(teamPresetRecord(team, xingqiu));
        const item = readPreset(PRESET_KINDS.TEAM, record);

        expect(item.kind).toBe(PRESET_KINDS.TEAM);
        expect(item.key).toBe('team-7');
        expect(item.record).toBe(record);
        expect(item.team.serialize()).toEqual(team.serialize());
        expect(item.team).not.toBe(team);
        expect(item.main).toBe(item.team.getMember(2));
        expect(item.beta).toBe(false);
    });

    test("is shown by its first member when the one named is not in it", () => {
        const {team, xingqiu} = makeTeam();
        const item = readPreset(PRESET_KINDS.TEAM, listed(teamPresetRecord(team, xingqiu), {char_id: charId('Sucrose')}));

        expect(item.main).toBe(item.team.getMember(0));
    });

    test("has its other members as its party, then the virtual characters that fill its free slots", () => {
        const {team, hutao, xingqiu} = makeTeam();
        team.addLegacy(new VirtualCharacter(DB.Chars.get('Sucrose')));
        team.addLegacy(new VirtualCharacter(DB.Chars.get('Xiangling')));

        // Two members: two free slots, for the first two virtual characters.
        expect(presetParty(team, hutao).map(id)).toEqual([id(xingqiu), charId('Bennet'), charId('Sucrose')]);
        expect(presetParty(team, xingqiu).map(id)).toEqual([id(hutao), charId('Bennet'), charId('Sucrose')]);

        // A full team has no place for them.
        team.setMember(1, makeBuild('Kaeya'));
        team.setMember(3, makeBuild('Lisa'));
        expect(presetParty(team, hutao).map(id)).toEqual([charId('Kaeya'), id(xingqiu), charId('Lisa')]);
    });

    test("is a new team every time it is read", () => {
        const {team, xingqiu} = makeTeam();
        const record = listed(teamPresetRecord(team, xingqiu));

        const first = presetTeam(record);
        const second = presetTeam(record);
        expect(first).not.toBe(second);
        first.removeMember(2);
        expect(ids(second)).toEqual(ids(team));
    });
});

describe("a character preset of the released calculator", () => {
    const record = (fixture) => listed({
        char_id: String(CalcSet.deserialize(Serializer.unpack(fixture.packed)).char.getId()),
        weapon_id: '1',
        party_ids: fixture.party,
        data_blob: fixture.packed,
    });

    test("is read as its link: the character, its enemy, and its party rows as virtual characters", () => {
        const item = readPreset(PRESET_KINDS.CHARACTER, record(released.fixtures.hutaoBennett));

        expect(item.kind).toBe(PRESET_KINDS.CHARACTER);
        expect(item.key).toBe('character-7');
        expect(ids(item.team)).toEqual([charId('Hutao'), 0, 0, 0]);
        expect(item.main).toBe(item.team.getMember(0));
        expect(item.team.enemy.getLevels().level).toBe(90);

        const [bennett] = item.team.legacy.getEntries();
        expect(id(bennett)).toBe(charId('Bennet'));
        expect(bennett.stated).toEqual({atk_base: 800});
        expect(bennett.char.getSettings().bennet_fantastic_voyage).toBe(true);
        expect(presetParty(item.team, item.main)).toEqual([bennett]);

        // The same team as its link gives.
        const linked = Team.fromMember(CalcSet.deserialize(Serializer.unpack(released.fixtures.hutaoBennett.packed)));
        expect(item.team.serialize()).toEqual(linked.serialize());
    });

    test("has the first three virtual characters as its party", () => {
        const item = readPreset(PRESET_KINDS.CHARACTER, record(released.fixtures.resonances));
        const entries = item.team.legacy.getEntries().filter((entry) => entry instanceof VirtualCharacter);

        expect(entries).toHaveLength(3);
        expect(presetParty(item.team, item.main)).toEqual(entries);
    });

    test("keeps its number apart from a team preset of the same number", () => {
        const {team, xingqiu} = makeTeam();
        const character = readPreset(PRESET_KINDS.CHARACTER, record(released.fixtures.hutaoBennett));
        const ofTeam = readPreset(PRESET_KINDS.TEAM, listed(teamPresetRecord(team, xingqiu)));

        expect(character.record.id).toBe(ofTeam.record.id);
        expect(character.key).not.toBe(ofTeam.key);
    });
});

describe("a preset that cannot be read", () => {
    test.each([
        ['an empty one', ''],
        ['one of another format', Serializer.pack({serialize: () => [2, 1, 2, 3]})],
        ['a team cut short', Serializer.pack(makeTeam().team).slice(0, 20)],
        ['no text at all', null],
    ])("%s is not listed", (name, data) => {
        expect(presetTeam({data_blob: data})).toBeNull();
        expect(readPreset(PRESET_KINDS.TEAM, listed({char_id: 1, data_blob: data}))).toBeNull();
    });

    test("a missing record is not either", () => {
        expect(presetTeam(null)).toBeNull();
    });
});

describe("beta content", () => {
    test("is noted, for a list that hides it", () => {
        const {team, xingqiu} = makeTeam();
        const beta = jest.spyOn(Team.prototype, 'hasBetaContent').mockReturnValue(true);

        expect(readPreset(PRESET_KINDS.TEAM, listed(teamPresetRecord(team, xingqiu))).beta).toBe(true);
        beta.mockRestore();
    });
});
