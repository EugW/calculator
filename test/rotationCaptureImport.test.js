import { CODES, ImporterCapture } from "../src/js/classes/Importer/Capture";
import { Rotation } from "../src/js/classes/Rotation";
import { Serializer } from "../src/js/classes/Serializer";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import { makeBuild } from "./support/team";

global.DB = DB;

const ZIBAI = 10000126;
const LINNEA = 10000130;
const COLUMBINA = 10000125;
const SANDRONE = 10000133;
const NICOLE = 10000131;
const ODETTE = 10000150;
const YAE_MIKO = 10000058;
const VESNA = 10000143;

function makeTeam(...charKeys) {
    const members = charKeys.map(makeBuild);
    const team = Team.fromMember(members[0]);
    members.slice(1).forEach((member, index) => team.setMember(index + 1, member));
    return team;
}

function charId(key) {
    return DB.Chars.get(key).getId();
}

function hit(avatar, talents, extra) {
    return Object.assign({type: 'hit', avatar, talents}, extra);
}

function capture(events, extra) {
    return JSON.stringify(Object.assign({format: 'gi-rotation', version: 1, events}, extra));
}

function process(team, events, opts) {
    return new ImporterCapture().process(capture(events), team, opts);
}

describe('importing a recorded fight into a rotation', () => {
    test('a hit is the member\'s hit scaled by the talent parameter', () => {
        const result = process(makeTeam('Zibai', 'Linnea'), [
            hit(ZIBAI, ['s2.p1']),
            hit(LINNEA, ['s2.p1']),
            hit(ZIBAI, ['s3.p2']),
            hit(ZIBAI, ['s1.p1']),
        ]);

        expect(result.code).toBe(CODES.OK);
        expect(result.items).toEqual([
            {type: 'feature', charId: charId('Zibai'), feature: 'skill.zibai_spirit_steed_hit_1', count: 1, reaction: 0},
            {type: 'feature', charId: charId('Linnea'), feature: 'skill.lumi_pound_pound_pummeler_dmg', count: 1, reaction: 0},
            {type: 'feature', charId: charId('Zibai'), feature: 'burst.zibai_burst_hit_2', count: 1, reaction: 0},
            {type: 'feature', charId: charId('Zibai'), feature: 'attack.normal_hit_1', count: 1, reaction: 0},
        ]);
        expect(result.counts).toEqual({hits: 4, imported: 4, noMember: 0, unmatched: 0});
    });

    test('every hit is an item of its own in order, or one item per kind when combined', () => {
        const events = [
            hit(ZIBAI, ['s2.p1']),
            hit(ZIBAI, ['s2.p2']),
            hit(LINNEA, ['s2.p1']),
            hit(ZIBAI, ['s2.p1']),
            hit(ZIBAI, ['s2.p1']),
        ];
        const team = makeTeam('Zibai', 'Linnea');

        const separate = process(team, events);
        expect(separate.items.map((item) => [item.feature, item.count])).toEqual([
            ['skill.zibai_spirit_steed_hit_1', 1],
            ['skill.zibai_spirit_steed_hit_2', 1],
            ['skill.lumi_pound_pound_pummeler_dmg', 1],
            ['skill.zibai_spirit_steed_hit_1', 1],
            ['skill.zibai_spirit_steed_hit_1', 1],
        ]);

        const combined = process(team, events, {combine: true});
        expect(combined.items.map((item) => [item.feature, item.count])).toEqual([
            ['skill.zibai_spirit_steed_hit_1', 3],
            ['skill.zibai_spirit_steed_hit_2', 1],
            ['skill.lumi_pound_pound_pummeler_dmg', 1],
        ]);
        expect(combined.counts.imported).toBe(5);
    });

    test('a parameter with no table of its own is the hit of an equal one', () => {
        // The game has "3-Hit DMG" twice (s2.p8 and s2.p9); one table stands for both hits.
        // They are the Normal Attack of Lunar Phase Shift: the attack row,
        // which the mode's control turns into this hit.
        const result = process(makeTeam('Zibai'), [hit(ZIBAI, ['s2.p8']), hit(ZIBAI, ['s2.p9'])], {combine: true});

        expect(result.items.map((item) => [item.feature, item.count])).toEqual([
            ['attack.normal_hit_3', 2],
        ]);
    });

    test('a part of a hit that lands several times is one part, not the whole hit', () => {
        // Ayaka's "4-Hit DMG" lands three times: the game deals three hits of
        // that value, and the row of the whole attack is all three.
        const part = hit(DB.Chars.get('Ayaka').gameId[0], ['s1.p4']);
        const result = process(makeTeam('Ayaka'), [part, part, part], {combine: true});

        expect(result.items.map((item) => [item.feature, item.count])).toEqual([
            ['attack.normal_hit_4_1', 3],
        ]);
    });

    test('hits of one row are one kind, whatever state the character was in', () => {
        // Vesna's Normal Attack is Anemo while Armed for Action lasts and
        // Physical after: the same row, which her checkbox in the team turns
        // one way or the other for all of them (md/normal-infusion.txt).
        const vesna = (element) => hit(VESNA, ['s1.p1'], {element});
        const result = process(makeTeam('Vesna'), [vesna('Anemo'), vesna('Anemo'), vesna('Physical')], {combine: true});

        expect(result.items).toEqual([
            {type: 'feature', charId: charId('Vesna'), feature: 'attack.normal_hit_1', count: 3, reaction: 0},
        ]);
    });

    test('a hit of the whole team goes to the member the game credited, or to another', () => {
        const teamHit = (avatar) => hit(avatar, [], {tag: 'MoonCrystallizeWaterDamage'});
        const team = makeTeam('Zibai', 'Linnea');

        const result = process(team, [teamHit(LINNEA), teamHit(ZIBAI), teamHit(COLUMBINA)]);

        expect(result.items.map((item) => [item.charId, item.feature])).toEqual([
            [charId('Linnea'), 'reaction.lunarcrystallize'],
            [charId('Zibai'), 'reaction.lunarcrystallize'],
            [charId('Zibai'), 'reaction.lunarcrystallize'],
        ]);
        expect(result.counts.noMember).toBe(0);
    });

    test('a talent is the one with its ID in the game, whatever its number', () => {
        // Ayaka has a sprint of her own before her burst: the burst is s4.
        const AYAKA = 10000002;
        const result = process(makeTeam('Ayaka'), [
            hit(AYAKA, ['s4.p1'], {tag: 'Elemental_Burst'}),
            hit(AYAKA, ['s2.p1'], {tag: 'Elemental_Art'}),
            // The sprint deals nothing here.
            hit(AYAKA, ['s3.p1']),
        ]);

        expect(result.items.map((item) => item.feature.split('.')[0])).toEqual(['burst', 'skill']);
        expect(result.unmatched).toEqual([{charId: charId('Ayaka'), label: 's3.p1', count: 1}]);
    });

    test('a hit with a name of its own is the first hit its talent table scales', () => {
        // "Prism Shot DMG" is one table for the 1st and the 2nd shot.
        const result = process(makeTeam('Sandrone'), [hit(SANDRONE, ['s2.p1'])]);

        expect(result.items.map((item) => item.feature)).toEqual(['skill.sandrone_prism_shot_1']);
    });

    test('a hit a constellation or a passive scales is the hit that states its value', () => {
        const result = process(makeTeam('Sandrone', 'Odette', 'YaeMiko'), [
            hit(SANDRONE, ['c4.p1'], {tag: 'StarSuperconductorIceDamage'}),
            hit(SANDRONE, ['c6.p2'], {tag: 'StarSuperconductorIceDamage'}),
            hit(ODETTE, ['c1.p4'], {tag: 'StarSuperconductorIceDamage'}),
            hit(ODETTE, ['c4.p1'], {tag: 'StarSuperconductorIceDamage'}),
            hit(YAE_MIKO, ['sp.p3'], {tag: 'StarSuperconductorElectricDamage'}),
            hit(YAE_MIKO, ['a1.p2'], {tag: 'StarSuperconductorElectricDamage'}),
        ]);

        expect(result.unmatched).toEqual([]);
        expect(result.items.map((item) => [item.charId, item.feature])).toEqual([
            [charId('Sandrone'), 'other.sandrone_prismatic_resonance_cannon_stellarconduct'],
            [charId('Sandrone'), 'attack.sandrone_condensed_cluster_beam_stellarconduct'],
            [charId('Odette'), 'skill.odette_c1_coda_stellarconduct'],
            [charId('Odette'), 'other.odette_c4_coordinated_stellarconduct'],
            [charId('YaeMiko'), 'skill.yae_miko_radiance_sesshou_sakura_stellarconduct'],
            [charId('YaeMiko'), 'skill.yae_miko_radiance_shrine_shade_stellarconduct'],
        ]);
    });

    test('a value of a passive or a constellation that no hit states is no hit', () => {
        // Sandrone's 2nd constellation raises CRIT DMG: nothing is dealt with it.
        const result = process(makeTeam('Sandrone'), [hit(SANDRONE, ['c2.p1']), hit(SANDRONE, ['c9.p1'])]);

        expect(result.items).toEqual([]);
        expect(result.unmatched).toEqual([
            {charId: charId('Sandrone'), label: 'c2.p1', count: 1},
            {charId: charId('Sandrone'), label: 'c9.p1', count: 1},
        ]);
    });

    test('a hit another member\'s talent scales is the attacker\'s hit that the member delivers', () => {
        // Nicole's 1st constellation makes the active character attack.
        const unity = hit(SANDRONE, ['c1.p1'], {talents_of: NICOLE, tag: 'Nicole_AngelAttack_Tag'});

        const result = process(makeTeam('Sandrone', 'Nicole'), [unity]);
        expect(result.items.map((item) => [item.charId, item.feature])).toEqual([
            [charId('Sandrone'), 'other.nicole_arcane_projection_unity'],
        ]);

        // Without Nicole in the team nobody delivers it; and the value is not
        // looked for among Sandrone's own talents.
        const alone = process(makeTeam('Sandrone'), [unity]);
        expect(alone.items).toEqual([]);
        expect(alone.unmatched).toEqual([{charId: charId('Sandrone'), label: 'c1.p1', count: 1}]);
    });

    test('hits that share a tag are told apart by their further tags', () => {
        const swirl = (tags) => hit(VESNA, [], {tag: tags.length ? 'StarSwirlIceDamage' : 'StarSwirlIceDamage', tags, contributors: [VESNA, ODETTE]});
        const result = process(makeTeam('Vesna', 'Odette'), [
            hit(VESNA, [], {tag: 'StarSwirlWindDamage', tags: ['StarSwirlWindDamage_Reaction'], contributors: [VESNA, ODETTE]}),
            swirl(['StarSwirl_Ice_Burst_01']),
            swirl(['StarSwirl_Ice_Burst_02']),
            // A recording without them cannot say which burst it was.
            swirl([]),
        ]);

        expect(result.items.map((item) => [item.charId, item.feature])).toEqual([
            [charId('Vesna'), 'reaction.stellarswirl_anemo'],
            [charId('Vesna'), 'reaction.stellarswirl_vortex_1'],
            [charId('Vesna'), 'reaction.stellarswirl_vortex_2'],
        ]);
        expect(result.unmatched).toEqual([{charId: charId('Vesna'), label: 'StarSwirlIceDamage', count: 1}]);
    });

    test('a hit takes the first of its talent parameters that is a hit', () => {
        // Vesna's blades are scaled by a talent parameter and raised by a passive's.
        const result = process(makeTeam('Vesna'), [
            hit(VESNA, ['s2.p6', 'a1.p3'], {tag: 'Elemental_Art'}),
            hit(VESNA, ['s2.p7', 'a1.p3'], {tag: 'StarSwirlWindDamage'}),
            hit(VESNA, ['s2.p9', 'a1.p3'], {tag: 'StarSwirlWindDamage'}),
            hit(VESNA, ['s3.p2', 'a1.p3'], {tag: 'StarSwirlWindDamage'}),
            hit(VESNA, ['s2.p10'], {tag: 'Elemental_Art'}),
        ]);

        expect(result.unmatched).toEqual([]);
        expect(result.items.map((item) => item.feature)).toEqual([
            'skill.vesna_windborne_sword_lv3',
            'skill.vesna_windborne_sword_lv3_stellar',
            'skill.vesna_windborne_sword_lv3_final_stellar',
            'burst.vesna_for_the_tsaritsa_stellar',
            'skill.vesna_wind_pinion',
        ]);
    });

    test('the damage of a reaction itself is the hit of the member that triggered it', () => {
        const result = process(makeTeam('Nicole', 'YaeMiko'), [
            hit(NICOLE, [], {tag: 'ExplodeDamage'}),
            hit(YAE_MIKO, [], {tag: 'Swirl_ElectricDamage'}),
            // What the ground does (electrified water) is nobody's.
            hit(0, [], {tag: 'ShockDamage'}),
        ]);

        expect(result.items.map((item) => [item.charId, item.feature])).toEqual([
            [charId('Nicole'), 'reaction.overloaded'],
            [charId('YaeMiko'), 'reaction.swirl_electro'],
        ]);
        expect(result.counts).toEqual({hits: 3, imported: 2, noMember: 1, unmatched: 0});
    });

    test('a talent hit that deals reaction damage is still the talent\'s hit', () => {
        const result = process(makeTeam('Linnea'), [hit(LINNEA, ['s2.p2'], {tag: 'MoonCrystallizeWaterDamage'})]);

        expect(result.items.map((item) => item.feature)).toEqual(['skill.lumi_heavy_overdrive_hammer_dmg']);
    });

    test('hits of characters outside the team and hits that are no hit here are reported, not imported', () => {
        const result = process(makeTeam('Zibai'), [
            hit(ZIBAI, ['s2.p1']),
            hit(COLUMBINA, ['s2.p1']),
            hit(COLUMBINA, ['s2.p2']),
            hit(ZIBAI, ['c6.p1']),
            hit(ZIBAI, [], {tag: 'Elemental_Art'}),
            hit(99999999, ['s1.p1']),
            {type: 'cast', avatar: ZIBAI, skill: 11262},
        ]);

        expect(result.items.length).toBe(1);
        expect(result.counts).toEqual({hits: 6, imported: 1, noMember: 3, unmatched: 2});
        expect(result.missing).toEqual([
            {charId: charId('Columbina'), avatar: COLUMBINA, count: 2},
            {charId: 0, avatar: 99999999, count: 1},
        ]);
        expect(result.unmatched).toEqual([
            {charId: charId('Zibai'), label: 'c6.p1', count: 1},
            {charId: charId('Zibai'), label: 'Elemental_Art', count: 1},
        ]);
    });

    test('the items are a rotation the team can save and read back', () => {
        const team = makeTeam('Zibai', 'Linnea');
        const result = process(team, [hit(ZIBAI, ['s2.p1']), hit(LINNEA, ['s2.p2']), hit(ZIBAI, ['s2.p1'])], {combine: true});

        team.setRotation(new Rotation({items: result.items}));
        const reloaded = Team.fromSerialized(Serializer.unpack(Serializer.pack(team)));

        expect(reloaded.getRotation().getItems().map((item) => [item.charId, item.feature, item.count])).toEqual([
            [charId('Zibai'), 'skill.zibai_spirit_steed_hit_1', 2],
            [charId('Linnea'), 'skill.lumi_heavy_overdrive_hammer_dmg', 1],
        ]);
    });

    test('amplifying and additive hit reactions are transferred and kept separate when combined', () => {
        const team = makeTeam('Sandrone', 'Nicole', 'YaeMiko');
        const events = [
            hit(SANDRONE, ['s1.p4']),
            hit(SANDRONE, ['s1.p4'], {reaction: 'melt'}),
            hit(SANDRONE, ['s1.p4'], {reaction: 'melt'}),
            hit(NICOLE, ['s1.p1'], {reaction: 'vaporize'}),
            hit(YAE_MIKO, ['s2.p1'], {reaction: 'aggravate'}),
            hit(YAE_MIKO, ['s2.p1'], {reaction: 'spread'}),
            hit(YAE_MIKO, ['s2.p1'], {reaction: 'quicken'}),
        ];

        const separate = process(team, events);
        expect(separate.items.map((item) => [item.charId, item.reaction])).toEqual([
            [charId('Sandrone'), 0],
            [charId('Sandrone'), 1],
            [charId('Sandrone'), 1],
            [charId('Nicole'), 2],
            [charId('YaeMiko'), 3],
            [charId('YaeMiko'), 3],
            [charId('YaeMiko'), 3],
        ]);

        const combined = process(team, events, {combine: true});
        expect(combined.items.map((item) => [item.charId, item.reaction, item.count])).toEqual([
            [charId('Sandrone'), 0, 1],
            [charId('Sandrone'), 1, 2],
            [charId('Nicole'), 2, 1],
            [charId('YaeMiko'), 3, 3],
        ]);

        team.setRotation(new Rotation({items: combined.items}));
        const reloaded = Team.fromSerialized(Serializer.unpack(Serializer.pack(team)));
        expect(reloaded.getRotation().getItems().map((item) => [item.charId, item.reaction, item.count])).toEqual([
            [charId('Sandrone'), 0, 1],
            [charId('Sandrone'), 1, 2],
            [charId('Nicole'), 2, 1],
            [charId('YaeMiko'), 3, 3],
        ]);
    });

    test('what is not a recorded fight is refused', () => {
        const team = makeTeam('Zibai');
        const importer = new ImporterCapture();

        expect(importer.process('not json', team).code).toBe(CODES.ERROR_INVALID_FILE);
        expect(importer.process('{"format": "GOOD", "artifacts": []}', team).code).toBe(CODES.ERROR_INVALID_FORMAT);
        expect(importer.process('{"format": "gi-rotation", "version": 1}', team).code).toBe(CODES.ERROR_INVALID_FORMAT);
        expect(importer.process(capture([], {version: 3}), team).code).toBe(CODES.ERROR_NEWER_VERSION);
        expect(importer.process(capture([]), team)).toMatchObject({code: CODES.OK, items: []});
    });
});
