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

// Gadget types whose abilities turned out not to be numbered from 1 are tried
// up to here.
const MAX_GADGET_SHIFT = 2;

/**
 * @param {Object} json a version 2 recording: {avatars: [{entity, skills,
 *     abilities}], events: [...]}
 * @param {Object} table the hit table
 * @returns {Object} {team: [{avatar, depot}], events}: the events in the terms
 *     of version 1 (see Importer/Capture), each hit with `unresolved: true`
 *     when the table does not know it
 */
export function resolveRecording(json, table) {
    let avatars = new Map();
    for (const facts of Array.isArray(json.avatars) ? json.avatars : []) {
        let known = facts ? identify(table, facts) : null;
        if (known) avatars.set(facts.entity, known);
    }
    let avatarOf = (entity) => (avatars.get(entity) || [0])[0];

    let events = Array.isArray(json.events) ? json.events.filter((event) => event && typeof event == 'object') : [];
    let shifts = gadgetShifts(table, events);

    let team = [];
    let join = (entity) => {
        let known = avatars.get(entity);
        if (known && !team.some((member) => member.avatar == known[0])) {
            team.push({avatar: known[0], depot: known[1]});
        }
    };

    let resolved = events.map((event) => {
        if (event.type == 'cast') {
            join(event.entity);
            let caster = avatars.get(event.entity) || table.skills[event.skill] || [0];
            return {type: 'cast', t: event.t, avatar: caster[0], skill: event.skill};
        }
        if (event.type != 'hit') return event;

        join(event.attacker);
        let avatar = avatarOf(event.attacker);
        let attack = attackOf(table, event, avatar, shifts);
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
        if (event.reaction) hit.reaction = event.reaction;
        if (attack && attack.tag) hit.tag = attack.tag;
        if (attack && Array.isArray(attack.tags)) hit.tags = attack.tags;
        // A talent of one character can make another attack: the hit is the
        // attacker's, the talent that scales it is not.
        if (talents.length && owners.length && !owners.includes(avatar)) hit.talents_of = owners[0];
        if (Array.isArray(event.contributors)) hit.contributors = event.contributors.map(avatarOf);
        if (!attack) hit.unresolved = true;
        return hit;
    });

    return {team: team, events: resolved};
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
 * @returns {Object|null} the hit table's attack: {tag, tags, talents, avatars}
 */
function attackOf(table, event, avatar, shifts) {
    if (event.ability !== undefined) {
        return abilityAttack(table, event.ability, event.local);
    }
    if (event.gadget !== undefined) {
        return gadgetAttack(table, event.gadget, shifts.get(event.gadget) || 0, event.instance, event.local);
    }
    if (event.scene !== undefined) {
        let listed = (table.scene || {})[event.scene] || [];
        return abilityAttack(table, listed[event.instance - 1], event.local);
    }
    if (event.anim !== undefined) {
        let known = table.avatars[avatar];
        return (known && known.anim && known.anim[event.anim]) || null;
    }
    return null;
}
