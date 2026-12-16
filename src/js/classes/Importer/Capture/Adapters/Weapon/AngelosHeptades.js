/**
 * Angelos Heptades capture adapter.
 *
 * Tracks Pathfinder's Light active state (`Weapon_Catalyst_Nicole`
 * `UNIQUE_Weapon_Catalyst_Nicole_AngelHandler#3` on the wielder and
 * `Weapon_Catalyst_Nicole_Buff#9` on teammates/wielder).
 */
export default function createAngelosHeptadesAdapter(ctx) {
    let activeTargets = new Set();

    return {
        init() {
            ctx.setCondition('weapon_angelos_heptades', 0);
        },

        modifiers: {
            'Weapon_Catalyst_Nicole': {
                'UNIQUE_Weapon_Catalyst_Nicole_AngelHandler#3'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        ctx.setCondition('weapon_angelos_heptades', 1);
                        ctx.captureEffectSnapshot('pathfinders_light');
                    } else if (activeTargets.size === 0) {
                        ctx.setCondition('weapon_angelos_heptades', 0);
                        ctx.clearEffectSnapshot('pathfinders_light');
                    }
                },
                'Weapon_Catalyst_Nicole_Buff#9'(act, ev) {
                    if (!ctx.isSelf(ev.target) && !ctx.isTeammate(ev.target)) return;
                    if (act === 'add') activeTargets.add(ev.target);
                    else activeTargets.delete(ev.target);
                    let active = activeTargets.size > 0;
                    ctx.setCondition('weapon_angelos_heptades', active ? 1 : 0);
                    if (!active) ctx.clearEffectSnapshot('pathfinders_light');
                },
            },
        },
    };
}
