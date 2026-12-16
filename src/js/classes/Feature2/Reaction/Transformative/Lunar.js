import { BuildData } from "../../../Build/Data";
import { makeStatItem } from "../../Compile/Helpers";
import { CSumPlusOne } from "../../Compile/Types/Block";
import { CConst } from "../../Compile/Types/Item";
import { FeatureMultiplierReactionLunarCharged } from "../../Multiplier/Reaction/LunarCharged";
import { FeatureReactionTransformative } from "../Transformative";

export class FeatureReactionLunar extends FeatureReactionTransformative {
    constructor(params) {
        params.damageType ||= 'lunarreaction';
        super(params);
        this.penalty = params.penalty || 1;
    }

    getReactionMasteryBonus(data) {
        return FeatureMultiplierReactionLunarCharged.masteryMultiplier(data);
    }

    getContributionWeight(data) {
        return this.penalty;
    }

    /**
     * A row with a rank weight of its own is a member's contribution at that
     * rank. New hits are offered the team's row instead, which ranks the
     * contributions itself (Feature2/Reaction/Team).
     */
    isRotationChoice() {
        return this.getContributionWeight() == 1;
    }

    getSpecialBonusStat() {
        return null;
    }

    getFinalReactionBaseMultipliers(data) {
        let result = [];
        let weight = this.getContributionWeight(data);
        if (weight && weight != 1) {
            result.push(
                new CConst({value: weight, percent: true, comment: 'reaction_contribution'}),
            );
        }

        let specialItems = [makeStatItem('dmg_lunar_special', data.stats)];
        let specific = this.getSpecialBonusStat();
        if (specific) {
            specialItems.push(makeStatItem(specific, data.stats));
        }
        result.push(
            new CSumPlusOne(specialItems, {percent: true, comment: specific || 'lunar_special'}),
        );

        return result;
    }

    /**
     * @returns {Array.<string>}
     */
    getStatsReactionBonus() {
        let result = super.getStatsReactionBonus();
        result.push('dmg_reaction_lunar');
        return result;
    }

    /**
     * @param {BuildData} data
     * @returns {Array.<string>}
     */
    getStatsCritRate(data) {
        let result = this.getDefaultStatsCritRate(data);
        result.push('crit_rate_lunar');
        return result;
    }

    /**
     * @param {BuildData} data
     * @returns {Array.<string>}
     */
    getStatsCritDamage(data) {
        let result = this.getDefaultStatsCritDamage(data);
        result.push('crit_dmg_lunar');
        return result;
    }
}
