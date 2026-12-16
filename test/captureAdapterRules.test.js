import { DB } from '../src/js/db/DB';
import { Artifact } from '../src/js/classes/Artifact';
import { Condition } from '../src/js/classes/Condition';
import { Team } from '../src/js/classes/Team';
import { CalcSet } from '../src/js/classes/CalcSet';
import { abilityHash } from '../src/js/classes/Importer/Capture/Resolver';
import { AdapterRunner } from '../src/js/classes/Importer/Capture/Adapters/Context';
import { CAPTURE_ADAPTERS } from '../src/js/classes/Importer/Capture/Adapters/Registry';
import { buildRuleAdapter } from '../src/js/classes/Importer/Capture/Adapters/Rules';
import { ARTIFACT_RULES } from '../src/js/classes/Importer/Capture/Adapters/Rules/Artifacts';
import { WEAPON_RULES } from '../src/js/classes/Importer/Capture/Adapters/Rules/Weapons';
import { CHAR_RULES } from '../src/js/classes/Importer/Capture/Adapters/Rules/Chars';
import hitTable from '../src/js/classes/Importer/Capture/HitTable.json';

global.DB = DB;

const VALID_KINDS = new Set([
    'modBool', 'modCount', 'modLevels', 'modDropdown', 'modMulti',
    'gfv', 'effectSnapshot', 'castSnapshot',
]);
const VALID_TARGETS = new Set(['self', 'team', 'monster', 'teammate', 'anyMember', 'any']);

function findWeapon(key) {
    for (const type of ['sword', 'claymore', 'polearm', 'bow', 'catalyst']) {
        const group = DB.Weapons.get(type);
        const w = group && group.get(key);
        if (w) return w;
    }
    return null;
}

function getAllConditions(dbObj, isArtifact) {
    let list = isArtifact ? dbObj.getConditions(4) : dbObj.getConditions();
    if (dbObj.constellation && dbObj.constellation.getConditions) {
        list = list.concat(dbObj.constellation.getConditions(6));
    }
    return Condition.unwrap(list);
}

function findCondition(dbObj, condName, isArtifact, teamCond) {
    if (teamCond) {
        for (const buff of DB.Buffs.getList()) {
            const found = Condition.unwrap(buff.getConditions()).find((c) => c.getName && c.getName() === condName);
            if (found) return found;
        }
        return null;
    }
    return getAllConditions(dbObj, isArtifact).find((c) => c.getName && c.getName() === condName) || null;
}

function getAllPostEffects(dbObj, isArtifact) {
    let list = isArtifact
        ? (dbObj.getPostEffects ? dbObj.getPostEffects(4) : [])
        : (dbObj.getPostEffects ? dbObj.getPostEffects() : (dbObj.postEffects || []));
    if (dbObj.constellation) {
        if (dbObj.constellation.getPostEffects) {
            list = list.concat(dbObj.constellation.getPostEffects(6));
        } else if (Array.isArray(dbObj.constellation.postEffects)) {
            list = list.concat(dbObj.constellation.postEffects);
        }
    }
    return list;
}

function checkModSpec(errors, label, ability, modSpec) {
    if (!ability || typeof ability !== 'string') {
        errors.push(`${label}: missing ability name`);
        return;
    }
    const h = String(abilityHash(ability));
    const list = hitTable.modifiers && hitTable.modifiers[h];
    if (!Array.isArray(list)) {
        errors.push(`${label}: ability '${ability}' (hash ${h}) not found in HitTable.modifiers`);
        return;
    }
    const hashIdx = modSpec.lastIndexOf('#');
    if (hashIdx <= 0 || !/^\d+$/.test(modSpec.slice(hashIdx + 1))) {
        errors.push(`${label}: mod '${modSpec}' must use 'ModifierName#localId' format`);
        return;
    }
    const modName = modSpec.slice(0, hashIdx);
    const localId = Number(modSpec.slice(hashIdx + 1));
    if (localId < 0 || localId >= list.length || list[localId] !== modName) {
        const actualIdx = list.indexOf(modName);
        errors.push(
            `${label}: ${ability} mod '${modSpec}' mismatch — HitTable[${localId}]='${list[localId]}', actual index of '${modName}' is ${actualIdx}`
        );
    }
}

function auditRuleTable(tableName, table, lookupObj, isArtifact) {
    const errors = [];
    for (const [key, spec] of Object.entries(table)) {
        const label = `${tableName}.${key}`;
        const dbObj = lookupObj(key);
        if (!dbObj) {
            errors.push(`${label}: DB object '${key}' not found`);
            continue;
        }
        if (spec.init && typeof spec.init === 'object') {
            for (const condName of Object.keys(spec.init)) {
                if (!findCondition(dbObj, condName, isArtifact, false)) {
                    errors.push(`${label}.init: condition '${condName}' not found on DB object`);
                }
            }
        }
        for (let i = 0; i < (spec.rules || []).length; ++i) {
            const rule = spec.rules[i];
            const rLabel = `${label}.rules[${i}]`;
            if (!VALID_KINDS.has(rule.kind)) {
                errors.push(`${rLabel}: unknown kind '${rule.kind}'`);
                continue;
            }
            if (rule.target && !VALID_TARGETS.has(rule.target)) {
                errors.push(`${rLabel}: unknown target '${rule.target}'`);
            }

            // Validate modifier specs against HitTable.json
            if (rule.kind === 'modBool' || rule.kind === 'modCount' || rule.kind === 'effectSnapshot' || rule.kind === 'castSnapshot') {
                const mods = Array.isArray(rule.mod) ? rule.mod : [rule.mod];
                if (!mods.length || mods.some((m) => typeof m !== 'string')) {
                    errors.push(`${rLabel}: invalid mod list`);
                }
                for (const m of mods) checkModSpec(errors, rLabel, rule.ability, m);
            } else if (rule.kind === 'modLevels' || rule.kind === 'modDropdown' || rule.kind === 'modMulti') {
                const entries = Object.entries(rule.mods || {});
                if (!entries.length) errors.push(`${rLabel}: empty mods map`);
                for (const [m] of entries) checkModSpec(errors, rLabel, rule.ability, m);
            }

            // Validate condition(s) against DB
            if (rule.cond !== undefined) {
                const conds = Array.isArray(rule.cond) ? rule.cond : [rule.cond];
                for (const condName of conds) {
                    const condObj = findCondition(dbObj, condName, isArtifact, !!rule.teamCond);
                    if (!condObj) {
                        errors.push(`${rLabel}: condition '${condName}' not found on DB object`);
                        continue;
                    }
                    const ctype = condObj.getType ? condObj.getType() : '';
                    const maxStacks = condObj.params && condObj.params.maxStacks;
                    if (rule.kind === 'modCount') {
                        if (!Number.isInteger(rule.max) || rule.max < 1) {
                            errors.push(`${rLabel}: invalid modCount max=${rule.max}`);
                        } else if (maxStacks && rule.max > maxStacks) {
                            errors.push(`${rLabel}: modCount max=${rule.max} exceeds DB maxStacks=${maxStacks} on '${condName}'`);
                        }
                    }
                    if (rule.kind === 'modLevels') {
                        for (const lv of Object.values(rule.mods || {})) {
                            if (typeof lv !== 'number' || lv < 1) {
                                errors.push(`${rLabel}: modLevels value '${lv}' must be a positive number`);
                            } else if (maxStacks && lv > maxStacks) {
                                errors.push(`${rLabel}: modLevels value ${lv} exceeds DB maxStacks=${maxStacks} on '${condName}'`);
                            } else if (ctype === 'dropdown') {
                                const vals = (condObj.params && condObj.params.values) || [];
                                if (!vals.some((v) => v.value === lv || v.serializeId === lv)) {
                                    errors.push(`${rLabel}: modLevels value ${lv} not in dropdown values of '${condName}'`);
                                }
                            }
                        }
                    }
                    if (rule.kind === 'modDropdown' || rule.kind === 'modMulti') {
                        const vals = (condObj.params && condObj.params.values) || [];
                        if (rule.kind === 'modMulti' && ctype !== 'dropdown_multiple') {
                            errors.push(`${rLabel}: modMulti targets '${condName}' of type '${ctype}' (expected dropdown_multiple)`);
                        }
                        if (rule.kind === 'modDropdown' && ctype !== 'dropdown') {
                            errors.push(`${rLabel}: modDropdown targets '${condName}' of type '${ctype}' (expected dropdown)`);
                        }
                        for (const optVal of Object.values(rule.mods || {})) {
                            if (!vals.some((v) => v.value === optVal || v.serializeId === optVal)) {
                                errors.push(`${rLabel}: option '${optVal}' not found in '${condName}'`);
                            }
                        }
                    }
                }
            }

            // Validate effectSnapshot keys against snapshots:true PostEffects
            if (rule.kind === 'effectSnapshot' || rule.effectSnapshot !== undefined) {
                const rawKeys = rule.kind === 'effectSnapshot' ? rule.effectKey : rule.effectSnapshot;
                const keys = Array.isArray(rawKeys) ? rawKeys : [rawKeys || ''];
                const snapEffects = getAllPostEffects(dbObj, isArtifact).filter((pe) => pe && pe.params && pe.params.snapshots);
                for (const k of keys) {
                    if (!snapEffects.some((pe) => ((pe.params && pe.params.snapshotKey) || '') === k)) {
                        errors.push(`${rLabel}: effectSnapshot key '${k}' has no matching snapshots:true PostEffect on ${key}`);
                    }
                }
            }

            // Validate castSnapshot features against snapshots:true character features
            if (rule.kind === 'castSnapshot') {
                const feats = Array.isArray(rule.feature) ? rule.feature : [rule.feature];
                const charFeats = dbObj.getFeatures ? dbObj.getFeatures() : [];
                for (const featName of feats) {
                    const matched = charFeats.find((f) => {
                        const full = f.getCategory ? `${f.getCategory()}.${f.getName()}` : f.getName();
                        return full === featName;
                    });
                    if (!matched) {
                        errors.push(`${rLabel}: castSnapshot feature '${featName}' not found on ${key}`);
                    } else if (!matched.snapshots) {
                        errors.push(`${rLabel}: castSnapshot feature '${featName}' on ${key} does not have snapshots: true`);
                    }
                }
            }
        }
    }
    return errors;
}

describe('Declarative capture adapter rule table audit', () => {
    test('every ARTIFACT_RULES entry matches DB conditions and HitTable.modifiers', () => {
        const errors = auditRuleTable('ARTIFACT_RULES', ARTIFACT_RULES, (k) => DB.Artifacts.Sets.get(k), true);
        expect(errors).toEqual([]);
        expect(Object.keys(ARTIFACT_RULES).length).toBeGreaterThanOrEqual(35);
    });

    test('every WEAPON_RULES entry matches DB conditions and HitTable.modifiers', () => {
        const errors = auditRuleTable('WEAPON_RULES', WEAPON_RULES, findWeapon, false);
        expect(errors).toEqual([]);
        expect(Object.keys(WEAPON_RULES).length).toBeGreaterThanOrEqual(50);
    });

    test('every CHAR_RULES entry matches DB conditions, snapshot features, and HitTable.modifiers', () => {
        const errors = auditRuleTable('CHAR_RULES', CHAR_RULES, (k) => DB.Chars.get(k), false);
        expect(errors).toEqual([]);
        expect(Object.keys(CHAR_RULES).length).toBeGreaterThanOrEqual(20);
    });
});

function makeTeam(members) {
    const built = members.map((cfg) => {
        const cs = new CalcSet();
        const charObj = DB.Chars.get(cfg.char);
        cs.setChar(charObj);
        cs.setCharLevels({level: 90, ascension: 6, constellation: cfg.constellation || 0});
        cs.setCharSkills({attack: 10, elemental: 10, burst: 10});
        if (cfg.weapon) {
            const wObj = findWeapon(cfg.weapon);
            cs.setWeapon(wObj);
            cs.setWeaponLevels({level: 90, ascension: 6, refine: cfg.refine || 1});
        } else {
            cs.setWeapon(DB.Weapons.get(charObj.weapon).getFirst(true));
            cs.setWeaponLevels({level: 90, ascension: 6, refine: 1});
        }
        if (cfg.set) {
            const mains = {flower: 'hp', plume: 'atk', sands: 'atk_percent', goblet: 'atk_percent'};
            for (const slot of ['flower', 'plume', 'sands', 'goblet']) {
                cs.setArtifact(new Artifact(5, 20, slot, cfg.set, mains[slot], []));
            }
        }
        return cs;
    });
    const team = Team.fromMember(built[0]);
    built.slice(1).forEach((m, i) => team.setMember(i + 1, m));
    return team;
}

function condValue(overrides, charId, object, condId) {
    const step = (overrides || []).find(
        (s) => s.type === 'condition' && s.charId === charId && s.object === object && s.conditionId === condId
    );
    return step ? step.value : undefined;
}

function modEv(t, act, target, ability, modName, mod) {
    return {type: 'mod', t, act, target, ability: abilityHash(ability), modName, mod};
}

describe('Declarative rule compiler behavior', () => {
    test('modMulti & modBool ref-count monster debuffs across multiple enemies (VV + Deepwood)', () => {
        const team = makeTeam([
            {char: 'Kazuha', weapon: 'FreedomSworn', set: 'ViridescentVenerer'},
            {char: 'Nahida', weapon: 'Widsith', set: 'DeepwoodMemories'},
        ]);
        const kazId = DB.Chars.get('Kazuha').getId();
        const nahId = DB.Chars.get('Nahida').getId();
        const vvCond = DB.Artifacts.Sets.get('ViridescentVenerer').getConditions(4).find((c) => c.getName() === 'set.viridescent_venerer_4');
        const dwCond = DB.Artifacts.Sets.get('DeepwoodMemories').getConditions(4).find((c) => c.getName() === 'set.deepwood_memories_4');
        const vvId = vvCond.getId();
        const dwId = dwCond.getId();
        const pyroVal = vvCond.getSelectedId({'set.viridescent_venerer_4': 'pyro'});
        const pyroHydroVal = vvCond.getSelectedId({'set.viridescent_venerer_4': 'pyro;hydro'});

        const runner = new AdapterRunner(team, CAPTURE_ADAPTERS);
        runner.init({active: 10000047});

        // Apply Pyro VV & Deepwood to 2 monsters, then 1 monster dies ('del')
        runner.onModifier(modEv(1, 'add', 'monster', 'Relic_ReactionWindEnhance', 'UNIQUE_Relic_ElementFireDefDown', 1));
        runner.onModifier(modEv(1, 'add', 'monster', 'Relic_ReactionWindEnhance', 'UNIQUE_Relic_ElementFireDefDown', 1));
        runner.onModifier(modEv(1, 'add', 'monster', 'Relic_ReactionGrassEnhance', 'UNIQUE_Relic_ReactionGrassEnhance_ApplyBuff', 0));
        runner.onModifier(modEv(1, 'add', 'monster', 'Relic_ReactionGrassEnhance', 'UNIQUE_Relic_ReactionGrassEnhance_ApplyBuff', 0));
        runner.onModifier(modEv(2, 'del', 'monster', 'Relic_ReactionWindEnhance', 'UNIQUE_Relic_ElementFireDefDown', 1));
        runner.onModifier(modEv(2, 'del', 'monster', 'Relic_ReactionGrassEnhance', 'UNIQUE_Relic_ReactionGrassEnhance_ApplyBuff', 0));

        // Still active on 2nd monster!
        runner.recordHit({t: 2.5}, {type: 'feature', charId: kazId, feature: 'skill.skill_dmg', count: 1, reaction: 0});
        // Add Hydro VV as well
        runner.onModifier(modEv(3, 'add', 'monster', 'Relic_ReactionWindEnhance', 'UNIQUE_Relic_ElementWaterDefDown', 3));
        runner.recordHit({t: 3.5}, {type: 'feature', charId: kazId, feature: 'skill.skill_dmg', count: 1, reaction: 0});
        // Remove remaining Pyro VV and Deepwood
        runner.onModifier(modEv(4, 'del', 'monster', 'Relic_ReactionWindEnhance', 'UNIQUE_Relic_ElementFireDefDown', 1));
        runner.onModifier(modEv(4, 'del', 'monster', 'Relic_ReactionGrassEnhance', 'UNIQUE_Relic_ReactionGrassEnhance_ApplyBuff', 0));
        runner.recordHit({t: 4.5}, {type: 'feature', charId: kazId, feature: 'skill.skill_dmg', count: 1, reaction: 0});

        const items = runner.getItems();
        expect(condValue(items[0].overrides, kazId, 'artifacts', vvId)).toBe(pyroVal);
        expect(condValue(items[0].overrides, nahId, 'artifacts', dwId)).toBe(1);
        expect(condValue(items[1].overrides, kazId, 'artifacts', vvId)).toBe(pyroHydroVal);
        expect(condValue(items[2].overrides, kazId, 'artifacts', vvId)).toBe(vvCond.getSelectedId({'set.viridescent_venerer_4': 'hydro'}));
        expect(condValue(items[2].overrides, nahId, 'artifacts', dwId)).toBe(0);
    });

    test('modDropdown tracks most recent active option and falls back on expiry (ArchaicPetra)', () => {
        const team = makeTeam([{char: 'Zhongli', set: 'ArchaicPetra'}]);
        const zlId = DB.Chars.get('Zhongli').getId();
        const petraCond = DB.Artifacts.Sets.get('ArchaicPetra').getConditions(4).find((c) => c.getName() === 'set_bonus.archaic_petra_4');
        const petraId = petraCond.getId();
        const pyroId = petraCond.params.values.find((v) => v.value === 'pyro').serializeId;
        const hydroId = petraCond.params.values.find((v) => v.value === 'hydro').serializeId;

        const runner = new AdapterRunner(team, CAPTURE_ADAPTERS);
        runner.init({active: 10000030});

        runner.onModifier(modEv(1, 'add', 10000030, 'Relic_ElementDmgUpAfterCrystalShield', 'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamFireBuff', 1));
        runner.recordHit({t: 1.5}, {type: 'feature', charId: zlId, feature: 'burst.burst_dmg', count: 1, reaction: 0});

        runner.onModifier(modEv(2, 'add', 10000030, 'Relic_ElementDmgUpAfterCrystalShield', 'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamWaterBuff', 5));
        runner.recordHit({t: 2.5}, {type: 'feature', charId: zlId, feature: 'burst.burst_dmg', count: 1, reaction: 0});

        // Hydro expires while Pyro is still active -> falls back to Pyro
        runner.onModifier(modEv(3, 'del', 10000030, 'Relic_ElementDmgUpAfterCrystalShield', 'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamWaterBuff', 5));
        runner.recordHit({t: 3.5}, {type: 'feature', charId: zlId, feature: 'burst.burst_dmg', count: 1, reaction: 0});

        // Pyro expires -> resets to 0
        runner.onModifier(modEv(4, 'del', 10000030, 'Relic_ElementDmgUpAfterCrystalShield', 'UNIQUE_Relic_ElementDmgUpAfterCrystalShield_TeamFireBuff', 1));
        runner.recordHit({t: 4.5}, {type: 'feature', charId: zlId, feature: 'burst.burst_dmg', count: 1, reaction: 0});

        const items = runner.getItems();
        expect(condValue(items[0].overrides, zlId, 'artifacts', petraId)).toBe(pyroId);
        expect(condValue(items[1].overrides, zlId, 'artifacts', petraId)).toBe(hydroId);
        expect(condValue(items[2].overrides, zlId, 'artifacts', petraId)).toBe(pyroId);
        expect(condValue(items[3].overrides, zlId, 'artifacts', petraId)).toBe(0);
    });

    test('modLevels updates multi-condition sets (Husk) and weapon stack dropdowns (Mistsplitter)', () => {
        const team = makeTeam([{char: 'Chiori', weapon: 'MistsplitterReforged', set: 'HuskofOpulentDreams'}]);
        const chId = DB.Chars.get('Chiori').getId();
        const huskDefId = DB.Artifacts.Sets.get('HuskofOpulentDreams').getConditions(4).find((c) => c.getName() === 'set.husk_of_opulent_dreams_4_def').getId();
        const huskGeoId = DB.Artifacts.Sets.get('HuskofOpulentDreams').getConditions(4).find((c) => c.getName() === 'set.husk_of_opulent_dreams_4_geo').getId();
        const mistId = findWeapon('MistsplitterReforged').getConditions().find((c) => c.getName() === 'weapon_mistsplitters_reforged').getId();

        const runner = new AdapterRunner(team, CAPTURE_ADAPTERS);
        runner.init({active: 10000094});

        runner.onModifier(modEv(1, 'add', 10000094, 'Relic_RaiseDefenceAndRock', 'UNIQUE_Relic_DefenderBuff3', 3));
        runner.onModifier(modEv(1, 'add', 10000094, 'Weapon_Sword_Narukami', 'UNIQUE_Weapon_Sword_Narukami_Buff3', 9));
        runner.recordHit({t: 1.5}, {type: 'feature', charId: chId, feature: 'skill.chiori_doll_dmg', count: 1, reaction: 0});

        runner.onModifier(modEv(2, 'del', 10000094, 'Relic_RaiseDefenceAndRock', 'UNIQUE_Relic_DefenderBuff3', 3));
        runner.onModifier(modEv(2, 'add', 10000094, 'Relic_RaiseDefenceAndRock', 'UNIQUE_Relic_DefenderBuff2', 2));
        runner.onModifier(modEv(2, 'del', 10000094, 'Weapon_Sword_Narukami', 'UNIQUE_Weapon_Sword_Narukami_Buff3', 9));
        runner.recordHit({t: 2.5}, {type: 'feature', charId: chId, feature: 'skill.chiori_doll_dmg', count: 1, reaction: 0});

        const items = runner.getItems();
        expect(condValue(items[0].overrides, chId, 'artifacts', huskDefId)).toBe(3);
        expect(condValue(items[0].overrides, chId, 'artifacts', huskGeoId)).toBe(3);
        expect(condValue(items[0].overrides, chId, 'weapon', mistId)).toBe(3);
        expect(condValue(items[1].overrides, chId, 'artifacts', huskDefId)).toBe(2);
        expect(condValue(items[1].overrides, chId, 'artifacts', huskGeoId)).toBe(2);
        expect(condValue(items[1].overrides, chId, 'weapon', mistId)).toBe(0);
    });

    test('castSnapshot + modBool capture Bennett Q -> Fischl Oz & Xiangling Pyronado snapshots', () => {
        const team = makeTeam([
            {char: 'Bennet', set: 'NoblesseOblige'},
            {char: 'Fischl', constellation: 6},
            {char: 'Xiangling', constellation: 6},
        ]);
        const benId = DB.Chars.get('Bennet').getId();
        const fisId = DB.Chars.get('Fischl').getId();
        const xlId = DB.Chars.get('Xiangling').getId();
        const benQId = DB.Chars.get('Bennet').getConditions().find((c) => c.getName() === 'bennet_fantastic_voyage').getId();
        const nobId = DB.Artifacts.Sets.get('NoblesseOblige').getConditions(4).find((c) => c.getName() === 'set.noblesse_oblige_4').getId();
        const xlC6Id = DB.Chars.get('Xiangling').constellation.getConditions(6).find((c) => c.getName() === 'xiangling_condensed_pyronado').getId();

        const runner = new AdapterRunner(team, CAPTURE_ADAPTERS);
        runner.init({active: 10000032});

        // Bennett casts Q -> Noblesse + Fantastic Voyage active
        runner.onModifier(modEv(1, 'add', 10000032, 'Relic_TeamAtkupAfterElementalBurst', 'UNIQUE_Relic_TeamAtkupAfterElementalBurst', 0));
        runner.onModifier(modEv(1, 'add', 10000032, 'Avatar_Bennett_ElementalBurst_Gadget', 'UNIQUE_WarmField_AttackUp', 2));

        // Switch to Fischl -> summon Oz inside Bennett Q (captures snapshot with Bennett Q + Noblesse!)
        runner.onSwitch({type: 'switch', t: 2, avatar: 10000031});
        runner.onModifier(modEv(2.1, 'add', 10000031, 'Ability_Fischl_Skill_S_CrowSummon', 'DoSkill', 3));

        // Switch to Xiangling -> cast Pyronado inside Bennett Q (invincible ends -> captures snapshot!)
        runner.onSwitch({type: 'switch', t: 3, avatar: 10000023});
        runner.onModifier(modEv(3.1, 'add', 10000023, 'Avatar_Xiangling_FireCircleSkillStart', 'invincible', 1));
        runner.onModifier(modEv(3.5, 'add', 10000023, 'Avatar_Xiangling_FireCircle_Material', 'UNIQUE_Xiangling_Talent_236_FireAttackUp', 4));
        runner.onModifier(modEv(3.6, 'del', 10000023, 'Avatar_Xiangling_FireCircleSkillStart', 'invincible', 1));

        // Bennett Q expires later -> Oz & Pyronado hits STILL carry their castSnapshotId from inside Bennett Q!
        runner.onModifier(modEv(10, 'del', 10000032, 'Avatar_Bennett_ElementalBurst_Gadget', 'UNIQUE_WarmField_AttackUp', 2));
        runner.recordHit({t: 11}, {type: 'feature', charId: fisId, feature: 'skill.fischl_oz_dmg', count: 1, reaction: 0});
        runner.recordHit({t: 11.5}, {type: 'feature', charId: xlId, feature: 'burst.xiangling_pyronado', count: 1, reaction: 0});

        const items = runner.getItems();
        const snaps = runner.getSnapshots();
        expect(items[0].castSnapshotId).toBeGreaterThan(0);
        expect(items[1].castSnapshotId).toBeGreaterThan(0);

        const ozSnap = snaps.find((s) => s.id === items[0].castSnapshotId);
        const xlSnap = snaps.find((s) => s.id === items[1].castSnapshotId);
        expect(condValue(ozSnap.overrides, benId, 'char', benQId)).toBe(1);
        expect(condValue(ozSnap.overrides, benId, 'artifacts', nobId)).toBe(1);
        expect(condValue(xlSnap.overrides, benId, 'char', benQId)).toBe(1);
        expect(condValue(xlSnap.overrides, xlId, 'char', xlC6Id)).toBe(1);
        // Live hit overrides show Bennett Q is now OFF
        expect(condValue(items[0].overrides, benId, 'char', benQId)).toBe(0);
    });

    test('buildRuleAdapter supports invert, teamCond, minSetCount, handler chaining, and gfv scaling', () => {
        const log = [];
        const ctx = {
            isSelf: (t) => t === 1001,
            isTeam: (t) => t === 'team',
            isTeammate: (t) => t === 1002,
            setCondition: (c, v) => log.push(['cond', c, v]),
            setTeamCondition: (c, v) => log.push(['team', c, v]),
            captureEffectSnapshot: (k) => log.push(['snapEff', k]),
            clearEffectSnapshot: (k) => log.push(['clrEff', k]),
            captureAbilitySnapshot: (f) => log.push(['snapCast', f]),
            clearAbilitySnapshot: (f) => log.push(['clrCast', f]),
        };

        // Spec gated by minSetCount: 4 returns empty adapter at setCount=2
        const gated = buildRuleAdapter({minSetCount: 4, rules: [{kind: 'modBool', ability: 'A', mod: 'M#0', cond: 'c'}]}, ctx, 2);
        expect(gated).toEqual({});

        // Chained handlers on same (ability, mod), invert, teamCond, gfv threshold + scaled clamp
        const adapter = buildRuleAdapter({
            rules: [
                {kind: 'modBool', ability: 'Ab', mod: 'Mod#0', invert: true, cond: 'inv_cond', effectSnapshot: 'ek'},
                {kind: 'castSnapshot', ability: 'Ab', mod: 'Mod#0', feature: 'skill.foo', clearOnDel: true},
                {kind: 'modBool', ability: 'Ab', mod: 'TeamMod#1', target: 'team', teamCond: true, cond: 'team_flag'},
                {kind: 'gfv', key: 'gv_bool', threshold: 0.5, invert: true, cond: 'gv_inv'},
                {kind: 'gfv', key: 'gv_num', scale: 10, min: 0, max: 25, cond: 'gv_scaled'},
            ],
        }, ctx, 4);

        adapter.init();
        expect(log).toEqual([
            ['cond', 'inv_cond', 1],
            ['team', 'team_flag', 0],
            ['cond', 'gv_inv', 1],
            ['cond', 'gv_scaled', 0],
        ]);
        log.length = 0;

        // Same mod triggers both modBool (invert + effectSnapshot) and castSnapshot
        adapter.modifiers.Ab['Mod#0']('add', {target: 1001});
        adapter.modifiers.Ab['Mod#0']('del', {target: 1001});
        adapter.modifiers.Ab['TeamMod#1']('add', {target: 'team'});
        adapter.globalValues['*'].gv_bool(1, {target: 1001});
        adapter.globalValues['*'].gv_bool(0, {target: 1001});
        adapter.globalValues['*'].gv_num(3.2, {target: 1001});
        adapter.globalValues['*'].gv_num(-1, {target: 1001});

        expect(log).toEqual([
            ['cond', 'inv_cond', 0],
            ['snapEff', 'ek'],
            ['snapCast', 'skill.foo'],
            ['cond', 'inv_cond', 1],
            ['clrEff', 'ek'],
            ['clrCast', 'skill.foo'],
            ['team', 'team_flag', 1],
            ['cond', 'gv_inv', 0],
            ['cond', 'gv_inv', 1],
            ['cond', 'gv_scaled', 25],
            ['cond', 'gv_scaled', 0],
        ]);
    });

    test('modCount clamps stacks 0..max (Marechaussee Hunter) and gfv clamps weapon stacks (PJWS)', () => {
        const team = makeTeam([{char: 'Hutao', weapon: 'PrimordialJadeWingedSpear', set: 'MarechausseeHunter'}]);
        const htId = DB.Chars.get('Hutao').getId();
        const mhId = DB.Artifacts.Sets.get('MarechausseeHunter').getConditions(4).find((c) => c.getName() === 'set.marechaussee_hunter_4').getId();
        const pjwsId = findWeapon('PrimordialJadeWingedSpear').getConditions().find((c) => c.getName() === 'primordial_jade_winged_spear').getId();

        const runner = new AdapterRunner(team, CAPTURE_ADAPTERS);
        runner.init({active: 10000046});

        for (let i = 0; i < 5; ++i) {
            runner.onModifier(modEv(i, 'add', 10000046, 'Relic_BuffWhenHPUpAndDown', 'UNIQUE_Relic_BuffWhenHPUpAndDown_Buff', 0));
        }
        runner.onGlobalValue({type: 'gfv', t: 1, act: 'set', target: 10000046, ability: 0, key: abilityHash('_ABILITY_Pole_13502_AttackBuffLevel'), val: 9});
        runner.recordHit({t: 2}, {type: 'feature', charId: htId, feature: 'attack.charged_hit', count: 1, reaction: 0});

        runner.onModifier(modEv(3, 'del', 10000046, 'Relic_BuffWhenHPUpAndDown', 'UNIQUE_Relic_BuffWhenHPUpAndDown_Buff', 0));
        runner.onGlobalValue({type: 'gfv', t: 3, act: 'clr', target: 10000046, ability: 0, key: abilityHash('_ABILITY_Pole_13502_AttackBuffLevel')});
        runner.recordHit({t: 4}, {type: 'feature', charId: htId, feature: 'attack.charged_hit', count: 1, reaction: 0});

        const items = runner.getItems();
        expect(condValue(items[0].overrides, htId, 'artifacts', mhId)).toBe(3);
        expect(condValue(items[0].overrides, htId, 'weapon', pjwsId)).toBe(7);
        expect(condValue(items[1].overrides, htId, 'artifacts', mhId)).toBe(2);
        expect(condValue(items[1].overrides, htId, 'weapon', pjwsId)).toBe(0);
    });

    test('perReceiver modBool tracks staggered teammate buffs independently (GoldenFrostboundOath + Instructor)', () => {
        const team = makeTeam([
            {char: 'Linnea', weapon: 'GoldenFrostboundOath', set: 'SilkenMoonsSerenade'},
            {char: 'Xilonen', weapon: 'PeakPatrolSong', set: 'Instructor'},
            {char: 'Columbina', weapon: 'NocturnesCurtainCall', set: 'AubadeOfMorningstarAndMoon'},
        ]);
        const linId = DB.Chars.get('Linnea').getId();
        const xilId = DB.Chars.get('Xilonen').getId();
        const colId = DB.Chars.get('Columbina').getId();
        const gfoId = findWeapon('GoldenFrostboundOath').getConditions().find((c) => c.getName() === 'weapon_golden_frostbound_oath').getId();
        const instId = DB.Artifacts.Sets.get('Instructor').getConditions(4).find((c) => c.getName() === 'set.instructor_4').getId();

        const recvVal = (overrides, charId, object, condId, receiverId) => {
            const step = (overrides || []).find(
                (s) => s.type === 'condition' && s.charId === charId && s.object === object && s.conditionId === condId && (s.receiverId || 0) === receiverId,
            );
            return step ? step.value : undefined;
        };

        const runner = new AdapterRunner(team, CAPTURE_ADAPTERS);
        runner.init({active: 10000130});

        // Linnea gets self GoldenFrostboundOath (#1) before Moondrift teammate buff (#2)
        runner.onModifier(modEv(1, 'add', 10000130, 'Weapon_Bow_Alkonost', 'UNIQUE_Bow_Alkonost_Buff', 1));
        // Instructor activates on both Linnea and Xilonen
        runner.onModifier(modEv(1, 'add', 10000130, 'Relic_ReactionGainExtraElemMasteryForTeam', 'UNIQUE_ReactionGainExtraElemMasteryForTeam', 0));
        runner.onModifier(modEv(1, 'add', 10000103, 'Relic_ReactionGainExtraElemMasteryForTeam', 'UNIQUE_ReactionGainExtraElemMasteryForTeam', 0));
        runner.recordHit({t: 1.5}, {type: 'feature', charId: colId, feature: 'skill.columbina_lunar_crystallize_dmg', count: 1, reaction: 0});

        // Teammate Frostbound activates on Columbina; Instructor expires on Linnea BEFORE Xilonen!
        runner.onModifier(modEv(2, 'add', 10000125, 'Weapon_Bow_Alkonost', 'UNIQUE_Bow_Alkonost_Buff_Teammate', 2));
        runner.onModifier(modEv(2, 'del', 10000130, 'Relic_ReactionGainExtraElemMasteryForTeam', 'UNIQUE_ReactionGainExtraElemMasteryForTeam', 0));
        runner.recordHit({t: 2.5}, {type: 'feature', charId: linId, feature: 'skill.lumi_heavy_overdrive_hammer_dmg', count: 1, reaction: 0});

        const items = runner.getItems();
        // Hit #0: Linnea has Frostbound self=1, Columbina teammate=0; Instructor on both Linnea & Xilonen
        expect(recvVal(items[0].overrides, linId, 'weapon', gfoId, linId)).toBe(1);
        expect(recvVal(items[0].overrides, linId, 'weapon', gfoId, colId)).toBe(0);
        expect(recvVal(items[0].overrides, xilId, 'artifacts', instId, linId)).toBe(1);
        expect(recvVal(items[0].overrides, xilId, 'artifacts', instId, xilId)).toBe(1);
        // Hit #1: Columbina now has Frostbound=1; Linnea lost Instructor while Xilonen still has it
        expect(recvVal(items[1].overrides, linId, 'weapon', gfoId, colId)).toBe(1);
        expect(recvVal(items[1].overrides, xilId, 'artifacts', instId, linId)).toBe(0);
        expect(recvVal(items[1].overrides, xilId, 'artifacts', instId, xilId)).toBe(1);
    });
});
