import { ArtifactSet } from "../../../classes/ArtifactSet";
import { ConditionAnd } from "../../../classes/Condition/And";
import { ConditionBoolean } from "../../../classes/Condition/Boolean";
import { ConditionOnField } from "../../../classes/Condition/Field";
import { ConditionNumber } from "../../../classes/Condition/Number";
import { ConditionReceiver } from "../../../classes/Condition/Receiver";
import { ConditionStatic } from "../../../classes/Condition/Static";
import { FeatureMultiplier } from "../../../classes/Feature2/Multiplier";
import { FeatureMultiplierTarget } from "../../../classes/Feature2/Multiplier/Target";
import { RECEIVERS } from "../../../classes/Team/Receivers";
import { ValueTable } from "../../../classes/ValueTable";
import { artifactSetTables } from "../../generated/ArtifactSetTables";
import { percent } from "../../Params";

export const SongOfDaysPast = new ArtifactSet({
    serializeId: 48,
    goodId: 'SongOfDaysPast',
    gameId: 15033,
	itemIds: [33412, 33413, 33422, 33423, 33432, 33433, 33442, 33443, 33452, 33453, 33513, 33514, 33523, 33524, 33533, 33534, 33543, 33544, 33553, 33554, 23701, 23702, 23703, 23704, 23705, 23706, 23707, 23708, 23709, 23710],
    name: "artifact_set.song_of_days_past",
    iconClass: "artifact-icon-song-of-days-past",
    minRarity: 4,
    maxRarity: 5,
    setBonus: [
        {},
        {
            conditions: [
                new ConditionStatic({
                    title: 'set_bonus.song_of_days_past_2',
                    description: 'set_descr.song_of_days_past_2',
                    settings: {},
                    stats: {
                        healing: artifactSetTables.SongOfDaysPast.pc2.healing,
                    },
                })
            ],
        },
        {},
        {
            conditions: [
                new ConditionNumber({
                    name: 'days_past_healing_recorded',
                    serializeId: 35,
                    title: 'set_bonus.song_of_days_past_4_stack',
                    class: "gi-inputs-5digit",
                    max: artifactSetTables.SongOfDaysPast.pc4.p5,
                }),
                new ConditionBoolean({
                    name: 'set.song_of_days_past_4',
                    serializeId: 36,
                    title: 'set_bonus.song_of_days_past_4',
                    description: 'set_descr.song_of_days_past_4',
                    stats: {
                        text_percent_dmg: percent(artifactSetTables.SongOfDaysPast.pc4.p4),
                        text_value_hp: artifactSetTables.SongOfDaysPast.pc4.p5,
                    },
                    settings: {
                        'set_bonus.song_of_days_past_4': 1,
                    },
                }),
            ],
            multipliers: [
                new FeatureMultiplier({
                    receivers: RECEIVERS.TEAM,
                    stack: 'song_of_days_past_4',
                    source: 'artifacts',
                    scaling: 'days_past_healing_recorded',
                    values: new ValueTable([percent(artifactSetTables.SongOfDaysPast.pc4.p4)]),
                    target: new FeatureMultiplierTarget({
                        damageTypes: ['normal', 'charged', 'plunge', 'skill', 'burst'],
                    }),
                    condition: new ConditionAnd([
                        new ConditionBoolean({name: 'set.song_of_days_past_4'}),
                        new ConditionReceiver({
                            condition: new ConditionOnField(),
                        }),
                    ]),
                }),
            ],
        },
    ],
});
