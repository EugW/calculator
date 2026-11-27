"""Writes the hit table: which talent parameter scales each attack of the game.

    python bin/import/hit_table.py OUT.json[.gz] --data-root ...

The calculator's copy is src/js/classes/Importer/Capture/HitTable.json; a
recorder of the game's traffic has its own, for the names it shows.

A recorder of the game's traffic sees a hit only as numbers: the hash of an
ability name with a position inside that ability, the ID of a summon or
projectile, or the hash of an animation event. This table turns those into the
talent parameters that scale the hit (`s2.p1`, as in the generated
CharTalentTables.js), which the calculator's rotation import
(src/js/classes/Importer/Capture.js) makes rotation items of.

    avatars    {avatar ID: {name, labels: {talent parameter: its description,
               constellation or passive block: its name}, anim: {hash of an
               animation event: attack}, tags: {attack tag: [talent
               parameter]}}}. `tags` are the multipliers the character's own
               abilities give to its attacks of a tag: an attack that states
               none of its own (100%, or nothing) is scaled by them when this
               character deals it.
    skills     {skill ID: [avatar ID, skill depot ID]}: who casts what
    abilities  {hash of an ability name: {local ID: attack}}
    gadgets    {gadget ID: [hash of each of its abilities, in the order they
               are instanced]}
    owners     {hash of an ability only one character has: [avatar ID, skill
               depot ID]}: tells whose entity announced the ability
    scene      {elements: [hash of each ability of the entity that deals the
               reactions of elements], level: [those of the level entity,
               which deals what the ground does: burning grass, electrified
               water]}, in the order they are instanced. Neither entity
               announces its abilities.
    attack     {tag: the game's attack tag, tags: [its further tags],
               talents: [talent parameter], avatars: [avatar ID whose talents
               those are]}: a hit is not always dealt by the character whose
               talent scales it. The further tags tell apart hits that share
               a tag: the first burst of a vortex from its second.

A local ID packs a position inside an ability (see local_id()). The rules for
it are not published anywhere: they were worked out against recorded hits, and
tests/test_hit_table.py pins what was confirmed.
"""

import gzip
import hashlib
import json
import sys

from char_common import (
    PARAM_REFERENCE_RE,
    parse_constellations,
    parse_depots,
    parse_lang,
    parse_proud_groups,
    parse_scales,
    parse_skills,
    parse_talent_configs,
    passive_block_keys,
    talent_config_links,
)
from equip_common import load_excel
from source_config import bin_output_path, get_data_source

FORMAT = 'gi-hit-table'
VERSION = 1

# Which layout a local ID has (its low three bits).
ABILITY_ACTION = 1
ABILITY_MIXIN = 2
MODIFIER_ACTION = 3
MODIFIER_MIXIN = 4

# The lists of actions an ability and a modifier can have, in the order the
# game numbers them.
ABILITY_EVENTS = (
    'onAdded', 'onRemoved', 'onAbilityStart', 'onKill', 'onFieldEnter',
    'onFieldExit', 'onAttach', 'onDetach', 'onAvatarIn', 'onAvatarOut',
    'onTriggerAvatarRay', 'onVehicleIn', 'onVehicleOut',
)
MODIFIER_EVENTS = (
    'onAdded', 'onRemoved', 'onBeingHit', 'onAttackLanded', 'onHittingOther',
    'onThinkInterval', 'onKill', 'onCrash', 'onAvatarIn', 'onAvatarOut',
    'onReconnect', 'onChangeAuthority', 'onVehicleIn', 'onVehicleOut',
    'onZoneEnter', 'onZoneExit', 'onHeal', 'onBeingHealed',
)

AVATAR_ICON_PREFIX = 'UI_AvatarIcon_'


def ability_hash(name):
    """The game's 32 bit hash of an ability or animation event name."""
    value = 0
    for char in name:
        value = (ord(char) + 131 * value) & 0xFFFFFFFF
    return value


def local_id(kind, *fields):
    """Pack a position inside an ability.

    The fields after the kind are six bits each, lowest first, and the last
    one (the action) takes the bits that remain:

        ABILITY_ACTION   event list, action
        ABILITY_MIXIN    mixin, event list, action
        MODIFIER_ACTION  modifier, event list, action
        MODIFIER_MIXIN   modifier, mixin, event list, action
    """
    value = 0
    for (position, field) in enumerate(fields):
        value |= field << (6 * position)
    return kind | value << 3


def number_actions(actions, numbered=None):
    """{number: action} of a list of actions, as the game numbers them: depth
    first from 1, counting on through the lists nested in an action."""
    if numbered is None:
        numbered = {}
    for action in actions or []:
        if not isinstance(action, dict):
            continue
        numbered[len(numbered) + 1] = action
        if action.get('actions') is not None:
            number_actions(action['actions'], numbered)
        else:
            number_actions(action.get('successActions'), numbered)
            number_actions(action.get('failActions'), numbered)
    return numbered


def is_action_list(value):
    return (
        isinstance(value, list) and bool(value)
        and isinstance(value[0], dict) and '$type' in value[0]
    )


def action_lists(node):
    """The lists of actions directly inside a mixin, in file order. Their keys
    are obfuscated in some dumps, so they are told by what they hold. A list
    of such lists (the actionQueues of a mixin) counts as its lists, one after
    another."""
    lists = []
    for value in node.values():
        if is_action_list(value):
            lists.append(value)
        elif isinstance(value, list) and any(is_action_list(item) for item in value):
            # An empty queue keeps its place in the numbering.
            lists.extend(item for item in value if isinstance(item, list))
    return lists


def attack_info(action):
    """The attackInfo of an action that deals a hit, or None."""
    info = (action.get('attackEvent') or {}).get('attackInfo') or action.get('attackInfo')
    return info if isinstance(info, dict) else None


def further_tags(info):
    """The tags an attack has besides its attackTag. The game tells its own
    hits apart by them: a character's ModifyDamageMixin gives the attacks of
    such a tag their multiplier (tag_talents()). The key is obfuscated in the
    dumps; it is the one list of strings an attackInfo has."""
    for value in info.values():
        if isinstance(value, list) and value and all(isinstance(item, str) for item in value):
            return value
    return []


def tag_talents(avatar_config, abilities, feeds):
    """{attack tag: [talent parameter]} of a character: the multipliers its own
    abilities give to its attacks of a tag.

    An attack often states only 100%, or nothing: a ModifyDamageMixin of one
    of the character's abilities then names the attack's tag and gives the
    multiplier. The tag is the attack's own (`NormalAttack_01`, the same for
    every character) or a further one only this attack has, so the multiplier
    is the character's, not the attack's: it is looked up for whoever dealt
    the hit.
    """
    mixins = []
    for entry in avatar_config.get('abilities') or []:
        ability = abilities.get(entry.get('abilityName'))
        for mixin in (ability or {}).get('abilityMixins') or []:
            if isinstance(mixin, dict) and mixin.get('$type') == 'ModifyDamageMixin' and mixin.get('attackTags'):
                mixins.append((ability, mixin))
    # What sets the multiplier comes before what adds to it.
    mixins.sort(key=lambda item: 'damagePercentage' not in item[1])

    result = {}
    for (ability, mixin) in mixins:
        formula = {
            key: value for (key, value) in mixin.items()
            if key not in ('$type', 'attackTags', 'animEventNames')
        }
        given = attack_record(ability.get('abilityName'), ability.get('abilitySpecials') or {}, formula, None, feeds)
        for tag in mixin['attackTags']:
            talents = result.setdefault(tag, [])
            talents.extend(talent for talent in given.get('talents', []) if talent not in talents)
    return {tag: talents for (tag, talents) in result.items() if talents}


def formula_names(node):
    """Every name in a damage formula: a parameter's name, or a list in
    postfix order of parameter names, stat names and operators."""
    if isinstance(node, str):
        return [node.lstrip('%')]
    if isinstance(node, list):
        return [name for item in node for name in formula_names(item)]
    if isinstance(node, dict):
        return [name for value in node.values() for name in formula_names(value)]
    return []


def attack_record(ability_name, specials, formula, tag, feeds, feeders=None):
    """An attack of the table: its tag, the talent parameters that feed the
    ability parameters its damage formula reads, and with `feeders` the
    characters whose talents those are."""
    talents = []
    avatars = []
    for name in formula_names(formula):
        if name not in specials:
            continue
        for talent in feeds.get((ability_name, name), []):
            if talent not in talents:
                talents.append(talent)
        for avatar_id in (feeders or {}).get((ability_name, name), []):
            if avatar_id not in avatars:
                avatars.append(avatar_id)
    record = {}
    if tag:
        record['tag'] = tag
    if talents:
        record['talents'] = talents
        if avatars:
            record['avatars'] = avatars
    return record


def ability_attacks(ability, feeds, feeders=None):
    """{local ID: attack} of every action of an ability that deals a hit."""
    name = ability.get('abilityName')
    specials = ability.get('abilitySpecials') or {}
    result = {}

    def record(info):
        attack = attack_record(name, specials, info.get('attackProperty'), info.get('attackTag'), feeds, feeders)
        tags = further_tags(info)
        if tags:
            attack['tags'] = tags
        return attack

    def scan(actions, kind, *position):
        for (number, action) in number_actions(actions).items():
            info = attack_info(action)
            if info:
                result[local_id(kind, *position, number)] = record(info)

    def scan_mixins(mixins, kind, *position):
        for (index, mixin) in enumerate(mixins or []):
            if not isinstance(mixin, dict):
                continue
            # A mixin that deals a hit itself: no list, no action.
            info = attack_info(mixin)
            if info:
                result[local_id(kind, *position, index, 0, 0)] = record(info)
            for (event, actions) in enumerate(action_lists(mixin)):
                scan(actions, kind, *position, index, event)

    for (event, key) in enumerate(ABILITY_EVENTS):
        scan(ability.get(key), ABILITY_ACTION, event)
    scan_mixins(ability.get('abilityMixins'), ABILITY_MIXIN)

    # A modifier is numbered by where its name sorts among the ability's.
    modifiers = ability.get('modifiers') or {}
    for (index, modifier_name) in enumerate(sorted(modifiers)):
        modifier = modifiers[modifier_name]
        if not isinstance(modifier, dict):
            continue
        for (event, key) in enumerate(MODIFIER_EVENTS):
            scan(modifier.get(key), MODIFIER_ACTION, index, event)
        scan_mixins(modifier.get('modifierMixins'), MODIFIER_MIXIN, index)

    return result


def anim_event_attacks(avatar_config, abilities, feeds):
    """{hash of the event's name: attack} of a character's animation events:
    its normal, charged and plunging attacks.

    An event carries no multiplier itself: a ModifyDamageMixin of one of the
    character's abilities attaches it by the event's name.
    """
    events = (avatar_config.get('combat') or {}).get('animEvents') or {}
    multipliers = {}
    for entry in avatar_config.get('abilities') or []:
        ability = abilities.get(entry.get('abilityName'))
        for mixin in (ability or {}).get('abilityMixins') or []:
            if not isinstance(mixin, dict) or mixin.get('$type') != 'ModifyDamageMixin':
                continue
            formula = {key: value for (key, value) in mixin.items() if key != 'animEventNames'}
            for event_name in mixin.get('animEventNames') or []:
                multipliers.setdefault(event_name, (ability, formula))

    result = {}
    for (event_name, event) in events.items():
        if not isinstance(event, dict):
            continue
        tag = (event.get('attackInfo') or {}).get('attackTag')
        (ability, formula) = multipliers.get(event_name, ({}, None))
        result[ability_hash(event_name)] = attack_record(
            ability.get('abilityName'), ability.get('abilitySpecials') or {}, formula, tag, feeds,
        )
    return result


def talent_blocks(depot, skill_groups, prouds, constellations):
    """[(block key, proudSkillGroupId or None, openConfig, hash of its name)]
    of a skill depot, with the keys the generated talent tables have
    (char_talent_scales.py)."""
    blocks = []
    for (index, group_id) in enumerate(sorted(skill_groups), start=1):
        row = prouds.get(group_id) or {}
        blocks.append((f's{index}', group_id, row.get('openConfig') or '', row.get('nameTextMapHash')))
    for (key, group_id) in passive_block_keys(depot):
        row = prouds.get(group_id) or {}
        blocks.append((key, group_id, row.get('openConfig') or '', row.get('nameTextMapHash')))
    for (index, talent_id) in enumerate(depot.get('talents') or [], start=1):
        row = constellations.get(talent_id)
        if row:
            blocks.append((f'c{index}', None, row.get('openConfig') or '', row.get('nameTextMapHash')))
    return blocks


def block_feeds(blocks, configs):
    """{(ability, ability parameter): [talent parameter]} of a depot's blocks."""
    feeds = {}
    for (key, _, open_config, _) in blocks:
        (_, targets) = talent_config_links(configs.get(open_config) or [])
        for (index, index_targets) in sorted(targets.items()):
            for (ability, special, _) in index_targets:
                talents = feeds.setdefault((ability, special), [])
                if f'{key}.p{index}' not in talents:
                    talents.append(f'{key}.p{index}')
    return feeds


def block_labels(blocks, scales):
    """{talent parameter: description} of a depot's talents, e.g.
    {'s1.p1': '1-Hit DMG'}: what the game calls the value in the talent's
    details. A parameter several lines use keeps the first."""
    labels = {}
    for (key, group_id, _, _) in blocks:
        for description in (scales.get(group_id) or {}).get('desc') or []:
            if not description or '|' not in description:
                continue
            (title, values) = description.split('|', 1)
            for index in PARAM_REFERENCE_RE.findall(values):
                labels.setdefault(f'{key}.p{int(index)}', title)
    return labels


def block_names(blocks, lang):
    """{block key: name} of a depot's passives and constellations, e.g.
    {'c4': 'C4 Sakura Channeling'}. The game describes their values in prose,
    not line by line, so a hit one of them scales is called by the talent."""
    names = {}
    for (key, _, _, name_hash) in blocks:
        name = lang.get(str(name_hash)) if name_hash else None
        # s1, s2, s3 are the talents with lines of their own; sp is a passive.
        if not name or (key.startswith('s') and not key.startswith('sp')):
            continue
        names.setdefault(key, f'C{key[1:]} {name}' if key.startswith('c') else name)
    return names


def load_abilities():
    """{ability name: config} of every ability file. The first definition of a
    name is kept: the files of summons and projectiles repeat shared ones."""
    abilities = {}
    for path in sorted(bin_output_path('Ability', 'Temp').rglob('*.json')):
        with path.open('r', encoding='utf-8') as file:
            data = json.load(file)
        for item in data if isinstance(data, list) else []:
            ability = item.get('Default') if isinstance(item, dict) else None
            if isinstance(ability, dict) and ability.get('abilityName'):
                abilities.setdefault(ability['abilityName'], ability)
    return abilities


def load_avatar_configs():
    """{file name: config} of BinOutput/Avatar."""
    configs = {}
    for path in sorted(bin_output_path('Avatar').glob('*.json')):
        with path.open('r', encoding='utf-8') as file:
            data = json.load(file)
        if isinstance(data, dict) and data.get('abilities'):
            configs[path.name] = data
    return configs


def find_avatar_config(icon_name, avatar_configs, wanted_abilities):
    """A character's config. Its file is named after the character, except for
    a few whose file name is a hash: those are found by the abilities the
    talent configs name, preferring the one with animation events (there are
    display-only variants of a config with the same abilities)."""
    named = avatar_configs.get(f'ConfigAvatar_{icon_name}.json')
    if named:
        return named

    def score(config):
        names = {entry.get('abilityName') for entry in config.get('abilities') or []}
        events = (config.get('combat') or {}).get('animEvents') or {}
        return (len(names & wanted_abilities), len(events))

    best = max(avatar_configs.values(), key=score, default=None)
    return best if best is not None and score(best)[0] else None


def ability_owners(avatars):
    """{hash of an ability's name: [avatar ID, depot ID]} of the abilities
    that only one character's config lists.

    An entity announces its abilities when it enters the scene, so one of
    these says which character it is before it has done anything.
    """
    listed = {}
    for (avatar_id, avatar) in avatars.items():
        for entry in (avatar['config'] or {}).get('abilities') or []:
            name = entry.get('abilityName')
            if name:
                listed.setdefault(name, set()).add(avatar_id)
    return {
        ability_hash(name): [avatar_id, avatars[avatar_id]['depot']]
        for (name, avatar_ids) in listed.items() if len(avatar_ids) == 1
        for avatar_id in avatar_ids
    }


def scene_abilities():
    """{'elements': [ability name], 'level': [ability name]}: the abilities
    every scene has by default, in the order they are listed, which is the
    order they are instanced in (confirmed for both by recorded hits, 7.2)."""
    with (bin_output_path('Common') / 'ConfigGlobalCombat.json').open('r', encoding='utf-8') as file:
        defaults = json.load(file).get('defaultAbilities') or {}

    def names(key):
        return [name for name in defaults.get(key) or [] if isinstance(name, str)]

    return {'elements': names('levelElementAbilities'), 'level': names('defaultMPLevelAbilities')}


def gadget_abilities():
    """{gadget ID: [ability name]} in the order the gadget's config lists them."""
    configs = {}
    for path in sorted(bin_output_path('Gadget').glob('*.json')):
        with path.open('r', encoding='utf-8') as file:
            data = json.load(file)
        for (name, config) in (data.items() if isinstance(data, dict) else []):
            if isinstance(config, dict):
                configs[name] = [
                    entry.get('abilityName') or ''
                    for entry in config.get('abilities') or [] if isinstance(entry, dict)
                ]
    result = {}
    for row in load_excel('GadgetExcelConfigData.json'):
        names = configs.get(row.get('jsonName'))
        if row.get('id') and names:
            result[row['id']] = names
    return result


def build_table():
    lang = parse_lang()
    scales = parse_scales()
    (depot_skill_groups, _) = parse_skills()
    depots = parse_depots()
    prouds = parse_proud_groups()
    constellations = parse_constellations()
    configs = parse_talent_configs('AvatarTalents')
    abilities = load_abilities()
    avatar_configs = load_avatar_configs()

    # Every depot's feeds go into one map: an ability a talent feeds belongs
    # to that talent's character, so the names do not clash.
    feeds = {}
    # {(ability, ability parameter): [avatar ID]}: whose talents feed it.
    feeders = {}
    avatars = {}
    skills = {}
    for row in load_excel('AvatarExcelConfigData.json'):
        icon = row.get('iconName') or ''
        if not row.get('id') or not icon.startswith(AVATAR_ICON_PREFIX):
            continue

        labels = {}
        wanted = set()
        for depot_id in dict.fromkeys([row.get('skillDepotId')] + (row.get('candSkillDepotIds') or [])):
            depot = depots.get(depot_id)
            if not depot:
                continue
            blocks = talent_blocks(depot, depot_skill_groups.get(depot_id) or [], prouds, constellations)
            depot_feeds = block_feeds(blocks, configs)
            for (key, talents) in depot_feeds.items():
                known = feeds.setdefault(key, [])
                known.extend(talent for talent in talents if talent not in known)
                if row['id'] not in feeders.setdefault(key, []):
                    feeders[key].append(row['id'])
                wanted.add(key[0])
            # The Travelers' elements share parameter positions: the labels of
            # the depot the character has by default are kept.
            for (talent, label) in block_labels(blocks, scales).items():
                labels.setdefault(talent, label)
            for (key, name) in block_names(blocks, lang).items():
                labels.setdefault(key, name)
            for skill_id in (depot.get('skills') or []) + [depot.get('energySkill')] + (depot.get('subSkills') or []):
                # Shared skills (the sprint) are in every depot: the first keeps them.
                if skill_id:
                    skills.setdefault(skill_id, [row['id'], depot_id])

        avatars[row['id']] = {
            'name': lang.get(str(row.get('nameTextMapHash'))) or icon[len(AVATAR_ICON_PREFIX):],
            'labels': labels,
            'config': find_avatar_config(icon[len(AVATAR_ICON_PREFIX):], avatar_configs, wanted),
            'depot': row.get('skillDepotId') or 0,
        }

    owners = ability_owners(avatars)
    for avatar in avatars.values():
        config = avatar.pop('config')
        del avatar['depot']
        avatar['anim'] = anim_event_attacks(config, abilities, feeds) if config else {}
        avatar['tags'] = tag_talents(config, abilities, feeds) if config else {}

    ability_table = {}
    for (name, ability) in abilities.items():
        attacks = ability_attacks(ability, feeds, feeders)
        if attacks:
            ability_table[ability_hash(name)] = attacks

    gadgets = {}
    for (gadget_id, names) in gadget_abilities().items():
        hashes = [ability_hash(name) for name in names]
        # Only summons and projectiles that can deal a hit.
        if any(value in ability_table for value in hashes):
            gadgets[gadget_id] = hashes

    table = {
        'format': FORMAT,
        'version': VERSION,
        'avatars': avatars,
        'skills': skills,
        'abilities': ability_table,
        'gadgets': gadgets,
        'owners': owners,
        'scene': {
            key: [ability_hash(name) for name in names]
            for (key, names) in scene_abilities().items()
        },
    }
    table['revision'] = table_revision(table)
    return table


def table_text(table):
    """The table as it is written: the same table gives the same text."""
    return json.dumps(table, separators=(',', ':'), ensure_ascii=False, sort_keys=True)


def table_revision(table):
    """The table's own revision: a fingerprint of everything in it but the
    revision. The same game data gives the same one, and any change of the
    table another, so two copies can be told apart by it. (It was the commit
    of the game data while the import pinned one.)

    It is of the table as a reader of the file has it, with every key a
    string, so it can be checked from the file alone: SHA-256 of the compact
    JSON with sorted keys, its first 12 hex digits."""
    content = {key: value for (key, value) in table.items() if key != 'revision'}
    as_read = json.loads(table_text(content))
    return hashlib.sha256(table_text(as_read).encode('utf-8')).hexdigest()[:12]


def main():
    # Selecting the checkout takes its own options off the command line.
    get_data_source()
    if len(sys.argv) != 2:
        sys.exit('usage: hit_table.py OUT.json[.gz] --data-root PATH')
    out_path = sys.argv[1]

    table = build_table()
    text = table_text(table)
    if out_path.endswith('.gz'):
        # mtime 0: the same data gives the same file.
        with open(out_path, 'wb') as raw:
            with gzip.GzipFile(fileobj=raw, mode='wb', mtime=0) as out:
                out.write(text.encode('utf-8'))
    else:
        with open(out_path, 'w', encoding='utf-8', newline='\n') as out:
            out.write(text)

    attacks = sum(len(item) for item in table['abilities'].values())
    print(
        f"{len(table['avatars'])} characters, {len(table['abilities'])} abilities with "
        f"{attacks} attacks, {len(table['gadgets'])} gadgets, {len(table['skills'])} skills, "
        f"{len(table['owners'])} owned abilities, "
        f"{sum(len(names) for names in table['scene'].values())} scene abilities, "
        f"revision {table['revision']} "
        f'-> {out_path}',
        file=sys.stderr,
    )


if __name__ == '__main__':
    main()
