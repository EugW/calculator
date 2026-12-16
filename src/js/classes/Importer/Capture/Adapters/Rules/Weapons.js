/**
 * Declarative capture adapter rules for Weapons (55 weapons).
 *
 * Each entry is compiled by `buildRuleAdapter` (`../Rules.js`) and validated
 * against DB conditions and `HitTable.json` modifier indices by
 * `test/captureAdapterRules.test.js`.
 */
export const WEAPON_RULES = {
    // --- Bows ---
    AquaSimulacra: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Kirin',
            mod: 'UNIQUE_Bow_Kirin_Buff#0',
            cond: 'weapon_aqua_simulacra',
        }],
    },

    AstralVulturesCrimsonPlumage: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Qoyllorsnova',
            mod: 'Weapon_Bow_Qoyllorsnova_SwirlBuff#3',
            cond: 'astral_vultures_crimson_plumage',
        }],
    },

    ElegyfortheEnd: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Widsith',
            mod: 'UNIQUE_Weapon_Bow_Widsith_BowBuff#5',
            cond: 'weapon_elegy_for_the_end',
        }],
    },

    GoldenFrostboundOath: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Alkonost',
            mod: [
                'UNIQUE_Bow_Alkonost_Buff#1',
                'UNIQUE_Bow_Alkonost_Buff_Teammate#2',
            ],
            target: 'anyMember',
            perReceiver: true,
            cond: 'weapon_golden_frostbound_oath',
        }],
    },

    HuntersPath: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Ayus',
            mod: 'UNIQUE_Bow_Ayus_Buff#0',
            cond: 'weapon_hunters_path',
        }],
    },

    PolarStar: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Bow_Worldbane',
            init: 0,
            cond: 'weapon_polar_star',
            mods: {
                'UNIQUE_Bow_Worldbane_Buff1#1': 1,
                'UNIQUE_Bow_Worldbane_Buff2#2': 2,
                'UNIQUE_Bow_Worldbane_Buff3#3': 3,
                'UNIQUE_Bow_Worldbane_Buff4#4': 4,
            },
        }],
    },

    Silverdawn: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Ullr',
            mod: 'UNIQUE_Weapon_Bow_Ullr_Buff#0',
            cond: 'weapon_silverdawn',
        }],
    },

    SilvershowerHeartstrings: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Bow_Arcdange',
            init: 0,
            cond: 'weapon_silvershower_heartstrings',
            mods: {
                'UNIQUE_Bow_Arcdange_BUFF_1#0': 1,
                'UNIQUE_Bow_Arcdange_BUFF_2#1': 2,
                'UNIQUE_Bow_Arcdange_BUFF_3#2': 3,
            },
        }],
    },

    SongOfStillness: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Bow_Vorpal',
            mod: 'UNIQUE_Weapon_Bow_Vorpal_Buff#0',
            cond: 'weapon_song_of_stillness',
        }],
    },

    ThunderingPulse: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Bow_Narukami',
            init: 0,
            cond: 'weapon_thundering_pulse_2',
            mods: {
                'UNIQUE_Weapon_Bow_Narukami_Buff1#4': 1,
                'UNIQUE_Weapon_Bow_Narukami_Buff2#7': 2,
                'UNIQUE_Weapon_Bow_Narukami_Buff3#8': 3,
            },
        }],
    },

    // --- Catalysts ---
    CashflowSupervision: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Catalyst_Wheatley',
            init: 0,
            cond: 'weapon_cashflow_supervision',
            mods: {
                'UNIQUE_Catalyst_Wheatley_Buff_1#1': 1,
                'UNIQUE_Catalyst_Wheatley_Buff_2#2': 2,
                'UNIQUE_Catalyst_Wheatley_Buff_3#3': 3,
            },
        }],
    },

    CranesEchoingCall: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_MountainGale',
            mod: 'UNIQUE_Weapon_Catalyst_MountainGale_Buff#0',
            cond: 'weapon_cranes_echoing_call',
        }],
    },

    HakushinRing: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_Bakufu',
            mod: [
                'UNIQUE_Catalyst_Bakufu_ElecBuff#0',
                'UNIQUE_Catalyst_Bakufu_FireBuff#2',
                'UNIQUE_Catalyst_Bakufu_GrassBuff#4',
                'UNIQUE_Catalyst_Bakufu_IceBuff#6',
                'UNIQUE_Catalyst_Bakufu_RockBuff#8',
                'UNIQUE_Catalyst_Bakufu_WaterBuff#10',
                'UNIQUE_Catalyst_Bakufu_WindBuff#12',
            ],
            cond: 'weapon_white_dragon_ring',
        }],
    },

    JadefallsSplendor: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_Morax',
            mod: 'UNIQUE_Weapon_Catalyst_Morax_Buff#0',
            cond: 'weapon_jadefalls_splendor',
        }],
    },

    KagurasVerity: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Catalyst_Narukami',
            cond: 'weapon_kaguras_verity',
            mods: {
                'UNIQUE_Catalyst_Narukami_Buff_1#0': 1,
                'UNIQUE_Catalyst_Narukami_Buff_2#1': 2,
                'UNIQUE_Catalyst_Narukami_Buff_3#2': 3,
            },
        }],
    },

    LostPrayer: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Catalyst_Legend_Fourwinds',
            init: 0,
            cond: 'weapon_lost_prayer',
            mods: {
                'UNIQUE_Catalyst_FourwindsBuff1#1': 1,
                'UNIQUE_Catalyst_FourwindsBuff2#2': 2,
                'UNIQUE_Catalyst_FourwindsBuff3#3': 3,
                'UNIQUE_Catalyst_FourwindsBuff4#4': 4,
            },
        }],
    },

    MemoryOfDust: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Catalyst_Kunwu_DamageUpWithShield',
            init: 0,
            cond: 'weapon_memory_of_dust',
            mods: {
                'UNIQUE_Weapon_Catalyst_Kunwu_HasShieldBuff_Level01#7': 1,
                'UNIQUE_Weapon_Catalyst_Kunwu_HasShieldBuff_Level02#8': 2,
                'UNIQUE_Weapon_Catalyst_Kunwu_HasShieldBuff_Level03#9': 3,
                'UNIQUE_Weapon_Catalyst_Kunwu_HasShieldBuff_Level04#10': 4,
                'UNIQUE_Weapon_Catalyst_Kunwu_HasShieldBuff_Level05#11': 5,
                'UNIQUE_Weapon_Catalyst_Kunwu_NoShieldBuff_Level01#14': 1,
                'UNIQUE_Weapon_Catalyst_Kunwu_NoShieldBuff_Level02#15': 2,
                'UNIQUE_Weapon_Catalyst_Kunwu_NoShieldBuff_Level03#16': 3,
                'UNIQUE_Weapon_Catalyst_Kunwu_NoShieldBuff_Level04#17': 4,
                'UNIQUE_Weapon_Catalyst_Kunwu_NoShieldBuff_Level05#18': 5,
            },
        }],
    },

    MorningHibernation: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_SakuraFan',
                mod: 'UNIQUE_Catalyst_SakuraFan_Buff1#1',
                cond: 'weapon_morning_hibernation_1',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_SakuraFan',
                mod: 'UNIQUE_Catalyst_SakuraFan_Buff2#2',
                cond: 'weapon_morning_hibernation_2',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_SakuraFan',
                mod: 'UNIQUE_Catalyst_SakuraFan_Buff3#3',
                cond: 'weapon_morning_hibernation_3',
            },
        ],
    },

    NightweaversLookingGlass: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_MenulisRing',
                mod: 'Catalyst_MenulisRing_AddGV1#3',
                cond: 'weapon_nightweavers_looking_glass',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_MenulisRing',
                mod: 'Catalyst_MenulisRing_AddGV2#4',
                cond: 'weapon_nightweavers_looking_glass_2',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_MenulisRing',
                mod: 'UNIQUE_Catalyst_MenulisRing_TeamBuff#7',
                cond: 'weapon_nightweavers_looking_glass_3',
            },
        ],
    },

    NocturnesCurtainCall: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_Brisingamen',
            mod: 'Weapon_Catalyst_Brisingamen_Buff#0',
            cond: 'weapon_nocturnes_curtain_call',
        }],
    },

    ReliquaryOfTruth: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_Sistrum',
                mod: 'UNIQUE_Catalyst_Sistrum_MasteryUpBuff#3',
                cond: 'weapon_reliquary_of_truth',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_Sistrum',
                mod: 'UNIQUE_Catalyst_Sistrum_CritDamageUpBuff#0',
                cond: 'weapon_reliquary_of_truth_2',
            },
        ],
    },

    SacrificialJade: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_Yue',
            mod: 'UNIQUE_Weapon_Catalyst_Yue_Buff#0',
            cond: 'weapon_sacrificial_jade',
        }],
    },

    SolarPearl: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_NormalAttackAndSkillAttack',
                mod: 'UNIQUE_Catalyst_SkillUp#2',
                cond: 'weapon_solar_pearl_1',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_NormalAttackAndSkillAttack',
                mod: 'UNIQUE_Catalyst_NormalAttackUp#1',
                cond: 'weapon_solar_pearl_2',
            },
        ],
    },

    StarcallersWatch: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_Figurines',
            mod: 'UNIQUE_Weapon_Catalyst_Figurines_Buff_Self#2',
            cond: 'weapon_starcallers_watch',
        }],
    },

    SurfingTime: {
        rules: [{
            kind: 'gfv',
            key: '_ABILITY_Weapon_Catalyst_MechaPufferfish_Level',
            min: 0,
            max: 4,
            cond: 'weapon_surfing_time',
        }],
    },

    TomeoftheEternalFlow: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Catalyst_Iudex',
            init: 0,
            cond: 'weapon_tome_of_the_eternal_flow',
            mods: {
                'UNIQUE_Catalyst_Iudex_Buff_1#1': 1,
                'UNIQUE_Catalyst_Iudex_Buff_2#2': 2,
                'UNIQUE_Catalyst_Iudex_Buff_3#3': 3,
            },
        }],
    },

    VividNotions: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_VaresaTransformer',
                mod: 'Weapon_Catalyst_VaresaTransformer_BuffA#0',
                cond: 'weapon_vivid_notions_3_1',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_VaresaTransformer',
                mod: 'Weapon_Catalyst_VaresaTransformer_BuffB#2',
                cond: 'weapon_vivid_notions_3_2',
            },
        ],
    },

    WanderingEvenstar: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Catalyst_Pleroma',
            mod: 'Catalyst_Pleroma_Buff_Self#1',
            cond: 'weapon_desert_pavilion',
        }],
    },

    Widsith: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_RandomBuff',
                mod: 'UNIQUE_Do#0',
                cond: 'weapon_widsith_1',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_RandomBuff',
                mod: 'UNIQUE_Re#4',
                cond: 'weapon_widsith_2',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Catalyst_RandomBuff',
                mod: 'UNIQUE_Mi#1',
                cond: 'weapon_widsith_3',
            },
        ],
    },

    // --- Claymores ---
    ATeaspoonOfTranscendence: {
        rules: [{
            kind: 'modCount',
            ability: 'Weapon_Claymore_CrystallineSword',
            mod: 'UNIQUE_Weapon_Claymore_CrystallineSword_ExtraBuff#1',
            max: 3,
            init: false,
            cond: 'weapon_a_teaspoon_of_transcendence',
        }],
    },

    AThousandBlazingSuns: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Claymore_RadianceSword',
            mod: 'UNIQUE_Weapon_Claymore_RadianceSword_Buff#0',
            cond: 'weapon_a_thousand_blazing_suns',
        }],
    },

    BeaconOfTheReedSea: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Claymore_Deshret',
            init: 0,
            cond: 'beacon_of_the_reed_sea',
            mods: {
                'UNIQUE_Claymore_Deshret_StackEff1#4': 1,
                'UNIQUE_Claymore_Deshret_StackEff2#5': 2,
            },
        }],
    },

    BlazingLionfang: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Claymore_NatlanEventVennessa',
            mod: 'UNIQUE_Weapon_Claymore_NatlanEventVennessa_Buff#0',
            cond: 'weapon_blazing_lionfang',
        }],
    },

    GestOfTheMightyWolf: {
        rules: [{
            kind: 'modCount',
            ability: 'Weapon_Claymore_EnsisAquilonis',
            mod: 'Weapon_Claymore_EnsisAquilonis_Buff#3',
            max: 4,
            cond: 'weapon_gest_of_the_mighty_wolf',
        }],
    },

    MakhairaAquamarine: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Claymore_Pleroma',
            mod: 'Claymore_Pleroma_Buff_Self#1',
            cond: 'weapon_desert_pavilion',
        }],
    },

    MountainKingsFang: {
        rules: [{
            kind: 'modCount',
            ability: 'Weapon_Claymore_EmeraldSword',
            mod: 'Weapon_Claymore_EmeraldSword_Buff#1',
            max: 6,
            cond: 'weapon_mountain_kings_fang',
        }],
    },

    SerpentSpine: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Claymore_Berserker',
            init: 0,
            cond: 'weapon_serpent_spine',
            mods: {
                'UNIQUE_Claymore_BerserkerBuff1#1': 1,
                'UNIQUE_Claymore_BerserkerBuff2#2': 2,
                'UNIQUE_Claymore_BerserkerBuff3#3': 3,
                'UNIQUE_Claymore_BerserkerBuff4#4': 4,
                'UNIQUE_Claymore_BerserkerBuff5#5': 5,
            },
        }],
    },

    SongofBrokenPines: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Claymore_Widsith',
            mod: 'UNIQUE_Weapon_Claymore_Widsith_ClaymoreBuff#7',
            cond: 'weapon_song_of_broken_pines',
        }],
    },

    TalkingStick: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Claymore_BeastTamer',
                mod: 'UNIQUE_Claymore_BeastTamer_Fire_Buff#5',
                cond: 'weapon_talking_stick_1',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Claymore_BeastTamer',
                mod: 'UNIQUE_Claymore_BeastTamer_Other_Buff#6',
                cond: 'weapon_talking_stick_2',
            },
        ],
    },

    TidalShadow: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Claymore_Vorpal',
            mod: 'UNIQUE_Weapon_Claymore_Vorpal_Buff#0',
            cond: 'weapon_tidal_shadow',
        }],
    },

    TorrentsOfSpring: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Claymore_Anchor',
                mod: 'UNIQUE_Weapon_Claymore_Anchor_CommandBuff_OnSelf#1',
                cond: 'weapon_torrents_of_spring',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Claymore_Anchor',
                mod: 'UNIQUE_Weapon_Claymore_Anchor_EnhancedAttackBuff#3',
                cond: 'weapon_torrents_of_spring_enhanced',
            },
        ],
    },

    Unforged: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Claymore_Kunwu_DamageUpWithShield',
            init: 0,
            cond: 'weapon_unforged',
            mods: {
                'UNIQUE_Weapon_Claymore_Kunwu_HasShieldBuff_Level01#7': 1,
                'UNIQUE_Weapon_Claymore_Kunwu_HasShieldBuff_Level02#8': 2,
                'UNIQUE_Weapon_Claymore_Kunwu_HasShieldBuff_Level03#9': 3,
                'UNIQUE_Weapon_Claymore_Kunwu_HasShieldBuff_Level04#10': 4,
                'UNIQUE_Weapon_Claymore_Kunwu_HasShieldBuff_Level05#11': 5,
                'UNIQUE_Weapon_Claymore_Kunwu_NoShieldBuff_Level01#14': 1,
                'UNIQUE_Weapon_Claymore_Kunwu_NoShieldBuff_Level02#15': 2,
                'UNIQUE_Weapon_Claymore_Kunwu_NoShieldBuff_Level03#16': 3,
                'UNIQUE_Weapon_Claymore_Kunwu_NoShieldBuff_Level04#17': 4,
                'UNIQUE_Weapon_Claymore_Kunwu_NoShieldBuff_Level05#18': 5,
            },
        }],
    },

    Verdict: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Claymore_GoldenVerdict',
            init: 0,
            cond: 'weapon_verdict',
            mods: {
                'UNIQUE_Claymore_GoldenVerdict_Driver_EArt_Damage_Up_1#6': 1,
                'UNIQUE_Claymore_GoldenVerdict_Driver_EArt_Damage_Up_2#7': 2,
            },
        }],
    },

    WolfsGravestone: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Claymore_Legend_Wolfmound',
            mod: 'UNIQUE_Claymore_Legend_Wolfmound#0',
            cond: 'weapon_wolfs_gravestone',
        }],
    },

    // --- Polearms ---
    BloodsoakedRuins: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_TummaLyhty',
                mod: 'UNIQUE_Pole_TummaLyhty_MoonShockBuff#1',
                cond: 'weapon_bloodsoaked_ruins',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_TummaLyhty',
                mod: 'UNIQUE_Pole_TummaLyhty_CritHurt#0',
                cond: 'weapon_bloodsoaked_ruins_2',
            },
        ],
    },

    CalamityQueller: {
        rules: [
            {
                kind: 'modLevels',
                ability: 'Weapon_Pole_Santika',
                init: 0,
                cond: 'weapon_calamity_queller',
                mods: {
                    'UNIQUE_Pole_Santika_AttackUp1#0': 1,
                    'UNIQUE_Pole_Santika_AttackUp1_OffStage#1': 1,
                    'UNIQUE_Pole_Santika_AttackUp2#2': 2,
                    'UNIQUE_Pole_Santika_AttackUp2_OffStage#3': 2,
                    'UNIQUE_Pole_Santika_AttackUp3#4': 3,
                    'UNIQUE_Pole_Santika_AttackUp3_OffStage#5': 3,
                    'UNIQUE_Pole_Santika_AttackUp4#6': 4,
                    'UNIQUE_Pole_Santika_AttackUp4_OffStage#7': 4,
                    'UNIQUE_Pole_Santika_AttackUp5#8': 5,
                    'UNIQUE_Pole_Santika_AttackUp5_OffStage#9': 5,
                    'UNIQUE_Pole_Santika_AttackUp6#10': 6,
                    'UNIQUE_Pole_Santika_AttackUp6_OffStage#11': 6,
                },
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Santika',
                mod: 'UNIQUE_Pole_Santika_Buff_OffStage#12',
                cond: 'weapon_calamity_queller_off_field',
            },
        ],
    },

    Deathmatch: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Pole_Dual',
            mod: 'UNIQUE_Pole_Dual_AtkDef#3',
            cond: 'weapon_deathmatch',
        }],
    },

    DisasterAndRemorse: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Carbine',
                mod: 'UNIQUE_Weapon_Pole_Carbine_NormalExtra_Buff#6',
                cond: 'weapon_disaster_and_remorse_unforgivable',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Carbine',
                mod: 'UNIQUE_Weapon_Pole_Carbine_ArtBurst_Buff#3',
                cond: 'weapon_disaster_and_remorse_irreparable',
            },
        ],
    },

    FracturedHalo: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Perdix',
                mod: 'UNIQUE_Weapon_Pole_Perdix_Base#0',
                cond: 'weapon_fractured_halo',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Perdix',
                mod: 'UNIQUE_Weapon_Pole_Perdix_Extra#1',
                cond: 'weapon_fractured_halo_2',
            },
        ],
    },

    GrasscuttersLight: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Pole_Narukami',
            mod: 'UNIQUE_Weapon_Pole_Narukami_ChargeUp#2',
            cond: 'weapon_grasscutters_light',
        }],
    },

    LumidouceElegy: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Pole_Muguet',
            init: 0,
            cond: 'weapon_lumidouce_elegy',
            mods: {
                'UNIQUE_Weapon_Pole_Muguet_Buff1#1': 1,
                'UNIQUE_Weapon_Pole_Muguet_Buff2#2': 2,
            },
        }],
    },

    PrimordialJadeWingedSpear: {
        rules: [{
            kind: 'gfv',
            key: '_ABILITY_Pole_13502_AttackBuffLevel',
            min: 0,
            max: 7,
            cond: 'primordial_jade_winged_spear',
        }],
    },

    StaffOfScarletSands: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Pole_Deshret',
            init: 0,
            cond: 'weapon_staff_of_the_scarlet_sands',
            mods: {
                'UNIQUE_Pole_Deshret_StackEff1#4': 1,
                'UNIQUE_Pole_Deshret_StackEff2#5': 2,
                'UNIQUE_Pole_Deshret_StackEff3#6': 3,
            },
        }],
    },

    StaffofHoma: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Pole_Homa_MaxHpToAtk',
            mod: 'UNIQUE_Pole_Homa_MaxHpToAtk_Extra_Buff#2',
            cond: 'weapon_staff_of_homa',
        }],
    },

    SymphonistofScents: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Trident',
                mod: 'UNIQUE_Weapon_Pole_Trident_OffStage#3',
                cond: 'symphonist_of_scents_2',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Pole_Trident',
                mod: 'UNIQUE_Weapon_Pole_Trident_HealBuff#1',
                cond: 'symphonist_of_scents_3',
            },
        ],
    },

    VortexVanquisher: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Pole_Kunwu_DamageUpWithShield',
            init: 0,
            cond: 'weapon_vortex_vanquisher',
            mods: {
                'UNIQUE_Weapon_Pole_Kunwu_HasShieldBuff_Level01#7': 1,
                'UNIQUE_Weapon_Pole_Kunwu_HasShieldBuff_Level02#8': 2,
                'UNIQUE_Weapon_Pole_Kunwu_HasShieldBuff_Level03#9': 3,
                'UNIQUE_Weapon_Pole_Kunwu_HasShieldBuff_Level04#10': 4,
                'UNIQUE_Weapon_Pole_Kunwu_HasShieldBuff_Level05#11': 5,
                'UNIQUE_Weapon_Pole_Kunwu_NoShieldBuff_Level01#14': 1,
                'UNIQUE_Weapon_Pole_Kunwu_NoShieldBuff_Level02#15': 2,
                'UNIQUE_Weapon_Pole_Kunwu_NoShieldBuff_Level03#16': 3,
                'UNIQUE_Weapon_Pole_Kunwu_NoShieldBuff_Level04#17': 4,
                'UNIQUE_Weapon_Pole_Kunwu_NoShieldBuff_Level05#18': 5,
            },
        }],
    },

    // --- Swords ---
    Absolution: {
        rules: [{
            kind: 'modCount',
            ability: 'Weapon_Sword_Estoc',
            mod: 'UNIQUE_Sword_Estoc_Buff#0',
            max: 3,
            cond: 'weapon_absolution',
        }],
    },

    AlleyFlash: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Outlaw',
            mod: 'UNIQUE_Sword_Outlaw_Buff#2',
            cond: 'weapon_alley_flash',
        }],
    },

    AthameArtis: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Motsognir',
            mod: [
                'UNIQUE_Sword_Motsognir_Attack_Up_OnCaster#1',
                'UNIQUE_Sword_Motsognir_Attack_Up_OnCaster_Hexenzirkel#2',
            ],
            cond: 'weapon_athame_artis',
        }],
    },

    Azurelight: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Sword_OuterSword',
                mod: 'UNIQUE_Sword_OuterSword_Skill#0',
                cond: 'weapon_azurelight_1',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Sword_OuterSword',
                mod: 'UNIQUE_Sword_OuterSword_SkillBuff#1',
                cond: 'weapon_azurelight_2',
            },
        ],
    },

    BeyondTheChrysalis: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Weapon_Sword_Samosvist',
                mod: 'UNIQUE_Samosvist_CritDmg#0',
                cond: 'weapon_beyond_the_chrysalis_winds_of_devotion',
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Sword_Samosvist',
                mod: 'UNIQUE_Samosvist_StarSwirl#3',
                cond: 'weapon_beyond_the_chrysalis_winds_of_defiance',
            },
        ],
    },

    DarkIronSword: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_AttacktUpAfterReaction',
            mod: 'UNIQUE_Sword_AttacktUpAfterReaction#0',
            cond: 'weapon_dark_iron_sword',
        }],
    },

    FreedomSworn: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Widsith',
            mod: 'UNIQUE_Weapon_Sword_Widsith_SwordBuff#7',
            cond: 'weapon_freedom_sworn',
        }],
    },

    HaranGeppakuFutsu: {
        rules: [{
            kind: 'gfv',
            key: '_ABILITY_Weapon_Sword_Amenoma_Level',
            min: 0,
            max: 2,
            cond: 'haran_geppaku_futsu',
        }],
    },

    IronSting: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Sword_AttackGainFullDamgeUpBuff',
            init: 0,
            cond: 'weapon_iron_sting',
            mods: {
                'UNIQUE_Sword_AttackGainFullDamgeUpBuff1#0': 1,
                'UNIQUE_Sword_AttackGainFullDamgeUpBuff2#1': 2,
            },
        }],
    },

    KeyofKhajNisut: {
        rules: [
            {
                kind: 'gfv',
                key: '3231113212',
                min: 0,
                max: 3,
                cond: 'weapon_key_of_khaj_nisut',
            },
            {
                kind: 'effectSnapshot',
                ability: 'Weapon_Sword_Deshret',
                mod: 'UNIQUE_Sword_Deshret_MasteryUp_Team#6',
                effectKey: 'team_em',
            },
            {
                kind: 'effectSnapshot',
                ability: 'Weapon_Sword_Deshret',
                mod: 'UNIQUE_Sword_Deshret_Stack_MasteryUp#7',
                effectKey: 'self_em',
            },
        ],
    },

    LightbearingMoonshard: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_SilverwareSaw',
            mod: 'UNIQUE_Weapon_Sword_SilverwareSaw_Property#1',
            cond: 'weapon_lightbearing_moonshard',
        }],
    },

    LightofFoliarIncision: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Ayus',
            mod: 'UNIQUE_Sword_Ayus_Buff#0',
            cond: 'weapon_light_of_foliar_incision',
        }],
    },

    MistsplitterReforged: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Sword_Narukami',
            init: 0,
            cond: 'weapon_mistsplitters_reforged',
            mods: {
                'UNIQUE_Weapon_Sword_Narukami_Buff1#5': 1,
                'UNIQUE_Weapon_Sword_Narukami_Buff2#8': 2,
                'UNIQUE_Weapon_Sword_Narukami_Buff3#9': 3,
            },
        }],
    },

    PeakPatrolSong: {
        rules: [
            {
                kind: 'modLevels',
                ability: 'Weapon_Sword_XochitlsTube',
                init: 0,
                cond: 'weapon_peak_patrol_song',
                mods: {
                    'Weapon_Sword_XochitlsTube_Buff_1#2': 1,
                    'Weapon_Sword_XochitlsTube_Buff_2#3': 2,
                },
            },
            {
                kind: 'modBool',
                ability: 'Weapon_Sword_XochitlsTube',
                mod: 'UNIQUE_Weapon_Sword_XochitlsTube_TeamBuff#0',
                cond: 'weapon_peak_patrol_song_2',
            },
        ],
    },

    SkyriderSword: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_MoveSpeedAfterULT',
            mod: 'UNIQUE_Sword_MoveSpeedAfterULT#0',
            cond: 'weapon_skyrider_sword',
        }],
    },

    SkywardBlade: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Legend_Dvalin',
            mod: 'UNIQUE_Sword_Legend_Dvalin#0',
            cond: 'weapon_skyward_blade',
        }],
    },

    SplendorOfStillWaters: {
        rules: [
            {
                kind: 'modLevels',
                ability: 'Weapon_Sword_Regalis',
                init: 0,
                cond: 'weapon_splendor_of_tranquil_waters',
                mods: {
                    'Weapon_Sword_Regalis_SelfBuff1#1': 1,
                    'Weapon_Sword_Regalis_SelfBuff2#2': 2,
                    'Weapon_Sword_Regalis_SelfBuff3#3': 3,
                },
            },
            {
                kind: 'modCount',
                ability: 'Weapon_Sword_Regalis',
                mod: 'Weapon_Sword_Regalis_TeamAvatar_Buff#6',
                max: 2,
                cond: 'weapon_splendor_of_tranquil_waters_2',
            },
        ],
    },

    SummitShaper: {
        rules: [{
            kind: 'modLevels',
            ability: 'Weapon_Sword_Kunwu_DamageUpWithShield',
            init: 0,
            cond: 'weapon_unforged',
            mods: {
                'UNIQUE_Weapon_Sword_Kunwu_HasShieldBuff_Level01#7': 1,
                'UNIQUE_Weapon_Sword_Kunwu_HasShieldBuff_Level02#8': 2,
                'UNIQUE_Weapon_Sword_Kunwu_HasShieldBuff_Level03#9': 3,
                'UNIQUE_Weapon_Sword_Kunwu_HasShieldBuff_Level04#10': 4,
                'UNIQUE_Weapon_Sword_Kunwu_HasShieldBuff_Level05#11': 5,
                'UNIQUE_Weapon_Sword_Kunwu_NoShieldBuff_Level01#14': 1,
                'UNIQUE_Weapon_Sword_Kunwu_NoShieldBuff_Level02#15': 2,
                'UNIQUE_Weapon_Sword_Kunwu_NoShieldBuff_Level03#16': 3,
                'UNIQUE_Weapon_Sword_Kunwu_NoShieldBuff_Level04#17': 4,
                'UNIQUE_Weapon_Sword_Kunwu_NoShieldBuff_Level05#18': 5,
            },
        }],
    },

    UrakuMisugiri: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Needle',
            mod: 'Weapon_Sword_Needle_Enhance#0',
            cond: 'weapon_uraku_misugiri',
        }],
    },

    WhitelakeFrostfeather: {
        rules: [{
            kind: 'modCount',
            ability: 'Weapon_Sword_Odette',
            mod: 'UNIQUE_Weapon_Sword_Odette_Overture#3',
            max: 3,
            cond: 'weapon_whitelake_frostfeather',
        }],
    },

    WolfFang: {
        rules: [
            {
                kind: 'modCount',
                ability: 'Weapon_Sword_Boreas',
                mod: 'UNIQUE_Sword_Boreas_Art_Crit_Up#2',
                max: 4,
                cond: 'weapon_wolf_fang_1',
            },
            {
                kind: 'modCount',
                ability: 'Weapon_Sword_Boreas',
                mod: 'UNIQUE_Sword_Boreas_Burst_Crit_Up#3',
                max: 4,
                cond: 'weapon_wolf_fang_2',
            },
        ],
    },

    XiphosMoonlight: {
        rules: [{
            kind: 'modBool',
            ability: 'Weapon_Sword_Pleroma',
            mod: 'Sword_Pleroma_Buff_Self#1',
            cond: 'whisper_of_the_jinn',
        }],
    },
};
