/**
 * Furina capture adapter.
 *
 * Tracks:
 * - Salon Solitaire HP drain offers (`furina_hp_offers`, 0..4) from GFV `3499109537`
 * - Burst Fanfare (`1133864337`, 0..400) + C2 overflow Fanfare (`202623360`, 0..400)
 *   combined into `furina_fanfare_stacks` (0..800)
 * - C6 Center of Attention Hydro infusion (`furina_chalice_of_love`) and Pneuma
 *   extra HP damage alignment (`furina_pneuma`) from `Avatar_Furina_Constellation_2`
 */
export default function createFurinaAdapter(ctx) {
    let baseFanfare = 0;
    let overflowFanfare = 0;

    function syncFanfare() {
        let total = Math.max(0, Math.min(800, Math.round(baseFanfare + overflowFanfare)));
        ctx.setCondition('furina_fanfare_stacks', total);
    }

    return {
        init() {
            ctx.setCondition('furina_fanfare_stacks', 0);
            ctx.setCondition('furina_chalice_of_love', 0);
            ctx.setCondition('furina_pneuma', 0);
        },

        globalValues: {
            '*': {
                '3499109537'(val, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    let offers = val === null || val === undefined ? 0 : Math.max(0, Math.min(4, Math.round(val)));
                    ctx.setCondition('furina_hp_offers', offers);
                },
                '1133864337'(val, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    baseFanfare = val === null || val === undefined ? 0 : Math.max(0, val);
                    syncFanfare();
                },
                '202623360'(val, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    overflowFanfare = val === null || val === undefined ? 0 : Math.max(0, val);
                    syncFanfare();
                },
            },
        },

        modifiers: {
            'Avatar_Furina_Constellation_2': {
                'Furina_WaterEnhancedMode#5'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('furina_chalice_of_love', act === 'add' ? 1 : 0);
                },
                // Internal Ousia/Pneuma names are swapped on Furina's C6 modifiers:
                // Ousia_LoseHP corresponds to gameplay Pneuma (+25% Max HP dmg),
                // while Pneuma_Heal corresponds to gameplay Ousia (party healing).
                'Furina_WaterEnhancedMode_Ousia_LoseHP#8'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('furina_pneuma', act === 'add' ? 1 : 0);
                },
                'Furina_WaterEnhancedMode_Pneuma_Heal#10'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') ctx.setCondition('furina_pneuma', 0);
                },
            },
        },
    };
}
