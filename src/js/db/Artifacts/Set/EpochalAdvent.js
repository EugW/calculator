import { ArtifactSet } from "../../../classes/ArtifactSet";
import { ConditionBoolean } from "../../../classes/Condition/Boolean";
import { ConditionStatic } from "../../../classes/Condition/Static";

export const EpochalAdvent = new ArtifactSet({
    serializeId: 64,
    goodId: 'EpochalAdvent',
    gameId: 15049,
    itemIds: [23861, 23862, 23863, 23864, 23865, 23866, 23867, 23868, 23869, 23870, 49412, 49413, 49422, 49423, 49432, 49433, 49442, 49443, 49452, 49453, 49513, 49514, 49523, 49524, 49533, 49534, 49543, 49544, 49553, 49554],
    name: "artifact_set.epochal_advent",
    iconClass: "artifact-icon-epochal-advent",
    minRarity: 4,
    maxRarity: 5,
    setBonus: [
        {},
        {
            conditions: [
                new ConditionStatic({
                    title: 'set_bonus.epochal_advent_2',
                    description: 'set_descr.epochal_advent_2',
                    stats: {
                        atk_percent: 18,
                    },
                }),
            ],
        },
        {},
        {
            conditions: [
                new ConditionBoolean({
                    name: 'set.epochal_advent_4',
                    serializeId: 58,
                    dynamic: true,
                    title: 'set_bonus.epochal_advent_4',
                    description: 'set_descr.epochal_advent_4',
                    stats: {
                        crit_rate_cryo: 20,
                        crit_rate_cryo_stellarconduct: 20,
                        crit_rate_cryo_stellarswirl: 20,
                    },
                }),
            ],
        },
    ],
});
