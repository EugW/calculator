/**
 * Vodyanitsa capture adapter.
 *
 * Tracks:
 * - Song of Ages Past (`Avatar_Vodyanitsa_ElementalArt`
 *   `UNIQUE_Avatar_Vodyanitsa_ElementalArt_Buff_GrandHandler#11`)
 * - A4 Lead Vocal (`UNIQUE_Avatar_Vodyanitsa_ElementalArt_Concerto_PreHandler#14`,
 *   active-character stacks) and Chorus
 *   (`UNIQUE_Avatar_Vodyanitsa_ElementalArt_Concerto_ExtraPreHandler#13`,
 *   off-field teammate stacks) — added ~0.16s after initial E hit and deleted
 *   the moment their stack quotas are exhausted
 * - C1 healing ATK% (`UNIQUE_Avatar_Vodyanitsa_Constellation_1_GrandHandler#8`)
 * - C2 Horn hit CRIT DMG & A1 Wandering Vortex mode (`Bullet_Vodyanitsa_ElementalArt`
 *   `UNIQUE_Avatar_Vodyanitsa_Constellation_2_IceWaterCritHurt#2` /
 *   `UNIQUE_Avatar_Vodyanitsa_Constellation_2_StarSwirlCritHurt#3`)
 * - C4 Max HP% stacks (`Avatar_Vodyanitsa_ElementalArt` `Vodyanitsa_Constellation_4_Buff#18`, 0..3)
 */
export default function createVodyanitsaAdapter(ctx) {
    let c4Stacks = 0;
    let c2IceWater = false;
    let c2StarSwirl = false;

    function syncC2() {
        ctx.setCondition('vodyanitsa_c2_horn_hit', (c2IceWater || c2StarSwirl) ? 1 : 0);
        if (c2StarSwirl) {
            ctx.setCondition('vodyanitsa_wandering_vortex', 1);
        } else if (c2IceWater) {
            ctx.setCondition('vodyanitsa_wandering_vortex', 0);
        }
    }

    return {
        init() {
            ctx.setCondition('vodyanitsa_song_of_ages_past', 0);
            ctx.setCondition('vodyanitsa_wandering_vortex', 0);
            ctx.setCondition('vodyanitsa_lead_vocal', 0);
            ctx.setCondition('vodyanitsa_chorus', 0);
            ctx.setCondition('vodyanitsa_c1_healing', 0);
            ctx.setCondition('vodyanitsa_c2_horn_hit', 0);
            ctx.setCondition('vodyanitsa_c4_hp_stacks', 0);
        },

        modifiers: {
            'Avatar_Vodyanitsa_ElementalArt': {
                'UNIQUE_Avatar_Vodyanitsa_ElementalArt_Buff_GrandHandler#11'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('vodyanitsa_song_of_ages_past', act === 'add' ? 1 : 0);
                },
                'UNIQUE_Avatar_Vodyanitsa_ElementalArt_Concerto_PreHandler#14'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('vodyanitsa_lead_vocal', act === 'add' ? 25 : 0);
                },
                'UNIQUE_Avatar_Vodyanitsa_ElementalArt_Concerto_ExtraPreHandler#13'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('vodyanitsa_chorus', act === 'add' ? 10 : 0);
                },
                'UNIQUE_Avatar_Vodyanitsa_Constellation_1_GrandHandler#8'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('vodyanitsa_c1_healing', act === 'add' ? 1 : 0);
                },
                'Vodyanitsa_Constellation_4_Buff#18'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c4Stacks = Math.max(0, Math.min(3, c4Stacks + (act === 'add' ? 1 : -1)));
                    ctx.setCondition('vodyanitsa_c4_hp_stacks', c4Stacks);
                },
            },
            'Bullet_Vodyanitsa_ElementalArt': {
                'UNIQUE_Avatar_Vodyanitsa_Constellation_2_IceWaterCritHurt#2'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c2IceWater = act === 'add';
                    syncC2();
                },
                'UNIQUE_Avatar_Vodyanitsa_Constellation_2_StarSwirlCritHurt#3'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c2StarSwirl = act === 'add';
                    syncC2();
                },
            },
        },
    };
}
