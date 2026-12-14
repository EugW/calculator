import { ConditionBooleanRefine } from "../../../classes/Condition/Boolean/Refine";
import { DbObjectWeapon } from "../../../classes/DbObject/Weapon";
import { StatTable } from "../../../classes/StatTable";
import { weaponStatTables } from "../../generated/WeaponStatTables";

export const Silverdawn = new DbObjectWeapon({
    name: 'silverdawn',
    serializeId: 272,
    gameId: 15517,
    iconClass: 'weapon-icon-bow-silverdawn',
    rarity: 5,
    weapon: 'bow',
    statTable: weaponStatTables.Silverdawn,
    conditions: [
        new ConditionBooleanRefine({
            name: 'weapon_silverdawn',
            serializeId: 1,
            title: 'talent_name.weapon_silverdawn',
            description: 'talent_descr.weapon_silverdawn',
            stats: [
                new StatTable('atk_percent', [40, 52, 64, 76, 88]),
                new StatTable('crit_dmg_stellarglimmer', [40, 52, 64, 76, 88]),
                new StatTable('text_decimal_energy', [10, 10.5, 11, 11.5, 12]),
            ],
        }),
    ],
});
