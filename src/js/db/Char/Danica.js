import { Condition } from "../../classes/Condition";
import { ConditionAnd } from "../../classes/Condition/And";
import { ConditionAscensionChar } from "../../classes/Condition/Ascension/Char";
import { ConditionBoolean } from "../../classes/Condition/Boolean";
import { ConditionBooleanDropdownValue } from "../../classes/Condition/Boolean/DropdownValue";
import { ConditionConstellation } from "../../classes/Condition/Constellation";
import { ConditionDropdown } from "../../classes/Condition/Dropdown";
import { ConditionNot } from "../../classes/Condition/Not";
import { ConditionNumber } from "../../classes/Condition/Number";
import { ConditionNumberTalent } from "../../classes/Condition/Number/Talent";
import { ConditionStacks } from "../../classes/Condition/Stacks";
import { ConditionStatic } from "../../classes/Condition/Static";
import { DbObjectChar } from "../../classes/DbObject/Char";
import { DbObjectConstellation } from "../../classes/DbObject/Constellation";
import { DbObjectTalents } from "../../classes/DbObject/Talents";
import { FeatureDamageBurst } from "../../classes/Feature2/Damage/Burst";
import { FeatureDamageCharged } from "../../classes/Feature2/Damage/Charged";
import { FeatureDamageNormal } from "../../classes/Feature2/Damage/Normal";
import { FeatureDamagePlungeCollision } from "../../classes/Feature2/Damage/Plunge/Collision";
import { FeatureDamagePlungeShockWave } from "../../classes/Feature2/Damage/Plunge/ShockWave";
import { FeatureDamageSkill } from "../../classes/Feature2/Damage/Skill";
import { FeatureDamageStellarConduct } from "../../classes/Feature2/Damage/StellarConduct";
import { FeatureMultiplier } from "../../classes/Feature2/Multiplier";
import { FeatureMultiplierList } from "../../classes/Feature2/Multiplier/List";
import { FeatureMultiplierTarget } from "../../classes/Feature2/Multiplier/Target";
import { FeaturePostEffectValue } from "../../classes/Feature2/PostEffectValue";
import { FeatureShield } from "../../classes/Feature2/Shield";
import { PRIORITIES } from "../../classes/PostEffect";
import { PostEffectStats } from "../../classes/PostEffect/Stats";
import { PostEffectStatsAtk } from "../../classes/PostEffect/Stats/Atk";
import { StatTable } from "../../classes/StatTable";
import { ValueTable } from "../../classes/ValueTable";
import { charTables } from "../generated/CharTables";
import { charTalentTables } from "../generated/CharTalentTables";

const Talents = new DbObjectTalents({
    attack: {
        gameId: charTalentTables.Danica.s1_id,
        title: 'talent_name.danica_canon_of_cleanliness',
        description: 'talent_descr.danica_canon_of_cleanliness',
        items: [
            {table: new StatTable('normal_hit_1', charTalentTables.Danica.s1.p1)},
            {table: new StatTable('normal_hit_2', charTalentTables.Danica.s1.p2)},
            {
                table: new StatTable('normal_hit_3', charTalentTables.Danica.s1.p3),
                hits: 2,
            },
            {table: new StatTable('normal_hit_4', charTalentTables.Danica.s1.p4)},
            {table: new StatTable('charged_spin', charTalentTables.Danica.s1.p5)},
            {table: new StatTable('charged_final', charTalentTables.Danica.s1.p6)},
            {
                unit: 'per_sec',
                table: new StatTable('stamina_cost', charTalentTables.Danica.s1.p7),
            },
            {
                unit: 'sec',
                table: new StatTable('max_duration', charTalentTables.Danica.s1.p8),
            },
            {table: new StatTable('plunge', charTalentTables.Danica.s1.p9)},
            {table: new StatTable('plunge_low', charTalentTables.Danica.s1.p10)},
            {table: new StatTable('plunge_high', charTalentTables.Danica.s1.p11)},
        ],
    },
    skill: {
        gameId: charTalentTables.Danica.s2_id,
        title: 'talent_name.danica_scouring_anchor',
        description: 'talent_descr.danica_scouring_anchor',
        items: [
            {table: new StatTable('danica_scouring_anchor_dmg', charTalentTables.Danica.s2.p1)},
            {table: new StatTable('danica_will_to_protect', charTalentTables.Danica.s2.p2)},
            {table: new StatTable('danica_will_to_purge', charTalentTables.Danica.s2.p3)},
            {table: new StatTable('danica_storm_anchor_coordinated', charTalentTables.Danica.s2.p4)},
            {
                unit: 'atk',
                table: [
                    new StatTable('shield', charTalentTables.Danica.s2.p5),
                    new StatTable('', charTalentTables.Danica.s2.p6),
                ],
            },
            {table: new StatTable('danica_storm_anchor_hit_1', charTalentTables.Danica.s2.p7)},
            {table: new StatTable('danica_storm_anchor_hit_2', charTalentTables.Danica.s2.p8)},
            {
                table: new StatTable('danica_storm_anchor_hit_3', charTalentTables.Danica.s2.p9),
                hits: 2,
            },
            {table: new StatTable('danica_storm_anchor_hit_4', charTalentTables.Danica.s2.p10)},
            {
                unit: 'sec',
                table: new StatTable('danica_storm_anchor_duration', charTalentTables.Danica.s2.p11),
            },
            {
                unit: 'sec',
                table: new StatTable('danica_will_to_protect_cd', charTalentTables.Danica.s2.p12),
            },
            {
                unit: 'sec',
                table: new StatTable('cd', charTalentTables.Danica.s2.p13),
            },
        ],
    },
    burst: {
        gameId: charTalentTables.Danica.s3_id,
        title: 'talent_name.danica_rite_to_cleanse_the_world',
        description: 'talent_descr.danica_rite_to_cleanse_the_world',
        items: [
            {table: new StatTable('danica_burst_hit_1', charTalentTables.Danica.s3.p1)},
            {table: new StatTable('danica_burst_hit_1_stellarconduct', charTalentTables.Danica.s3.p2)},
            {
                table: new StatTable('danica_burst_hit_234', charTalentTables.Danica.s3.p3),
                hits: 3,
            },
            {table: new StatTable('danica_burst_hit_5', charTalentTables.Danica.s3.p4)},
            {table: new StatTable('danica_burst_hit_5_stellarconduct', charTalentTables.Danica.s3.p5)},
            {table: new StatTable('danica_atk_bonus_ratio', charTalentTables.Danica.s3.p6)},
            {
                unit: '',
                table: new StatTable('danica_atk_bonus_max', charTalentTables.Danica.s3.p7),
            },
            {table: new StatTable('danica_will_to_purge_dmg_inc', charTalentTables.Danica.s3.p8)},
            {
                unit: 'sec',
                table: new StatTable('danica_burst_duration', charTalentTables.Danica.s3.p9),
            },
            {
                unit: 'sec',
                table: new StatTable('cd', charTalentTables.Danica.s3.p10),
            },
            {
                unit: '',
                table: new StatTable('energy_cost', charTalentTables.Danica.s3.p11),
            },
        ],
    },
    links: [11470001, 11470002, 11470003, 11470004, 11330003, 11190007],
});

const A1BaseElectroRes = -15;
const A1RadianceElectroRes = -15;
const A1RadianceCryoRes = -30;
const A4CleanerAtkSpeedPerStack = 20;
const A4CleanerMaxStacks = 3;
const A4RoyalGuardAtkPercent = 20;
const JubileeBasePer100Atk = 0.7;
const JubileeBaseCap = 14;
const C1RoyalGuardMultiplier = 2;
const C1CleanerMultiplier = 2.2;
const C2CleansingEdictMultiplier = 1.5;
const C2ChorusPartyAtk = 80;
const C2ChorusCleanerAtk = 500;
const C6Elevation = 15;
const C6RoyalGuardDmgPer1000Atk = 10;
const C6RoyalGuardDmgCap = 40;
const C6CleanerCritRatePer500Atk = 2.5;
const C6CleanerCritRateCap = 10;
const C6CleanerCritDmgPer500Atk = 25;
const C6CleanerCritDmgCap = 100;

const formName = 'danica_attendant_form';
const burstName = 'danica_rite_to_cleanse_the_world';
const c2EdictName = 'danica_c2_cleansing_edict';
const c2ChorusName = 'danica_c2_raise_a_chorus';
const willToPurgeCritRateStat = 'crit_rate_danica_will_to_purge';
const willToPurgeCritDmgStat = 'crit_dmg_danica_will_to_purge';

const polestarField = () => new ConditionBoolean({name: 'polestar_field'});
const noPolestarField = () => new ConditionNot([polestarField()]);
const stormAnchorPresent = () => new ConditionBoolean({name: formName});
const noStormAnchor = () => new ConditionNot([stormAnchorPresent()]);
const royalGuardForm = () => new ConditionBooleanDropdownValue({name: formName, value: 'royal_guard'});
const cleanerForm = () => new ConditionBooleanDropdownValue({name: formName, value: 'cleaner'});
const notCleanerForm = () => new ConditionNot([cleanerForm()]);
const burstActive = () => new ConditionBoolean({name: burstName});
const a4RoyalGuardActive = () => new ConditionAnd([
    new ConditionAscensionChar({ascension: 4}),
    royalGuardForm(),
]);

const stellarConductFlatTarget = () => new FeatureMultiplierTarget({
    damageTypes: ['stellarconduct'],
    options: ['stellarconduct_flat'],
});

class FeatureMultiplierDanicaWillToPurge extends FeatureMultiplier {
    getScalingMultiplier(data) {
        let multiplier = 1;

        if (
            data.settings[burstName]
            && data.settings.polestar_field
            && data.settings[formName] === 'cleaner'
        ) {
            const burstLevel = data.settings.getLevel('char_skill_burst') || 1;
            const c1Mult = (data.settings.char_constellation || 0) >= 1 ? C1CleanerMultiplier : 1;
            const burstBonus = Talents.get('burst.danica_will_to_purge_dmg_inc').getValue(burstLevel) / 100;
            multiplier *= 1 + burstBonus * c1Mult;
        }

        if (
            (data.settings.char_constellation || 0) >= 2
            && data.settings[formName] === 'cleaner'
            && data.settings[c2EdictName]
        ) {
            multiplier *= C2CleansingEdictMultiplier;
        }

        return multiplier;
    }
}

const jubileeBasePost = new PostEffectStatsAtk({
    priority: PRIORITIES.STAT_DMG_BONUS,
    percent: new StatTable('stellarconduct_multi', [JubileeBasePer100Atk / 100]),
    statCap: new ValueTable([JubileeBaseCap]),
});

const burstRoyalGuardAtkC0Post = new PostEffectStatsAtk({
    levelSetting: 'char_skill_burst',
    percent: Talents.getMulti({
        name: 'atk',
        from: 'burst.danica_atk_bonus_ratio',
        multi: 0.01,
    }),
    statCap: Talents.get('burst.danica_atk_bonus_max'),
    conditions: [
        burstActive(),
        polestarField(),
        royalGuardForm(),
        new ConditionConstellation({constellation: 1, invert: true}),
    ],
});

const burstRoyalGuardAtkC1Post = new PostEffectStatsAtk({
    levelSetting: 'char_skill_burst',
    percent: Talents.getMulti({
        name: 'atk',
        from: 'burst.danica_atk_bonus_ratio',
        multi: 0.01 * C1RoyalGuardMultiplier,
    }),
    statCap: Talents.getMulti({
        name: '',
        from: 'burst.danica_atk_bonus_max',
        multi: C1RoyalGuardMultiplier,
    }),
    conditions: [
        burstActive(),
        polestarField(),
        royalGuardForm(),
        new ConditionConstellation({constellation: 1}),
    ],
});

const c6RoyalGuardPost = new PostEffectStatsAtk({
    priority: PRIORITIES.STAT_DMG_BONUS,
    percent: new StatTable('dmg_stellarconduct', [C6RoyalGuardDmgPer1000Atk / 1000]),
    statCap: new ValueTable([C6RoyalGuardDmgCap]),
    conditions: [
        new ConditionConstellation({constellation: 6}),
        royalGuardForm(),
    ],
});

const c6CleanerCritRatePost = new PostEffectStatsAtk({
    priority: PRIORITIES.STAT_DMG_BONUS,
    percent: new StatTable(willToPurgeCritRateStat, [C6CleanerCritRatePer500Atk / 500]),
    statCap: new ValueTable([C6CleanerCritRateCap]),
    conditions: [
        new ConditionConstellation({constellation: 6}),
        cleanerForm(),
    ],
});

const c6CleanerCritDmgPost = new PostEffectStatsAtk({
    priority: PRIORITIES.STAT_DMG_BONUS,
    percent: new StatTable(willToPurgeCritDmgStat, [C6CleanerCritDmgPer500Atk / 500]),
    statCap: new ValueTable([C6CleanerCritDmgCap]),
    conditions: [
        new ConditionConstellation({constellation: 6}),
        cleanerForm(),
    ],
});

export const Danica = new DbObjectChar({
    name: 'danica',
    serializeId: 131,
    gameId: 10000147,
    iconClass: 'char-icon-danica',
    rarity: 5,
    element: 'electro',
    weapon: 'claymore',
    origin: 'snezhnaya',
    talents: Talents,
    statTable: charTables.Danica,
    features: [
        // Physical Normal, Charged, and Plunging Attacks (when Storm Anchor is not active)
        new FeatureDamageNormal({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_1'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamageNormal({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_2'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_3',
            hits: 2,
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_3'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamageNormal({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_4'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamageCharged({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.charged_spin'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamageCharged({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.charged_final'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamagePlungeCollision({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.plunge'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamagePlungeShockWave({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.plunge_low'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        new FeatureDamagePlungeShockWave({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.plunge_high'),
                }),
            ],
            condition: noStormAnchor(),
        }),
        // Storm Anchor Electro Normal Attacks whenever Storm Anchor is active (scale with Skill level)
        new FeatureDamageNormal({
            name: 'normal_hit_1',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_storm_anchor_hit_1'),
                }),
            ],
            condition: stormAnchorPresent(),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_2',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_storm_anchor_hit_2'),
                }),
            ],
            condition: stormAnchorPresent(),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_3',
            element: 'electro',
            hits: 2,
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_storm_anchor_hit_3'),
                }),
            ],
            condition: stormAnchorPresent(),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_4',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_storm_anchor_hit_4'),
                }),
            ],
            condition: stormAnchorPresent(),
        }),
        // Elemental Skill
        new FeatureDamageSkill({
            name: 'danica_scouring_anchor_dmg',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_scouring_anchor_dmg'),
                }),
            ],
        }),
        new FeatureDamageStellarConduct({
            category: 'skill',
            name: 'danica_will_to_protect',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_will_to_protect'),
                }),
            ],
        }),
        new FeatureDamageStellarConduct({
            category: 'skill',
            name: 'danica_will_to_purge',
            element: 'electro',
            critRateBonuses: [willToPurgeCritRateStat],
            critDamageBonuses: [willToPurgeCritDmgStat],
            multipliers: [
                new FeatureMultiplierDanicaWillToPurge({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_will_to_purge'),
                    scalingSource: 'danica_rite_to_cleanse_the_world',
                }),
            ],
        }),
        new FeatureDamageSkill({
            name: 'danica_storm_anchor_coordinated',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.danica_storm_anchor_coordinated'),
                }),
            ],
        }),
        new FeatureShield({
            category: 'skill',
            name: 'shield',
            element: 'electro',
            multipliers: [
                new FeatureMultiplierList({
                    scaling: 'atk*',
                    leveling: 'char_skill_elemental',
                    values: Talents.getList('skill.shield'),
                }),
            ],
        }),
        // Elemental Burst
        new FeatureDamageBurst({
            name: 'danica_burst_hit_1',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.danica_burst_hit_1'),
                }),
            ],
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'danica_burst_hit_1_stellarconduct',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.danica_burst_hit_1_stellarconduct'),
                }),
            ],
            condition: polestarField(),
        }),
        new FeatureDamageBurst({
            name: 'danica_burst_hit_234',
            element: 'electro',
            hits: 3,
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.danica_burst_hit_234'),
                }),
            ],
        }),
        new FeatureDamageBurst({
            name: 'danica_burst_hit_5',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.danica_burst_hit_5'),
                }),
            ],
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'danica_burst_hit_5_stellarconduct',
            element: 'electro',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.danica_burst_hit_5_stellarconduct'),
                }),
            ],
            condition: polestarField(),
        }),
        // Passive / Burst Value Displays
        new FeaturePostEffectValue({
            category: 'other',
            name: 'danica_nothing_overlooked',
            postEffect: jubileeBasePost,
            format: 'percent',
        }),
        new FeaturePostEffectValue({
            category: 'other',
            name: 'danica_rite_to_cleanse_the_world_atk',
            postEffect: burstRoyalGuardAtkC0Post,
            condition: new ConditionAnd([
                burstActive(),
                polestarField(),
                royalGuardForm(),
                new ConditionConstellation({constellation: 1, invert: true}),
            ]),
        }),
        new FeaturePostEffectValue({
            category: 'other',
            name: 'danica_rite_to_cleanse_the_world_atk',
            postEffect: burstRoyalGuardAtkC1Post,
            condition: new ConditionAnd([
                burstActive(),
                polestarField(),
                royalGuardForm(),
                new ConditionConstellation({constellation: 1}),
            ]),
        }),
    ],
    conditions: [
        new Condition({
            settings: {
                allowed_stellarconduct: 1,
            },
        }),
        new ConditionDropdown({
            name: formName,
            serializeId: 1,
            title: 'talent_name.n11470004',
            description: 'talent_descr.n11470004',
            rotation: 'self',
            dropdownClass: 'medium-text',
            separateControlLine: true,
            values: [
                {
                    title_str: 'talent_name.danica_scouring_anchor',
                    value: 'storm_anchor',
                    serializeId: 3,
                    conditions: [],
                },
                {
                    title_str: 'talent_name.danica_form_royal_guard',
                    value: 'royal_guard',
                    serializeId: 1,
                    conditions: [],
                },
                {
                    title_str: 'talent_name.danica_form_cleaner',
                    value: 'cleaner',
                    serializeId: 2,
                    conditions: [],
                },
            ],
        }),
        new ConditionBoolean({
            name: burstName,
            serializeId: 2,
            title: 'talent_name.danica_rite_to_cleanse_the_world',
            description: 'talent_descr.danica_rite_to_cleanse_the_world',
            rotation: 'self',
        }),
        new ConditionStatic({
            title: 'talent_name.danica_hymn_of_ancient_waves',
            description: 'talent_descr.danica_hymn_of_ancient_waves',
            info: {ascension: 1},
            condition: new ConditionAscensionChar({ascension: 1}),
        }),
        new Condition({
            isHidden: true,
            stats: {
                enemy_res_electro: A1BaseElectroRes,
            },
            condition: new ConditionAnd([
                new ConditionAscensionChar({ascension: 1}),
                stormAnchorPresent(),
            ]),
        }),
        new Condition({
            isHidden: true,
            stats: {
                enemy_res_electro: A1RadianceElectroRes,
                enemy_res_cryo: A1RadianceCryoRes,
            },
            condition: new ConditionAnd([
                new ConditionAscensionChar({ascension: 1}),
                stormAnchorPresent(),
                polestarField(),
            ]),
        }),
        new ConditionStacks({
            name: 'danica_a4_cleaner_stacks',
            serializeId: 3,
            title: 'talent_name.danica_time_to_clean_house',
            description: 'talent_descr.danica_time_to_clean_house',
            info: {ascension: 4},
            rotation: 'self',
            maxStacks: A4CleanerMaxStacks,
            stats: [
                new StatTable('atk_speed', [A4CleanerAtkSpeedPerStack]),
            ],
            condition: new ConditionAnd([
                new ConditionAscensionChar({ascension: 4}),
                cleanerForm(),
            ]),
            hideCondition: [a4RoyalGuardActive()],
        }),
        new ConditionStatic({
            title: 'talent_name.danica_time_to_clean_house',
            description: 'talent_descr.danica_time_to_clean_house',
            info: {ascension: 4},
            stats: {
                atk_percent: A4RoyalGuardAtkPercent,
            },
            condition: a4RoyalGuardActive(),
            hideCondition: [new ConditionNot([a4RoyalGuardActive()])],
        }),
        new ConditionStatic({
            title: 'talent_name.danica_nothing_overlooked',
            description: 'talent_descr.danica_nothing_overlooked',
        }),
    ],
    multipliers: [
        new FeatureMultiplier({
            scaling: 'atk*',
            source: 'constellation2',
            values: new ValueTable([C2ChorusPartyAtk]),
            condition: new ConditionAnd([
                new ConditionConstellation({constellation: 2}),
                new ConditionBoolean({name: c2ChorusName}),
                notCleanerForm(),
            ]),
            target: stellarConductFlatTarget(),
        }),
        new FeatureMultiplier({
            scaling: 'atk*',
            source: 'constellation2',
            values: new ValueTable([C2ChorusCleanerAtk]),
            condition: new ConditionAnd([
                new ConditionConstellation({constellation: 2}),
                new ConditionBoolean({name: c2ChorusName}),
                cleanerForm(),
            ]),
            target: stellarConductFlatTarget(),
        }),
    ],
    postEffects: [
        burstRoyalGuardAtkC0Post,
        burstRoyalGuardAtkC1Post,
        jubileeBasePost,
        c6RoyalGuardPost,
        c6CleanerCritRatePost,
        c6CleanerCritDmgPost,
    ],
    constellation: new DbObjectConstellation([
        {
            conditions: [
                new ConditionStatic({
                    title: 'talent_name.danica_service_in_the_frozen_palace',
                    description: 'talent_descr.danica_service_in_the_frozen_palace',
                }),
            ],
        },
        {
            conditions: [
                new ConditionBoolean({
                    name: c2EdictName,
                    serializeId: 4,
                    title: 'talent_name.danica_stillness_amid_searing_sands',
                    description: 'talent_descr.danica_stillness_amid_searing_sands_1',
                    rotation: 'self',
                    condition: cleanerForm(),
                }),
                new ConditionBoolean({
                    name: c2ChorusName,
                    serializeId: 5,
                    title: 'talent_name.danica_c2_raise_a_chorus',
                    description: 'talent_descr.danica_stillness_amid_searing_sands_2',
                    rotation: 'self',
                }),
            ],
        },
        {
            conditions: [
                new Condition({
                    settings: {
                        char_skill_burst_bonus: 3,
                    },
                }),
            ],
        },
        {
            conditions: [
                new ConditionStatic({
                    title: 'talent_name.danica_shield_in_the_bitter_cold',
                    description: 'talent_descr.danica_shield_in_the_bitter_cold',
                }),
            ],
        },
        {
            conditions: [
                new Condition({
                    settings: {
                        char_skill_elemental_bonus: 3,
                    },
                }),
            ],
        },
        {
            conditions: [
                new ConditionStatic({
                    title: 'talent_name.danica_the_star_that_wakes_ere_dawn_breaks',
                    description: 'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_1',
                    stats: {
                        dmg_stellarconduct_special: C6Elevation,
                    },
                    condition: stormAnchorPresent(),
                }),
                new ConditionStatic({
                    title: 'talent_name.danica_form_royal_guard',
                    description: 'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_2',
                    condition: royalGuardForm(),
                }),
                new ConditionStatic({
                    title: 'talent_name.danica_form_cleaner',
                    description: 'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_3',
                    condition: cleanerForm(),
                }),
            ],
        },
    ]),
    partyData: {
        loadStats: {
            stats: ['atk_total'],
            settings: ['char_skill_burst'],
        },
        conditions: [
            new Condition({
                settings: {
                    allowed_stellarconduct: 1,
                },
            }),
            new ConditionNumber({
                name: 'danica_atk_total',
                serializeId: 1,
                title: 'talent_name.stats_total_atk',
                partyStat: 'atk_total',
                max: 10000,
            }),
            new ConditionNumberTalent({
                name: 'danica_char_skill_burst',
                serializeId: 2,
                title: 'talent_name.stats_level_burst',
                partySetting: 'char_skill_burst',
            }),
            new ConditionStatic({
                title: 'talent_name.danica_nothing_overlooked',
                description: 'talent_descr.danica_nothing_overlooked',
            }),
            new ConditionBoolean({
                name: 'party.danica_storm_anchor',
                serializeId: 3,
                title: 'talent_name.danica_hymn_of_ancient_waves',
                description: 'talent_descr.danica_hymn_of_ancient_waves',
                info: {ascension: 1},
                rotation: 'party',
                stats: {
                    enemy_res_electro: A1BaseElectroRes,
                },
            }),
            new Condition({
                isHidden: true,
                stats: {
                    enemy_res_electro: A1RadianceElectroRes,
                    enemy_res_cryo: A1RadianceCryoRes,
                },
                condition: new ConditionAnd([
                    new ConditionBoolean({name: 'party.danica_storm_anchor'}),
                    polestarField(),
                ]),
            }),
            new ConditionBoolean({
                name: 'party.danica_rite_to_cleanse_the_world',
                serializeId: 4,
                title: 'talent_name.danica_rite_to_cleanse_the_world',
                description: 'talent_descr.danica_rite_to_cleanse_the_world',
                rotation: 'party',
                condition: polestarField(),
            }),
            new ConditionBoolean({
                name: 'party.danica_constellation_1',
                serializeId: 5,
                title: 'talent_name.danica_service_in_the_frozen_palace',
                description: 'talent_descr.danica_service_in_the_frozen_palace',
                info: {constellation: 1},
                rotation: 'party',
            }),
            new ConditionBoolean({
                name: 'party.danica_c2_raise_a_chorus',
                serializeId: 6,
                title: 'talent_name.danica_stillness_amid_searing_sands',
                description: 'talent_descr.danica_stillness_amid_searing_sands_2',
                info: {constellation: 2},
                rotation: 'party',
            }),
            new ConditionBoolean({
                name: 'party.danica_constellation_3',
                serializeId: 7,
                title: 'talent_name.danica_shadow_in_a_forest_of_blades',
                description: 'talent_descr.char_constellation_burst',
                info: {constellation: 3},
                settings: {
                    danica_char_skill_burst_bonus: 3,
                },
            }),
            new ConditionBoolean({
                name: 'party.danica_c6_storm_anchor',
                serializeId: 8,
                title: 'talent_name.danica_the_star_that_wakes_ere_dawn_breaks',
                description: 'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_1',
                info: {constellation: 6},
                rotation: 'party',
                stats: {
                    dmg_stellarconduct_special: C6Elevation,
                },
            }),
            new ConditionBoolean({
                name: 'party.danica_c6_royal_guard',
                serializeId: 9,
                title: 'talent_name.danica_form_royal_guard',
                description: 'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_2',
                info: {constellation: 6},
                rotation: 'party',
            }),
        ],
        multipliers: [
            new FeatureMultiplier({
                scaling: 'danica_atk_total',
                source: 'danica',
                values: new ValueTable([C2ChorusPartyAtk]),
                condition: new ConditionBoolean({name: 'party.danica_c2_raise_a_chorus'}),
                target: stellarConductFlatTarget(),
            }),
        ],
        postEffects: [
            new PostEffectStats({
                from: 'danica_atk_total',
                percent: new StatTable('stellarconduct_multi', [JubileeBasePer100Atk / 100]),
                statCap: new ValueTable([JubileeBaseCap]),
            }),
            new PostEffectStats({
                from: 'danica_atk_total',
                levelSetting: 'danica_char_skill_burst',
                percent: Talents.getMulti({
                    name: 'atk',
                    from: 'burst.danica_atk_bonus_ratio',
                    multi: 0.01,
                }),
                statCap: Talents.get('burst.danica_atk_bonus_max'),
                conditions: [
                    new ConditionBoolean({name: 'party.danica_rite_to_cleanse_the_world'}),
                    polestarField(),
                    new ConditionNot([new ConditionBoolean({name: 'party.danica_constellation_1'})]),
                ],
            }),
            new PostEffectStats({
                from: 'danica_atk_total',
                levelSetting: 'danica_char_skill_burst',
                percent: Talents.getMulti({
                    name: 'atk',
                    from: 'burst.danica_atk_bonus_ratio',
                    multi: 0.01 * C1RoyalGuardMultiplier,
                }),
                statCap: Talents.getMulti({
                    name: '',
                    from: 'burst.danica_atk_bonus_max',
                    multi: C1RoyalGuardMultiplier,
                }),
                conditions: [
                    new ConditionBoolean({name: 'party.danica_rite_to_cleanse_the_world'}),
                    polestarField(),
                    new ConditionBoolean({name: 'party.danica_constellation_1'}),
                ],
            }),
            new PostEffectStats({
                from: 'danica_atk_total',
                percent: new StatTable('dmg_stellarconduct', [C6RoyalGuardDmgPer1000Atk / 1000]),
                statCap: new ValueTable([C6RoyalGuardDmgCap]),
                condition: new ConditionBoolean({name: 'party.danica_c6_royal_guard'}),
            }),
        ],
    },
});
