/**
 * Hymn of the Maelstrom capture adapter.
 *
 * Tracks Hymn vs Triumph mode (`weapon_hymn_of_the_maelstrom_mode`) and stack
 * count (`weapon_hymn_of_the_maelstrom_stacks`, 0..3) from `Weapon_Catalyst_Bludnye`
 * `Weapon_Bludnye_Buff_Weak1..3` / `Weapon_Bludnye_Buff_Strong1..3`.
 */
export default function createHymnofTheMaelstromAdapter(ctx) {
    const active = new Map();

    function sync() {
        let best = null;
        for (const entry of active.values()) {
            if (!best
                || (entry.mode === 'triumph' && best.mode !== 'triumph')
                || (entry.mode === best.mode && entry.stacks > best.stacks)) {
                best = entry;
            }
        }
        if (!best) {
            ctx.setCondition('weapon_hymn_of_the_maelstrom_stacks', 0);
            return;
        }
        ctx.setCondition('weapon_hymn_of_the_maelstrom_mode', best.mode);
        ctx.setCondition('weapon_hymn_of_the_maelstrom_stacks', best.stacks);
    }

    function onTier(key, mode, stacks) {
        return function(act, ev) {
            if (!ctx.isSelf(ev.target)) return;
            if (act === 'add') active.set(key, {mode, stacks});
            else active.delete(key);
            sync();
        };
    }

    return {
        init() {
            ctx.setCondition('weapon_hymn_of_the_maelstrom_mode', 'hymn');
            ctx.setCondition('weapon_hymn_of_the_maelstrom_stacks', 0);
        },

        modifiers: {
            'Weapon_Catalyst_Bludnye': {
                'Weapon_Bludnye_Buff_Strong1#11': onTier('s1', 'triumph', 1),
                'Weapon_Bludnye_Buff_Strong2#13': onTier('s2', 'triumph', 2),
                'Weapon_Bludnye_Buff_Strong3#15': onTier('s3', 'triumph', 3),
                'Weapon_Bludnye_Buff_Weak1#17': onTier('w1', 'hymn', 1),
                'Weapon_Bludnye_Buff_Weak2#19': onTier('w2', 'hymn', 2),
                'Weapon_Bludnye_Buff_Weak3#21': onTier('w3', 'hymn', 3),
            },
        },
    };
}
