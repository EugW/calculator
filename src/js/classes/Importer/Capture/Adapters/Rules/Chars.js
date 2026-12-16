/**
 * Declarative capture adapter rules for Characters (22 characters).
 *
 * Each entry is compiled by `buildRuleAdapter` (`../Rules.js`) and validated
 * against DB conditions, rotation features, and `HitTable.json` modifier
 * indices by `test/captureAdapterRules.test.js`.
 */
export const CHAR_RULES = {
    Baizhu: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Baizhuer_Heal_ControlAbiilty',
                mod: 'UNIQUE_Baizhuer_MasteryBuff#2',
                target: 'anyMember',
                cond: 'baizhu_all_things_are_of_the_earth',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Baizhuer_ElementalBurst',
                mod: 'UNIQUE_Baizhuer_ElementalBurst_Talent4Buff#8',
                cond: 'baizhu_ancient_art_of_perception',
            },
        ],
    },

    Bennet: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Bennett_ElementalBurst_Gadget',
                mod: 'UNIQUE_WarmField_AttackUp#2',
                target: 'anyMember',
                cond: 'bennet_fantastic_voyage',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Bennett_Talent_Capacitor',
                mod: 'Capacitor_EnergyGain_Up#0',
                cond: 'bennet_impasse_conqueror',
            },
        ],
    },

    Chevreuse: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Chevreuse_Buff',
                mod: 'UNIQUE_Chevreuse_Resistance_Reduce#4',
                target: 'monster',
                cond: 'chevreuse_tactics',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Chevreuse_ElementalArt_Shoot',
                mod: 'UNIQUE_Avatar_Chevreuse_Damage_Up#0',
                cond: 'chevreuse_force_coordination',
            },
            {
                kind: 'modCount',
                ability: 'Avatar_Chevreuse_ElementalArt',
                mod: 'UNIQUE_Avatar_Chevreuse_Talent6_Up#10',
                max: 3,
                cond: 'chevreuse_in_pursuit',
            },
        ],
    },

    Chiori: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Chiori_PermanentSkill_2_OnCreateRockGadget',
                mod: 'Avatar_Chiori_PermanentSkill_2_OnCreateRockGadget_Buff#2',
                cond: 'chiori_the_finishing_touch',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Chiori_Constellation_6_Strengthen',
                mod: 'Avatar_Chiori_Constellation_6_Strengthen_Buff#1',
                cond: 'chiori_sole_principle_pursuit',
            },
        ],
    },

    Citlali: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Citlali_PermanentSkill_1',
                mod: [
                    'UNIQUE_Avatar_Citlali_PermanentSkill_ResistDown#4',
                    'UNIQUE_Avatar_Citlali_PermanentSkill_ResistDown_Talent#5',
                ],
                target: 'monster',
                cond: 'citlali_mamaloacos_frigid_rain',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Citlali_ElementalArt_Handler',
                mod: 'UNIQUE_Citlali_Talent2_Mastery#22',
                target: 'anyMember',
                cond: 'citlali_heart_devourers_travail',
            },
        ],
    },

    Clorinde: {
        rules: [
            {
                kind: 'modCount',
                ability: 'Avatar_Clorinde_Talent_PassiveSkill',
                mod: 'UNIQUE_Clorinde_PermanentSkill_1_Buff_DamageExtra#8',
                max: 3,
                cond: 'clorinde_dark_shattering_flame',
            },
            {
                kind: 'modCount',
                ability: 'Avatar_Clorinde_Talent_PassiveSkill',
                mod: 'Avatar_Clorinde_PermanentSkill_2_Buff#1',
                max: 2,
                cond: 'clorinde_lawful_remuneration',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Clorinde_Constellation_PassiveSkill',
                mod: 'UNIQUE_Avatar_Clorinde_Constellation_6_Buff#6',
                cond: 'clorinde_and_so_shall_i_never_despair',
            },
        ],
    },

    Emilie: {
        rules: [{
            kind: 'modBool',
            ability: 'Avatar_Emilie_Talent2',
            mod: 'UNIQUE_Avatar_Emilie_Talent2_GrassDown#1',
            target: 'monster',
            cond: 'emilie_lakelight_top_note',
        }],
    },

    Escoffier: {
        rules: [{
            kind: 'modBool',
            ability: 'Avatar_Escoffier_PermanentSkill_2_SubHurtDelta',
            mod: 'UNIQUE_Avatar_Escoffier_PermanentSkill_SubHurtDelta_Handler#2',
            target: 'monster',
            cond: 'escoffier_fresh_fragrant_stew_is_an_art',
        }],
    },

    Faruzan: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Faruzan_WindSubHurtDown_Controller',
                mod: 'UNIQUE_Faruzan_WindSubHurtDown#2',
                target: 'monster',
                cond: 'faruzan_wind_bale',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Faruzan_PermanentSkill2_WindDamageExtraUp',
                mod: 'UNIQUE_Avatar_Faruzan_ElementalBurst_WindAddHurtUp#4',
                cond: 'faruzan_wind_benefit',
            },
        ],
    },

    Fischl: {
        rules: [
            {
                kind: 'castSnapshot',
                ability: 'Ability_Fischl_Skill_S_CrowSummon',
                mod: 'DoSkill#3',
                feature: 'skill.fischl_oz_dmg',
            },
            {
                kind: 'castSnapshot',
                ability: 'Ability_Fischl_Skill_E_CrowQueen',
                mod: 'Summon_Crow#11',
                feature: 'skill.fischl_oz_dmg',
            },
            {
                kind: 'castSnapshot',
                ability: 'Avatar_Fischl_Skill_S_Crow_Handle',
                mod: 'UNIQUE_Fischl_ProudSkill_ElementReaction_Attack_TeamHandler#13',
                target: 'team',
                feature: 'skill.fischl_oz_dmg',
                clearOnDel: true,
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Fischl_Skill_S_Crow_Handle',
                mod: 'UNIQUE_Fischl_Hexenzirkel_Constellation_6#12',
                cond: 'fischl_evernight_raven',
            },
        ],
    },

    Hutao: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Hutao_CrimsonPlum',
                mod: 'UNIQUE_Hutao_CrimsonPlum_Main_Handler#6',
                cond: 'hutao_paramita_papilio',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Hutao_CrimsonPlum',
                mod: 'UNIQUE_Hutao_CrimsonPlum_PermanentSkill_CriticalUp#7',
                cond: 'hu_tao_flutter_by',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Hutao_PermanentSkill_2',
                mod: 'Hutao_PermanentSkill_2_FireAddHurtUp#1',
                cond: 'hu_tao_sanguine_rouge',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Hutao_CrimsonPlum',
                mod: 'UNIQUE_Hutao_CrimsonPlum_Debuff_Constellation_2#5',
                cond: 'hu_tao_garden_of_eternal_rest',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Hutao_Constellation_Limbo_Trigger',
                mod: 'UNIQUE_Hutao_Constellation_Limbo_Trigger_Handler#0',
                cond: 'hu_tao_butterflys_embrace',
            },
        ],
    },

    Kazuha: {
        rules: [
            {
                kind: 'modMulti',
                ability: 'Avatar_Kazuha_PermanentSkill_2',
                cond: 'kaedehara_kazuha_poetics_of_fuubutsu',
                mods: {
                    'UNIQUE_Avatar_Kazuha_PermanentSkill_2_Electric#1': 'electro',
                    'UNIQUE_Avatar_Kazuha_PermanentSkill_2_Fire#2': 'pyro',
                    'UNIQUE_Avatar_Kazuha_PermanentSkill_2_Ice#3': 'cryo',
                    'UNIQUE_Avatar_Kazuha_PermanentSkill_2_Water#4': 'hydro',
                },
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Kazuha_ElementalBurst_Mist',
                mod: 'UNIQUE_Kazuha_Constellation_2_MasteryUp#12',
                target: 'anyMember',
                cond: 'kaedehara_kazuha_yamaarashi_tailwind',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Kazuha_Constellation_6',
                mod: 'Avatar_Kazuha_Constellation_6_DamageUp#0',
                cond: 'kaedehara_kazuha_crimson_momiji',
            },
        ],
    },

    Mavuika: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Mavuika_PermanentSkill_1',
                mod: 'Avatar_Mavuika_PermanentSkill_1_Buff#0',
                cond: 'mavuika_gift_of_flaming_flowers',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Mavuika_Constellation_1',
                mod: 'Avatar_Mavuika_Constellation_1_Buff#0',
                cond: 'mavuika_the_night_lords_explication',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Mavuika_Constellation_2',
                mod: 'UNIQUE_Mavuika_Constellation_DefenseDown#7',
                target: 'monster',
                cond: 'mavuika_the_ashen_price',
            },
        ],
    },

    Mona: {
        rules: [{
            kind: 'modBool',
            ability: 'Avatar_Mona_StarChart',
            mod: [
                'UNIQUE_Debuff_Bubble_RemoveDamage#11',
                'UNIQUE_Debuff_HurtUp#12',
            ],
            target: 'monster',
            cond: 'mona_omen',
        }],
    },

    Nahida: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Nahida_ElementalBurst_Hollow_Gadget',
                mod: 'UNIQUE_Nahida_ElementalBurst_Hollow_PermanentSkill_MasterUp#10',
                target: 'anyMember',
                cond: 'nahida_compassion_illuminated',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Nahida_ElementalArt',
                mod: 'UNIQUE_Avatar_Nahida_Constellation_2_DefenseDown#9',
                target: 'monster',
                cond: 'nahida_the_root_of_all_fullness',
            },
            {
                kind: 'modLevels',
                ability: 'Avatar_Nahida_Constellation_4',
                init: 0,
                cond: 'weapon.nahida_the_stem_of_manifest_inference',
                mods: {
                    'Avatar_Nahida_Constellation_4_MasteryUp_Lv1#1': 1,
                    'Avatar_Nahida_Constellation_4_MasteryUp_Lv2#2': 2,
                    'Avatar_Nahida_Constellation_4_MasteryUp_Lv3#3': 3,
                    'Avatar_Nahida_Constellation_4_MasteryUp_Lv4#4': 4,
                },
            },
        ],
    },

    Qiqi: {
        rules: [
            {
                kind: 'castSnapshot',
                ability: 'Avatar_Qiqi_ElementalArt_Bullet',
                mod: 'UNIQUE_Qiqi_ElementalArt_Active_Flag#13',
                feature: 'skill.qiqi_herald_of_frost',
                clearOnDel: true,
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Qiqi_PermanentSkill_3',
                mod: 'Qiqi_ElementalArt_StarStrengthen_EActive#3',
                cond: 'qiqi_herald_of_frost_radiance',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_StarSuperconductor_Field_Checker',
                mod: [
                    'Avatar_StarSuperconductor_Field_In#0',
                    'UNIQUE_Avatar_StarSuperconductor_StarMode_Timer#4',
                ],
                target: 'anyMember',
                init: false,
                cond: 'qiqi_radiance_stellarconduct',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Qiqi_PermanentSkill_3',
                mod: 'UNIQUE_Qiqi_PermanentSkill_3_StarSwirlBuff#13',
                target: 'anyMember',
                init: false,
                cond: 'qiqi_radiance_stellarswirl',
            },
        ],
    },

    Rosaria: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Rosaria_ElementalArt',
                mod: 'Extra_Critcal#2',
                cond: 'rosaria_regina_probationum',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Rosaria_ElementalBurst_Strike_01',
                mod: 'UNIQUE_Rosaria_Talent_TeamCriticUp#0',
                cond: 'rosaria_shadow_samaritan',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Rosaria_Talent_CritEnhanceAtkSpeed',
                mod: 'UNIQUE_Rosaria_Talent_CritEnhanceAtkSpeed_Buff#0',
                cond: 'rosaria_unholy_revelation',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Rosaria_Talent_ElementalBurst_PhyResistDown',
                mod: 'UNIQUE_Rosaria_Talent_ElementalBurst_PhyResistDown#1',
                target: 'monster',
                cond: 'rosaria_divine_retribution',
            },
        ],
    },

    Sara: {
        rules: [{
            kind: 'modBool',
            ability: 'Avatar_Sara_AttackUp',
            mod: 'UNIQUE_Sara_AttackUp#1',
            target: 'anyMember',
            cond: 'sara_tengu_juurai',
        }],
    },

    Sucrose: {
        rules: [
            {
                kind: 'modMulti',
                ability: 'Avatar_Sucrose_PermanentSkill_Catalysa',
                cond: 'sucrose_catalyst_conversion',
                mods: {
                    'UNIQUE_Avatar_Sucrose_PermanentSkill_Catalysa_Electric#1': 'electro',
                    'UNIQUE_Avatar_Sucrose_PermanentSkill_Catalysa_Fire#2': 'pyro',
                    'UNIQUE_Avatar_Sucrose_PermanentSkill_Catalysa_Ice#3': 'cryo',
                    'UNIQUE_Avatar_Sucrose_PermanentSkill_Catalysa_Water#4': 'hydro',
                },
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Sucrose_PermanentSkill_NetherWind',
                mod: 'UNIQUE_Avatar_Sucrose_PermanentSkill_NetherWind_Buff#1',
                cond: 'sucrose_mollis_favonius',
            },
            {
                kind: 'modDropdown',
                ability: 'Avatar_Sucrose_DemiHurricane_Mix',
                cond: 'sucrose_chaotic_entropy',
                mods: {
                    'UNIQUE_Hurricane_Mix_Electric_Enhancement#21': 'electro',
                    'UNIQUE_Hurricane_Mix_Electric_Enhancement_Hexenzirkel#22': 'electro',
                    'UNIQUE_Hurricane_Mix_Fire_Enhancement#23': 'pyro',
                    'UNIQUE_Hurricane_Mix_Fire_Enhancement_Hexenzirkel#24': 'pyro',
                    'UNIQUE_Hurricane_Mix_Ice_Enhancement#25': 'cryo',
                    'UNIQUE_Hurricane_Mix_Ice_Enhancement_Hexenzirkel#26': 'cryo',
                    'UNIQUE_Hurricane_Mix_Water_Enhancement#27': 'hydro',
                    'UNIQUE_Hurricane_Mix_Water_Enhancement_Hexenzirkel#28': 'hydro',
                },
            },
        ],
    },

    Xiangling: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Xiangling_PandaFireAim',
                mod: 'UNIQUE_Xiangling_Talent_231#4',
                target: 'monster',
                cond: 'xiangling_crispy',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Xiangling_FireCircle_Material',
                mod: 'UNIQUE_Xiangling_Talent_236_FireAttackUp#4',
                cond: 'xiangling_condensed_pyronado',
            },
            {
                kind: 'castSnapshot',
                ability: 'Avatar_Xiangling_FireCircleSkillStart',
                mod: 'invincible#1',
                on: 'del',
                feature: 'burst.xiangling_pyronado',
            },
        ],
    },

    Xilonen: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Xilonen_ElementalArt_SpecialMove',
                mod: 'Avatar_Xilonen_NyxState_IsRealNyx#9',
                cond: 'common.nightsoul_blessing_state',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Xilonen_ElementalArt_SpecialMove',
                mod: 'UNIQUE_Xilonen_ElementalArt_Debuff#55',
                target: 'monster',
                cond: 'xilonen_samplers',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Xilonen_PermanentSkill_2',
                mod: 'Avatar_Xilonen_PermanentSkill_2_Buff#0',
                cond: 'xilonen_portable_armored_sheath',
            },
            {
                kind: 'modBool',
                ability: 'Avatar_Xilonen_Constellation_4',
                mod: 'UNIQUE_Avatar_Xilonen_Constellation_4_Buff#0',
                target: 'anyMember',
                cond: 'xilonen_suchitls_trance',
            },
        ],
    },

    Xingqiu: {
        rules: [{
            kind: 'modBool',
            ability: 'Avatar_Xingqiu_PhantomBurst_Debuff',
            mod: 'UNIQUE_Xingqiu_PhantomBurst_Bullet_Debuff#0',
            target: 'monster',
            cond: 'xingqiu_rainbow_upon_the_azure_sky',
        }],
    },

    Zhongli: {
        rules: [
            {
                kind: 'modBool',
                ability: 'Avatar_Zhongli_RockShield',
                mod: 'UNIQUE_Zhongli_RockShield_Debuff#9',
                target: 'monster',
                cond: 'zhongli_jade_shield',
            },
            {
                kind: 'modLevels',
                ability: 'Avatar_Zhongli_RockShield',
                init: 0,
                cond: 'zhongli_resonant_waves',
                mods: {
                    'Zhongli_ToughShield_L1#13': 1,
                    'Zhongli_ToughShield_L2#15': 2,
                    'Zhongli_ToughShield_L3#17': 3,
                    'Zhongli_ToughShield_L4#19': 4,
                    'Zhongli_ToughShield_L5#21': 5,
                },
            },
        ],
    },
};
