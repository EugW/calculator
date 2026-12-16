from pathlib import Path
import sys
import unittest


PROJECT_ROOT = Path(__file__).resolve().parents[3]
LEGACY_IMPORT_DIR = PROJECT_ROOT / 'bin' / 'import'
if str(LEGACY_IMPORT_DIR) not in sys.path:
    sys.path.insert(0, str(LEGACY_IMPORT_DIR))

from hit_table import (
    ABILITY_ACTION,
    ABILITY_MIXIN,
    MODIFIER_ACTION,
    MODIFIER_MIXIN,
    ability_attacks,
    ability_hash,
    ability_modifiers,
    anim_event_attacks,
    attack_app,
    block_labels,
    block_names,
    is_buff_ability,
    local_id,
    number_actions,
    slim_table,
    table_revision,
    tag_talents,
)


def attack(tag, formula):
    return {
        '$type': 'TriggerAttackEvent',
        'attackEvent': {'attackInfo': {'attackTag': tag, 'attackProperty': formula}},
    }


class LocalIdTests(unittest.TestCase):
    def test_ids_seen_in_recorded_hits(self):
        # Each of these came off the wire with a hit whose damage identified
        # the action it belongs to (7.2).
        self.assertEqual(local_id(MODIFIER_ACTION, 5, 5, 1), 35371)
        self.assertEqual(local_id(MODIFIER_ACTION, 2, 5, 1), 35347)
        self.assertEqual(local_id(MODIFIER_ACTION, 2, 5, 2), 68115)
        self.assertEqual(local_id(MODIFIER_ACTION, 9, 0, 4), 131147)
        self.assertEqual(local_id(ABILITY_ACTION, 2, 3), 1553)
        self.assertEqual(local_id(MODIFIER_MIXIN, 1, 0, 0, 1), 2097164)

    def test_hash_of_a_name(self):
        # The animation event of a first normal attack hit, as recorded.
        self.assertEqual(ability_hash('ATK01'), 0x80507DD1)
        self.assertEqual(ability_hash(''), 0)


class ActionNumberTests(unittest.TestCase):
    def test_nested_lists_are_counted_through_depth_first(self):
        actions = [
            {'$type': 'A'},
            {'$type': 'B', 'actions': [{'$type': 'B1'}, {'$type': 'B2'}]},
            {'$type': 'C', 'successActions': [{'$type': 'C1'}], 'failActions': [{'$type': 'C2'}]},
            {'$type': 'D'},
        ]
        numbered = number_actions(actions)
        self.assertEqual(
            {number: action['$type'] for (number, action) in numbered.items()},
            {1: 'A', 2: 'B', 3: 'B1', 4: 'B2', 5: 'C', 6: 'C1', 7: 'C2', 8: 'D'},
        )

    def test_no_list_is_no_actions(self):
        self.assertEqual(number_actions(None), {})


class AbilityAttackTests(unittest.TestCase):
    ABILITY = {
        'abilityName': 'Avatar_Test_Skill',
        'abilitySpecials': {'Damage_1': 0.0, 'Damage_2': 0.0, 'Unfed': 0.0},
        'onAbilityStart': [
            {'$type': 'Other'},
            attack('Elemental_Art', {'damagePercentage': 'Damage_1'}),
        ],
        'modifiers': {
            # Sorts after the next one although it is written first: an
            # uppercase letter comes before the underscore.
            'Test_Tick': {
                'onThinkInterval': [
                    attack('Elemental_Art_Tick', {'damageExtra': ['FIGHT_PROP_CUR_DEFENSE', 'Damage_2', 'MUL']}),
                ],
            },
            'TestBuff': {
                'onAdded': [attack('Plain', {'damagePercentage': 1.5})],
                'modifierMixins': [
                    {'$type': 'SomeMixin', 'whatever': [attack('Mixed', {'damagePercentage': '%Unfed'})]},
                ],
            },
        },
    }
    FEEDS = {
        ('Avatar_Test_Skill', 'Damage_1'): ['s2.p1'],
        ('Avatar_Test_Skill', 'Damage_2'): ['s2.p2', 'c1.p1'],
        # Another ability's parameter of the same name feeds nothing here.
        ('Avatar_Other', 'Unfed'): ['s3.p1'],
    }

    def test_every_attack_gets_its_position_tag_and_talents(self):
        self.assertEqual(ability_attacks(self.ABILITY, self.FEEDS), {
            local_id(ABILITY_ACTION, 2, 2): {'tag': 'Elemental_Art', 'talents': ['s2.p1']},
            local_id(MODIFIER_ACTION, 1, 5, 1): {'tag': 'Elemental_Art_Tick', 'talents': ['s2.p2', 'c1.p1']},
            local_id(MODIFIER_ACTION, 0, 0, 1): {'tag': 'Plain'},
            local_id(MODIFIER_MIXIN, 0, 0, 0, 1): {'tag': 'Mixed'},
        })

    def test_an_attack_says_whose_talents_scale_it(self):
        # A hit of one character can be scaled by a talent of another, who
        # gave it the ability.
        feeders = {
            ('Avatar_Test_Skill', 'Damage_1'): [10000001],
            ('Avatar_Test_Skill', 'Damage_2'): [10000001, 10000002],
        }
        attacks = ability_attacks(self.ABILITY, self.FEEDS, feeders)
        self.assertEqual(attacks[local_id(ABILITY_ACTION, 2, 2)]['avatars'], [10000001])
        self.assertEqual(attacks[local_id(MODIFIER_ACTION, 1, 5, 1)]['avatars'], [10000001, 10000002])
        # Nothing feeds it: it is nobody's.
        self.assertNotIn('avatars', attacks[local_id(MODIFIER_ACTION, 0, 0, 1)])

    def test_the_queues_of_a_mixin_are_lists_of_actions_one_after_another(self):
        # Odette's 4th constellation, as recorded (7.2): the hit named the
        # fifth action of the first list of the mixin of the modifier that
        # sorts fourth, and that list is the first of the mixin's queues.
        self.assertEqual(local_id(MODIFIER_MIXIN, 3, 0, 0, 5), 10485788)

        def branch(tag):
            return [{'$type': 'TriggerAbility'}, attack(tag, {'damagePercentage': 'Damage_1'})]

        ability = {
            'abilityName': 'Avatar_Test_Skill',
            'abilitySpecials': {'Damage_1': 0.0},
            'modifiers': {'Listener': {'modifierMixins': [{
                '$type': 'AttachModifierToSelfGlobalValueMixin',
                'actionQueues': [
                    [{'$type': 'Predicated', 'successActions': branch('Hit'), 'failActions': branch('Miss')}],
                    [],
                    [attack('Second', {'damagePercentage': 1})],
                ],
            }]}},
        }
        self.assertEqual(ability_attacks(ability, self.FEEDS), {
            local_id(MODIFIER_MIXIN, 0, 0, 0, 3): {'tag': 'Hit', 'talents': ['s2.p1']},
            local_id(MODIFIER_MIXIN, 0, 0, 0, 5): {'tag': 'Miss', 'talents': ['s2.p1']},
            # The empty queue keeps its number.
            local_id(MODIFIER_MIXIN, 0, 0, 2, 1): {'tag': 'Second'},
        })

    def test_predicate_lists_in_a_mixin_do_not_shift_action_list_numbers(self):
        # Release dumps sort mixin keys alphabetically (`actionQueues` before
        # `predicates`), while beta dumps keep C# field order (`predicates`
        # before `actionQueues`). Predicate lists (named or obfuscated `By*`)
        # must never take an event-list index.
        ability_pred_first = {
            'abilityName': 'Avatar_Test_Skill',
            'abilitySpecials': {'Damage_1': 0.0},
            'modifiers': {'Strike': {'modifierMixins': [{
                '$type': 'DoActionByTargetsCountMixin',
                'predicates': [{'$type': 'ByEntityTypes', 'entityTypes': ['Monster']}],
                'OBFPREDKEY': [{'$type': 'ByTargetIsSelf'}],
                'actionQueues': [[attack('Hit', {'damagePercentage': 'Damage_1'})]],
            }]}},
        }
        ability_pred_last = {
            'abilityName': 'Avatar_Test_Skill',
            'abilitySpecials': {'Damage_1': 0.0},
            'modifiers': {'Strike': {'modifierMixins': [{
                '$type': 'DoActionByTargetsCountMixin',
                'actionQueues': [[attack('Hit', {'damagePercentage': 'Damage_1'})]],
                'predicates': [{'$type': 'ByEntityTypes', 'entityTypes': ['Monster']}],
            }]}},
        }
        expected = {local_id(MODIFIER_MIXIN, 0, 0, 0, 1): {'tag': 'Hit', 'talents': ['s2.p1']}}
        self.assertEqual(ability_attacks(ability_pred_first, self.FEEDS), expected)
        self.assertEqual(ability_attacks(ability_pred_last, self.FEEDS), expected)

    def test_a_mixin_that_deals_a_hit_itself_has_no_list_and_no_action(self):
        # The shock of electrified water, as recorded (7.2): the second mixin
        # of the level entity's first ability, which has the attack itself.
        self.assertEqual(local_id(ABILITY_MIXIN, 1, 0, 0), 10)

        ability = {
            'abilityName': 'Level_Test',
            'abilityMixins': [
                {'$type': 'Other'},
                {'$type': 'TileAttackManagerMixin', 'attackInfo': {'attackTag': 'ShockDamage', 'attackProperty': {}}},
            ],
            'modifiers': {'Burn': {'modifierMixins': [
                {'$type': 'AttackMixin', 'attackInfo': {'attackTag': 'BurningDamage'}, 'onHit': [attack('After', {})]},
            ]}},
        }
        self.assertEqual(ability_attacks(ability, {}), {
            local_id(ABILITY_MIXIN, 1, 0, 0): {'tag': 'ShockDamage'},
            local_id(MODIFIER_MIXIN, 0, 0, 0, 0): {'tag': 'BurningDamage'},
            local_id(MODIFIER_MIXIN, 0, 0, 0, 1): {'tag': 'After'},
        })

    def test_an_attack_keeps_its_further_tags(self):
        hit = attack('Elemental_Art', {'damagePercentage': 1.0})
        hit['attackEvent']['attackInfo']['KCDMMFINAFG'] = ['Test_Sword']
        ability = {'abilityName': 'Avatar_Test_Attack', 'onAbilityStart': [hit]}

        self.assertEqual(ability_attacks(ability, {}), {
            local_id(ABILITY_ACTION, 2, 1): {'tag': 'Elemental_Art', 'tags': ['Test_Sword']},
        })

    def test_an_ability_without_attacks_has_none(self):
        self.assertEqual(ability_attacks({'abilityName': 'X', 'onAdded': [{'$type': 'Other'}]}, {}), {})


class AnimEventTests(unittest.TestCase):
    def test_an_event_takes_its_multiplier_from_the_mixin_that_names_it(self):
        config = {
            'abilities': [{'abilityName': 'Avatar_Test_NormalAttackDamage'}],
            'combat': {'animEvents': {
                'ATK01': {'attackInfo': {'attackTag': 'NormalAttack_01'}},
                'ATK02': {'attackInfo': {'attackTag': 'NormalAttack_02'}},
            }},
        }
        abilities = {'Avatar_Test_NormalAttackDamage': {
            'abilityName': 'Avatar_Test_NormalAttackDamage',
            'abilitySpecials': {'Attack_01': 0.0},
            'abilityMixins': [
                {'$type': 'ModifyDamageMixin', 'animEventNames': ['ATK01'], 'damagePercentage': 'Attack_01'},
            ],
        }}
        feeds = {('Avatar_Test_NormalAttackDamage', 'Attack_01'): ['s1.p1']}

        self.assertEqual(anim_event_attacks(config, abilities, feeds), {
            ability_hash('ATK01'): {'tag': 'NormalAttack_01', 'talents': ['s1.p1']},
            # No mixin names it: the tag is all that is known.
            ability_hash('ATK02'): {'tag': 'NormalAttack_02'},
        })

    def test_projectile_gadget_anim_events_keep_unambiguous_and_skip_colliding(self):
        config = {
            'abilities': [
                {'abilityName': 'Avatar_Bow_Shoot_1'},
                {'abilityName': 'Avatar_Bow_Shoot_2'},
                {'abilityName': 'Avatar_Bow_Damage_Handler'},
            ],
        }
        abilities = {
            'Avatar_Bow_Shoot_1': {
                'abilityName': 'Avatar_Bow_Shoot_1',
                'onAbilityStart': [{'$type': 'TriggerBullet', 'bulletID': 41001}, {'$type': 'TriggerBullet', 'bulletID': 41003}],
            },
            'Avatar_Bow_Shoot_2': {
                'abilityName': 'Avatar_Bow_Shoot_2',
                'onAbilityStart': [{'$type': 'TriggerBullet', 'bulletID': 41002}, {'$type': 'TriggerBullet', 'bulletID': 41004}],
            },
            'Avatar_Bow_Damage_Handler': {
                'abilityName': 'Avatar_Bow_Damage_Handler',
                'abilitySpecials': {'D1': 0.0},
                'abilityMixins': [
                    {'$type': 'ModifyDamageMixin', 'attackTags': ['Bow_Arrow_ATK01'], 'damagePercentage': 'D1'},
                ],
            },
            'Bullet_Bow_Damage': {
                'abilityName': 'Bullet_Bow_Damage',
                'abilitySpecials': {'D2': 0.0},
                'abilityMixins': [
                    {'$type': 'ModifyDamageMixin', 'animEventNames': ['Arrow_ATK02'], 'damagePercentage': 'D2'},
                ],
            },
        }
        gadgets = {
            41001: {
                'abilities': [{'abilityName': 'Avatar_Bow_Damage_Handler'}],
                'combat': {'animEvents': {
                    'Arrow_ATK01': {'attackInfo': {'attackTag': 'NormalAttack_01', 'KCDMMFINAFG': ['Bow_Arrow_ATK01']}},
                }},
            },
            41002: {
                'abilities': [{'abilityName': 'Bullet_Bow_Damage'}],
                'combat': {'animEvents': {
                    'Arrow_ATK02': {'attackInfo': {'attackTag': 'NormalAttack_02'}},
                }},
            },
            # Two gadgets sharing 'ATK01' with different tags are ambiguous and skipped.
            41003: {'combat': {'animEvents': {'ATK01': {'attackInfo': {'attackTag': 'NormalAttack_01'}}}}},
            41004: {'combat': {'animEvents': {'ATK01': {'attackInfo': {'attackTag': 'NormalAttack_02'}}}}},
        }
        feeds = {
            ('Avatar_Bow_Damage_Handler', 'D1'): ['s1.p1'],
            ('Bullet_Bow_Damage', 'D2'): ['s1.p2'],
        }

        self.assertEqual(anim_event_attacks(config, abilities, feeds, gadgets), {
            ability_hash('Arrow_ATK01'): {'tag': 'NormalAttack_01', 'talents': ['s1.p1'], 'tags': ['Bow_Arrow_ATK01']},
            ability_hash('Arrow_ATK02'): {'tag': 'NormalAttack_02', 'talents': ['s1.p2']},
        })


class TagTalentTests(unittest.TestCase):
    def test_a_characters_abilities_give_its_attacks_of_a_tag_their_multiplier(self):
        # Kaeya's normal attacks and Vesna's blades (7.2): the attacks state a
        # number of their own, and an ability of the character names their tag.
        config = {'abilities': [
            {'abilityName': 'Avatar_Test_Damage_Handler'}, {'abilityName': 'Avatar_Test_Passive'},
            {'abilityName': 'Avatar_Not_In_The_Data'},
        ]}
        abilities = {
            'Avatar_Test_Passive': {
                'abilityName': 'Avatar_Test_Passive',
                'abilitySpecials': {'Bonus': 0.0},
                'abilityMixins': [
                    # Adds to the hits of a tag: after what sets their multiplier.
                    {'$type': 'ModifyDamageMixin', 'attackTags': ['NormalAttack_01'], 'damageExtra': 'Bonus'},
                ],
            },
            'Avatar_Test_Damage_Handler': {
                'abilityName': 'Avatar_Test_Damage_Handler',
                'abilitySpecials': {'damage1': 0.0, 'Sword_Star': 0.0, 'Buff': 0.0, 'Unfed': 0.0},
                'abilityMixins': [
                    {'$type': 'ModifyDamageMixin', 'attackTags': ['NormalAttack_01'], 'damagePercentage': 'damage1'},
                    {'$type': 'ModifyDamageMixin', 'attackTags': ['Test_Sword_Star'],
                     'IMINCOHKHLH': ['Sword_Star', 'FIGHT_PROP_CUR_ATTACK', 'MUL', 'Buff', 'MUL']},
                    {'$type': 'ModifyDamageMixin', 'attackTags': ['Test_Unfed'], 'damagePercentage': 'Unfed'},
                    # By the name of an animation event: not a tag.
                    {'$type': 'ModifyDamageMixin', 'animEventNames': ['ExtraAttack_1'], 'damagePercentage': 'damage1'},
                ],
            },
        }
        feeds = {
            ('Avatar_Test_Damage_Handler', 'damage1'): ['s1.p1'],
            ('Avatar_Test_Damage_Handler', 'Sword_Star'): ['s2.p5'],
            ('Avatar_Test_Damage_Handler', 'Buff'): ['a1.p1'],
            ('Avatar_Test_Passive', 'Bonus'): ['a4.p1'],
        }

        self.assertEqual(tag_talents(config, abilities, feeds), {
            'NormalAttack_01': ['s1.p1', 'a4.p1'],
            'Test_Sword_Star': ['s2.p5', 'a1.p1'],
        })


class LabelTests(unittest.TestCase):
    def test_a_parameter_is_labelled_by_the_first_line_that_shows_it(self):
        blocks = [('s1', 101, '', 11), ('c1', None, '', 12)]
        scales = {101: {'desc': [
            '1-Hit DMG|{param1:F1P}',
            'Charged Attack DMG|{param2:F1P}+{param3:F1P}',
            'Repeated|{param1:F1P}',
            '',
        ]}}
        self.assertEqual(block_labels(blocks, scales), {
            's1.p1': '1-Hit DMG',
            's1.p2': 'Charged Attack DMG',
            's1.p3': 'Charged Attack DMG',
        })

    def test_passives_and_constellations_are_called_by_their_names(self):
        blocks = [
            ('s2', 102, '', 11), ('a1', 201, '', 21), ('sp', 202, '', 22),
            ('c4', None, '', 34), ('c6', None, '', 36), ('a4', 203, '', None),
        ]
        lang = {'11': 'Skill', '21': 'First Passive', '22': 'Special Passive', '34': 'Fourth'}
        self.assertEqual(block_names(blocks, lang), {
            'a1': 'First Passive',
            'sp': 'Special Passive',
            'c4': 'C4 Fourth',
        })


class RevisionTests(unittest.TestCase):
    def test_the_revision_is_of_the_content_and_not_of_the_revision_it_carries(self):
        table = {'format': 'gi-hit-table', 'version': 1, 'abilities': {7: {1553: {'tag': 'ExtraAttack'}}}}
        revision = table_revision(table)

        self.assertRegex(revision, r'^[0-9a-f]{12}$')
        self.assertEqual(table_revision(dict(table, revision='another')), revision)
        self.assertEqual(table_revision(dict(reversed(list(table.items())))), revision)
        # As the file gives it back: every key a string.
        self.assertEqual(table_revision(dict(table, abilities={'7': {'1553': {'tag': 'ExtraAttack'}}})), revision)
        self.assertNotEqual(table_revision(dict(table, abilities={7: {1553: {'tag': 'Normal'}}})), revision)


class ModifierAndSlimTests(unittest.TestCase):
    def test_ability_modifiers_follow_wire_sort_order(self):
        ability = {
            'abilityName': 'Avatar_Test_Skill',
            'modifiers': {
                'Test_Tick': {'onThinkInterval': []},
                'TestBuff': {'onAdded': []},
                'Ignored': 'not-a-dict',
            },
        }
        # Uppercase ASCII sorts before underscore, matching ability_attacks() local_id numbering.
        self.assertEqual(ability_modifiers(ability), ['TestBuff', 'Test_Tick'])
        self.assertEqual(ability_modifiers({'abilityName': 'Empty'}), [])

    def test_is_buff_ability_matches_player_equipment_and_owned_abilities(self):
        owned = {ability_hash('CustomOwnedAbility')}
        feeds = {'FedAbility'}
        self.assertTrue(is_buff_ability('Avatar_Nicole_ElementalArt', owned, feeds))
        self.assertTrue(is_buff_ability('Weapon_Sword_Deshret', owned, feeds))
        self.assertTrue(is_buff_ability('Relic_6.6_Nicole', owned, feeds))
        self.assertTrue(is_buff_ability('TeamResonance_Fire', owned, feeds))
        self.assertTrue(is_buff_ability('TeamAbility_StarSuperconductor', owned, feeds))
        self.assertTrue(is_buff_ability('CustomOwnedAbility', owned, feeds))
        self.assertTrue(is_buff_ability('FedAbility', owned, feeds))
        self.assertFalse(is_buff_ability('Monster_Hilichurl_Attack', owned, feeds))

    def test_slim_table_strips_labels_and_monster_attacks_while_keeping_player_and_scene(self):
        player_ab = ability_hash('Avatar_Test_Skill')
        tagged_ab = ability_hash('Avatar_Test_Blade')
        scene_ab = ability_hash('Scene_Swirl')
        monster_ab = ability_hash('Monster_Slime_Jump')
        table = {
            'format': 'gi-hit-table',
            'version': 1,
            'avatars': {
                10000001: {
                    'name': 'Test',
                    'labels': {'s1.p1': '1-Hit DMG'},
                    'anim': {ability_hash('ATK01'): {'tag': 'NormalAttack_01', 'talents': ['s1.p1']}},
                    'tags': {'Custom_Blade': ['s2.p1']},
                },
                10000002: {'name': 'EmptyChar', 'labels': {'s1.p1': 'Hit'}, 'anim': {}, 'tags': {}},
            },
            'skills': {1001: [10000001, 101]},
            'abilities': {
                player_ab: {1553: {'tag': 'Elemental_Art', 'talents': ['s2.p1'], 'avatars': [10000001]}},
                tagged_ab: {529: {'tag': 'Custom_Blade'}},
                scene_ab: {529: {'tag': 'Swirl_FireDamage'}},
                monster_ab: {529: {'tag': 'Monster_Melee'}},
            },
            'gadgets': {
                41000001: [player_ab],
                49999999: [monster_ab],
            },
            'owners': {player_ab: [10000001, 101]},
            'modifiers': {player_ab: ['Buff_A', 'Buff_B']},
            'scene': {'elements': [scene_ab], 'level': []},
        }
        slim = slim_table(table)
        self.assertNotIn('labels', slim['avatars'][10000001])
        self.assertNotIn('name', slim['avatars'][10000001])
        self.assertNotIn(10000002, slim['avatars'])
        self.assertIn(player_ab, slim['abilities'])
        self.assertIn(tagged_ab, slim['abilities'])
        self.assertIn(scene_ab, slim['abilities'])
        self.assertNotIn(monster_ab, slim['abilities'])
        self.assertIn(41000001, slim['gadgets'])
        self.assertNotIn(49999999, slim['gadgets'])
        self.assertEqual(slim['modifiers'], {player_ab: ['Buff_A', 'Buff_B']})
        self.assertEqual(slim['revision'], table_revision(slim))

    def test_attack_app_and_slim_table_attenuations(self):
        self.assertIsNone(attack_app({'attackProperty': {}}))
        self.assertIsNone(attack_app({'attackProperty': {'elementDurability': 0}}))
        self.assertEqual(attack_app({'attackProperty': {'elementDurability': 25}}), 1)
        self.assertEqual(
            attack_app({'attenuationTag': 'NormalAttack', 'attenuationGroup': 'default', 'attackProperty': {'elementDurability': 25}}),
            'NormalAttack',
        )
        self.assertEqual(
            attack_app({'attenuationTag': 'DuoDance', 'attenuationGroup': 'Odette_Duo', 'attackProperty': {'elementDurability': 25}}),
            ['DuoDance', 'Odette_Duo'],
        )
        player_ab = ability_hash('Avatar_Odette_E')
        monster_ab = ability_hash('Monster_Slime_E')
        slim = slim_table({
            'format': 'gi-hit-table',
            'version': 1,
            'avatars': {},
            'skills': {},
            'abilities': {
                player_ab: {1553: {'tag': 'Elemental_Art', 'talents': ['s2.p1'], 'app': ['DuoDance', 'Odette_Duo']}},
                monster_ab: {529: {'tag': 'Monster_Melee', 'app': ['SlimeTag', 'Monster_Group']}},
            },
            'gadgets': {},
            'owners': {},
            'attenuations': {
                'default': [2.5, '100100'],
                'Odette_Duo': [3.0, '1000'],
                'Monster_Group': [1.0, '10'],
            },
            'scene': {'elements': [], 'level': []},
        })
        self.assertEqual(slim['attenuations'], {'default': [2.5, '100100'], 'Odette_Duo': [3.0, '1000']})


if __name__ == '__main__':
    unittest.main()
