import { charTalentTables } from "../../db/generated/CharTalentTables";
import { percent } from "../../db/Params";
import { resolveRecording } from "./Capture/Resolver";
import { AdapterRunner } from "./Capture/Adapters/Context";

export const CODES = {
    OK: 0,
    ERROR_INVALID_FILE: 1,
    ERROR_INVALID_FORMAT: 2,
    ERROR_NEWER_VERSION: 3,
    // The file needs the hit table to be read, and none was given.
    ERROR_NO_TABLE: 4,
};

export const CAPTURE_FORMAT = 'gi-rotation';
export const CAPTURE_VERSION = 3;

// Damage the whole team deals together has no talent parameter behind it: it
// is known by the game's attack tag.
const TEAM_HITS = {
    MoonShockDamage: 'reaction.lunarcharged',
    MoonCrystallizeWaterDamage: 'reaction.lunarcrystallize',
    // Stellar Swirl: the hit on the reaction, and a vortex's first and second
    // burst, which share a tag and differ in a further one.
    StarSwirlWindDamage_Reaction: 'reaction.stellarswirl_anemo',
    StarSwirl_Ice_Burst_01: 'reaction.stellarswirl_vortex_1',
    StarSwirl_Ice_Burst_02: 'reaction.stellarswirl_vortex_2',
};

// Amplifying and additive reactions that modify a hit's own damage, as
// Rotation items number them (Feature2/Rotation/Tree).
const HIT_REACTIONS = {
    melt: 1,
    vaporize: 2,
    quicken: 3,
    aggravate: 3,
    spread: 3,
};

function hitReaction(event) {
    let value = event && event.reaction;
    if (typeof value == 'string') return HIT_REACTIONS[value.toLowerCase()] || 0;
    return Number.isInteger(value) && value >= 1 && value <= 3 ? value : 0;
}

// Nor has the damage of a reaction itself. It is the hit of the member that
// triggered the reaction.
const REACTION_HITS = {
    BurningDamage: 'reaction.burning',
    ExplodeDamage: 'reaction.overloaded',
    ShockDamage: 'reaction.electrocharged',
    SuperconductorDamage: 'reaction.superconduct',
    FrozenBrokenDamage: 'reaction.shatter',
    OverGrowDamage: 'reaction.rupture',
    OverGrow_Alter_Damage: 'reaction.rupture',
    OverGrow_Electric_Damage: 'reaction.hyperbloom',
    OverGrow_Fire_Damage: 'reaction.burgeon',
    Swirl_FireDamage: 'reaction.swirl_pyro',
    Swirl_ElectricDamage: 'reaction.swirl_electro',
    Swirl_WaterDamage: 'reaction.swirl_hydro',
    Swirl_IceDamage: 'reaction.swirl_cryo',
};

/**
 * A fight recorded from the game, as rotation items for a team.
 *
 * A version 2 file says of each hit only what the game said: who dealt it,
 * for how much, and what the hit named as its source. What that is, is worked
 * out here with the hit table (Importer/Capture/Resolver), which gives the
 * hits in the terms of version 1. A hit read wrongly is so put right here,
 * for every file there is, with nothing recorded again.
 *
 * A version 1 file describes its hits in the game's terms itself:
 *
 *     {"format": "gi-rotation", "version": 1,
 *      "team": [{"avatar": 10000126, "depot": 12601}, ...],
 *      "events": [
 *        {"t": 5.1, "type": "hit", "avatar": 10000126, "talents": ["s2.p1"],
 *         "damage": 79288.1, "crit": true, "element": "Geo", "tag": "Elemental_Art"},
 *        ...]}
 *
 * `avatar` is the character's ID in the game. `talents` are the talent
 * parameters the hit's damage is scaled by: the talent's block (s1 to s3 for
 * the normal attack, the skill and the burst, a1 / a4 / sp for passives, c1 to
 * c6 for constellations), then the parameter's position in it, as in the
 * generated talent tables. They are the talents of `talents_of` when a hit has
 * it: a talent of one character can make another attack. A hit of the whole
 * team and the damage of a reaction itself (Overloaded, Swirl) have no talents
 * and are told by their `tag`, or by one of their further `tags` where hits
 * share a tag. `depot` is only needed to tell the Travelers apart. Everything
 * else in an event is for people to read and is not used here.
 */
export class ImporterCapture {
    /**
     * @param {string} text the file
     * @param {Team} team the team that gets the rotation: a hit of a
     *     character that is not a member is not imported
     * @param {Object} [opts] {combine: true} makes one item of every hit of
     *     one kind, with their number; otherwise every hit is an item of its
     *     own, in the order they landed. {table} is the hit table
     *     (Importer/Capture/HitTable): a version 2 file is not read without it
     *     (CODES.ERROR_NO_TABLE)
     * @returns {Object} {code}, and with CODES.OK: {items: rotation items,
     *     counts: {hits, imported, noMember, unmatched}, damage: {total,
     *     imported} of the recorded hits and of those among them that are
     *     imported, missing: characters that are not members [{charId, avatar,
     *     count}], unmatched: hits of members that are no hit of theirs here
     *     [{charId, label, count}]}
     */
    process(text, team, opts) {
        let json;
        if (text && typeof text === 'object') {
            json = text;
        } else {
            try {
                json = JSON.parse(text);
            } catch (e) {
                return {code: CODES.ERROR_INVALID_FILE};
            }
        }

        if (!opts || !opts.resolved) {
            if (!json || typeof json !== 'object' || json.format !== CAPTURE_FORMAT || !Array.isArray(json.events)) {
                return {code: CODES.ERROR_INVALID_FORMAT};
            }
            if (!Number.isInteger(json.version) || json.version < 1) {
                return {code: CODES.ERROR_INVALID_FORMAT};
            }
            if (json.version > CAPTURE_VERSION) {
                return {code: CODES.ERROR_NEWER_VERSION};
            }
            if (json.version >= 2) {
                if (!opts || !opts.table) return {code: CODES.ERROR_NO_TABLE};
                json = resolveRecording(json, opts.table);
            }
        }

        let depots = {};
        for (const entry of Array.isArray(json.team) ? json.team : []) {
            if (entry && entry.depot) depots[entry.avatar] = entry.depot;
        }

        let members = team.getMembers();
        let features = new FeatureLookup();
        let entries = [];
        let missing = new Map();
        let unmatched = new Map();
        let hits = 0;
        let damage = {total: 0, imported: 0};

        let combine = !!(opts && opts.combine);
        let adapters = opts && opts.adapters ? opts.adapters : null;
        let hasTelemetryEvents = !!(json.initial || json.events.some((ev) => (
            ev && (ev.type === 'switch' || ev.type === 'mod' || ev.type === 'gfv'
                || (ev.type === 'hit' && (ev.auras || typeof ev.cryoAura === 'boolean' || typeof ev.frozenAura === 'boolean')))
        )));
        let emitSteps = !!adapters && (!opts || opts.importConditions !== false) && hasTelemetryEvents;
        let runner = adapters ? new AdapterRunner(team, adapters, {emitSteps}) : null;
        if (runner) {
            runner.init(json.initial);
        }

        let enter = (event, charId, feature) => {
            if (runner) {
                if (feature === 'reaction.stellarswirl_vortex_1') {
                    runner.setTeamCondition('stellarswirl_vortex_triggers', 0);
                } else if (feature === 'reaction.stellarswirl_vortex_2') {
                    runner.setTeamCondition('stellarswirl_vortex_triggers', 3);
                }
            }
            let reaction = feature.startsWith('reaction.') ? 0 : hitReaction(event);
            let dmgVal = Number(event.damage);
            let recordedDamage = Number.isFinite(dmgVal) && dmgVal > 0 ? Math.round(dmgVal * 10) / 10 : 0;
            let recordedCrit = event.crit === true ? 1 : (event.crit === false ? 0 : 2);
            let entry = {
                charId: charId,
                feature: feature,
                reaction: reaction,
                recordedDamage: recordedDamage,
                recordedCrit: recordedCrit,
            };
            entries.push(entry);
            damage.imported += Number(event.damage) || 0;
            if (runner) {
                let hitItem = {
                    type: 'feature',
                    charId: charId,
                    feature: feature,
                    count: 1,
                    reaction: reaction,
                };
                if (recordedDamage > 0) {
                    hitItem.recordedDamage = recordedDamage;
                    hitItem.recordedCrit = recordedCrit;
                }
                runner.recordHit(event, hitItem);
            }
        };

        for (const event of json.events) {
            if (!event) continue;
            if (runner) {
                if (event.type === 'switch') {
                    runner.onSwitch(event);
                    continue;
                }
                if (event.type === 'mod') {
                    runner.onModifier(event);
                    continue;
                }
                if (event.type === 'gfv') {
                    runner.onGlobalValue(event);
                    continue;
                }
                if (event.type === 'cast') {
                    runner.onCast(event);
                    continue;
                }
            }
            if (event.type !== 'hit') continue;
            ++hits;
            damage.total += Number(event.damage) || 0;

            let char = DB.Chars.getByGameId(event.avatar, depots[event.avatar]);
            let member = char ? members.find((other) => other.char.getId() == char.getId()) : null;
            let talents = Array.isArray(event.talents) ? event.talents : [];

            // The further tags are the more exact ones.
            let tags = (Array.isArray(event.tags) ? event.tags : []).concat(event.tag || []);
            let named = (hits) => talents.length ? null : hits[tags.find((tag) => hits.hasOwnProperty(tag))];

            let teamHit = named(TEAM_HITS);
            if (teamHit) {
                // The team's result is the same whichever member it is entered
                // for: it goes to the one the game credited, or to any other.
                let owner = [member].concat(members).find((other) => other && features.has(other, teamHit));
                if (owner) {
                    enter(event, owner.char.getId(), teamHit);
                    continue;
                }
            }

            if (!member) {
                let key = char ? char.getId() : 'avatar ' + event.avatar;
                let item = missing.get(key) || {charId: char ? char.getId() : 0, avatar: event.avatar, count: 0};
                ++item.count;
                missing.set(key, item);
                continue;
            }

            // A talent of one character can make another attack: the hit is
            // the attacker's, the talent that scales it is `talents_of`'s.
            let owner = event.talents_of ? DB.Chars.getByGameId(event.talents_of, depots[event.talents_of]) : null;
            let reaction = named(REACTION_HITS);
            let feature = reaction && features.has(member, reaction) ? reaction : null;
            for (const talent of talents) {
                feature = features.ofTalent(member, talent, owner);
                if (feature) break;
            }
            if (runner) {
                feature = runner.resolveHit(
                    Object.assign({charId: member.char.getId()}, event),
                    feature,
                    features,
                    member,
                );
            }

            if (!feature) {
                let label = talents.join(', ') || event.tag || '?';
                let key = member.char.getId() + ' ' + label;
                let item = unmatched.get(key) || {charId: member.char.getId(), label: label, count: 0};
                ++item.count;
                unmatched.set(key, item);
                continue;
            }

            enter(event, member.char.getId(), feature);
        }

        let noMember = 0;
        for (const item of missing.values()) noMember += item.count;

        let items;
        let snapshots = [];
        if (emitSteps && runner) {
            items = combine ? combineHitItems(runner.getItems()) : runner.getItems();
            snapshots = runner.getSnapshots();
        } else {
            items = toItems(entries, combine);
        }
        let result = {
            code: CODES.OK,
            items: items,
            snapshots: snapshots,
            counts: {
                hits: hits,
                imported: entries.length,
                noMember: noMember,
                unmatched: hits - entries.length - noMember,
            },
            damage: damage,
            missing: [...missing.values()],
            unmatched: [...unmatched.values()],
        };
        if (hasTelemetryEvents) {
            result.telemetry = {
                hasEvents: true,
                conditions: runner ? runner.conditionCount : 0,
                switches: runner ? runner.switchCount : 0,
                snapshots: snapshots.length,
            };
        }
        return result;
    }
}

/**
 * The hits of members by what the game calls them.
 */
class FeatureLookup {
    constructor() {
        this.known = new Map();
        this.scaled = new Map();
    }

    /**
     * @param {CalcSet} member
     * @param {string} name a rotation feature
     * @returns {boolean} whether it is a hit of the member
     */
    has(member, name) {
        let key = member.char.getId() + ' ' + name;
        if (!this.known.has(key)) {
            this.known.set(key, !!DB.Features.Rotation.getByName(name)
                && member.getAllFeaturesByName(name, {ignoreRotation: true}).length > 0);
        }
        return this.known.get(key);
    }

    /**
     * @param {CalcSet} member the member that dealt the hit
     * @param {string} talent a talent parameter, as 's2.p1' or 'c4.p1'
     * @param {DbObjectChar} [owner] the character whose talent it is, when it
     *     is not the member's own
     * @returns {string|null} the member's hit that is scaled by it
     */
    ofTalent(member, talent, owner) {
        let [block, param] = String(talent).split('.');
        let char = owner || member.char.get();
        let tables = char ? talentTables(char) : null;
        let values = tables && tables[block] ? tables[block][param] : undefined;

        // A talent's value by level: one of the tables of the talent.
        if (Array.isArray(values)) {
            let category = blockCategory(char, tables, block);
            let table = category ? findTable(char.talents.getCategory(category), values) : null;
            if (!table) return null;

            // A hit is named after its talent table, in the table's category
            // unless the character's file puts it elsewhere.
            let suffix = '.' + table.getName();
            let names = [category + suffix].concat(DB.Features.Rotation.listNames().filter((name) => name.endsWith(suffix)));
            let name = names.find((other) => this.has(member, other));
            if (name && !this.scaledBy(member).some((item) => item.name == name)) {
                // The hit of that name is all of several parts with one value
                // (Ayaka's "4-Hit DMG" lands three times), and every part is
                // recorded as a hit: it is the part, a hit of its own that
                // reads the same values.
                let part = this.scaledBy(member).find((item) => item.tables.length == 1
                    && sameValues(item.tables[0].values, table.getValues()));
                if (part) return part.name;
            }
            if (name) return name;

            // Or it has a name of its own (two hits of one table): then it is
            // the first hit the table scales.
            let hit = this.scaledBy(member).find((item) => item.tables.some((other) => other.table === table));
            return hit ? hit.name : null;
        }

        // A value of a passive or a constellation: a number a hit states as
        // its multiplier, in percent.
        if (typeof values == 'number') {
            let source = blockSource(block);
            let stated = (other) => other.values.length == 1
                && (sameNumber(other.values[0], percent(values)) || sameNumber(other.values[0], values));
            let hits = this.scaledBy(member).filter((item) => item.tables.some(stated));
            // Unrelated values can be equal: the hit is the one whose
            // multiplier comes from that talent, or else the only one.
            let hit = hits.find((item) => item.tables.some((other) => stated(other) && source && other.source == source));
            if (!hit && hits.length == 1) hit = hits[0];
            return hit ? hit.name : null;
        }

        return null;
    }

    /**
     * @param {CalcSet} member
     * @returns {Array.<Object>} [{name, tables: [{table, values, source}]}]:
     *     the member's hits, also the ones teammates deliver to it, each with
     *     the tables its own multipliers read
     */
    scaledBy(member) {
        let id = member.char.getId();
        if (this.scaled.has(id)) return this.scaled.get(id);

        let result = [];
        for (const feature of member.getFeaturesList({ignoreRotation: true})) {
            let name = feature.getName();
            if (!Array.isArray(feature.multipliers) || !DB.Features.Rotation.getByName(name)) continue;

            let tables = [];
            for (let multiplier of feature.multipliers) {
                // A delivered hit wraps its multipliers (Team/DeliveredFeature).
                multiplier = multiplier.multiplier || multiplier;
                for (const table of [].concat(multiplier.values || [])) {
                    if (table && Array.isArray(table.values)) {
                        tables.push({table: table, values: table.values, source: multiplier.source || ''});
                    }
                }
            }
            if (tables.length) result.push({name: name, tables: tables});
        }

        this.scaled.set(id, result);
        return result;
    }
}

/**
 * @param {string} block a passive or constellation block of the generated
 *     talent tables, as 'c4'
 * @returns {string} the `source` a multiplier from that talent has in a
 *     character's file, '' when there is no rule for it
 */
function blockSource(block) {
    let match = /^([ac])([1-9])$/.exec(block);
    if (match) return (match[1] == 'c' ? 'constellation' : 'ascension') + match[2];
    return block == 'sp' ? 'special' : '';
}

function sameNumber(a, b) {
    return Math.abs(a - b) < 1e-6;
}

/**
 * A talent block of the game data is a category of a character's talents
 * here: the one with the block's ID in the game. By its ID, not its number:
 * a character with a sprint of its own has it before its burst (Ayaka's and
 * Mona's burst is s4).
 *
 * @param {DbObjectChar} char
 * @param {Object} tables the character's generated talent tables
 * @param {string} block as 's2'
 * @returns {string|null} 'attack', 'skill' or 'burst'
 */
function blockCategory(char, tables, block) {
    let id = tables[block + '_id'];
    if (!id) return null;
    return ['attack', 'skill', 'burst'].find((name) => {
        let category = char.talents.getCategory(name);
        return category && category.gameId === id;
    }) || null;
}

/**
 * @param {DbObjectChar} char
 * @returns {Object|null} the character's generated talent tables
 */
function talentTables(char) {
    let attack = char.talents.getCategory('attack');
    if (!attack || !attack.gameId) return null;
    // By the talent's ID in the game: a character is not always filed under
    // the name its tables have.
    return Object.values(charTalentTables).find((tables) => tables.s1_id === attack.gameId) || null;
}

/**
 * @param {Object} category a category of a character's talents
 * @param {Array.<number>} values a parameter of the generated talent tables
 * @returns {StatTable|null} the talent's table of these values
 */
function findTable(category, values) {
    let tables = [];
    for (const item of category && Array.isArray(category.items) ? category.items : []) {
        tables = tables.concat(item.table || []);
    }

    let table = tables.find((other) => other.getValues() === values);
    if (table || values.length < 2) return table || null;

    // The game gives every hit of an attack a parameter of its own, also when
    // they are equal ("3-Hit DMG" twice); one table stands for them here. A
    // file that types its values instead of taking the generated ones rounds
    // them. Single values are left out: unrelated ones can be equal.
    return tables.find((other) => sameValues(other.getValues(), values)) || null;
}

function sameValues(a, b) {
    return a.length == b.length && a.every((value, index) => Math.abs(value - b[index]) < 0.006);
}

function toItems(entries, combine) {
    let items = [];
    for (const entry of entries) {
        let reaction = entry.reaction || 0;
        let item = combine
            ? items.find((other) => other.charId == entry.charId && other.feature == entry.feature && other.reaction == reaction)
            : null;
        if (item) {
            ++item.count;
            if (entry.recordedDamage > 0) {
                if (item.recordedDamage > 0) {
                    item.recordedDamage = Math.round((item.recordedDamage + entry.recordedDamage) * 10) / 10;
                    if (item.recordedCrit !== entry.recordedCrit) {
                        item.recordedCrit = 2;
                    }
                } else {
                    item.recordedDamage = entry.recordedDamage;
                    item.recordedCrit = entry.recordedCrit;
                }
            }
        } else {
            let next = {type: 'feature', charId: entry.charId, feature: entry.feature, count: 1, reaction: reaction};
            if (entry.recordedDamage > 0) {
                next.recordedDamage = entry.recordedDamage;
                next.recordedCrit = entry.recordedCrit;
            }
            items.push(next);
        }
    }
    return items;
}

function hitCombineKey(item) {
    let ov = [];
    for (const step of item.overrides || []) {
        if (step.type === 'action') {
            ov.push(`a:${step.action}:${step.charId || 0}`);
        } else if (step.type === 'condition') {
            ov.push(`c:${step.subtype}:${step.charId || 0}:${step.object || ''}:${step.itemId || 0}:${step.conditionId || 0}:${step.receiverId || 0}:${step.value}`);
        }
    }
    let eff = [];
    for (const ref of item.effectSnapshots || []) {
        eff.push(`e:${ref.charId || 0}:${ref.object || ''}:${ref.itemId || 0}:${ref.effectKey || ''}:${ref.snapshotId || 0}`);
    }
    return `${item.charId}|${item.feature}|${item.reaction || 0}|${item.castSnapshotId || 0}|${ov.join(';')}|${eff.join(';')}`;
}

function combineHitItems(rawItems) {
    let items = [];
    let byKey = new Map();

    for (const entry of rawItems) {
        if (!entry || entry.type !== 'feature') {
            items.push(entry);
            continue;
        }
        let key = hitCombineKey(entry);
        let existing = byKey.get(key);
        if (existing) {
            existing.count = (existing.count || 1) + (entry.count || 1);
            if (entry.recordedDamage > 0) {
                if (existing.recordedDamage > 0) {
                    existing.recordedDamage = Math.round((existing.recordedDamage + entry.recordedDamage) * 10) / 10;
                    if (existing.recordedCrit !== entry.recordedCrit) {
                        existing.recordedCrit = 2;
                    }
                } else {
                    existing.recordedDamage = entry.recordedDamage;
                    existing.recordedCrit = entry.recordedCrit;
                }
            }
        } else {
            let copy = Object.assign({}, entry);
            byKey.set(key, copy);
            items.push(copy);
        }
    }
    return items;
}
