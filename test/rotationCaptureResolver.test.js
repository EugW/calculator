import { CODES, ImporterCapture } from "../src/js/classes/Importer/Capture";
import { resolveRecording } from "../src/js/classes/Importer/Capture/Resolver";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import table from "../src/js/classes/Importer/Capture/HitTable.json";
import { makeBuild } from "./support/team";

global.DB = DB;

const ZIBAI = 10000126;
const LINNEA = 10000130;
const SANDRONE = 10000133;
const NICOLE = 10000131;

// Entities, as a recording numbers them.
const ZIBAI_ENTITY = 134217736;
const LINNEA_ENTITY = 134217730;
const SANDRONE_ENTITY = 134217734;
const NICOLE_ENTITY = 134217738;

/** The game's hash of an ability or animation event name. */
function nameHash(name) {
    let value = 0;
    for (const char of name) value = (char.charCodeAt(0) + 131 * value) >>> 0;
    return value;
}

function cast(entity, skill) {
    return {type: 'cast', t: 0, entity, skill};
}

function hit(attacker, source, extra) {
    return Object.assign({type: 'hit', t: 1, attacker, damage: 1000, crit: true, element: 'Geo'}, source, extra);
}

function recording(avatars, events) {
    return {format: 'gi-rotation', version: 2, game: '7.2', avatars, events};
}

function makeTeam(...charKeys) {
    const members = charKeys.map(makeBuild);
    const team = Team.fromMember(members[0]);
    members.slice(1).forEach((member, index) => team.setMember(index + 1, member));
    return team;
}

function charId(key) {
    return DB.Chars.get(key).getId();
}

describe('working out what the hits of a recording are', () => {
    test('an entity is the character whose skill it cast, or else whose abilities it announced', () => {
        const resolved = resolveRecording(recording([
            {entity: ZIBAI_ENTITY, skills: [11262], abilities: []},
            // Two of Linnea's own abilities, and one a teammate's talent put on her.
            {entity: LINNEA_ENTITY, skills: [], abilities: [
                nameHash('Avatar_Zibai_ElementalArt'),
                nameHash('Avatar_Linnea_ElementalArt'),
                nameHash('Avatar_Linnea_ElementalBurst'),
                nameHash('No_Such_Ability'),
            ]},
            {entity: 99, skills: [1], abilities: [2]},
        ], [
            cast(ZIBAI_ENTITY, 11262),
            hit(LINNEA_ENTITY, {}),
            hit(99, {}),
        ]), table);

        expect(resolved.events.map((event) => event.avatar)).toEqual([ZIBAI, LINNEA, 0]);
        expect(resolved.team).toEqual([{avatar: ZIBAI, depot: 12601}, {avatar: LINNEA, depot: 13001}]);
    });

    test('a hit is what it said made it', () => {
        const zibai = {entity: ZIBAI_ENTITY, skills: [11262], abilities: []};
        const nicole = {entity: NICOLE_ENTITY, skills: [11312], abilities: []};
        const resolved = resolveRecording(recording([zibai, nicole], [
            // An ability the entity announced, as recorded in 7.2.
            hit(ZIBAI_ENTITY, {ability: nameHash('Avatar_Zibai_ElementalArt_Extra'), local: 35371}),
            // A normal attack, by its animation event.
            hit(ZIBAI_ENTITY, {anim: nameHash('ATK01')}),
            // Overloaded: the 14th ability of the entity that deals reactions.
            hit(NICOLE_ENTITY, {scene: 'elements', instance: 14, local: 65539}, {crit: false}),
            // Electrified water: the level's own, nobody's.
            hit(1476395276, {scene: 'level', instance: 1, local: 10}),
            // Nothing the table knows, and nothing at all.
            hit(ZIBAI_ENTITY, {ability: 12345, local: 7}),
            hit(ZIBAI_ENTITY, {}),
        ]), table);

        expect(resolved.events.map((event) => [event.avatar, event.talents, event.tag, !!event.unresolved])).toEqual([
            [ZIBAI, ['s2.p1'], 'Elemental_Art', false],
            [ZIBAI, ['s1.p1'], 'NormalAttack_01', false],
            [NICOLE, [], 'ExplodeDamage', false],
            [0, [], 'ShockDamage', false],
            [ZIBAI, [], undefined, true],
            [ZIBAI, [], undefined, true],
        ]);
        // What the game said of the hit itself is kept as it is.
        expect(resolved.events[2]).toMatchObject({t: 1, damage: 1000, crit: false, element: 'Geo'});
    });

    test('an attack that states no multiplier is scaled by what its character gives its tag', () => {
        const KAEYA = 10000015;
        const VESNA = 10000143;
        const resolved = resolveRecording(recording([
            {entity: 1, skills: [10073], abilities: []},
            {entity: 2, skills: [11432], abilities: []},
            {entity: ZIBAI_ENTITY, skills: [11262], abilities: []},
        ], [
            // Kaeya's first normal attack: its animation event has a number
            // of its own, his damage handler names the tag.
            hit(1, {anim: nameHash('ATK01')}),
            // Vesna's blade: the attack says 100%, a further tag is hers.
            hit(2, {ability: nameHash('Avatar_Girl_Sword_Vesna_AniEvent_Attack'), local: 33059}),
            // The same attack dealt by someone whose abilities give its tag nothing.
            hit(ZIBAI_ENTITY, {ability: nameHash('Avatar_Girl_Sword_Vesna_AniEvent_Attack'), local: 33059}),
        ]), table);

        expect(resolved.events.map((event) => [event.avatar, event.talents, event.tag])).toEqual([
            [KAEYA, ['s1.p1'], 'NormalAttack_01'],
            [VESNA, ['s2.p7', 'a1.p3'], 'StarSwirlWindDamage'],
            [ZIBAI, [], 'StarSwirlWindDamage'],
        ]);
        expect(resolved.events[1].talents_of).toBeUndefined();
    });

    test('the abilities of a summon are found by what its hits name', () => {
        // Linnea's summon numbers its abilities one later than its config
        // lists them: only that reading makes both hits attacks.
        const summon = {gadget: 41130001, instance: 3};
        const resolved = resolveRecording(recording([{entity: LINNEA_ENTITY, skills: [11302], abilities: []}], [
            hit(LINNEA_ENTITY, Object.assign({local: 163851}, summon)),
            hit(LINNEA_ENTITY, Object.assign({local: 98323}, summon)),
            hit(LINNEA_ENTITY, {gadget: 41130001, instance: 4, local: 196635}),
        ]), table);

        expect(resolved.events.map((event) => event.talents)).toEqual([['s2.p1'], ['s2.p1'], ['s2.p2']]);
    });

    test('a hit scaled by another character\'s talent says whose, and the team\'s says who it is computed from', () => {
        const resolved = resolveRecording(recording([
            {entity: SANDRONE_ENTITY, skills: [11331], abilities: []},
            {entity: NICOLE_ENTITY, skills: [11312], abilities: []},
        ], [
            // Nicole's 1st constellation makes the active character attack.
            hit(SANDRONE_ENTITY, {ability: nameHash('Avatar_Nicole_Constellation_2'), local: 35331}),
            // Sandrone's own 6th.
            hit(SANDRONE_ENTITY, {ability: nameHash('Avatar_Marionette_ExtraAttackBullet_Loop'), local: 1041}),
            // The second burst of a Stellar Swirl vortex.
            hit(SANDRONE_ENTITY, {gadget: 70950237, instance: 1, local: 360467}, {contributors: [NICOLE_ENTITY, SANDRONE_ENTITY, 5]}),
        ]), table);

        expect(resolved.events[0]).toMatchObject({avatar: SANDRONE, talents: ['c1.p1'], talents_of: NICOLE});
        expect(resolved.events[1].talents).toEqual(['c6.p2']);
        expect(resolved.events[1].talents_of).toBeUndefined();
        expect(resolved.events[2]).toMatchObject({
            tag: 'StarSwirlIceDamage',
            tags: ['StarSwirl_Ice_Burst_02'],
            contributors: [NICOLE, SANDRONE, 0],
        });
    });

    test('modifier-triggered hits expose source ability hash and modifier name', () => {
        const ANASTASYA = 10000149;
        const ANA_ENTITY = 134217749;
        const breakingDescender = nameHash('Avatar_Anastasya_Breaking_Descender');
        const anaC6 = nameHash('Avatar_Anastasya_Constellation_6');
        const resolved = resolveRecording(recording([
            {entity: ANA_ENTITY, skills: [11492], abilities: [breakingDescender, anaC6]},
        ], [
            hit(ANA_ENTITY, {ability: breakingDescender, local: 98427}, {element: 'Cryo'}), // C6 Doom 3 SC (mod #15)
            hit(ANA_ENTITY, {ability: breakingDescender, local: 98451}, {element: 'Cryo'}), // Normal Doom 3 SC (mod #18)
            hit(ANA_ENTITY, {ability: anaC6, local: 100867}, {element: 'Cryo'}),            // C6 Triumph SC (mod #0)
            hit(ANA_ENTITY, {ability: anaC6, local: 68099}, {element: 'Cryo'}),             // C6 Triumph SS (mod #0)
        ]), table);

        expect(resolved.events.map((ev) => [ev.ability, ev.modName, ev.talents, ev.tag])).toEqual([
            [breakingDescender, 'Anastasya_Breaking_Descender03_C6_Damage', ['s3.p14'], 'StarSuperconductorIceDamage'],
            [breakingDescender, 'Anastasya_Breaking_Descender03_Normal_Damage', ['s3.p14'], 'StarSuperconductorIceDamage'],
            [anaC6, 'Avatar_Anastasya_Constellation_6_Mercy_Attack', ['c6.p3'], 'StarSuperconductorIceDamage'],
            [anaC6, 'Avatar_Anastasya_Constellation_6_Mercy_Attack', ['c6.p3'], 'StarSwirlIceDamage'],
        ]);
    });
});

describe('importing a recording that says only what the game said', () => {
    const fight = recording([
        {entity: ZIBAI_ENTITY, skills: [11262], abilities: []},
        {entity: NICOLE_ENTITY, skills: [11312], abilities: []},
    ], [
        cast(ZIBAI_ENTITY, 11262),
        hit(ZIBAI_ENTITY, {ability: nameHash('Avatar_Zibai_ElementalArt_Extra'), local: 35371}, {damage: 700}),
        hit(ZIBAI_ENTITY, {anim: nameHash('ATK01')}, {damage: 200}),
        hit(NICOLE_ENTITY, {scene: 'elements', instance: 14, local: 65539}, {damage: 100}),
    ]);

    test('its hits are worked out with the hit table and become the team\'s rotation', () => {
        const result = new ImporterCapture().process(JSON.stringify(fight), makeTeam('Zibai', 'Nicole'), {table});

        expect(result.code).toBe(CODES.OK);
        expect(result.items.map((item) => [item.charId, item.feature])).toEqual([
            [charId('Zibai'), 'skill.zibai_spirit_steed_hit_1'],
            [charId('Zibai'), 'attack.normal_hit_1'],
            [charId('Nicole'), 'reaction.overloaded'],
        ]);
        expect(result.counts).toEqual({hits: 3, imported: 3, noMember: 0, unmatched: 0});
        expect(result.damage).toEqual({total: 1000, imported: 1000});
    });

    test('without the hit table it is not read', () => {
        expect(new ImporterCapture().process(JSON.stringify(fight), makeTeam('Zibai')).code).toBe(CODES.ERROR_NO_TABLE);
    });

    test('a table that does not know a hit loses it, and a corrected one reads the same file whole', () => {
        // The table as it would be before the skill's ability was read right.
        const behind = Object.assign({}, table, {abilities: Object.assign({}, table.abilities)});
        delete behind.abilities[nameHash('Avatar_Zibai_ElementalArt_Extra')];
        const team = makeTeam('Zibai', 'Nicole');
        const text = JSON.stringify(fight);

        const before = new ImporterCapture().process(text, team, {table: behind});
        expect(before.counts).toEqual({hits: 3, imported: 2, noMember: 0, unmatched: 1});
        // The damage that is lost says how much the miss matters.
        expect(before.damage).toEqual({total: 1000, imported: 300});

        const after = new ImporterCapture().process(text, team, {table});
        expect(after.counts.imported).toBe(3);
    });

    test('hit reactions survive v2 resolution into the imported rotation', () => {
        const reacted = recording([
            {entity: NICOLE_ENTITY, skills: [11311], abilities: [nameHash('Avatar_Nicole_Attack01')]},
        ], [
            hit(NICOLE_ENTITY, {ability: nameHash('Avatar_Nicole_Attack01'), local: 529}, {element: 'Pyro', reaction: 'vaporize'}),
            hit(NICOLE_ENTITY, {ability: nameHash('Avatar_Nicole_Attack01'), local: 529}, {element: 'Pyro', reaction: 'melt'}),
            hit(NICOLE_ENTITY, {ability: nameHash('Avatar_Nicole_Attack01'), local: 529}, {element: 'Pyro'}),
        ]);

        const resolved = resolveRecording(reacted, table);
        expect(resolved.events.map((event) => event.reaction)).toEqual(['vaporize', 'melt', undefined]);

        const imported = new ImporterCapture().process(JSON.stringify(reacted), makeTeam('Nicole'), {table});
        expect(imported.items.map((item) => [item.feature, item.reaction])).toEqual([
            ['attack.normal_hit_1', 2],
            ['attack.normal_hit_1', 1],
            ['attack.normal_hit_1', 0],
        ]);
    });

    test('detects Imaginarium Theater Fantastical Blessings from avatar abilities and initial mods', () => {
        const OUTSIDER_BUFF = nameHash('ActivityAbility_RoleCombat_OutsiderBuff_01');
        const v2 = recording([
            {entity: ZIBAI_ENTITY, skills: [11262], abilities: [OUTSIDER_BUFF]},
            {entity: NICOLE_ENTITY, skills: [11312], abilities: []},
        ], [
            hit(ZIBAI_ENTITY, {anim: nameHash('ATK01')}),
        ]);
        expect(resolveRecording(v2, table).theaterAvatars).toEqual([ZIBAI]);

        const v3 = {
            format: 'gi-rotation',
            version: 3,
            game: '7.2',
            avatars: [
                {entity: ZIBAI_ENTITY, skills: [11262], abilities: []},
                {entity: NICOLE_ENTITY, skills: [11312], abilities: []},
            ],
            initial: {
                mods: [{ability: OUTSIDER_BUFF, mod: 0, target: NICOLE_ENTITY}],
            },
            events: [hit(NICOLE_ENTITY, {ability: nameHash('Avatar_Nicole_Attack01'), local: 529})],
        };
        expect(resolveRecording(v3, table).theaterAvatars).toEqual([NICOLE]);
    });
});
