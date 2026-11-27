/**
 * The hit table against the calculator, both ways.
 *
 * The table (bin/import/hit_table.py) says which talent parameter scales each
 * attack of the game, and the import of a recorded fight (Importer/Capture)
 * makes a hit of the calculator of it. Either can be wrong or behind for a
 * character, and nothing says so until a fight recorded with that character
 * comes out short. So here every attack of every character goes through the
 * import, and what does not line up is listed:
 *
 *   unmapped   an attack a talent scales that becomes no hit
 *   unreached  damage of a character that no attack becomes
 *
 * Neither list is empty, and not every entry is a fault: a parameter the game
 * no longer uses, a hit the calculator has in several variants. They are
 * recorded in test/fixtures/hit-table-audit.json as they are, and the test
 * fails when one is added. After the game data, the table or a character
 * changes, look at what moved and record it again:
 *
 *     RECORD_BASELINE=1 npx jest test/hitTableAudit.test.js
 */
import fs from "fs";
import path from "path";
import { CODES, ImporterCapture } from "../src/js/classes/Importer/Capture";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import table from "../src/js/classes/Importer/Capture/HitTable.json";
import { makeBuild } from "./support/team";

global.DB = DB;

const FILE = path.join(__dirname, "fixtures", "hit-table-audit.json");
const RECORD = process.env.RECORD_BASELINE === "1";

function keyOf(char) {
    return DB.Chars.getKeys(true).find((key) => DB.Chars.get(key).getId() == char.getId());
}

/**
 * @returns {Map.<number, Array.<Object>>} avatar ID -> the attacks its talents
 *     scale, one of each description: {talents, tag, tags}
 */
function attacksByCharacter() {
    const result = new Map();
    const note = (avatar, attack) => {
        if (!attack.talents || !attack.talents.length) return;
        if (!result.has(avatar)) result.set(avatar, new Map());
        result.get(avatar).set(JSON.stringify([attack.talents, attack.tag || '', attack.tags || []]), attack);
    };

    for (const attacks of Object.values(table.abilities)) {
        for (const attack of Object.values(attacks)) {
            for (const avatar of attack.avatars || []) note(avatar, attack);
        }
    }
    for (const [avatar, entry] of Object.entries(table.avatars)) {
        for (const attack of Object.values(entry.anim || {})) note(Number(avatar), attack);
        // What the character's abilities give to its attacks of a tag.
        for (const [tag, talents] of Object.entries(entry.tags || {})) note(Number(avatar), {tag, talents});
    }
    return new Map([...result].map(([avatar, attacks]) => [avatar, [...attacks.values()]]));
}

/**
 * @returns {Object} {characters, attacks, mapped, unmapped: [string],
 *     unreached: [string]}
 */
function audit() {
    const result = {characters: 0, attacks: 0, mapped: 0, unmapped: [], unreached: []};

    for (const [avatar, attacks] of attacksByCharacter()) {
        const char = DB.Chars.getByGameId(avatar);
        const key = char ? keyOf(char) : null;
        // Characters of the game data that are not in the calculator.
        if (!key) continue;

        const member = makeBuild(key);
        member.setCharLevels({level: 90, ascension: 6, constellation: 6});
        Team.fromMember(member);
        ++result.characters;

        const reached = new Set();
        for (const attack of attacks) {
            ++result.attacks;
            const event = {type: 'hit', avatar, talents: attack.talents, tag: attack.tag, tags: attack.tags};
            const imported = new ImporterCapture().process(
                JSON.stringify({format: 'gi-rotation', version: 1, events: [event]}), member.team);
            if (imported.code == CODES.OK && imported.items.length) {
                ++result.mapped;
                reached.add(imported.items[0].feature);
            } else {
                result.unmapped.push([key, attack.talents.join('+'), attack.tag || '-'].join(' '));
            }
        }

        for (const feature of member.char.getFeatures()) {
            const name = feature.getName();
            const dealt = feature.isDamage && feature.isDamage()
                && Array.isArray(feature.multipliers) && feature.multipliers.length;
            if (dealt && DB.Features.Rotation.getByName(name) && !reached.has(name)) {
                result.unreached.push(key + ' ' + name);
            }
        }
    }

    result.unmapped = [...new Set(result.unmapped)].sort();
    result.unreached = [...new Set(result.unreached)].sort();
    return result;
}

describe('the hit table and the calculator', () => {
    const actual = audit();
    if (RECORD) {
        const lists = {unmapped: actual.unmapped, unreached: actual.unreached};
        fs.writeFileSync(FILE, JSON.stringify(lists, null, 1) + '\n');
    }
    const recorded = JSON.parse(fs.readFileSync(FILE, "utf8"));
    const added = (now, before) => now.filter((item) => !before.includes(item));

    test('nearly every attack a talent scales becomes a hit', () => {
        expect(actual.characters).toBeGreaterThan(100);
        expect(actual.mapped / actual.attacks).toBeGreaterThan(0.98);
    });

    test('no attack has stopped becoming a hit', () => {
        expect(added(actual.unmapped, recorded.unmapped)).toEqual([]);
    });

    test('no damage of a character has stopped being reached by an attack', () => {
        expect(added(actual.unreached, recorded.unreached)).toEqual([]);
    });

    test('what is recorded as not lining up still does not: record it again when it does', () => {
        expect(added(recorded.unmapped, actual.unmapped)).toEqual([]);
        expect(added(recorded.unreached, actual.unreached)).toEqual([]);
    });
});
