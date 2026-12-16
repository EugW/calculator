/**
 * Anastasya capture adapter.
 *
 * Tracks:
 * - Blessing mode (`anastasya_blessing`: `'love'` / `'honor'`) from Tap/Hold Skill &
 *   Love/Honor Burst handlers (plus hit-feature fallback for resilience)
 * - Love Burst To the New World (`anastasya_to_the_new_world` via
 *   `Avatar_Anastasya_ElementalBurst_Mercy` `UNIQUE_Avatar_Anastasya_Mercy_StarReact_DamageUp#25`)
 * - A1 Accolades (`anastasya_accolades`) and Sealing state (`anastasya_sealing_state`:
 *   `0` / `'self_sealed'` / `'others_sealed'`) by tracking all party members holding
 *   `UNIQUE_Avatar_Anastasya_PermanentSkill_1#1` / `_Sealed_Retain#4`, Love self-sealing
 *   `UNIQUE_Avatar_Anastasya_Mercy_FrozenSelf_State#22`, and C6 Honor Virtual Sealed
 *   `UNIQUE_Avatar_Anastasya_C6_VirtualSealed_Bonus#7`
 * - C2 (`anastasya_c2` via `MercyHandler#1` / `MercyTeamBuff#2` in Love mode,
 *   `DescenderHandler#0` in Honor mode) and C6 (`anastasya_c6` via
 *   `Mercy_StarReactionDamageUp#13` / `Handler#14` in Love mode,
 *   `Descender_StarReactionDamageUp#11` in Honor mode)
 * - C6 hit disambiguation: remaps `Anastasya_Breaking_Descender03_C6_Damage` to
 *   `burst.anastasya_c6_doom_3_*` and resolves `Avatar_Anastasya_Constellation_6_Mercy_Attack`
 *   (`c6.p3`) to `burst.anastasya_c6_triumph_*`
 */
export default function createAnastasyaAdapter(ctx) {
    const unsealedTargets = new Set();
    const retainedTargets = new Set();
    let blessing = 'love';
    let selfSealed = false;
    let virtualSealed = false;
    const mercyBuffTargets = new Set();
    let c2Honor = false;
    const c2LoveTargets = new Set();
    let c2LoveHandler = false;
    let c6Honor = false;
    const c6LoveTargets = new Set();
    let c6LoveHandler = false;

    function syncAccolades() {
        if (virtualSealed) {
            ctx.setCondition('anastasya_accolades', 1);
            ctx.setCondition('anastasya_sealing_state', 'others_sealed');
            return;
        }
        let active = unsealedTargets.size > 0 || retainedTargets.size > 0;
        ctx.setCondition('anastasya_accolades', active ? 1 : 0);
        if (!active) {
            ctx.setCondition('anastasya_sealing_state', 0);
            return;
        }
        let selfHasUnsealed = false;
        let teammateHasUnsealed = false;
        for (const t of unsealedTargets) {
            if (ctx.isSelf(t)) selfHasUnsealed = true;
            else if (ctx.isTeammate(t)) teammateHasUnsealed = true;
        }
        if (selfSealed || (!selfHasUnsealed && teammateHasUnsealed)) {
            ctx.setCondition('anastasya_sealing_state', 'self_sealed');
        } else if (selfHasUnsealed && !teammateHasUnsealed && ctx.teamMembers.length > 1) {
            ctx.setCondition('anastasya_sealing_state', 'others_sealed');
        } else {
            ctx.setCondition('anastasya_sealing_state', 0);
        }
    }

    function syncC2() {
        const active = blessing === 'honor'
            ? c2Honor
            : (c2LoveHandler || c2LoveTargets.size > 0);
        ctx.setCondition('anastasya_c2', active ? 1 : 0);
    }

    function syncC6() {
        const active = blessing === 'honor'
            ? c6Honor
            : (c6LoveHandler || c6LoveTargets.size > 0);
        ctx.setCondition('anastasya_c6', active ? 1 : 0);
    }

    function setBlessing(mode) {
        blessing = mode;
        ctx.setCondition('anastasya_blessing', mode);
        syncC2();
        syncC6();
    }

    return {
        init() {
            ctx.setCondition('anastasya_radiance_stellarswirl', 0);
            ctx.setCondition('anastasya_blessing', 'love');
            ctx.setCondition('anastasya_to_the_new_world', 0);
            ctx.setCondition('anastasya_accolades', 0);
            ctx.setCondition('anastasya_sealing_state', 0);
            ctx.setCondition('anastasya_c2', 0);
            ctx.setCondition('anastasya_c6', 0);
        },

        modifiers: {
            'Avatar_Anastasya_ElementalArt_Click': {
                'UNIQUE_Avatar_Anastasya_ElementalArt_Click_Handler#6'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        setBlessing('love');
                    }
                },
            },

            'Avatar_Anastasya_ElementalArt_Hold': {
                'UNIQUE_Avatar_Anastasya_ElementalArt_Hold_Handler#43'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    setBlessing(act === 'add' ? 'honor' : 'love');
                },
            },

            'Avatar_Anastasya_ElementalBurst_Mercy': {
                'UNIQUE_Avatar_Anastasya_Mercy_Handler#23'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        setBlessing('love');
                    }
                },
                'UNIQUE_Avatar_Anastasya_Mercy_StarReact_DamageUp#25'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') mercyBuffTargets.add(ev.target);
                    else if (act === 'del') mercyBuffTargets.delete(ev.target);
                    else return;
                    ctx.setCondition('anastasya_to_the_new_world', mercyBuffTargets.size > 0 ? 1 : 0);
                },
                'UNIQUE_Avatar_Anastasya_Mercy_FrozenSelf_State#22'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    selfSealed = act === 'add';
                    syncAccolades();
                },
            },

            'Avatar_Anastasya_ElementalBurst_Descender': {
                'UNIQUE_Avatar_Anastasya_Descender_Handler#30'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        setBlessing('honor');
                    }
                },
            },

            'Avatar_Anastasya_PermanentSkill_1': {
                'UNIQUE_Avatar_Anastasya_PermanentSkill_1#1'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') unsealedTargets.add(ev.target);
                    else if (act === 'del') unsealedTargets.delete(ev.target);
                    else return;
                    syncAccolades();
                },
                'UNIQUE_Avatar_Anastasya_PermanentSkill_1_Sealed_Retain#4'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') retainedTargets.add(ev.target);
                    else if (act === 'del') retainedTargets.delete(ev.target);
                    else return;
                    syncAccolades();
                },
            },

            'Avatar_Anastasya_Constellation_2': {
                'UNIQUE_Avatar_Anastasya_Constellation_2_DescenderHandler#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c2Honor = act === 'add';
                    syncC2();
                },
                'UNIQUE_Avatar_Anastasya_Constellation_2_MercyHandler#1'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c2LoveHandler = act === 'add';
                    if (!c2LoveHandler) c2LoveTargets.clear();
                    syncC2();
                },
                'UNIQUE_Avatar_Anastasya_Constellation_2_MercyTeamBuff#2'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') c2LoveTargets.add(ev.target);
                    else if (act === 'del') c2LoveTargets.delete(ev.target);
                    else return;
                    syncC2();
                },
            },

            'Avatar_Anastasya_Constellation_6': {
                'UNIQUE_Avatar_Anastasya_C6_VirtualSealed_Bonus#7'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    virtualSealed = act === 'add';
                    syncAccolades();
                },
                'UNIQUE_Avatar_Anastasya_Constellation_6_Descender_StarReactionDamageUp#11'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c6Honor = act === 'add';
                    syncC6();
                },
                'UNIQUE_Avatar_Anastasya_Constellation_6_Mercy_StarReactionDamageUp#13'(act, ev) {
                    if (!ctx.memberForAvatar(ev.target)) return;
                    if (act === 'add') c6LoveTargets.add(ev.target);
                    else if (act === 'del') c6LoveTargets.delete(ev.target);
                    else return;
                    syncC6();
                },
                'UNIQUE_Avatar_Anastasya_Constellation_6_Mercy_StarReactionDamageUpHandler#14'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    c6LoveHandler = act === 'add';
                    if (!c6LoveHandler) c6LoveTargets.clear();
                    syncC6();
                },
            },
        },

        resolveHit(hit, defaultFeature) {
            if (hit.charId !== ctx.charId) return defaultFeature;
            if (
                hit.modName === 'Avatar_Anastasya_Constellation_6_Mercy_Attack'
                || (Array.isArray(hit.talents) && hit.talents.includes('c6.p3'))
            ) {
                setBlessing('love');
                if (hit.tag === 'StarSwirlIceDamage') {
                    ctx.setCondition('anastasya_radiance_stellarswirl', 1);
                    return 'burst.anastasya_c6_triumph_stellarswirl';
                }
                ctx.setCondition('anastasya_radiance_stellarswirl', 0);
                return 'burst.anastasya_c6_triumph_stellarconduct';
            }
            if (!defaultFeature) return defaultFeature;
            let feature = defaultFeature;
            if (hit.modName === 'Anastasya_Breaking_Descender03_C6_Damage') {
                if (feature === 'burst.anastasya_doom_3_stellarconduct') {
                    feature = 'burst.anastasya_c6_doom_3_stellarconduct';
                } else if (feature === 'burst.anastasya_doom_3_stellarswirl') {
                    feature = 'burst.anastasya_c6_doom_3_stellarswirl';
                }
            }
            if (feature.endsWith('_stellarswirl')) {
                ctx.setCondition('anastasya_radiance_stellarswirl', 1);
            } else if (feature.endsWith('_stellarconduct')) {
                ctx.setCondition('anastasya_radiance_stellarswirl', 0);
            }
            if (
                feature.startsWith('attack.anastasya_spear_hit_')
                || feature.startsWith('burst.anastasya_evernight_')
                || feature.startsWith('burst.anastasya_doom_')
                || feature.startsWith('burst.anastasya_c6_doom_')
                || feature === 'skill.anastasya_hold_skill'
            ) {
                setBlessing('honor');
            } else if (
                feature.startsWith('skill.anastasya_palestar_crown_')
                || feature.startsWith('burst.anastasya_palestar_crown_')
                || feature.startsWith('burst.anastasya_triumph_')
                || feature.startsWith('burst.anastasya_c6_triumph_')
                || feature === 'burst.anastasya_to_the_new_world_dmg'
                || feature === 'skill.anastasya_tap_skill'
            ) {
                setBlessing('love');
            }
            return feature;
        },
    };
}
