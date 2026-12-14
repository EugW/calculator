import { ConditionBooleanRefine } from "../../../classes/Condition/Boolean/Refine";
import { DbObjectWeapon } from "../../../classes/DbObject/Weapon";
import { FeatureDamage } from "../../../classes/Feature2/Damage";
import { FeatureMultiplier } from "../../../classes/Feature2/Multiplier";
import { StatTable } from "../../../classes/StatTable";
import { weaponStatTables } from "../../generated/WeaponStatTables";

export const BlazingLionfang = new DbObjectWeapon({
    name: 'blazing_lionfang',
    serializeId: 270,
    gameId: 12438,
    iconClass: 'weapon-icon-claymore-blazing-lionfang',
    rarity: 4,
    weapon: 'claymore',
    statTable: weaponStatTables.BlazingLionfang,
    conditions: [
        new ConditionBooleanRefine({
            name: 'weapon_blazing_lionfang',
            serializeId: 1,
            title: 'talent_name.weapon_blazing_lionfang',
            description: 'talent_descr.weapon_blazing_lionfang',
            stats: [
                new StatTable('atk_percent', [20, 25, 30, 35, 40]),
                new StatTable('text_percent_dmg', [280, 350, 420, 490, 560]),
            ],
        }),
    ],
    features: [
        new FeatureDamage({
            category: 'weapon',
            multipliers: [
                new FeatureMultiplier({
                    leveling: 'weapon_refine',
                    values: new StatTable('blazing_lionfang_aoe', [280, 350, 420, 490, 560]),
                }),
            ],
        }),
    ],
});
