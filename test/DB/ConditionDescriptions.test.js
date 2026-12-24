import { MAX_SET_SIZE } from "../../src/js/classes/ArtifactSet";
import { Condition } from "../../src/js/classes/Condition";
import { DB } from "../../src/js/db/DB";
import { Lang } from "../../src/js/ui/Lang";

global.window = {};
global.localStorage = {};
global.DB = DB;

const refinements = [1, 2, 3, 4, 5];

describe.each(['eng', 'rus'])('%s condition descriptions', (language) => {
    beforeAll(() => {
        require('../../src/js/lang/' + language + '.js');
        global.UI = {Lang: new Lang()};
    });

    test('all numbers resolve in the controls that display them', () => {
        const broken = [];

        function check(owner, conditions, cases = () => [{}]) {
            // The party panel renders the parent, while individual controls can
            // also appear separately. Each must supply its own description stats.
            for (const cond of new Set([...conditions, ...Condition.unwrap(conditions)])) {
                const id = cond.params.description;
                if (!id) continue;

                const source = UI.Lang.get(id);
                for (const settings of cases(cond)) {
                    const stats = cond.getStats({...settings});
                    const text = cond.getDescription(stats);
                    // Preserve real punctuation in the source (e.g. Nicole's dialogue).
                    if (!text || text === id || text.includes('%{') ||
                        text.split('?').length > source.split('?').length) {
                        const tokens = source.match(/%\{[^}]+\}/g);
                        broken.push({owner, control: cond.getName(), id, settings, tokens});
                        break;
                    }
                }
            }
        }

        for (const set of DB.Artifacts.Sets.getList(true)) {
            check(set.name, set.getConditions(MAX_SET_SIZE), () => [
                {}, {party_moonsign: 1}, {party_moonsign: 2},
            ]);
        }
        for (const weapon of DB.Weapons.getList(true)) {
            check(weapon.name, weapon.getConditions(), () => refinements.flatMap(weapon_refine => [
                {weapon_refine},
                {weapon_refine, party_elements_same: 1, party_elements_different: 2},
            ]));
        }
        for (const buff of DB.Buffs.getList(true)) {
            check(buff.name, buff.getConditions(), cond => buff === DB.Buffs.get('Weapons')
                ? [{}, ...refinements.map(level => ({[cond.getName()]: level}))]
                : [{}]);
        }
        for (const char of DB.Chars.getList(true)) {
            check(char.name, char.getAllConditions(), () => [{}, {
                char_constellation: 6, char_ascension: 6, char_level: 90,
                char_skill_attack: 10, char_skill_elemental: 10, char_skill_burst: 10,
            }]);
            check(char.name + ' (party)', char.getPartyConditions());
        }
        for (const enemy of DB.Enemies.getList(true)) {
            check(enemy.name, enemy.getConditions());
        }
        for (const [group, conditions] of Object.entries(DB.Conditions)) {
            check(group, conditions);
        }

        expect(broken).toEqual([]);
    });

    test('Heart of the Furnace shows the wearer and party bonuses together', () => {
        const set = DB.Artifacts.Sets.get('HeartOfTheFurnace');
        const wearer = set.getConditions(4).find(c => c.getName() === 'set.heart_of_the_furnace_4');
        const party = DB.Buffs.get('Artifacts').getConditions()
            .find(c => c.getName() === 'set_other.heart_of_the_furnace_4');

        for (const cond of [wearer, party]) {
            const text = cond.getDescription(cond.getStats({}));
            expect(text).toContain('12%');
            expect(text).toContain('50%');
        }
    });

    test('Athame Artis previews R1 and follows the selected refinement', () => {
        const cond = DB.Buffs.get('Weapons').getConditions()
            .find(c => c.getName() === 'weapon_other.weapon_athame_artis');
        for (const [level, self, party] of [[0, '20%', '16%'], [3, '30%', '24%'], [5, '40%', '32%']]) {
            const settings = level ? {[cond.getName()]: level} : {};
            const text = cond.getDescription(cond.getStats(settings));
            expect(text).toContain(self);
            expect(text).toContain(party);
        }
    });

    test('zero and per-member values are meaningful even without a bonus', () => {
        const sword = DB.Weapons.get('sword').get('ExaiphanesBlade');
        const resonance = sword.getConditions().find(c => c.getName() === 'weapon_exaiphanes_blade_resonated_elements');
        expect(resonance.getDescription(resonance.getStats({weapon_refine: 1}))).toContain('0%');

        const bow = DB.Weapons.get('bow').get('JadeVista');
        for (const [suffix, expected] of [['same', '128'], ['other', '24%']]) {
            const cond = bow.getConditions().find(c => c.params.description === 'talent_descr.weapon_jade_vista_' + suffix);
            const stats = cond.getStats({weapon_refine: 5});
            expect(cond.getDescription(stats)).toContain(expected);
            expect(stats.get('mastery')).toBe(0);
            expect(stats.get('atk_percent')).toBe(0);
        }
    });
});
