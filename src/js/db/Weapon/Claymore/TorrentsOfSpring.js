import { ConditionAnd } from "../../../classes/Condition/And";
import { ConditionBoolean } from "../../../classes/Condition/Boolean";
import { ConditionBooleanRefine } from "../../../classes/Condition/Boolean/Refine";
import { ConditionOnField } from "../../../classes/Condition/Field";
import { ConditionReceiver } from "../../../classes/Condition/Receiver";
import { ConditionStaticRefine } from "../../../classes/Condition/Static/Refine";
import { DbObjectWeapon } from "../../../classes/DbObject/Weapon";
import { StatTable } from "../../../classes/StatTable";
import { RECEIVERS } from "../../../classes/Team/Receivers";
import { weaponStatTables } from "../../generated/WeaponStatTables";

export const torrentsAtkBonus = [16, 20, 24, 28, 32];
export const torrentsStellarConductDmg = [20, 25, 30, 35, 40];

const activeRecipient = () => new ConditionReceiver({condition: new ConditionOnField()});

export const TorrentsOfSpring = new DbObjectWeapon({
    name: 'torrents_of_spring',
    serializeId: 271,
    gameId: 12517,
    iconClass: 'weapon-icon-claymore-torrents-of-spring',
    rarity: 5,
    weapon: 'claymore',
    statTable: weaponStatTables.TorrentsOfSpring,
    conditions: [
        new ConditionStaticRefine({
            title: 'talent_name.weapon_torrents_of_spring',
            description: 'talent_descr.weapon_torrents_of_spring_1',
            stats: [
                new StatTable('atk_percent', torrentsAtkBonus),
            ],
        }),
        new ConditionBooleanRefine({
            name: 'weapon_torrents_of_spring',
            serializeId: 1,
            title: 'talent_name.weapon_torrents_of_spring',
            description: 'talent_descr.weapon_torrents_of_spring_2',
            displayStats: [
                new StatTable('dmg_stellarconduct', torrentsStellarConductDmg),
                new StatTable('text_percent_dmg_base', torrentsStellarConductDmg),
            ],
        }),
        // Game data: Weapon_Claymore_Anchor (UNIQUE_Weapon_Claymore_Anchor_CommandBuff)
        // attaches to the active party member via CurLocalAvatarMixinV2 and is unique.
        new ConditionStaticRefine({
            isHidden: true,
            receivers: RECEIVERS.TEAM,
            stack: 'torrents_of_spring',
            stats: [
                new StatTable('dmg_stellarconduct', torrentsStellarConductDmg),
            ],
            condition: new ConditionAnd([
                new ConditionBoolean({name: 'weapon_torrents_of_spring'}),
                activeRecipient(),
            ]),
        }),
        new ConditionBooleanRefine({
            name: 'weapon_torrents_of_spring_enhanced',
            serializeId: 2,
            title: 'talent_name.weapon_torrents_of_spring',
            description: 'talent_descr.weapon_torrents_of_spring_3',
            stats: [
                new StatTable('atk_percent', torrentsAtkBonus),
            ],
            displayStats: [
                new StatTable('dmg_stellarconduct', torrentsStellarConductDmg),
                new StatTable('text_percent_atk_extra', torrentsAtkBonus),
                new StatTable('text_percent_dmg_extra', torrentsStellarConductDmg),
            ],
            condition: new ConditionBoolean({name: 'weapon_torrents_of_spring'}),
        }),
        // Game data: UNIQUE_Weapon_Claymore_Anchor_EnhancedCommandBuff upgrades the
        // active party member's Stellar-Conduct DMG bonus via CurLocalAvatarMixinV2.
        new ConditionStaticRefine({
            isHidden: true,
            receivers: RECEIVERS.TEAM,
            stack: 'torrents_of_spring',
            stats: [
                new StatTable('dmg_stellarconduct', torrentsStellarConductDmg),
            ],
            condition: new ConditionAnd([
                new ConditionBoolean({name: 'weapon_torrents_of_spring'}),
                new ConditionBoolean({name: 'weapon_torrents_of_spring_enhanced'}),
                activeRecipient(),
            ]),
        }),
    ],
});
