/**
 * Starsealed Edict (`Weapon_Catalyst_Chernaya`) capture adapter.
 *
 * Tracks:
 * - Crystal Compounding (`weapon_starsealed_edict` via `UNIQUE_Weapon_Catalyst_Chernaya_Harmony#2`)
 * - Law of Combustion stacks (`weapon_starsealed_edict_law_of_combustion`: `0..3` via
 *   `Weapon_Catalyst_Chernaya_Lice1..3#4..6`)
 * - Radiance: Stellar-Conduct bonus (`weapon_starsealed_edict_radiance`) whenever any party
 *   member is inside the Polestar Field (`Avatar_StarSuperconductor_Field_In#0` or
 *   `UNIQUE_Avatar_StarSuperconductor_StarMode_Timer#4`)
 */
export default function createStarsealedEdictAdapter(ctx) {
    const liceLevels = new Set();
    const polestarIn = new Set();
    const polestarTimer = new Set();

    function syncLice() {
        let best = 0;
        for (const lv of liceLevels) {
            if (lv > best) best = lv;
        }
        ctx.setCondition('weapon_starsealed_edict_law_of_combustion', best);
    }

    function onLice(level) {
        return function(act, ev) {
            if (!ctx.isSelf(ev.target)) return;
            if (act === 'add') {
                liceLevels.add(level);
            } else if (act === 'del') {
                liceLevels.delete(level);
            } else {
                return;
            }
            syncLice();
        };
    }

    function syncRadiance() {
        ctx.setCondition(
            'weapon_starsealed_edict_radiance',
            (polestarIn.size > 0 || polestarTimer.size > 0) ? 1 : 0,
        );
    }

    return {
        init() {
            ctx.setCondition('weapon_starsealed_edict', 0);
            ctx.setCondition('weapon_starsealed_edict_law_of_combustion', 0);
            ctx.setCondition('weapon_starsealed_edict_radiance', 0);
        },

        modifiers: {
            'Weapon_Catalyst_Chernaya': {
                'UNIQUE_Weapon_Catalyst_Chernaya_Harmony#2'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        ctx.setCondition('weapon_starsealed_edict', 1);
                    } else if (act === 'del') {
                        ctx.setCondition('weapon_starsealed_edict', 0);
                        liceLevels.clear();
                        syncLice();
                    }
                },
                'Weapon_Catalyst_Chernaya_Lice1#4': onLice(1),
                'Weapon_Catalyst_Chernaya_Lice2#5': onLice(2),
                'Weapon_Catalyst_Chernaya_Lice3#6': onLice(3),
            },

            'Avatar_StarSuperconductor_Field_Checker': {
                'Avatar_StarSuperconductor_Field_In#0'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') polestarIn.add(ev.target);
                    else if (act === 'del') polestarIn.delete(ev.target);
                    else return;
                    syncRadiance();
                },
                'UNIQUE_Avatar_StarSuperconductor_StarMode_Timer#4'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') polestarTimer.add(ev.target);
                    else if (act === 'del') polestarTimer.delete(ev.target);
                    else return;
                    syncRadiance();
                },
            },
        },
    };
}
