/**
 * Declarative capture adapter rules for Artifact Sets (36 sets).
 *
 * Each entry is compiled by `buildRuleAdapter` (`../Rules.js`) and validated
 * against DB conditions and `HitTable.json` modifier indices by
 * `test/captureAdapterRules.test.js`.
 */
export const ARTIFACT_RULES = {
    ADayCarvedFromRisingWinds: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_6.3_MajoKai',
            mod: 'UNIQUE_Relic_MajoKaiBuff1#2',
            cond: 'set.a_day_carved_from_rising_winds_4',
        }],
    },

    ArchaicPetra: {
        minSetCount: 4,
        rules: [{
            kind: 'modDropdown',
            ability: 'Relic_ElementDmgUpAfterCrystalShield',
            cond: 'set_bonus.archaic_petra_4',
            mods: {
                'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamElectricBuff#0': 'electro',
                'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamFireBuff#1': 'pyro',
                'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamIceBuff#3': 'cryo',
                'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamWaterBuff#5': 'hydro',
            },
        }],
    },

    AubadeOfMorningstarAndMoon: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_6.3_Columbia',
            mod: [
                'UNIQUE_Relic_Columbia_OffStage#2',
                'UNIQUE_Relic_Columbia_OffStageMoon#3',
            ],
            cond: 'set.aubade_of_morningstar_and_moon_4',
        }],
    },

    Berserker: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_LowHPGainExtraCritRate',
            mod: 'UNIQUE_Relic_LowHPGainExtraCritRate#0',
            cond: 'set.berserker_4',
        }],
    },

    BloodstainedChivalry: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_KillEnhanceExtraAtk',
            mod: 'UNIQUE_Relic_KillEnhanceExtraAtk#0',
            cond: 'set.bloodstained_chivalry_4',
        }],
    },

    CelestialGift: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_6.6_Nicole',
            mod: 'UNIQUE_Relic_Nicole_TeamHandler#18',
            target: 'team',
            cond: 'set.celestial_gift_4',
        }],
    },

    CrimsonWitch: {
        minSetCount: 4,
        rules: [{
            kind: 'modCount',
            ability: 'Relic_ReactionFireEnhance',
            mod: 'UNIQUE_Relic_ReactionFireEnhance_Stack#1',
            max: 3,
            cond: 'set.crimson_witch_of_flames_4',
        }],
    },

    DeepwoodMemories: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_ReactionGrassEnhance',
            mod: 'UNIQUE_Relic_ReactionGrassEnhance_ApplyBuff#0',
            target: 'monster',
            cond: 'set.deepwood_memories_4',
        }],
    },

    DesertPavilionChronicle: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_ExtraAttackCauseSpeedAndDamage',
            mod: 'UNIQUE_Relic_ExtraAttackCauseSpeedAndDamage_Buff#0',
            cond: 'set.desert_pavilion_chronicle_4',
        }],
    },

    DisenchantmentInDeepShadow: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'TeamAbility_StarSuperconductor',
            mod: 'StarSuperconductor_Debuff#1',
            target: 'monster',
            cond: 'set.disenchantment_in_deep_shadow_4_2',
        }],
    },

    EpochalAdvent: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_7.3_Queen',
            mod: 'UNIQUE_Relic_7.3_Queen_Buff#2',
            cond: 'set.epochal_advent_4',
        }],
    },

    FlowerOfParadiseLost: {
        minSetCount: 4,
        rules: [{
            kind: 'modCount',
            ability: 'Relic_OvergrowReactionEnhance',
            mod: 'Relic_OvergrowReactionEnhance_Extra#2',
            max: 4,
            cond: 'set.flower_of_paradise_lost_4',
        }],
    },

    FragmentOfHarmonicWhimsy: {
        minSetCount: 4,
        rules: [{
            kind: 'modCount',
            ability: 'Relic_BuffWhenHPdebtsUpAndDown',
            mod: 'UNIQUE_Relic_BuffWhenHPdebtsUpAndDown_Buff#0',
            max: 3,
            cond: 'set.fragment_of_harmonic_whimsy_4',
        }],
    },

    GildedDreams: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_ElemMasteryGathering',
            mod: 'UNIQUE_ElemMasteryGathering#0',
            cond: 'set.gilded_dreams_4',
        }],
    },

    GoldenTroupe: {
        minSetCount: 4,
        rules: [{
            kind: 'gfv',
            key: '2043910717',
            threshold: 0.5,
            cond: 'set.golden_troupe_4',
        }],
    },

    HeartOfTheFurnace: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_7.0_StarSupport_4',
            mod: 'UNIQUE_Relic_7.0_StarSupport_4_SelfBuff#1',
            cond: 'set.heart_of_the_furnace_4',
        }],
    },

    HeartofDepth: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_WaterSkillEnhanceNormalAtkAndExtraAtk',
            mod: 'UNIQUE_Relic_WaterSkillEnhanceNormalAtkAndExtraAtk#0',
            cond: 'set.heart_of_depth_4',
        }],
    },

    HuskofOpulentDreams: {
        minSetCount: 4,
        rules: [{
            kind: 'modLevels',
            ability: 'Relic_RaiseDefenceAndRock',
            init: 0,
            cond: [
                'set.husk_of_opulent_dreams_4_def',
                'set.husk_of_opulent_dreams_4_geo',
            ],
            mods: {
                'UNIQUE_Relic_DefenderBuff1#1': 1,
                'UNIQUE_Relic_DefenderBuff2#2': 2,
                'UNIQUE_Relic_DefenderBuff3#3': 3,
                'UNIQUE_Relic_DefenderBuff4#4': 4,
            },
        }],
    },

    Instructor: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_ReactionGainExtraElemMasteryForTeam',
            mod: 'UNIQUE_ReactionGainExtraElemMasteryForTeam#0',
            target: 'anyMember',
            perReceiver: true,
            cond: 'set.instructor_4',
        }],
    },

    LongNightsOath: {
        minSetCount: 4,
        rules: [{
            kind: 'modCount',
            ability: 'Relic_FallingAttack_4',
            mod: 'Relic_FallingAttack_Buff#1',
            max: 5,
            cond: 'set.long_nights_oath_4',
        }],
    },

    MaidenBeloved: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_SkillEnhanceCured',
            mod: 'UNIQUE_Relic_SkillEnhanceCured#0',
            cond: 'set.maiden_beloved_4',
        }],
    },

    MarechausseeHunter: {
        minSetCount: 4,
        rules: [{
            kind: 'modCount',
            ability: 'Relic_BuffWhenHPUpAndDown',
            mod: 'UNIQUE_Relic_BuffWhenHPUpAndDown_Buff#0',
            max: 3,
            cond: 'set.marechaussee_hunter_4',
        }],
    },

    MartialArtist: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_SkillEnhanceNormalAtkAndExtraAtk',
            mod: 'UNIQUE_Relic_SkillEnhanceNormalAtkAndExtraAtk#0',
            cond: 'set.martial_artist_4',
        }],
    },

    NightOfTheSkysUnveiling: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_6.0_Carry',
            mod: [
                'Relic_6.0_Carry_Buff1#0',
                'Relic_6.0_Carry_Buff2#1',
            ],
            cond: 'set.night_of_the_skys_unveiling_4',
        }],
    },

    NighttimeWhispersInTheEchoingWoods: {
        minSetCount: 4,
        rules: [
            {
                kind: 'modBool',
                ability: 'Relic_CrystalShieldToRockDamageUp',
                mod: 'UNIQUE_Relic_CrystalShieldToRockDamageUp_Buff#0',
                cond: 'set.nighttime_whispers_in_the_echoing_woods_4_1',
            },
            {
                kind: 'modBool',
                ability: 'Relic_CrystalShieldToRockDamageUp',
                mod: 'UNIQUE_Relic_CrystalShieldToRockDamageUp_BuffUp#1',
                cond: 'set.nighttime_whispers_in_the_echoing_woods_4_2',
            },
        ],
    },

    NoblesseOblige: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_TeamAtkupAfterElementalBurst',
            mod: 'UNIQUE_Relic_TeamAtkupAfterElementalBurst#0',
            target: 'anyMember',
            perReceiver: true,
            cond: 'set.noblesse_oblige_4',
        }],
    },

    NymphsDream: {
        minSetCount: 4,
        rules: [{
            kind: 'modLevels',
            ability: 'Relic_Narcissus',
            init: 0,
            cond: 'set.nymphs_dream_4',
            mods: {
                'UNIQUE_Relic_Narcissus_Buff1#0': 1,
                'UNIQUE_Relic_Narcissus_Buff2#1': 2,
                'UNIQUE_Relic_Narcissus_Buff3#2': 3,
            },
        }],
    },

    PaleFlame: {
        minSetCount: 4,
        rules: [{
            kind: 'modLevels',
            ability: 'Relic_AttackUpWhenNormalAtkAndExtraAtkHit',
            init: 0,
            cond: 'set.pale_flame_4',
            mods: {
                'UNIQUE_Relic_AttackUpWhenNormalAtkAndExtraAtkHit_Buff1#1': 1,
                'UNIQUE_Relic_AttackUpWhenNormalAtkAndExtraAtkHit_Buff2#2': 2,
            },
        }],
    },

    ScarletProof: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_7.0_StarWind',
            mod: 'UNIQUE_Relic_7.0_StarWind_Buff#0',
            cond: 'set.scarlet_proof_4',
        }],
    },

    ScrollOfTheEmberedCitysHero: {
        minSetCount: 4,
        rules: [
            {
                kind: 'modBool',
                ability: 'Relic_NyxTime_4',
                mod: [
                    'UNIQUE_Relic_NyxTime_4_ElecBuff#1',
                    'UNIQUE_Relic_NyxTime_4_FireBuff#2',
                    'UNIQUE_Relic_NyxTime_4_GrassBuff#3',
                    'UNIQUE_Relic_NyxTime_4_IceBuff#4',
                    'UNIQUE_Relic_NyxTime_4_RockBuff#12',
                    'UNIQUE_Relic_NyxTime_4_WaterBuff#13',
                    'UNIQUE_Relic_NyxTime_4_WindBuff#14',
                ],
                cond: 'set.scroll_of_the_hero_of_cinder_city_4_1',
            },
            {
                kind: 'modBool',
                ability: 'Relic_NyxTime_4',
                mod: [
                    'UNIQUE_Relic_NyxTime_4_NyxElecBuff#5',
                    'UNIQUE_Relic_NyxTime_4_NyxFireBuff#6',
                    'UNIQUE_Relic_NyxTime_4_NyxGrassBuff#7',
                    'UNIQUE_Relic_NyxTime_4_NyxIceBuff#8',
                    'UNIQUE_Relic_NyxTime_4_NyxRockBuff#9',
                    'UNIQUE_Relic_NyxTime_4_NyxWaterBuff#10',
                    'UNIQUE_Relic_NyxTime_4_NyxWindBuff#11',
                ],
                cond: 'set.scroll_of_the_hero_of_cinder_city_4_2',
            },
        ],
    },

    ShimenawasReminiscence: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_NormalDamageUpIfCostEnergy',
            mod: 'UNIQUE_Relic_NormalDamageUpIfCostEnergy_Buff#0',
            cond: 'set.shimenawas_reminiscence_4',
        }],
    },

    SilkenMoonsSerenade: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_6.0_Support',
            mod: [
                'UNIQUE_Relic_6.0_Support_Buff1#1',
                'UNIQUE_Relic_6.0_Support_Buff2#2',
            ],
            target: 'anyMember',
            perReceiver: true,
            cond: 'set.silken_moons_serenade_4',
        }],
    },

    TenacityofMillelith: {
        minSetCount: 4,
        rules: [{
            kind: 'modBool',
            ability: 'Relic_ShieldCostUpWhenElementalArtHit',
            mod: 'UNIQUE_Relic_ShieldCostUpWhenElementalArtHit_Buff#1',
            target: 'anyMember',
            perReceiver: true,
            cond: 'set.tenacity_of_the_millelith_4',
        }],
    },

    UnfinishedReverie: {
        minSetCount: 4,
        rules: [{
            kind: 'modLevels',
            ability: 'Relic_CheckBuringDamageUp',
            init: 0,
            cond: 'set.unfinished_reverie_4',
            mods: {
                'UNIQUE_Relic_CheckBuringDamageUp_Buff1#0': 1,
                'UNIQUE_Relic_CheckBuringDamageUp_Buff2#1': 2,
                'UNIQUE_Relic_CheckBuringDamageUp_Buff3#2': 3,
                'UNIQUE_Relic_CheckBuringDamageUp_Buff4#3': 4,
                'UNIQUE_Relic_CheckBuringDamageUp_Buff5#4': 5,
            },
        }],
    },

    VermillionHereafter: {
        minSetCount: 4,
        rules: [
            {
                kind: 'modBool',
                ability: 'Relic_AttackUpWhenHPdown',
                mod: 'UNIQUE_Relic_AttackUp_BurstBuff#11',
                cond: 'set.vermillion_hereafter_4_burst',
            },
            {
                kind: 'modLevels',
                ability: 'Relic_AttackUpWhenHPdown',
                init: 0,
                cond: 'set.vermillion_hereafter_4_stacks',
                mods: {
                    'UNIQUE_Relic_AttackUpWhenHPdown_Buff1#0': 1,
                    'UNIQUE_Relic_AttackUpWhenHPdown_Buff2#2': 2,
                    'UNIQUE_Relic_AttackUpWhenHPdown_Buff3#3': 3,
                    'UNIQUE_Relic_AttackUpWhenHPdown_Buff4#4': 4,
                },
            },
        ],
    },

    ViridescentVenerer: {
        minSetCount: 4,
        rules: [{
            kind: 'modMulti',
            ability: 'Relic_ReactionWindEnhance',
            target: 'monster',
            cond: 'set.viridescent_venerer_4',
            mods: {
                'UNIQUE_Relic_ElementElecDefDown#0': 'electro',
                'UNIQUE_Relic_ElementFireDefDown#1': 'pyro',
                'UNIQUE_Relic_ElementIceDefDown#2': 'cryo',
                'UNIQUE_Relic_ElementWaterDefDown#3': 'hydro',
            },
        }],
    },

    DewflowersGlow: {
        minSetCount: 4,
        rules: [{
            kind: 'modCount',
            ability: 'Relic_Pari',
            mod: 'UNIQUE_Relic_Pari_Damage_Up_Sub#1',
            max: 5,
            cond: 'set.vourukashas_glow_4',
        }],
    },
};
