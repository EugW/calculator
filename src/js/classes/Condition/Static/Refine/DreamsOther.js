import { Stats } from "../../../Stats";
import { ConditionStaticRefine } from "../Refine";

export class ConditionStaticRefineDreamsOther extends ConditionStaticRefine {
    getStacks(settings) {
        return settings.party_elements_different || 0;
    }

    getStats(settings) {
        let stacksCnt = this.getStacks(settings);
        let stats = new Stats({
            dreams_elements_different: stacksCnt,
        });

        for (const stat of this.params.stats || []) {
            const value = stat.getValue(settings.weapon_refine);
            stats.add('text_' + stat.getName(), value);
            if (stacksCnt > 0) {
                stats.add(stat.getName(), stacksCnt * value);
            }
        }

        return stats;
    }
}
