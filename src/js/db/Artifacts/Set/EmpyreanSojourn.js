import { ArtifactSet } from "../../../classes/ArtifactSet";
import { ConditionStatic } from "../../../classes/Condition/Static";

export const EmpyreanSojourn = new ArtifactSet({
    serializeId: 65,
    goodId: 'EmpyreanSojourn',
    gameId: 15050,
    itemIds: [23871, 23872, 23873, 23874, 23875, 23876, 23877, 23878, 23879, 23880, 50412, 50413, 50422, 50423, 50432, 50433, 50442, 50443, 50452, 50453, 50513, 50514, 50523, 50524, 50533, 50534, 50543, 50544, 50553, 50554],
    name: "artifact_set.empyrean_sojourn",
    iconClass: "artifact-icon-empyrean-sojourn",
    minRarity: 4,
    maxRarity: 5,
    setBonus: [
        {},
        {
            conditions: [
                new ConditionStatic({
                    title: 'set_bonus.empyrean_sojourn_2',
                    description: 'set_descr.empyrean_sojourn_2',
                    stats: {
                        recharge: 20,
                    },
                }),
            ],
        },
        {},
        {
            conditions: [
                new ConditionStatic({
                    title: 'set_bonus.empyrean_sojourn_4',
                    description: 'set_descr.empyrean_sojourn_4',
                    stats: {
                        dmg_skill: 25,
                        dmg_burst: 25,
                    },
                }),
            ],
        },
    ],
});
