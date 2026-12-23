// Scene ability names and local modifier indices from ConfigAbility_Element.
// Match the persistent modifier, not the damage element or a reaction visual.
// The recorder preserves every scene modifier, including ones unknown here.
const RULES = [
    ['ElementAbility_Fire', [0], 'pyro'],
    ['ElementAbility_StickWater', [0], 'hydro'],
    ['ElementAbility_Wet', [5], 'hydro'],
    ['ElementAbility_StickGrass', [0], 'dendro'],
    ['ElementAbility_StickElectric', [0], 'electro'],
    ['ElementAbility_Electric', [2], 'electro'],
    ['ElementAbility_Ice', [0], 'cryo'],
    ['ElementAbility_Wind', [0], 'anemo'],
    ['ElementAbility_Rock', [0], 'geo'],
    ['ElementAbility_Frozen', [0], 'cryo', 'frozen'],
    ['ElementAbility_Burning', [0, 1, 2, 3, 4, 5], 'pyro', 'burning'],
];

export class TargetAuras {
    constructor(hash, initial) {
        this.rules = new Map(RULES.map(([name, mods, element, state]) => [
            hash(name), {mods, element, state},
        ]));
        this.targets = new Map();
        for (const mod of initial || []) this.update(mod);
    }

    update({target, targetId, caster, instance, ability, mod, act = 'add'}) {
        if (target !== 'monster' || caster !== 'elements'
            || !Number.isSafeInteger(targetId) || targetId <= 0
            || !Number.isInteger(instance) || instance <= 0) return;

        const rule = this.rules.get(ability);
        let active = this.targets.get(targetId);
        if (act === 'add' && rule?.mods.includes(mod)) {
            if (!active) this.targets.set(targetId, active = new Map());
            active.set(instance, rule);
        } else if (active && (act === 'del' || act === 'add')) {
            // A new, unrecognized modifier can replace a known one in this slot.
            active.delete(instance);
            if (!active.size) this.targets.delete(targetId);
        }
    }

    // Take a fresh snapshot in stream order. Multiple effects can coexist and
    // their instance numbers are only unique within one target.
    at(targetId) {
        const elements = new Set();
        const states = {frozen: false, burning: false};
        for (const rule of this.targets.get(targetId)?.values() || []) {
            elements.add(rule.element);
            if (rule.state) states[rule.state] = true;
        }
        return {elements: [...elements].sort(), ...states};
    }
}
