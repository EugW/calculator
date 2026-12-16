/**
 * Alhaitham capture adapter.
 *
 * Tracks:
 * - Chisel-Light Mirror infusion (`alhaitham_mirror`) from
 *   `Avatar_Alhatham_ForlornLotus` (`UNIQUE_Alhatham_ForlornLotus_LV1#4` /
 *   `UNIQUE_Avatar_Alhatham_ForlornLotusMode#9`), with normal/charged/plunge
 *   attack element fallback (never inferred from inherently Dendro Skill/Burst hits).
 * - Elemental Burst cast snapshot (`burst.alhaitham_single_instance_dmg`):
 *   `Avatar_Alhatham_ElementalBurst_Aftermath` spawns gadget `41078011` at the end
 *   of `ElementalBurst_State`, snapshotting Alhaitham's FightProp (ATK, EM, CRIT)
 *   while A4 `Mysteries Laid Bare` (`ModifyDamageMixin`) stays dynamic at hit time.
 */
export default function createAlhaithamAdapter(ctx) {
    return {
        modifiers: {
            'Avatar_Alhatham_ForlornLotus': {
                'UNIQUE_Alhatham_ForlornLotus_LV1#4'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('alhaitham_mirror', act === 'add' ? 1 : 0);
                },
                'UNIQUE_Avatar_Alhatham_ForlornLotusMode#9'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('alhaitham_mirror', act === 'add' ? 1 : 0);
                },
            },
            'Avatar_Alhatham_ElementalBurst': {
                'ElementalBurst_State#4'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add' || act === 'del') {
                        ctx.captureAbilitySnapshot('burst.alhaitham_single_instance_dmg');
                    }
                },
            },
        },

        resolveHit(hit, defaultFeature) {
            if (hit.charId === ctx.charId && defaultFeature && defaultFeature.startsWith('attack.')) {
                if (hit.element === 'Dendro') {
                    ctx.setCondition('alhaitham_mirror', 1);
                } else if (hit.element === 'Physical') {
                    ctx.setCondition('alhaitham_mirror', 0);
                }
            }
            return defaultFeature;
        },
    };
}
