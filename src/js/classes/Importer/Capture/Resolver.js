/**
 * Works out what the hits of a version 2 recording are.
 *
 * Such a recording says of a hit only what the game said: the entity that
 * dealt it, the damage, and what the hit named as its source, which is one of
 *
 *     {ability, local}           an ability the entity announced: the hash of
 *                                its name and a position inside it
 *     {gadget, instance, local}  an ability of a summon or projectile, by the
 *                                gadget's ID and the ability's number on it
 *     {scene, instance, local}   an ability of one of the scene's own entities
 *                                ('elements' deals reactions, 'level' what the
 *                                ground does), by its number
 *     {anim}                     a normal, charged or plunging attack: the
 *                                hash of its animation event's name
 *
 * The hit table (bin/import/hit_table.py, HitTable.json here) turns
 * those into the talent parameters that scale the hit, and says which
 * character an entity is. It is made from game data and can be wrong or behind
 * for a character: a recording does not depend on it, so correcting the table
 * corrects every recording made before.
 */

import { TargetAuras } from './Auras';

// Gadget types whose abilities turned out not to be numbered from 1 are tried
// up to here.
const MAX_GADGET_SHIFT = 2;

// Local ID layout tags (low 3 bits, matching bin/import/hit_table.py) whose
// first 6-bit field encodes the sorted modifier index on the source ability.
const MODIFIER_ACTION = 3;
const MODIFIER_MIXIN = 4;

// Default AttackAttenuation group (2.5s / 3-hit ICD) when HitTable.attenuations
// omits an explicit 'default' entry.
const DEFAULT_ATTENUATION = [2.5, '100100100100100100100100'];

/**
 * The game's 32-bit hash of an ability, GlobalValue, or animation event name.
 *
 * @param {string} name
 * @returns {number}
 */
export function abilityHash(name) {
    let value = 0;
    for (let i = 0; i < name.length; ++i) {
        value = (name.charCodeAt(i) + 131 * value) >>> 0;
    }
    return value;
}

// Dynamic ability granted to opening characters of the current Imaginarium
// Theater season (Fantastical Blessings: +20% HP, ATK, DEF inside and outside
// the Theater). Its onAdded unconditionally attaches the single modifier below.
export const ROLE_COMBAT_OUTSIDER_BUFF = abilityHash('ActivityAbility_RoleCombat_OutsiderBuff_01');
export const ROLE_COMBAT_OUTSIDER_BUFF_MOD = 'UNIQUE_ActivityAbility_RoleCombat_OutsiderBuff';

/**
 * Resolve a modifier local index to its sorted modifier name when the table
 * carries modifier lists (bin/import/hit_table.py).
 *
 * @param {Object} table
 * @param {number} ability
 * @param {number} mod
 * @returns {string|null}
 */
function modifierName(table, ability, mod) {
    let list = table && table.modifiers ? table.modifiers[ability] : null;
    return Array.isArray(list) && Number.isInteger(mod) && mod >= 0 && mod < list.length
        ? list[mod]
        : null;
}

/**
 * @param {Object} json a version 2 or 3 recording: {avatars: [{entity, skills,
 *     abilities}], initial?, enemies?, events: [...]}
 * @param {Object} table the hit table
 * @returns {Object} {team: [{avatar, depot}], events, initial?, enemies?}: the
 *     events in the terms of version 1 (see Importer/Capture), plus resolved
 *     v3 state events (`switch`, `mod`, `gfv`), each hit with `unresolved: true`
 *     when the table does not know it
 */
export function resolveRecording(json, table) {
    let avatars = new Map();
    let theaterAvatars = new Set();
    for (const facts of Array.isArray(json.avatars) ? json.avatars : []) {
        let known = facts ? identify(table, facts) : null;
        if (known) {
            avatars.set(facts.entity, known);
            if (Array.isArray(facts.abilities) && facts.abilities.includes(ROLE_COMBAT_OUTSIDER_BUFF)) {
                theaterAvatars.add(known[0]);
            }
        }
    }
    let avatarOf = (entity) => (avatars.get(entity) || [0])[0];
    let resolveTarget = (target) => {
        if (typeof target === 'string') return target;
        if (typeof target === 'number') {
            let av = avatarOf(target);
            if (av) return av;
            let kind = (target >>> 27) & 0xf;
            if (kind === 2) return 'monster';
        }
        return 0;
    };

    let events = Array.isArray(json.events) ? json.events.filter((event) => event && typeof event == 'object') : [];
    let shifts = gadgetShifts(table, events);

    let team = [];
    let join = (entity) => {
        let known = avatars.get(entity);
        if (known && !team.some((member) => member.avatar == known[0])) {
            team.push({avatar: known[0], depot: known[1]});
        }
    };

    let resolveMod = (event) => {
        if (typeof event.target === 'number') join(event.target);
        let item = {
            type: 'mod',
            t: event.t,
            act: event.act,
            target: resolveTarget(event.target),
            ability: event.ability,
            mod: event.mod,
        };
        if (Number.isSafeInteger(event.targetId)) item.targetId = event.targetId;
        if (Number.isInteger(event.instance)) item.instance = event.instance;
        if (event.caster === 'elements' && Number.isInteger(event.sceneInstance)) {
            item.sceneInstance = event.sceneInstance;
            // The explicit parent hash survives changes in the scene table order.
            if (!item.ability) item.ability = table.scene?.elements?.[event.sceneInstance - 1] || 0;
        }
        let modName = modifierName(table, item.ability, event.mod);
        if (modName) item.modName = modName;
        if (event.caster !== undefined) item.caster = resolveTarget(event.caster);
        return item;
    };

    let resolveGfv = (event) => {
        if (typeof event.target === 'number') join(event.target);
        let item = {
            type: 'gfv',
            t: event.t,
            act: event.act,
            target: resolveTarget(event.target),
            ability: event.ability,
            key: event.key,
        };
        if (event.val !== undefined) item.val = event.val;
        return item;
    };

    const initialMods = Array.isArray(json.initial?.mods)
        ? json.initial.mods.filter(ev => ev && typeof ev === 'object')
            .map(ev => resolveMod(Object.assign({act: 'add', t: 0}, ev)))
        : undefined;
    const auras = json.auraEvents === true ? new TargetAuras(abilityHash, initialMods) : null;
    let resolved = events.map((event) => {
        if (event.type == 'cast') {
            join(event.entity);
            let caster = avatars.get(event.entity) || table.skills[event.skill] || [0];
            return {type: 'cast', t: event.t, avatar: caster[0], skill: event.skill};
        }
        if (event.type == 'switch') {
            join(event.entity);
            return {type: 'switch', t: event.t, avatar: avatarOf(event.entity)};
        }
        if (event.type == 'mod') {
            const mod = resolveMod(event);
            auras?.update(mod);
            return mod;
        }
        if (event.type == 'gfv') {
            return resolveGfv(event);
        }
        if (event.type != 'hit') return event;

        join(event.attacker);
        let avatar = avatarOf(event.attacker);
        let {attack, ability} = hitSource(table, event, avatar, shifts);
        let talents = attack && Array.isArray(attack.talents) ? attack.talents : [];
        let owners = attack && Array.isArray(attack.avatars) ? attack.avatars : [];
        if (attack && !talents.length) talents = tagTalents(table, avatar, attack);

        let hit = {
            type: 'hit',
            t: event.t,
            avatar: avatar,
            talents: talents,
            damage: event.damage,
            crit: event.crit,
            element: event.element,
        };
        if (auras && Number.isSafeInteger(event.targetId) && event.targetId > 0) {
            hit.targetId = event.targetId;
            hit.auras = auras.at(event.targetId);
        } else {
            // Early v3 exports only knew these two flags. Missing means unknown.
            if (typeof event.cryoAura === 'boolean') hit.cryoAura = event.cryoAura;
            if (typeof event.frozenAura === 'boolean') hit.frozenAura = event.frozenAura;
        }
        if (event.reaction) hit.reaction = event.reaction;
        if (event.server_damage !== undefined) hit.server_damage = event.server_damage;
        if (ability !== undefined) {
            hit.ability = ability;
            if (Number.isInteger(event.local)) {
                let kind = event.local & 7;
                if (kind === MODIFIER_ACTION || kind === MODIFIER_MIXIN) {
                    let modName = modifierName(table, ability, (event.local >>> 3) & 0x3f);
                    if (modName) hit.modName = modName;
                }
            }
        }
        if (attack && attack.tag) hit.tag = attack.tag;
        if (attack && Array.isArray(attack.tags)) hit.tags = attack.tags;
        if (attack && attack.app !== undefined) {
            if (attack.app === 1) {
                hit.app = {tag: '', cycle: 0, seq: '1'};
            } else if (typeof attack.app === 'string') {
                let def = (table.attenuations && table.attenuations.default) || DEFAULT_ATTENUATION;
                hit.app = {tag: attack.app, cycle: def[0], seq: def[1]};
            } else if (Array.isArray(attack.app)) {
                let [attTag, attGroup] = attack.app;
                let grp = (table.attenuations && table.attenuations[attGroup])
                    || (table.attenuations && table.attenuations.default)
                    || DEFAULT_ATTENUATION;
                hit.app = {tag: attTag || '', cycle: grp[0], seq: grp[1]};
            }
        }
        // A talent of one character can make another attack: the hit is the
        // attacker's, the talent that scales it is not.
        if (talents.length && owners.length && !owners.includes(avatar)) hit.talents_of = owners[0];
        if (Array.isArray(event.contributors)) hit.contributors = event.contributors.map(avatarOf);
        if (!attack) hit.unresolved = true;
        return hit;
    });

    let result = {team: team, events: resolved};
    if (json.initial && typeof json.initial === 'object') {
        let initial = {};
        if (json.initial.active !== undefined) {
            join(json.initial.active);
            initial.active = avatarOf(json.initial.active);
        }
        if (initialMods) {
            initial.mods = initialMods;
            for (const mod of initial.mods) {
                if ((mod.ability === ROLE_COMBAT_OUTSIDER_BUFF || mod.modName === ROLE_COMBAT_OUTSIDER_BUFF_MOD)
                    && mod.act !== 'del'
                    && typeof mod.target === 'number' && mod.target) {
                    theaterAvatars.add(mod.target);
                }
            }
        }
        if (Array.isArray(json.initial.gfvs)) {
            initial.gfvs = json.initial.gfvs
                .filter((ev) => ev && typeof ev === 'object')
                .map((ev) => resolveGfv(Object.assign({act: 'set', t: 0}, ev)));
        }
        result.initial = initial;
    }
    if (theaterAvatars.size) {
        result.theaterAvatars = Array.from(theaterAvatars);
    }
    if (Array.isArray(json.enemies)) {
        result.enemies = json.enemies;
    }
    return result;
}

/**
 * Which character an avatar entity is.
 *
 * A skill belongs to one character and settles it. Without one, the abilities
 * the entity announced tell: most of a character's are its alone, and since
 * another character's talent can add one of its own to the entity, it is the
 * character most of them belong to.
 *
 * @param {Object} table
 * @param {Object} facts {skills: [skill ID], abilities: [hash of a name]}
 * @returns {Array.<number>|null} [avatar ID, skill depot ID]
 */
function identify(table, facts) {
    for (const skill of Array.isArray(facts.skills) ? facts.skills : []) {
        if (table.skills[skill]) return table.skills[skill];
    }

    let counts = new Map();
    for (const ability of Array.isArray(facts.abilities) ? facts.abilities : []) {
        let owner = (table.owners || {})[ability];
        if (!owner) continue;
        let key = owner.join(' ');
        let item = counts.get(key) || {owner: owner, count: 0};
        ++item.count;
        counts.set(key, item);
    }

    let best = null;
    for (const item of counts.values()) {
        // The lower ID on a tie, so that the answer is always the same.
        if (!best || item.count > best.count
            || (item.count == best.count && (item.owner[0] - best.owner[0] || item.owner[1] - best.owner[1]) < 0)) {
            best = item;
        }
    }
    return best ? best.owner : null;
}

/**
 * Nothing in a gadget's config says what its abilities are numbered from, so
 * for each gadget type it is the smallest shift for which every hit of the
 * type points at an attack.
 *
 * @param {Object} table
 * @param {Array} events
 * @returns {Map.<number, number>} gadget ID -> how far its abilities' numbers
 *     run ahead of its config's list
 */
function gadgetShifts(table, events) {
    let observed = new Map();
    for (const event of events) {
        if (event.type != 'hit' || event.gadget === undefined) continue;
        if (!observed.has(event.gadget)) observed.set(event.gadget, []);
        observed.get(event.gadget).push(event);
    }

    let shifts = new Map();
    for (const [gadget, hits] of observed) {
        let shift = 0;
        for (let candidate = 0; candidate <= MAX_GADGET_SHIFT; ++candidate) {
            if (hits.every((hit) => gadgetAttack(table, gadget, candidate, hit.instance, hit.local))) {
                shift = candidate;
                break;
            }
        }
        shifts.set(gadget, shift);
    }
    return shifts;
}

/**
 * An attack often states only 100%, or nothing: one of the abilities of the
 * character that deals it then gives its tag the multiplier (the normal
 * attacks of the older characters, a character's blades).
 *
 * @param {Object} table
 * @param {number} avatar ID of the character that dealt the hit
 * @param {Object} attack an attack no talent parameter of its own scales
 * @returns {Array.<string>} the talent parameters the character's abilities
 *     scale its tag by, of the more exact tag first
 */
function tagTalents(table, avatar, attack) {
    let given = (table.avatars[avatar] || {}).tags || {};
    let tags = (Array.isArray(attack.tags) ? attack.tags : []).concat(attack.tag || []);
    let tag = tags.find((other) => Array.isArray(given[other]));
    return tag === undefined ? [] : given[tag];
}

function abilityAttack(table, ability, local) {
    let attacks = ability === undefined ? null : table.abilities[ability];
    return (attacks && attacks[local]) || null;
}

function gadgetAttack(table, gadget, shift, instance, local) {
    let listed = table.gadgets[gadget] || [];
    return abilityAttack(table, listed[instance - 1 - shift], local);
}

/**
 * @param {Object} table
 * @param {Object} event a hit
 * @param {number} avatar ID of the character that dealt it, 0 when unknown
 * @param {Map.<number, number>} shifts gadgetShifts()
 * @returns {Object} {attack: Object|null, ability: number|undefined}
 */
function hitSource(table, event, avatar, shifts) {
    if (event.ability !== undefined) {
        return {
            ability: event.ability,
            attack: abilityAttack(table, event.ability, event.local),
        };
    }
    if (event.gadget !== undefined) {
        let listed = table.gadgets[event.gadget] || [];
        let ability = listed[event.instance - 1 - (shifts.get(event.gadget) || 0)];
        return {
            ability: ability,
            attack: abilityAttack(table, ability, event.local),
        };
    }
    if (event.scene !== undefined) {
        let listed = (table.scene || {})[event.scene] || [];
        let ability = listed[event.instance - 1];
        return {
            ability: ability,
            attack: abilityAttack(table, ability, event.local),
        };
    }
    if (event.anim !== undefined) {
        let known = table.avatars[avatar];
        return {
            ability: undefined,
            attack: (known && known.anim && known.anim[event.anim]) || null,
        };
    }
    return {ability: undefined, attack: null};
}
