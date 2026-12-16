/**
 * Danica capture adapter.
 *
 * Tracks:
 * - Storm Anchor & Attendant Form (`danica_attendant_form`: `'storm_anchor'` /
 *   `'royal_guard'` / `'cleaner'`) from `Avatar_Danica_ElementalArt_CombatMaid`
 *   (`UNIQUE_Danica_A1_AnchorDebuffHandler#23`, `UNIQUE_Anchor_Effect_Guard_State#19`,
 *   `UNIQUE_Anchor_Effect_Combat_State#17`) and `Avatar_Danica_ElementalArt_E2`
 *   (`UNIQUE_Danica_GuardMaid_Form#31`, `UNIQUE_Danica_CombatMaid_Form#28`)
 * - Elemental Burst Formal Dress (`danica_rite_to_cleanse_the_world`) and Royal Guard ATK
 *   snapshot (`royal_guard_atk`) from `Avatar_Danica_ElementalBurst`
 *   (`UNIQUE_Danica_FormalDress_State#24`, `UNIQUE_Danica_FormalDress_Guard_State#21`,
 *   with `#22` fallback when `#21` is absent)
 * - A4 Cleaner ATK SPD stacks (`danica_a4_cleaner_stacks` via
 *   `Danica_A2_AnchorNA_AtkSpeed_Stack1..3#14..16`); A4 Royal Guard +20% ATK is automatic
 *   whenever `danica_attendant_form === 'royal_guard'` at A4+
 * - C2 Cleansing Edict (`danica_c2_cleansing_edict` via `UNIQUE_Danica_C2_FieldSkillEmpowerConsume#26`)
 *   and C2 Raise a Chorus (`danica_c2_raise_a_chorus` per-receiver with 10-stack quota:
 *   Cleaner consumes 2 stacks/SC hit, others consume 1 stack/SC hit; reset on `#4`/`#8`/`#9`)
 */
const C2_CHORUS_MAX_STACKS = 10;
const C2_CHORUS_CLEANER_COST = 2;

export default function createDanicaAdapter(ctx) {
    let anchorActive = false;
    let guardForm = false;
    let cleanerForm = false;
    let guardSnapshotActive = false;
    const chorusStacks = new Map();

    function chorusCost(charId) {
        return (charId === ctx.charId && cleanerForm) ? C2_CHORUS_CLEANER_COST : 1;
    }

    function syncChorusFor(charId) {
        const rem = chorusStacks.get(charId) || 0;
        ctx.setCondition('danica_c2_raise_a_chorus', rem >= chorusCost(charId) ? 1 : 0, {receiverId: charId});
    }

    function syncForm() {
        if (cleanerForm) {
            ctx.setCondition('danica_attendant_form', 'cleaner');
        } else if (guardForm) {
            ctx.setCondition('danica_attendant_form', 'royal_guard');
        } else if (anchorActive) {
            ctx.setCondition('danica_attendant_form', 'storm_anchor');
        } else {
            ctx.setCondition('danica_attendant_form', 0);
        }
        if (chorusStacks.has(ctx.charId)) {
            syncChorusFor(ctx.charId);
        }
    }

    function isStellarConductHit(hit, featureName) {
        if (hit.tag === 'StarSuperconductorIceDamage' || hit.tag === 'StarSuperconductorElectricDamage') {
            return true;
        }
        if (!featureName || featureName.startsWith('reaction.')) return false;
        const info = ctx.teamMembers.find((m) => m.charId === hit.charId);
        if (!info || !info.member) return false;
        const feats = info.member.getAllFeaturesByName(featureName, {ignoreRotation: true});
        return Array.isArray(feats) && feats.some((f) => f && f.damageType === 'stellarconduct');
    }

    function onAtkSpeedStack(level) {
        return function(act, ev) {
            if (!ctx.isSelf(ev.target)) return;
            if (act === 'add') {
                ctx.setCondition('danica_a4_cleaner_stacks', level);
            } else if (act === 'del') {
                ctx.setCondition('danica_a4_cleaner_stacks', 0);
            }
        };
    }

    return {
        init() {
            ctx.setCondition('danica_attendant_form', 0);
            ctx.setCondition('danica_rite_to_cleanse_the_world', 0);
            ctx.setCondition('danica_a4_cleaner_stacks', 0);
            ctx.setCondition('danica_c2_cleansing_edict', 0);
            ctx.setConditionForAll('danica_c2_raise_a_chorus', 0);
        },

        modifiers: {
            'Avatar_Danica_ElementalArt_CombatMaid': {
                'UNIQUE_Danica_A1_AnchorDebuffHandler#23'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    anchorActive = act === 'add';
                    syncForm();
                },
                'UNIQUE_Anchor_Effect_Guard_State#19'(act, ev) {
                    if (!ctx.isTeam(ev.target)) return;
                    guardForm = act === 'add';
                    if (guardForm) cleanerForm = false;
                    syncForm();
                },
                'UNIQUE_Anchor_Effect_Combat_State#17'(act, ev) {
                    if (!ctx.isTeam(ev.target)) return;
                    cleanerForm = act === 'add';
                    if (cleanerForm) guardForm = false;
                    syncForm();
                },
                'Danica_A2_AnchorNA_AtkSpeed_Stack1#14': onAtkSpeedStack(1),
                'Danica_A2_AnchorNA_AtkSpeed_Stack2#15': onAtkSpeedStack(2),
                'Danica_A2_AnchorNA_AtkSpeed_Stack3#16': onAtkSpeedStack(3),
            },

            'Avatar_Danica_ElementalArt_E2': {
                'UNIQUE_Danica_GuardMaid_Form#31'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    guardForm = act === 'add';
                    if (guardForm) cleanerForm = false;
                    syncForm();
                },
                'UNIQUE_Danica_CombatMaid_Form#28'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    cleanerForm = act === 'add';
                    if (cleanerForm) guardForm = false;
                    syncForm();
                },
                'UNIQUE_Danica_C2_FieldSkillEmpowerConsume#26'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('danica_c2_cleansing_edict', act === 'add' ? 1 : 0);
                },
            },

            'Avatar_Danica_ElementalBurst': {
                'UNIQUE_Danica_FormalDress_State#24'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('danica_rite_to_cleanse_the_world', act === 'add' ? 1 : 0);
                },
                'UNIQUE_Danica_FormalDress_Guard_State#21'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        guardSnapshotActive = true;
                        ctx.captureEffectSnapshot('royal_guard_atk');
                    } else if (act === 'del') {
                        guardSnapshotActive = false;
                        ctx.clearEffectSnapshot('royal_guard_atk');
                    }
                },
                'UNIQUE_Danica_FormalDress_Guard_TeamBuff#22'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        if (!guardSnapshotActive) {
                            guardSnapshotActive = true;
                            ctx.captureEffectSnapshot('royal_guard_atk');
                        }
                    } else if (act === 'del') {
                        guardSnapshotActive = false;
                        ctx.clearEffectSnapshot('royal_guard_atk');
                    }
                },
            },

            'Avatar_Danica_Constellation_2': {
                'UNIQUE_Danica_C2_DamageExtraReset#4'(act, ev) {
                    if (!ctx.isSelf(ev.target) || act !== 'add') return;
                    for (const cid of chorusStacks.keys()) {
                        chorusStacks.set(cid, C2_CHORUS_MAX_STACKS);
                        syncChorusFor(cid);
                    }
                },
                'UNIQUE_Danica_C2_SelfDamageExtra#8'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') {
                        chorusStacks.set(ctx.charId, C2_CHORUS_MAX_STACKS);
                    } else if (act === 'del') {
                        chorusStacks.delete(ctx.charId);
                    } else {
                        return;
                    }
                    syncChorusFor(ctx.charId);
                },
                'UNIQUE_Danica_C2_TeamDamageExtra#9'(act, ev) {
                    if (ctx.isSelf(ev.target)) return;
                    const info = ctx.memberForAvatar(ev.target);
                    if (!info) return;
                    if (act === 'add') {
                        chorusStacks.set(info.charId, C2_CHORUS_MAX_STACKS);
                    } else if (act === 'del') {
                        chorusStacks.delete(info.charId);
                    } else {
                        return;
                    }
                    syncChorusFor(info.charId);
                },
            },
        },

        onHitAfter(hit, feature) {
            if (!chorusStacks.has(hit.charId)) return;
            if (!isStellarConductHit(hit, feature)) return;
            const cost = chorusCost(hit.charId);
            const rem = chorusStacks.get(hit.charId) || 0;
            if (rem >= cost) {
                chorusStacks.set(hit.charId, rem - cost);
                syncChorusFor(hit.charId);
            }
        },
    };
}
