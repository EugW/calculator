import { CConst } from "../Compile/Types/Item";
import { FeatureMultiplierStellarGlimmer } from "./StellarGlimmer";

export class FeatureMultiplierStellarSwirl extends FeatureMultiplierStellarGlimmer {
    static getSubtype() {
        return 'stellarswirl';
    }

    static getBaseFactor(data) {
        let settings = data && (data.settings || data);
        let bonus = settings && settings.stellarswirl_base_factor_bonus
            ? Number(settings.stellarswirl_base_factor_bonus)
            : 0;
        return 1 + bonus;
    }

    static baseMultiplier(data) {
        return new CConst({
            value: this.getBaseFactor(data),
            percent: true,
            comment: 'stellarswirl_base',
        });
    }

    static getVortexTriggerCount(data) {
        let settings = data.settings || data;
        let value = settings.getNumber
            ? settings.getNumber('stellarswirl_vortex_triggers')
            : settings.stellarswirl_vortex_triggers || 0;
        return Math.max(0, Math.min(6, value));
    }

    static getVortexLevel(triggerCount, data) {
        let settings = data && (data.settings || data);
        let minLevel = settings && settings.stellarswirl_vortex_min_level
            ? Number(settings.stellarswirl_vortex_min_level)
            : 1;
        let baseLevel = Number(triggerCount) >= 3 ? 2 : 1;
        return Math.max(baseLevel, minLevel);
    }

    static getVortexCoefficient(triggerCount, data) {
        return this.getVortexLevel(triggerCount, data) == 2 ? 3 : 2;
    }

    static shouldBurstVortex(triggerCount) {
        return Number(triggerCount) >= 6;
    }
}
