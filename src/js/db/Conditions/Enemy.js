import { ConditionBoolean } from "../../classes/Condition/Boolean";
import { ConditionDropdownElement } from "../../classes/Condition/Dropdown/Element";
import { ConditionEnemyStatus } from "../../classes/Condition/Boolean/EnemyStatus";
import { ConditionBooleanWeaponType } from "../../classes/Condition/Boolean/WeaponType";
import { ConditionNumber } from "../../classes/Condition/Number";

// Existing teams and rotation overrides use 0 for no aura and 1..7 for a
// single element. Only combinations use a tagged seven-bit dropdown mask.
const MULTIPLE_ELEMENTS = 128;
class EnemyElements extends ConditionDropdownElement {
    getSelectedId(settings) {
        const mask = super.getSelectedId(settings);
        if (!mask) return 0;
        if ((mask & (mask - 1)) === 0) return Math.log2(mask) + 1;
        return MULTIPLE_ELEMENTS | mask;
    }

    getValueById(id) {
        if (id >= MULTIPLE_ELEMENTS) return super.getValueById(id & (MULTIPLE_ELEMENTS - 1));
        return this.params.values.find(item => item.serializeId == id)?.value || '';
    }

    getAllConditionsOn() {
        // A generic build should not assume every possible aura at once.
        return {};
    }
}

export const Enemy = [
    new EnemyElements({
        name: 'common.enemy_status',
        serializeId: 16,
        multiple: true,
        title: 'talent_name.enemy_status',
        description: 'talent_descr.enemy_status',
        values: [
            {
                value: 'cryo',
                serializeId: 1,
            },
            {
                value: 'electro',
                serializeId: 2,
            },
            {
                value: 'hydro',
                serializeId: 3,
            },
            {
                value: 'pyro',
                serializeId: 4,
            },
            {
                value: 'geo',
                serializeId: 5,
            },
            {
                value: 'anemo',
                serializeId: 6,
            },
            {
                value: 'dendro',
                serializeId: 7,
            },
        ],
    }),
    new ConditionBoolean({
        name: 'enemy_frozen',
        serializeId: 17,
        title: 'talent_name.enemy_frozen',
        description: 'talent_descr.enemy_frozen',
        hideInactive: true,
        subConditions: [
            new ConditionEnemyStatus({
                status: ['cryo'],
            }),
        ],
    }),
    new ConditionBoolean({
        name: 'enemy_burning',
        serializeId: 19,
        title: 'talent_name.enemy_reaction_burning',
    }),
    // new ConditionBoolean({
    //     name: 'enemy_quicken',
    //     serializeId: 20,
    //     title: 'talent_name.enemy_reaction_quicken',
    // }),
    new ConditionBoolean({
        name: 'enemy.superconduct',
        serializeId: 15,
        title: 'talent_name.enemy_reaction_superconduct',
        description: 'talent_descr.enemy_reaction_superconduct',
        stats: {
            'enemy_res_phys': -40,
        },
    }),
    // DEF reductions the calculator does not model, in addition to the
    // members' (a custom buff before the enemy belonged to the team).
    new ConditionNumber({
        name: 'enemy.def_reduce',
        serializeId: 21,
        title: 'talent_name.enemy_def_reduce',
        description: 'talent_descr.enemy_def_reduce',
        stat: 'enemy_def_reduce',
        format: 'decimal',
        max: 100,
    }),
    new ConditionBoolean({
        name: 'enemy_weak_shot',
        serializeId: 18,
        title: 'talent_name.enemy_weak_shot',
        description: 'talent_descr.enemy_weak_shot',
        hideCondition: [
            new ConditionBooleanWeaponType({
                types: ['sword', 'claymore', 'polearm', 'catalyst'],
            }),
        ],
    }),
];
