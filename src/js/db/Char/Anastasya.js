import { Condition } from "../../classes/Condition";
import { ConditionAnd } from "../../classes/Condition/And";
import { ConditionAscensionChar } from "../../classes/Condition/Ascension/Char";
import { ConditionBoolean } from "../../classes/Condition/Boolean";
import { ConditionBooleanDropdownValue } from "../../classes/Condition/Boolean/DropdownValue";
import { ConditionBooleanLevels } from "../../classes/Condition/Boolean/Levels";
import { ConditionConstellation } from "../../classes/Condition/Constellation";
import { ConditionDropdown } from "../../classes/Condition/Dropdown";
import { ConditionNot } from "../../classes/Condition/Not";
import {
    ConditionRadianceStellarGlimmer,
    RADIANCE_STELLARCONDUCT,
    RADIANCE_STELLARSWIRL,
} from "../../classes/Condition/RadianceStellarGlimmer";
import { ConditionStatic } from "../../classes/Condition/Static";
import { ConditionTeam } from "../../classes/Condition/Team";
import { DbObjectChar } from "../../classes/DbObject/Char";
import { DbObjectConstellation } from "../../classes/DbObject/Constellation";
import { DbObjectTalents } from "../../classes/DbObject/Talents";
import { FeatureDamageBurst } from "../../classes/Feature2/Damage/Burst";
import { FeatureDamageChargedAimed } from "../../classes/Feature2/Damage/Charged/Aimed";
import { FeatureDamageNormal } from "../../classes/Feature2/Damage/Normal";
import { FeatureDamagePlungeCollision } from "../../classes/Feature2/Damage/Plunge/Collision";
import { FeatureDamagePlungeShockWave } from "../../classes/Feature2/Damage/Plunge/ShockWave";
import { FeatureDamageSkill } from "../../classes/Feature2/Damage/Skill";
import { FeatureDamageStellarConduct } from "../../classes/Feature2/Damage/StellarConduct";
import { FeatureDamageStellarSwirl } from "../../classes/Feature2/Damage/StellarSwirl";
import { FeatureMultiplier } from "../../classes/Feature2/Multiplier";
import { FeaturePostEffectValue } from "../../classes/Feature2/PostEffectValue";
import { CHANNELS } from "../../classes/PostEffect/Channels";
import { PostEffectStatsAtk } from "../../classes/PostEffect/Stats/Atk";
import { StatTable } from "../../classes/StatTable";
import { Stats } from "../../classes/Stats";
import { teammateElements } from "../../classes/Team/Party";
import { RECEIVERS } from "../../classes/Team/Receivers";
import { receiverSettings } from "../../classes/Team/Scope";
import { ValueTable } from "../../classes/ValueTable";
import { charTables } from "../generated/CharTables";
import { charTalentTables } from "../generated/CharTalentTables";

const Talents = new DbObjectTalents({
    attack: {
        gameId: charTalentTables.Anastasya.s1_id,
        title: 'talent_name.anastasya_the_dawn_beyond_the_everwinter',
        description: 'talent_descr.anastasya_the_dawn_beyond_the_everwinter',
        items: [
            {table: new StatTable('normal_hit_1', charTalentTables.Anastasya.s1.p1)},
            {table: new StatTable('normal_hit_2', charTalentTables.Anastasya.s1.p2)},
            {
                table: new StatTable('normal_hit_3', charTalentTables.Anastasya.s1.p3),
                hits: 2,
            },
            {
                table: new StatTable('normal_hit_4', charTalentTables.Anastasya.s1.p4),
                hits: 3,
            },
            {table: new StatTable('normal_hit_5', charTalentTables.Anastasya.s1.p5)},
            {table: new StatTable('aimed', charTalentTables.Anastasya.s1.p6)},
            {table: new StatTable('charged_aimed', charTalentTables.Anastasya.s1.p7)},
            {table: new StatTable('plunge', charTalentTables.Anastasya.s1.p8)},
            {table: new StatTable('plunge_low', charTalentTables.Anastasya.s1.p9)},
            {table: new StatTable('plunge_high', charTalentTables.Anastasya.s1.p10)},
        ],
    },
    skill: {
        gameId: charTalentTables.Anastasya.s2_id,
        title: 'talent_name.anastasya_polestars_divine_judgment',
        description: 'talent_descr.anastasya_polestars_divine_judgment',
        items: [
            {table: new StatTable('anastasya_tap_skill', charTalentTables.Anastasya.s2.p1)},
            {table: new StatTable('anastasya_hold_skill', charTalentTables.Anastasya.s2.p2)},
            {
                table: new StatTable('anastasya_palestar_crown_cryo', charTalentTables.Anastasya.s2.p3),
                hits: 2,
            },
            {table: new StatTable('anastasya_palestar_crown_stellarconduct', charTalentTables.Anastasya.s2.p4)},
            {table: new StatTable('anastasya_palestar_crown_stellarswirl', charTalentTables.Anastasya.s2.p5)},
            {table: new StatTable('anastasya_spear_hit_1', charTalentTables.Anastasya.s2.p6)},
            {
                table: new StatTable('anastasya_spear_hit_2', charTalentTables.Anastasya.s2.p7),
                hits: 2,
            },
            {table: new StatTable('anastasya_spear_hit_3', charTalentTables.Anastasya.s2.p8)},
            {
                table: new StatTable('anastasya_spear_hit_4', charTalentTables.Anastasya.s2.p9),
                hits: 3,
            },
            {
                table: new StatTable('anastasya_spear_hit_5', charTalentTables.Anastasya.s2.p10),
                hits: 3,
            },
            {table: new StatTable('anastasya_spear_hit_1_stellarconduct', charTalentTables.Anastasya.s2.p11)},
            {table: new StatTable('anastasya_spear_hit_1_stellarswirl', charTalentTables.Anastasya.s2.p12)},
            {table: new StatTable('anastasya_spear_hit_2_stellarconduct', charTalentTables.Anastasya.s2.p13)},
            {table: new StatTable('anastasya_spear_hit_2_stellarswirl', charTalentTables.Anastasya.s2.p14)},
            {table: new StatTable('anastasya_spear_hit_3_stellarconduct', charTalentTables.Anastasya.s2.p15)},
            {table: new StatTable('anastasya_spear_hit_3_stellarswirl', charTalentTables.Anastasya.s2.p16)},
            {table: new StatTable('anastasya_spear_hit_4_stellarconduct', charTalentTables.Anastasya.s2.p17)},
            {table: new StatTable('anastasya_spear_hit_4_stellarswirl', charTalentTables.Anastasya.s2.p18)},
            {table: new StatTable('anastasya_spear_hit_5_stellarconduct', charTalentTables.Anastasya.s2.p19)},
            {table: new StatTable('anastasya_spear_hit_5_stellarswirl', charTalentTables.Anastasya.s2.p20)},
            {
                unit: 'sec',
                table: new StatTable('anastasya_palestar_crown_duration', charTalentTables.Anastasya.s2.p21),
            },
            {
                unit: 'sec',
                table: new StatTable('anastasya_blessing_honor_duration', charTalentTables.Anastasya.s2.p22),
            },
            {
                unit: 'sec',
                table: new StatTable('cd', charTalentTables.Anastasya.s2.p23),
            },
        ],
    },
    burst: {
        gameId: charTalentTables.Anastasya.s3_id,
        title: 'talent_name.anastasya_to_the_new_world',
        description: 'talent_descr.anastasya_to_the_new_world',
        items: [
            {table: new StatTable('anastasya_to_the_new_world_dmg', charTalentTables.Anastasya.s3.p1)},
            {table: new StatTable('anastasya_to_the_new_world_dmg_bonus', charTalentTables.Anastasya.s3.p2)},
            {table: new StatTable('anastasya_palestar_crown_extra_stellarconduct', charTalentTables.Anastasya.s3.p3)},
            {table: new StatTable('anastasya_palestar_crown_extra_stellarswirl', charTalentTables.Anastasya.s3.p4)},
            {table: new StatTable('anastasya_triumph_stellarconduct', charTalentTables.Anastasya.s3.p5)},
            {table: new StatTable('anastasya_triumph_stellarswirl', charTalentTables.Anastasya.s3.p6)},
            {table: new StatTable('anastasya_evernight_stellarconduct', charTalentTables.Anastasya.s3.p7)},
            {table: new StatTable('anastasya_evernight_stellarswirl', charTalentTables.Anastasya.s3.p8)},
            {
                table: new StatTable('anastasya_doom_1_cryo', charTalentTables.Anastasya.s3.p9),
                hits: 5,
            },
            {table: new StatTable('anastasya_doom_1_stellarconduct', charTalentTables.Anastasya.s3.p10)},
            {table: new StatTable('anastasya_doom_1_stellarswirl', charTalentTables.Anastasya.s3.p11)},
            {table: new StatTable('anastasya_doom_2_stellarconduct', charTalentTables.Anastasya.s3.p12)},
            {table: new StatTable('anastasya_doom_2_stellarswirl', charTalentTables.Anastasya.s3.p13)},
            {table: new StatTable('anastasya_doom_3_stellarconduct', charTalentTables.Anastasya.s3.p14)},
            {table: new StatTable('anastasya_doom_3_stellarswirl', charTalentTables.Anastasya.s3.p15)},
            {
                unit: 'sec',
                table: new StatTable('anastasya_to_the_new_world_duration', charTalentTables.Anastasya.s3.p16),
            },
            {
                unit: 'sec',
                table: new StatTable('anastasya_evernight_duration', charTalentTables.Anastasya.s3.p17),
            },
            {
                unit: 'sec',
                table: new StatTable('cd', charTalentTables.Anastasya.s3.p18),
            },
            {
                unit: '',
                table: new StatTable('energy_cost', charTalentTables.Anastasya.s3.p19),
            },
        ],
    },
    links: [11490001, 11490002, 11490003, 11490004, 11500004, 11330003, 11190007],
});

const A1BaseCritDmg = 12;
const A4StellarSwirlBaseFactorBonus = 0.1;
const JubileeBasePer100Atk = 0.7;
const JubileeBaseCap = 14;
const C1CryoAtkPercent = 15;
const C1OtherMastery = 60;
const C1CasterShareMultiplier = 3;
const C2Elevation = 5;
const C2LoveCritDmg = 50;
const C2HonorDmgMultiplier = 1.3;
const C4AccoladesMultiplier = 1.3;
const C6LoveTriumphMultiplier = 2.0;
const C6LoveElevation = 10;
const C6HonorDoomMultiplier = 2.5;
const C6HonorElevation = 20;

const radianceSwirlName = 'anastasya_radiance_stellarswirl';
const blessingName = 'anastasya_blessing';
const accoladesName = 'anastasya_accolades';
const sealingName = 'anastasya_sealing_state';
const loveBurstName = 'anastasya_to_the_new_world';
const c2Name = 'anastasya_c2';
const c6Name = 'anastasya_c6';

const loveCond = () => new ConditionBooleanDropdownValue({
    name: blessingName,
    value: 'love',
    defaultValue: 'love',
});
const honorCond = () => new ConditionBooleanDropdownValue({
    name: blessingName,
    value: 'honor',
    defaultValue: 'love',
});

const radianceConductCond = () => new ConditionRadianceStellarGlimmer({
    conductName: 'polestar_field',
    swirlName: radianceSwirlName,
    mode: RADIANCE_STELLARCONDUCT,
});
const radianceSwirlCond = () => new ConditionRadianceStellarGlimmer({
    conductName: 'polestar_field',
    swirlName: radianceSwirlName,
    mode: RADIANCE_STELLARSWIRL,
});
const notRadianceSwirlCond = () => new ConditionNot([radianceSwirlCond()]);
const noRadianceCond = () => new ConditionAnd([
    new ConditionNot([radianceConductCond()]),
    new ConditionNot([radianceSwirlCond()]),
]);
const anyRadianceCond = () => new ConditionNot([noRadianceCond()]);

class FeatureMultiplierAnastasyaHonor extends FeatureMultiplier {
    getScalingMultiplier(data) {
        let multiplier = this.scalingMultiplier || 1;
        if (
            (data.settings.char_constellation || 0) >= 2
            && data.settings[blessingName] === 'honor'
            && data.settings[c2Name]
        ) {
            multiplier *= C2HonorDmgMultiplier;
        }
        return multiplier;
    }
}

class ConditionAnastasyaLoveBurst extends ConditionBooleanLevels {
    getLevel(settings) {
        // Character conditions run before constellation settings are applied.
        return super.getLevel({
            ...settings,
            char_skill_burst_bonus: Math.max(
                settings.char_skill_burst_bonus || 0,
                settings.char_constellation >= 3 ? 3 : 0,
            ),
        });
    }
}

// A1/C1/C4 Accolades: all CRIT DMG, ATK%, and EM bonuses write premod Actor
// properties (UNIQUE_Avatar_Anastasya_PermanentSkill_1 / Constellation_1_*).
class ConditionAnastasyaAccolades extends Condition {
    getData(settings) {
        const result = {
            settings: {},
            stats: new Stats(),
        };
        if (!this.isActive(settings)) {
            return result;
        }

        const receiver = receiverSettings(settings);
        const isSelf = receiver === settings || receiver.char_id === settings.char_id;
        const isReceiverCryo = receiver.char_element === 'cryo';
        const c1 = (settings.char_constellation || 0) >= 1;
        const c4Mult = (settings.char_constellation || 0) >= 4 ? C4AccoladesMultiplier : 1;
        const sealing = settings[sealingName] || '';

        const others = teammateElements(settings);
        const partySize = 1 + others.length;

        if (isSelf) {
            const otherCryo = others.filter((el) => el === 'cryo').length;
            const otherNonCryo = others.length - otherCryo;

            if (sealing === 'self_sealed') {
                if (c1) {
                    result.stats.add('crit_dmg', A1BaseCritDmg * c4Mult);
                    result.stats.add('atk_percent', C1CryoAtkPercent * c4Mult);
                }
            } else if (sealing === 'others_sealed') {
                result.stats.add('crit_dmg', A1BaseCritDmg * partySize * c4Mult);
                if (c1) {
                    result.stats.add('atk_percent', C1CryoAtkPercent * (1 + otherCryo) * c4Mult);
                    result.stats.add('mastery', C1OtherMastery * otherNonCryo * c4Mult);
                }
            } else {
                result.stats.add('crit_dmg', A1BaseCritDmg * c4Mult);
                if (c1) {
                    result.stats.add('atk_percent', C1CryoAtkPercent * c4Mult);
                }
            }
        } else if (sealing === 'self_sealed') {
            const unsealed = Math.max(1, partySize - 1);
            const shareBonus = c1 ? C1CasterShareMultiplier : 1;
            result.stats.add('crit_dmg', (A1BaseCritDmg + (A1BaseCritDmg * shareBonus) / unsealed) * c4Mult);
            if (c1) {
                const atkShare = (C1CryoAtkPercent * shareBonus) / unsealed;
                result.stats.add('atk_percent', ((isReceiverCryo ? C1CryoAtkPercent : 0) + atkShare) * c4Mult);
                if (!isReceiverCryo) {
                    result.stats.add('mastery', C1OtherMastery * c4Mult);
                }
            }
        } else if (sealing === 'others_sealed') {
            if (c1) {
                result.stats.add('crit_dmg', A1BaseCritDmg * c4Mult);
                if (isReceiverCryo) {
                    result.stats.add('atk_percent', C1CryoAtkPercent * c4Mult);
                } else {
                    result.stats.add('mastery', C1OtherMastery * c4Mult);
                }
            }
        } else {
            result.stats.add('crit_dmg', A1BaseCritDmg * c4Mult);
            if (c1) {
                if (isReceiverCryo) {
                    result.stats.add('atk_percent', C1CryoAtkPercent * c4Mult);
                } else {
                    result.stats.add('mastery', C1OtherMastery * c4Mult);
                }
            }
        }

        return result;
    }
}

// Stellar Jubilee: Immaculate Return — TEAM base Stellar Glimmer bonus from
// Anastasya's total ATK (0.7% per 100 ATK, cap 14%).
const jubileeBasePost = new PostEffectStatsAtk({
    receivers: RECEIVERS.TEAM,
    reads: CHANNELS.TOTAL,
    percent: new StatTable('stellarglimmer_multi', [JubileeBasePer100Atk / 100]),
    statCap: new ValueTable([JubileeBaseCap]),
});

function spearHonorMultiplier(tableName) {
    return new FeatureMultiplierAnastasyaHonor({
        leveling: 'char_skill_elemental',
        values: Talents.get('skill.' + tableName),
        scalingSource: 'constellation2',
    });
}

function burstHonorMultiplier(tableName, baseMultiplier = 1, scalingSource = 'constellation2') {
    return new FeatureMultiplierAnastasyaHonor({
        leveling: 'char_skill_burst',
        values: Talents.get('burst.' + tableName),
        scalingMultiplier: baseMultiplier,
        scalingSource: scalingSource,
    });
}

function spearStellarPair(index, conductTable, swirlTable) {
    return [
        new FeatureDamageStellarConduct({
            category: 'attack',
            name: `anastasya_spear_hit_${index}_stellarconduct`,
            element: 'cryo',
            multipliers: [spearHonorMultiplier(conductTable)],
            condition: new ConditionAnd([honorCond(), radianceConductCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'attack',
            name: `anastasya_spear_hit_${index}_stellarswirl`,
            element: 'cryo',
            multipliers: [spearHonorMultiplier(swirlTable)],
            condition: new ConditionAnd([honorCond(), radianceSwirlCond()]),
        }),
    ];
}

export const Anastasya = new DbObjectChar({
    name: 'anastasya',
    serializeId: 132,
    gameId: 10000149,
    iconClass: 'char-icon-anastasya',
    rarity: 5,
    element: 'cryo',
    weapon: 'bow',
    origin: 'snezhnaya',
    talents: Talents,
    statTable: charTables.Anastasya,
    features: [
        // Bow Normal & Aimed Attacks (Love / default mode)
        new FeatureDamageNormal({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_1'),
                }),
            ],
            condition: loveCond(),
        }),
        new FeatureDamageNormal({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_2'),
                }),
            ],
            condition: loveCond(),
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
            condition: loveCond(),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_4',
            hits: 3,
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_4'),
                }),
            ],
            condition: loveCond(),
        }),
        new FeatureDamageNormal({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.normal_hit_5'),
                }),
            ],
            condition: loveCond(),
        }),
        new FeatureDamageChargedAimed({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.aimed'),
                }),
            ],
            condition: loveCond(),
        }),
        new FeatureDamageChargedAimed({
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.charged_aimed'),
                }),
            ],
            condition: loveCond(),
        }),
        // Blessed Spear: Dolgomernoye Normal Attacks (Honor mode, scale with Skill level)
        new FeatureDamageNormal({
            name: 'normal_hit_1',
            element: 'cryo',
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_1')],
            condition: new ConditionAnd([honorCond(), noRadianceCond()]),
        }),
        ...spearStellarPair(1, 'anastasya_spear_hit_1_stellarconduct', 'anastasya_spear_hit_1_stellarswirl'),
        new FeatureDamageNormal({
            name: 'normal_hit_2',
            element: 'cryo',
            hits: 2,
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_2')],
            condition: new ConditionAnd([honorCond(), noRadianceCond()]),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_2',
            element: 'cryo',
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_2')],
            condition: new ConditionAnd([honorCond(), anyRadianceCond()]),
        }),
        ...spearStellarPair(2, 'anastasya_spear_hit_2_stellarconduct', 'anastasya_spear_hit_2_stellarswirl'),
        new FeatureDamageNormal({
            name: 'normal_hit_3',
            element: 'cryo',
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_3')],
            condition: new ConditionAnd([honorCond(), noRadianceCond()]),
        }),
        ...spearStellarPair(3, 'anastasya_spear_hit_3_stellarconduct', 'anastasya_spear_hit_3_stellarswirl'),
        new FeatureDamageNormal({
            name: 'normal_hit_4',
            element: 'cryo',
            hits: 3,
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_4')],
            condition: new ConditionAnd([honorCond(), noRadianceCond()]),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_4',
            element: 'cryo',
            hits: 2,
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_4')],
            condition: new ConditionAnd([honorCond(), anyRadianceCond()]),
        }),
        ...spearStellarPair(4, 'anastasya_spear_hit_4_stellarconduct', 'anastasya_spear_hit_4_stellarswirl'),
        new FeatureDamageNormal({
            name: 'normal_hit_5',
            element: 'cryo',
            hits: 3,
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_5')],
            condition: new ConditionAnd([honorCond(), noRadianceCond()]),
        }),
        new FeatureDamageNormal({
            name: 'normal_hit_5',
            element: 'cryo',
            hits: 2,
            multipliers: [spearHonorMultiplier('anastasya_spear_hit_5')],
            condition: new ConditionAnd([honorCond(), anyRadianceCond()]),
        }),
        ...spearStellarPair(5, 'anastasya_spear_hit_5_stellarconduct', 'anastasya_spear_hit_5_stellarswirl'),
        // Plunging Attacks
        new FeatureDamagePlungeCollision({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.plunge'),
                }),
            ],
        }),
        new FeatureDamagePlungeShockWave({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.plunge_low'),
                }),
            ],
        }),
        new FeatureDamagePlungeShockWave({
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_attack',
                    values: Talents.get('attack.plunge_high'),
                }),
            ],
        }),
        // Elemental Skill: Polestar's Divine Judgment
        new FeatureDamageSkill({
            name: 'anastasya_tap_skill',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.anastasya_tap_skill'),
                }),
            ],
        }),
        new FeatureDamageSkill({
            name: 'anastasya_hold_skill',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.anastasya_hold_skill'),
                }),
            ],
        }),
        new FeatureDamageSkill({
            name: 'anastasya_palestar_crown_cryo',
            element: 'cryo',
            hits: 2,
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.anastasya_palestar_crown_cryo'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), noRadianceCond()]),
        }),
        new FeatureDamageSkill({
            name: 'anastasya_palestar_crown_cryo',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.anastasya_palestar_crown_cryo'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), anyRadianceCond()]),
        }),
        new FeatureDamageStellarConduct({
            category: 'skill',
            name: 'anastasya_palestar_crown_stellarconduct',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.anastasya_palestar_crown_stellarconduct'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), radianceConductCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'skill',
            name: 'anastasya_palestar_crown_stellarswirl',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_elemental',
                    values: Talents.get('skill.anastasya_palestar_crown_stellarswirl'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), radianceSwirlCond()]),
        }),
        // Elemental Burst — Blessing of Love: To the New World
        new FeatureDamageBurst({
            name: 'anastasya_to_the_new_world_dmg',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_to_the_new_world_dmg'),
                }),
            ],
            condition: loveCond(),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_palestar_crown_extra_stellarconduct',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_palestar_crown_extra_stellarconduct'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), notRadianceSwirlCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_palestar_crown_extra_stellarswirl',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_palestar_crown_extra_stellarswirl'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), radianceSwirlCond()]),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_triumph_stellarconduct',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_triumph_stellarconduct'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), notRadianceSwirlCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_triumph_stellarswirl',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_triumph_stellarswirl'),
                }),
            ],
            condition: new ConditionAnd([loveCond(), radianceSwirlCond()]),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_c6_triumph_stellarconduct',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_triumph_stellarconduct'),
                    scalingMultiplier: C6LoveTriumphMultiplier,
                    scalingSource: 'constellation6',
                }),
            ],
            condition: new ConditionAnd([
                new ConditionConstellation({constellation: 6}),
                loveCond(),
                notRadianceSwirlCond(),
            ]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_c6_triumph_stellarswirl',
            element: 'cryo',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'char_skill_burst',
                    values: Talents.get('burst.anastasya_triumph_stellarswirl'),
                    scalingMultiplier: C6LoveTriumphMultiplier,
                    scalingSource: 'constellation6',
                }),
            ],
            condition: new ConditionAnd([
                new ConditionConstellation({constellation: 6}),
                loveCond(),
                radianceSwirlCond(),
            ]),
        }),
        // Elemental Burst — Blessing of Honor: The Evernight Yields to Dawn & Palestar Edict: Doom
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_evernight_stellarconduct',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_evernight_stellarconduct')],
            condition: new ConditionAnd([honorCond(), notRadianceSwirlCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_evernight_stellarswirl',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_evernight_stellarswirl')],
            condition: new ConditionAnd([honorCond(), radianceSwirlCond()]),
        }),
        // Doom 1-Hit Cryo slashes are tagged Elemental_Art (Skill DMG) in BinOutput
        new FeatureDamageSkill({
            category: 'burst',
            name: 'anastasya_doom_1_cryo',
            element: 'cryo',
            hits: 5,
            multipliers: [burstHonorMultiplier('anastasya_doom_1_cryo')],
            condition: honorCond(),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_doom_1_stellarconduct',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_1_stellarconduct')],
            condition: new ConditionAnd([honorCond(), notRadianceSwirlCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_doom_1_stellarswirl',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_1_stellarswirl')],
            condition: new ConditionAnd([honorCond(), radianceSwirlCond()]),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_doom_2_stellarconduct',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_2_stellarconduct')],
            condition: new ConditionAnd([honorCond(), notRadianceSwirlCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_doom_2_stellarswirl',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_2_stellarswirl')],
            condition: new ConditionAnd([honorCond(), radianceSwirlCond()]),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_doom_3_stellarconduct',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_3_stellarconduct')],
            condition: new ConditionAnd([honorCond(), notRadianceSwirlCond()]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_doom_3_stellarswirl',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_3_stellarswirl')],
            condition: new ConditionAnd([honorCond(), radianceSwirlCond()]),
        }),
        new FeatureDamageStellarConduct({
            category: 'burst',
            name: 'anastasya_c6_doom_3_stellarconduct',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_3_stellarconduct', C6HonorDoomMultiplier, 'constellation6')],
            condition: new ConditionAnd([
                new ConditionConstellation({constellation: 6}),
                honorCond(),
                notRadianceSwirlCond(),
            ]),
        }),
        new FeatureDamageStellarSwirl({
            category: 'burst',
            name: 'anastasya_c6_doom_3_stellarswirl',
            element: 'cryo',
            multipliers: [burstHonorMultiplier('anastasya_doom_3_stellarswirl', C6HonorDoomMultiplier, 'constellation6')],
            condition: new ConditionAnd([
                new ConditionConstellation({constellation: 6}),
                honorCond(),
                radianceSwirlCond(),
            ]),
        }),
        // Passive Value Display
        new FeaturePostEffectValue({
            category: 'other',
            name: 'anastasya_immaculate_return',
            postEffect: jubileeBasePost,
            format: 'percent',
        }),
    ],
    conditions: [
        new Condition({
            receivers: RECEIVERS.TEAM,
            settings: {
                allowed_stellarconduct: 1,
                allowed_stellarswirl: 1,
            },
        }),
        new ConditionBoolean({
            name: radianceSwirlName,
            serializeId: 1,
            title: 'talent_name.radiance_stellarswirl',
            description: 'talent_descr.anastasya_immaculate_return',
            rotation: 'self',
            condition: new ConditionNot([new ConditionTeam({condition: new ConditionBoolean({name: 'polestar_field'})})]),
        }),
        new ConditionDropdown({
            name: blessingName,
            serializeId: 2,
            title: 'talent_name.anastasya_polestars_divine_judgment',
            description: 'talent_descr.n11490001',
            rotation: 'self',
            dropdownClass: 'medium-text',
            separateControlLine: true,
            hideEmpty: true,
            defaultValue: 'love',
            values: [
                {
                    title_str: 'talent_name.anastasya_blessing_love',
                    value: 'love',
                    serializeId: 1,
                    conditions: [],
                },
                {
                    title_str: 'talent_name.anastasya_blessing_honor',
                    value: 'honor',
                    serializeId: 2,
                    conditions: [],
                },
            ],
        }),
        new ConditionAnastasyaLoveBurst({
            name: loveBurstName,
            serializeId: 3,
            receivers: RECEIVERS.TEAM,
            title: 'talent_name.anastasya_to_the_new_world',
            description: 'talent_descr.anastasya_to_the_new_world',
            levelSetting: 'char_skill_burst',
            rotation: 'self',
            stats: [
                Talents.getAlias('burst.anastasya_to_the_new_world_dmg_bonus', 'dmg_stellarglimmer'),
            ],
            condition: loveCond(),
        }),
        new ConditionBoolean({
            name: accoladesName,
            serializeId: 4,
            title: 'talent_name.anastasya_the_radiant_reign_of_night',
            description: 'talent_descr.anastasya_the_radiant_reign_of_night',
            info: {ascension: 1},
            rotation: 'self',
            condition: new ConditionAscensionChar({ascension: 1}),
        }),
        new ConditionDropdown({
            name: sealingName,
            serializeId: 5,
            title: 'talent_name.anastasya_sealing_state',
            description: 'talent_descr.n11490002',
            info: {ascension: 1},
            rotation: 'self',
            dropdownClass: 'medium-text',
            separateControlLine: true,
            hideInactive: true,
            values: [
                {
                    title_str: 'talent_name.anastasya_sealing_self',
                    value: 'self_sealed',
                    serializeId: 1,
                    conditions: [],
                },
                {
                    title_str: 'talent_name.anastasya_sealing_others',
                    value: 'others_sealed',
                    serializeId: 2,
                    conditions: [],
                },
            ],
            condition: new ConditionAnd([
                new ConditionAscensionChar({ascension: 1}),
                new ConditionBoolean({name: accoladesName}),
            ]),
        }),
        new ConditionAnastasyaAccolades({
            isHidden: true,
            receivers: RECEIVERS.TEAM,
            condition: new ConditionAnd([
                new ConditionAscensionChar({ascension: 1}),
                new ConditionBoolean({name: accoladesName}),
            ]),
        }),
        new ConditionStatic({
            receivers: RECEIVERS.TEAM,
            title: 'talent_name.anastasya_lament_for_the_lost',
            description: 'talent_descr.anastasya_lament_for_the_lost',
            info: {ascension: 4},
            settings: {
                stellarswirl_base_factor_bonus: A4StellarSwirlBaseFactorBonus,
                stellarswirl_vortex_min_level: 2,
            },
            condition: new ConditionAscensionChar({ascension: 4}),
        }),
        new ConditionStatic({
            title: 'talent_name.anastasya_immaculate_return',
            description: 'talent_descr.anastasya_immaculate_return',
        }),
    ],
    postEffects: [
        jubileeBasePost,
    ],
    constellation: new DbObjectConstellation([
        {
            conditions: [
                new ConditionStatic({
                    title: 'talent_name.anastasya_to_years_past_to_hearts_still_alight',
                    description: 'talent_descr.anastasya_to_years_past_to_hearts_still_alight',
                }),
            ],
        },
        {
            conditions: [
                new Condition({
                    isHidden: true,
                    receivers: RECEIVERS.TEAM,
                    stats: {
                        dmg_stellarglimmer_special: C2Elevation,
                    },
                }),
                // Game data: UNIQUE_Avatar_Anastasya_Constellation_2_MercyTeamBuff
                // uses ModifyNewElementReactionDamageMixin (hit-time CRIT DMG).
                new ConditionBoolean({
                    name: c2Name,
                    serializeId: 6,
                    title: 'talent_name.anastasya_to_winter_all_who_taste_its_bite',
                    description: 'talent_descr.anastasya_to_winter_all_who_taste_its_bite',
                    rotation: 'self',
                }),
                new Condition({
                    isHidden: true,
                    receivers: RECEIVERS.TEAM,
                    dynamic: true,
                    stats: {
                        crit_dmg_stellarglimmer: C2LoveCritDmg,
                    },
                    condition: new ConditionAnd([
                        loveCond(),
                        new ConditionBoolean({name: c2Name}),
                    ]),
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
                    title: 'talent_name.anastasya_to_tyrants_sing_the_rebels_choir',
                    description: 'talent_descr.anastasya_to_tyrants_sing_the_rebels_choir',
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
                new ConditionBoolean({
                    name: c6Name,
                    serializeId: 7,
                    title: 'talent_name.anastasya_look_up_a_dawn_unstained_shall_rise',
                    description: 'talent_descr.anastasya_look_up_a_dawn_unstained_shall_rise',
                    rotation: 'self',
                }),
                new Condition({
                    isHidden: true,
                    receivers: RECEIVERS.TEAM,
                    stats: {
                        dmg_stellarglimmer_special: C6LoveElevation,
                    },
                    condition: new ConditionAnd([
                        loveCond(),
                        new ConditionBoolean({name: c6Name}),
                    ]),
                }),
                new Condition({
                    isHidden: true,
                    stats: {
                        dmg_stellarglimmer_special: C6HonorElevation,
                    },
                    condition: new ConditionAnd([
                        honorCond(),
                        new ConditionBoolean({name: c6Name}),
                    ]),
                }),
            ],
        },
    ]),
    retiredParty: [
        [1, 'number'],
        [2, 'number'],
        [3, 'checkbox'],
        [4, 'checkbox'],
        [5, 'dropdown'],
        [6, 'checkbox'],
        [7, 'checkbox'],
        [8, 'checkbox'],
        [9, 'checkbox'],
        [10, 'checkbox'],
        [11, 'checkbox'],
        [12, 'checkbox'],
    ],
});
