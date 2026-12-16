/**
 * Vesna capture adapter.
 *
 * Tracks:
 * - Armed for Action (`Avatar_Vesna_ElementalArt` `UNIQUE_Vesna_ElementalArt_Buff_Handler#1`)
 * - Windborne Sword level (`Vesna_ElementalArt_Type_01..03#9..11`)
 * - A1 Disciplinary Action stacks (`Avatar_Vesna_PermanentSkill_1` `Vesna_PermanentSkill_1_Buff#1`, 0..6)
 * - Radiance: Stellar Swirl (`Avatar_Vesna_PermanentSkill_2` `Vesna_PermanentSkill_2_Buff#2`)
 */
export default function createVesnaAdapter(ctx) {
    let disciplinaryStacks = 0;

    return {
        init() {
            ctx.setCondition('vesna_armed_for_action', 0);
            ctx.setCondition('vesna_sword_energy', 0);
            ctx.setCondition('vesna_windborne_sword_uses', 0);
            ctx.setCondition('vesna_disciplinary_action', 0);
            ctx.setCondition('vesna_radiance_stellarswirl', 0);
        },

        modifiers: {
            'Avatar_Vesna_ElementalArt': {
                'UNIQUE_Vesna_ElementalArt_Buff_Handler#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    let active = act === 'add';
                    ctx.setCondition('vesna_armed_for_action', active ? 1 : 0);
                    ctx.setCondition('vesna_sword_energy', active ? 6 : 0);
                    if (!active) ctx.setCondition('vesna_windborne_sword_uses', 0);
                },
                'Vesna_ElementalArt_Type_01#9'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('vesna_windborne_sword_uses', 1);
                    }
                },
                'Vesna_ElementalArt_Type_02#10'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('vesna_windborne_sword_uses', 2);
                    }
                },
                'Vesna_ElementalArt_Type_03#11'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('vesna_windborne_sword_uses', 3);
                    }
                },
            },
            'Avatar_Vesna_PermanentSkill_1': {
                'Vesna_PermanentSkill_1_Buff#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    disciplinaryStacks = Math.max(0, Math.min(6, disciplinaryStacks + (act === 'add' ? 1 : -1)));
                    ctx.setCondition('vesna_disciplinary_action', disciplinaryStacks);
                },
            },
            'Avatar_Vesna_PermanentSkill_2': {
                'Vesna_PermanentSkill_2_Buff#2'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('vesna_radiance_stellarswirl', act === 'add' ? 1 : 0);
                },
            },
        },
    };
}
