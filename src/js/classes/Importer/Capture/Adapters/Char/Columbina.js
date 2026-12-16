/**
 * Columbina capture adapter.
 *
 * Tracks:
 * - A1 Lunacy's Lure stacks (`Avatar_Columbina_PermanentSkill_1`
 *   `Avatar_Columbina_PermanentSkill_Buff#0`, 0..3)
 * - Burst Lunar Domain (`Avatar_Columbina_ElementalBurst_MoonField`
 *   `UNIQUE_Columbina_InMoonField_OnTeam#13`, team)
 * - C2 Lunar Brilliance HP% (`Avatar_Columbina_Constellation_2`
 *   `Avatar_Columbina_Constellation_2_BuffOnColumbina#0`, self) and dominant
 *   Lunar reaction stat buff (`MoonShockBuff#8` -> electro,
 *   `MoonOverGrowBuff#5` -> dendro, `MoonCrystalBuff#2` -> geo, team)
 * - C4 single-trigger flat HP bonus (`Avatar_Columbina_Constellation_4`
 *   `Avatar_Columbina_Constellation_4_Timer#0` arms the current Gravity
 *   Interference gadget spawned alongside `Columbina_ElementalArt_AvatarGadget`
 *   `AvatarGadget_SetTarget_OnLocalAvatar#4`; cleared before the next Gravity
 *   Interference or after its hit(s) land, and never applied to Charged Attack
 *   Moondew Cleanse)
 * - C6 elemental CRIT DMG (`Avatar_Columbina_ElementalBurst_MoonField`
 *   `UNIQUE_Avatar_Columbina_Constellation_6_{Electric,Grass,Rock,Water}Buff`)
 */

const C2_DOMINANT_MODS = {
    'Avatar_Columbina_Constellation_2_MoonShockBuff#8': 'electro',
    'Avatar_Columbina_Constellation_2_MoonOverGrowBuff#5': 'dendro',
    'Avatar_Columbina_Constellation_2_MoonCrystalBuff#2': 'geo',
};

const C6_CRIT_MODS = {
    'UNIQUE_Avatar_Columbina_Constellation_6_ElectricBuff#9': 'electro',
    'UNIQUE_Avatar_Columbina_Constellation_6_GrassBuff#10': 'dendro',
    'UNIQUE_Avatar_Columbina_Constellation_6_RockBuff#11': 'geo',
    'UNIQUE_Avatar_Columbina_Constellation_6_WaterBuff#12': 'hydro',
};

const SINGLE_HIT_INTERFERENCE = new Set([
    'skill.columbina_lunar_charged_dmg',
    'skill.columbina_lunar_crystallize_dmg',
]);

export default function createColumbinaAdapter(ctx) {
    let lunacyStacks = 0;
    const dominantActive = new Map();
    const c6ByChar = new Map();

    let c4Active = false;
    let c4StartAt = null;
    let c4FiredAt = null;
    let c4FiredType = null;
    let c4BloomHits = 0;
    let c4Suppressed = false;

    function clearC4() {
        if (!c4Active && !c4Suppressed) return;
        c4Active = false;
        c4StartAt = null;
        c4FiredAt = null;
        c4FiredType = null;
        c4BloomHits = 0;
        c4Suppressed = false;
        ctx.setCondition('columbina_c4_dmg_bonus', 0);
    }

    function maybeExpireC4(t) {
        if (!c4Active || typeof t !== 'number') return;
        if (c4FiredAt !== null) {
            let windowSec = c4FiredType === 'bloom' ? 1.0 : 0.1;
            if (t - c4FiredAt > windowSec) {
                clearC4();
                return;
            }
        }
        if (c4StartAt !== null && t - c4StartAt > 2.0) {
            clearC4();
        }
    }

    return {
        init() {
            ctx.setCondition('columbina_lunacy_stacks', 0);
            ctx.setCondition('columbina_lunar_domain', 0);
            ctx.setCondition('columbina_lunar_brilliance', 0);
            ctx.setCondition('columbina_c2_dominant_lunar', 0);
            ctx.setCondition('columbina_c4_dmg_bonus', 0);
            ctx.setConditionForAll('columbina_c6_crit', 0);
        },

        modifiers: {
            'Avatar_Columbina_PermanentSkill_1': {
                'Avatar_Columbina_PermanentSkill_Buff#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act === 'add') lunacyStacks = Math.min(3, lunacyStacks + 1);
                    else if (act === 'del') lunacyStacks = Math.max(0, lunacyStacks - 1);
                    else return;
                    ctx.setCondition('columbina_lunacy_stacks', lunacyStacks);
                },
            },

            'Avatar_Columbina_ElementalBurst_MoonField': {
                'UNIQUE_Columbina_InMoonField_OnTeam#13'(act, ev) {
                    if (!ctx.isTeam(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('columbina_lunar_domain', act === 'add' ? 1 : 0);
                },
                ...Object.fromEntries(Object.entries(C6_CRIT_MODS).map(([spec, elem]) => [
                    spec,
                    (act, ev) => {
                        let info = ctx.memberForAvatar(ev.target);
                        if (!info) return;
                        let set = c6ByChar.get(info.charId);
                        if (act === 'add') {
                            if (!set) {
                                set = new Set();
                                c6ByChar.set(info.charId, set);
                            }
                            set.add(elem);
                        } else if (act === 'del') {
                            if (set) {
                                set.delete(elem);
                                if (set.size === 0) c6ByChar.delete(info.charId);
                            }
                        } else return;

                        let memberVals = c6ByChar.has(info.charId) ? Array.from(c6ByChar.get(info.charId)) : 0;
                        let allElems = new Set();
                        for (const s of c6ByChar.values()) {
                            for (const e of s) allElems.add(e);
                        }
                        ctx.setCondition('columbina_c6_crit', allElems.size ? Array.from(allElems) : 0);
                        ctx.setCondition('columbina_c6_crit', memberVals, {receiverId: info.charId});
                    },
                ])),
            },

            'Avatar_Columbina_Constellation_2': {
                'Avatar_Columbina_Constellation_2_BuffOnColumbina#0'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    if (act !== 'add' && act !== 'del') return;
                    ctx.setCondition('columbina_lunar_brilliance', act === 'add' ? 1 : 0);
                },
                ...Object.fromEntries(Object.entries(C2_DOMINANT_MODS).map(([spec, elem]) => [
                    spec,
                    (act, ev) => {
                        if (!ctx.isTeam(ev.target)) return;
                        if (act === 'add') {
                            dominantActive.delete(spec);
                            dominantActive.set(spec, elem);
                        } else if (act === 'del') {
                            dominantActive.delete(spec);
                        } else return;
                        let chosen = 0;
                        for (const val of dominantActive.values()) {
                            chosen = val;
                        }
                        ctx.setCondition('columbina_c2_dominant_lunar', chosen);
                    },
                ])),
            },

            'Columbina_ElementalArt_AvatarGadget': {
                'AvatarGadget_SetTarget_OnLocalAvatar#4'(act, ev) {
                    if (act !== 'add') return;
                    if (!ctx.isSelf(ev.target) && !ctx.isTeammate(ev.target)) return;
                    // New Gravity Interference spawned; disarm any prior C4 trigger
                    // (if C4 is off CD, Avatar_Columbina_Constellation_4_Timer#0
                    // arrives immediately afterwards on the same tick).
                    clearC4();
                },
            },

            'Avatar_Columbina_Constellation_4': {
                'Avatar_Columbina_Constellation_4_Timer#0'(act, ev) {
                    if (act !== 'add' || !ctx.isSelf(ev.target)) return;
                    c4Active = true;
                    c4StartAt = typeof ev.t === 'number' ? ev.t : null;
                    c4FiredAt = null;
                    c4FiredType = null;
                    c4BloomHits = 0;
                    c4Suppressed = false;
                    ctx.setCondition('columbina_c4_dmg_bonus', 1);
                },
            },
        },

        resolveHit(hit, defaultFeature) {
            if (!c4Active || hit.charId !== ctx.charId) return defaultFeature;
            maybeExpireC4(hit.t);
            if (!c4Active) return defaultFeature;
            // C4 lives on the Gravity Interference gadget and must not apply to
            // Columbina's Moondew Cleanse Charged Attack.
            if (defaultFeature === 'attack.columbina_moondew_cleanse_dmg') {
                c4Suppressed = true;
                ctx.setCondition('columbina_c4_dmg_bonus', 0);
            }
            return defaultFeature;
        },

        onHitAfter(hit, feature) {
            if (c4Suppressed && hit.charId === ctx.charId) {
                c4Suppressed = false;
                if (c4Active) {
                    ctx.setCondition('columbina_c4_dmg_bonus', 1);
                }
                return;
            }
            if (!c4Active || hit.charId !== ctx.charId) return;

            if (SINGLE_HIT_INTERFERENCE.has(feature)) {
                if (typeof hit.t === 'number') {
                    if (c4FiredAt === null) {
                        c4FiredAt = hit.t;
                        c4FiredType = 'single';
                    }
                } else {
                    clearC4();
                }
            } else if (feature === 'skill.columbina_lunar_bloom_dmg') {
                c4BloomHits += 1;
                if (typeof hit.t === 'number') {
                    if (c4FiredAt === null) {
                        c4FiredAt = hit.t;
                        c4FiredType = 'bloom';
                    }
                } else if (c4BloomHits >= 5) {
                    clearC4();
                }
            }
        },
    };
}
