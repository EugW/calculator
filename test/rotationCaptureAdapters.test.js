import { CODES, ImporterCapture } from "../src/js/classes/Importer/Capture";
import { abilityHash, resolveRecording } from "../src/js/classes/Importer/Capture/Resolver";
import { CAPTURE_ADAPTERS } from "../src/js/classes/Importer/Capture/Adapters/Registry";
import { Artifact } from "../src/js/classes/Artifact";
import { Rotation } from "../src/js/classes/Rotation";
import { RotationCompiler, compileRotationFeatures } from "../src/js/classes/RotationCompiler";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import table from "../src/js/classes/Importer/Capture/HitTable.json";
import { makeBuild } from "./support/team";

global.DB = DB;

const FURINA_ENT = 0x08000001;
const NICOLE_ENT = 0x08000002;
const ODETTE_ENT = 0x08000003;
const SANDRONE_ENT = 0x08000004;
const YAE_ENT = 0x08000005;
const ALH_ENT = 0x08000006;

function equipSet(member, setKey, count = 4) {
    const slots = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
    const mains = {flower: 'hp', plume: 'atk', sands: 'atk_percent', goblet: 'atk_percent', circlet: 'crit_rate'};
    for (let i = 0; i < count; ++i) {
        member.setArtifact(new Artifact(5, 20, slots[i], setKey, mains[slots[i]], []));
    }
}

function makeMember(charKey, {constellation = 6, weaponType, weaponKey, refine = 1, setKey} = {}) {
    const m = makeBuild(charKey);
    m.setCharLevels({level: 90, ascension: 6, constellation});
    m.setCharSkills({attack: 10, elemental: 10, burst: 10});
    if (weaponType && weaponKey) {
        m.setWeapon(DB.Weapons.get(weaponType).get(weaponKey));
        m.setWeaponLevels({level: 90, ascension: 6, refine});
    }
    if (setKey) {
        equipSet(m, setKey, 4);
    }
    return m;
}

function makeTeam(members) {
    const team = Team.fromMember(members[0]);
    members.slice(1).forEach((m, i) => team.setMember(i + 1, m));
    return team;
}

function charId(key) {
    return DB.Chars.get(key).getId();
}

function allOverrides(items) {
    let out = [];
    for (const item of items) {
        if (item && Array.isArray(item.overrides)) out = out.concat(item.overrides);
    }
    return out;
}

describe('v3 capture resolver and modifier name decoding', () => {
    test('resolves switch, mod, gfv, initial snapshot, and modifier names from HitTable.modifiers', () => {
        const nicoleAb = abilityHash('Avatar_Nicole_ElementalArt');
        const customTable = Object.assign({}, table, {
            modifiers: {
                [nicoleAb]: Array.from({length: 16}, (_, i) => i === 15 ? 'UNIQUE_Avatar_Nicole_AttackUp_Lv2' : `Mod_${i}`),
            },
        });
        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.2',
            avatars: [
                {entity: ODETTE_ENT, skills: [], abilities: [abilityHash('Avatar_Odette_ElementalArt')]},
                {entity: NICOLE_ENT, skills: [11312], abilities: []},
            ],
            initial: {
                active: ODETTE_ENT,
                mods: [{target: ODETTE_ENT, ability: abilityHash('Avatar_Odette_ElementalArt'), mod: 21}],
                gfvs: [{target: ODETTE_ENT, ability: 0, key: 12345, val: 2.0}],
            },
            events: [
                {type: 'switch', t: 1.0, entity: NICOLE_ENT},
                {type: 'mod', t: 1.1, act: 'add', target: NICOLE_ENT, ability: nicoleAb, mod: 15, caster: NICOLE_ENT},
                {type: 'mod', t: 1.1, act: 'add', target: 'team', ability: abilityHash('Relic_6.6_Nicole'), mod: 18},
                {type: 'gfv', t: 1.2, act: 'set', target: NICOLE_ENT, ability: abilityHash('Weapon_Catalyst_Nicole'), key: 1495957734, val: 4955.9},
            ],
        };

        const resolved = resolveRecording(rec, customTable);
        expect(resolved.initial.active).toBe(10000150);
        expect(resolved.initial.mods[0]).toMatchObject({act: 'add', target: 10000150, mod: 21});
        expect(resolved.initial.gfvs[0]).toMatchObject({act: 'set', target: 10000150, key: 12345, val: 2.0});
        expect(resolved.events[0]).toEqual({type: 'switch', t: 1.0, avatar: 10000131});
        expect(resolved.events[1]).toMatchObject({
            type: 'mod',
            act: 'add',
            target: 10000131,
            ability: nicoleAb,
            mod: 15,
            modName: 'UNIQUE_Avatar_Nicole_AttackUp_Lv2',
            caster: 10000131,
        });
        expect(resolved.events[2]).toMatchObject({target: 'team', mod: 18});
        expect(resolved.events[3]).toMatchObject({type: 'gfv', target: 10000131, val: 4955.9});
    });

    test('matches shifted modifier local_ids by stable modifier name when HitTable.modifiers is present', () => {
        // Suppose a future patch shifts Nicole's Guidance modifier from local 15 -> 19,
        // while keeping its stable name UNIQUE_Avatar_Nicole_AttackUp_Lv2.
        const nicoleAb = abilityHash('Avatar_Nicole_ElementalArt');
        const shiftedTable = Object.assign({}, table, {
            modifiers: {
                [nicoleAb]: Array.from({length: 20}, (_, i) => i === 19 ? 'UNIQUE_Avatar_Nicole_AttackUp_Lv2' : `Other_${i}`),
            },
        });
        const nicole = makeMember('Nicole', {weaponType: 'catalyst', weaponKey: 'AngelosHeptades', setKey: 'CelestialGift'});
        const team = makeTeam([nicole]);
        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [{entity: NICOLE_ENT, skills: [11312], abilities: [abilityHash('Avatar_Nicole_Attack01')]}],
            events: [
                {type: 'mod', t: 0.5, act: 'add', target: NICOLE_ENT, ability: nicoleAb, mod: 19},
                {type: 'hit', t: 1.0, attacker: NICOLE_ENT, damage: 1000, crit: false, element: 'Pyro', ability: abilityHash('Avatar_Nicole_Attack01'), local: 529},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table: shiftedTable,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        const graceCond = allOverrides(imported.items).find((item) => item.type === 'condition' && item.conditionId === 1);
        expect(graceCond).toMatchObject({charId: charId('Nicole'), object: 'char', value: 2});
    });
});

describe('per-object adapters: conditions, hit overrides, deduplication, and serialization', () => {
    test('Odette + Nicole duo: tracks Splendor transfer, Heart4 expiry, Nicole C4 8-hit quota, and round-trips Rotation serialization', () => {
        const odette = makeMember('Odette', {weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather', setKey: 'HeartOfTheFurnace'});
        const nicole = makeMember('Nicole', {weaponType: 'catalyst', weaponKey: 'AngelosHeptades', setKey: 'CelestialGift'});
        const team = makeTeam([odette, nicole]);

        const odE = abilityHash('Avatar_Odette_ElementalArt');
        const odP1 = abilityHash('Avatar_Odette_PermanentSkill_1');
        const odW = abilityHash('Weapon_Sword_Odette');
        const heart4 = abilityHash('Relic_7.0_StarSupport_4');
        const nicE = abilityHash('Avatar_Nicole_ElementalArt');
        const nicW = abilityHash('Weapon_Catalyst_Nicole');
        const cg4 = abilityHash('Relic_6.6_Nicole');
        const nicNA1 = abilityHash('Avatar_Nicole_Attack01');

        const events = [
            // Odette E -> Double + Coda + 6 Splendor + Whitelake 3 stacks -> Coda Stellar-Conduct
            {type: 'mod', t: 0.0, act: 'add', target: ODETTE_ENT, ability: odE, mod: 21},
            {type: 'mod', t: 0.3, act: 'add', target: ODETTE_ENT, ability: odW, mod: 3},
            {type: 'mod', t: 0.4, act: 'add', target: ODETTE_ENT, ability: odP1, mod: 21},
            {type: 'mod', t: 0.6, act: 'add', target: ODETTE_ENT, ability: odE, mod: 15},
            {type: 'mod', t: 0.9, act: 'add', target: ODETTE_ENT, ability: odW, mod: 3},
            {type: 'mod', t: 1.2, act: 'add', target: ODETTE_ENT, ability: odW, mod: 3},
            {type: 'hit', t: 1.8, attacker: ODETTE_ENT, damage: 319490, crit: true, element: 'Cryo', ability: odE, local: 229515},
            {type: 'mod', t: 1.9, act: 'add', target: ODETTE_ENT, ability: heart4, mod: 1},
            // Switch to Nicole, cast E (triggers Guidance + C4 + Celestial Gift + Angelos)
            {type: 'switch', t: 2.3, entity: NICOLE_ENT},
            {type: 'mod', t: 2.7, act: 'add', target: 'team', ability: cg4, mod: 18},
            {type: 'mod', t: 2.7, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 14},
            {type: 'mod', t: 2.7, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 24},
            {type: 'mod', t: 2.8, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 15},
            // Triggering E hit does NOT consume one of Nicole's 8 C4 charges
            {type: 'hit', t: 2.9, attacker: NICOLE_ENT, damage: 9769, crit: false, element: 'Pyro', reaction: 'melt', ability: nicE, local: 32835},
            {type: 'mod', t: 2.9, act: 'add', target: NICOLE_ENT, ability: nicW, mod: 3},
            // Off-field Odette transfers 6 Splendor stacks to Nicole
            {type: 'mod', t: 3.4, act: 'add', target: NICOLE_ENT, ability: odP1, mod: 16},
            {type: 'mod', t: 3.8, act: 'add', target: NICOLE_ENT, ability: odP1, mod: 20},
        ];
        // 9 Nicole NA1 hits: hits 1..8 get C4, hit 9 has C4 exhausted!
        for (let i = 0; i < 9; ++i) {
            events.push({
                type: 'hit', t: 5.0 + i * 0.5, attacker: NICOLE_ENT, damage: 10000, crit: true, element: 'Pyro',
                ability: nicNA1, local: 529,
            });
        }
        // Trailing modifier after last hit should be trimmed cleanly
        events.push({type: 'mod', t: 14.1, act: 'del', target: ODETTE_ENT, ability: heart4, mod: 1});

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: ODETTE_ENT, skills: [], abilities: [odE, odP1]},
                {entity: NICOLE_ENT, skills: [11312], abilities: [nicNA1]},
            ],
            events,
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 11, imported: 11, noMember: 0, unmatched: 0});
        expect(imported.telemetry.hasEvents).toBe(true);
        expect(imported.telemetry.conditions).toBeGreaterThan(0);
        expect(imported.telemetry.switches).toBe(1);

        // All imported items are self-contained hits with per-hit overrides (no trailing toggle rows).
        expect(imported.items.every((it) => it.type === 'feature')).toBe(true);
        expect(imported.items).toHaveLength(11);

        // Verify weapon adapters bound and emitted overrides, and C6 Odette reached 6 Splendor stacks.
        const ov = allOverrides(imported.items);
        const weaponConds = ov.filter((it) => it.type === 'condition' && it.object === 'weapon');
        expect(weaponConds.some((it) => it.charId === charId('Odette') && it.value === 3)).toBe(true);
        expect(weaponConds.some((it) => it.charId === charId('Nicole') && it.value === 1)).toBe(true);
        const splendorConds = ov.filter((it) => (
            it.type === 'condition' && it.charId === charId('Odette') && it.object === 'char' && it.value === 6
        ));
        expect(splendorConds.length).toBeGreaterThanOrEqual(2); // own + transferred 6 stacks

        // Compile rotation: Nicole's 8th NA1 (index 9) has C4; 9th NA1 (index 10) has C4 exhausted!
        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(odette, compiled)[0].getResultForEditor();
        expect(results).toHaveLength(11);
        expect(results[0].result.crit).toBeGreaterThan(0); // Odette Coda Stellar-Conduct active!
        const nic8th = results[9].result.crit;
        const nic9th = results[10].result.crit;
        expect(nic8th).toBeGreaterThan(nic9th * 2);

        // Serialization round-trip preserves every hit, override, and snapshot cleanly.
        const saved = Rotation.deserialize(team.getRotation().serialize());
        expect(saved.getItems().length).toBe(imported.items.length);
        expect(saved.getSnapshots().length).toBe(imported.snapshots.length);
    });

    test('Sandrone + Furina + Yae + Alhaitham adapters track Decoding, Key stacks, GT 4pc, Yae C4, and Alhaitham Mirror', () => {
        const furina = makeMember('Furina', {weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5, setKey: 'GoldenTroupe'});
        const sandrone = makeMember('Sandrone', {weaponType: 'claymore', weaponKey: 'ATeaspoonOfTranscendence', setKey: 'DisenchantmentInDeepShadow'});
        const yae = makeMember('YaeMiko', {weaponType: 'catalyst', weaponKey: 'KagurasVerity', refine: 2});
        const alh = makeMember('Alhaitham', {constellation: 0, weaponType: 'sword', weaponKey: 'LightofFoliarIncision'});
        const team = makeTeam([furina, sandrone, yae, alh]);

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: FURINA_ENT, skills: [10892], abilities: []},
                {entity: SANDRONE_ENT, skills: [11331], abilities: []},
                {entity: YAE_ENT, skills: [10582], abilities: []},
                {entity: ALH_ENT, skills: [10781], abilities: []},
            ],
            events: [
                // Furina off-field Golden Troupe + 4 HP offers + Key 3 stacks
                {type: 'gfv', t: 1.0, act: 'set', target: FURINA_ENT, ability: 0, key: 3499109537, val: 4.0},
                {type: 'gfv', t: 1.0, act: 'set', target: FURINA_ENT, ability: abilityHash('Weapon_Sword_Deshret'), key: 3231113212, val: 3.0},
                {type: 'gfv', t: 1.0, act: 'set', target: FURINA_ENT, ability: 0, key: 2043910717, val: 1.0},
                // Switch to Sandrone -> Sweeping Fire hit auto-enables Decoding even without prior mod event
                {type: 'switch', t: 2.0, entity: SANDRONE_ENT},
                {type: 'mod', t: 2.1, act: 'add', target: SANDRONE_ENT, ability: abilityHash('Weapon_Claymore_CrystallineSword'), mod: 1},
                {type: 'hit', t: 2.2, attacker: SANDRONE_ENT, damage: 5000, crit: true, element: 'Cryo', gadget: 41133002, instance: 1, local: 529},
                // Yae C4 + Kagura stack 3
                {type: 'mod', t: 3.0, act: 'add', target: YAE_ENT, ability: abilityHash('Avatar_Yae_Constellation_4'), mod: 0},
                {type: 'mod', t: 3.0, act: 'add', target: YAE_ENT, ability: abilityHash('Weapon_Catalyst_Narukami'), mod: 2},
                // Alhaitham Foliar + Dendro NA1 -> auto-enables alhaitham_mirror
                {type: 'switch', t: 4.0, entity: ALH_ENT},
                {type: 'mod', t: 4.1, act: 'add', target: ALH_ENT, ability: abilityHash('Weapon_Sword_Ayus'), mod: 0},
                {type: 'hit', t: 4.2, attacker: ALH_ENT, damage: 4000, crit: true, element: 'Dendro', anim: abilityHash('ATK01')},
                // Yae Hyperbloom via Dendro Core gadget 70900411
                {type: 'hit', t: 4.5, attacker: YAE_ENT, damage: 23520, crit: false, element: 'Dendro', gadget: 70900411, instance: 1, local: 196619},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts.imported).toBe(3);
        expect(imported.counts.unmatched).toBe(0);

        const featItems = imported.items.filter((it) => it.type === 'feature');
        expect(featItems[2]).toMatchObject({charId: charId('YaeMiko'), feature: 'reaction.hyperbloom'});

        // Verify Key of Khaj-Nisut, Kagura, Foliar, and Teaspoon weapon adapters all emitted per-hit overrides.
        const weaponCharIds = new Set(
            allOverrides(imported.items).filter((it) => it.type === 'condition' && it.object === 'weapon' && it.value > 0).map((it) => it.charId)
        );
        expect(weaponCharIds).toEqual(new Set([charId('Furina'), charId('Sandrone'), charId('YaeMiko'), charId('Alhaitham')]));

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(furina, compiled)[0].getResultForEditor();
        expect(results).toHaveLength(3);
        // Sandrone's Sweeping Fire must evaluate > 0 (Decoding enabled by adapter)
        expect(results[0].result.crit).toBeGreaterThan(0);
        // Alhaitham's Dendro NA1 evaluates cleanly with Mirror + Foliar + Key R5 party EM
        expect(results[1].result.crit).toBeGreaterThan(0);
        // Yae Hyperbloom evaluates > 0
        expect(results[2].result.normal).toBeGreaterThan(0);
    });

    test('Vesna + Vodyanitsa + Odette + Nicole: tracks Concerto Lead/Chorus, Hymn, Scarlet Proof, Nicole C4 tag filtering, and Vortex Lv1/Lv2', () => {
        const VESNA_ENT = 0x08000010;
        const VODY_ENT = 0x08000011;
        const vesna = makeMember('Vesna', {weaponType: 'sword', weaponKey: 'BeyondTheChrysalis', setKey: 'ScarletProof'});
        const vody = makeMember('Vodyanitsa', {weaponType: 'catalyst', weaponKey: 'HymnofTheMaelstrom', setKey: 'TenacityofMillelith'});
        const odette = makeMember('Odette', {weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather', setKey: 'HeartOfTheFurnace'});
        const nicole = makeMember('Nicole', {weaponType: 'catalyst', weaponKey: 'AngelosHeptades', setKey: 'CelestialGift'});
        const team = makeTeam([vesna, vody, odette, nicole]);

        const vesE = abilityHash('Avatar_Vesna_ElementalArt');
        const vesP1 = abilityHash('Avatar_Vesna_PermanentSkill_1');
        const vesP2 = abilityHash('Avatar_Vesna_PermanentSkill_2');
        const vesW = abilityHash('Weapon_Sword_Samosvist');
        const scar4 = abilityHash('Relic_7.0_StarWind');
        const vodE = abilityHash('Avatar_Vodyanitsa_ElementalArt');
        const vodB = abilityHash('Bullet_Vodyanitsa_ElementalArt');
        const hymnW = abilityHash('Weapon_Catalyst_Bludnye');
        const totm4 = abilityHash('Relic_ShieldCostUpWhenElementalArtHit');
        const nicE = abilityHash('Avatar_Nicole_ElementalArt');

        const events = [
            // Vodyanitsa casts E -> Song of Ages Past -> initial E hit lands BEFORE Concerto Lead/Chorus!
            {type: 'switch', t: 0.5, entity: VODY_ENT},
            {type: 'mod', t: 1.0, act: 'add', target: VODY_ENT, ability: vodE, mod: 11},
            {type: 'hit', t: 1.1, attacker: VODY_ENT, damage: 3800, crit: false, element: 'Hydro', ability: vodE, local: 3601},
            // Concerto Lead Vocal + Chorus activate after initial hit
            {type: 'mod', t: 1.2, act: 'add', target: VODY_ENT, ability: vodE, mod: 14},
            {type: 'mod', t: 1.2, act: 'add', target: VODY_ENT, ability: vodE, mod: 13},
            {type: 'mod', t: 1.3, act: 'add', target: VODY_ENT, ability: totm4, mod: 1},
            {type: 'mod', t: 1.4, act: 'add', target: VODY_ENT, ability: hymnW, mod: 15}, // Strong3
            // Nicole enables Guidance + C4
            {type: 'switch', t: 2.0, entity: NICOLE_ENT},
            {type: 'mod', t: 2.1, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 15},
            {type: 'mod', t: 2.1, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 24},
            // Switch to Vesna -> Armed + Lv3 + Disciplinary + Radiance + Chrysalis + Scarlet Proof + Vody C2 StarSwirl
            {type: 'switch', t: 3.0, entity: VESNA_ENT},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: vesE, mod: 1},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: vesE, mod: 11},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: vesP1, mod: 1},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: vesP2, mod: 2},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: vesW, mod: 0},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: vesW, mod: 3},
            {type: 'mod', t: 3.1, act: 'add', target: VESNA_ENT, ability: scar4, mod: 0},
            {type: 'mod', t: 3.1, act: 'add', target: VODY_ENT, ability: vodB, mod: 3},
            // 9 direct Stellar Swirl hits on Vesna must NOT consume Nicole C4 charges
            ...Array.from({length: 9}, (_, i) => ({
                type: 'hit', t: 3.5 + i * 0.2, attacker: VESNA_ENT, damage: 300000, crit: true, element: 'Anemo',
                ability: 2671984546, local: 33059,
            })),
            // Vesna's normal hit 1 afterwards MUST still have Nicole C4!
            {type: 'hit', t: 5.5, attacker: VESNA_ENT, damage: 28000, crit: true, element: 'Anemo', ability: 2671984546, local: 32915},
            // Stellar Vortex Lv 2 hit auto-sets stellarswirl_vortex_triggers >= 3 so it evaluates > 0!
            {type: 'hit', t: 6.0, attacker: VESNA_ENT, damage: 196000, crit: true, element: 'Cryo', gadget: 70950237, instance: 2, local: 360467},
            // Chorus expires when ExtraPreHandler#13 is removed
            {type: 'mod', t: 6.5, act: 'del', target: VODY_ENT, ability: vodE, mod: 13},
            {type: 'hit', t: 7.0, attacker: VESNA_ENT, damage: 74000, crit: true, element: 'Anemo', scene: 'elements', instance: 49, local: 2577},
        ];

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: VESNA_ENT, skills: [], abilities: [vesE]},
                {entity: VODY_ENT, skills: [], abilities: [vodE]},
                {entity: ODETTE_ENT, skills: [], abilities: [abilityHash('Avatar_Odette_ElementalArt')]},
                {entity: NICOLE_ENT, skills: [11312], abilities: []},
            ],
            events,
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 13, imported: 13, noMember: 0, unmatched: 0});

        // Verify Nicole C4 (conditionId 3) stayed ON for Vesna across all 9 direct Stellar Swirl hits and NA1!
        const vesnaNa1 = imported.items[10];
        const c4OnVesnaNa1 = (vesnaNa1.overrides || []).find((it) => (
            it.type === 'condition' && it.charId === charId('Nicole') && it.conditionId === 3 && it.receiverId === charId('Vesna')
        ));
        expect(c4OnVesnaNa1 && c4OnVesnaNa1.value).toBe(1);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(vesna, compiled)[0].getResultForEditor();
        expect(results).toHaveLength(13);
        // Stellar Vortex Lv 2 (index 11) must evaluate > 0 thanks to auto stellarswirl_vortex_triggers = 3.
        expect(results[11].result.crit).toBeGreaterThan(0);
        // Stellar Swirl Anemo after Chorus expiry (index 12) evaluates cleanly > 0.
        expect(results[12].result.crit).toBeGreaterThan(0);
    });

    test('Furina C6 + Fanfare + C2 overflow: Spiritbreath Thorn gets base C6 +18% HP bonus without Pneuma +25% HP', () => {
        const furina = makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut'});
        const team = makeTeam([furina]);
        const furC2 = abilityHash('Avatar_Furina_Constellation_2');
        const furBurst = abilityHash('Avatar_Furina_ElementalBurst');
        const thornAb = 1579824719;

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [{entity: FURINA_ENT, skills: [10892], abilities: [furBurst, thornAb]}],
            events: [
                {type: 'switch', t: 0.1, entity: FURINA_ENT},
                // Fanfare 400 + C2 overflow 400 = 800
                {type: 'gfv', t: 0.2, act: 'set', target: FURINA_ENT, ability: furBurst, key: 1133864337, val: 400},
                {type: 'gfv', t: 0.2, act: 'set', target: FURINA_ENT, ability: furBurst, key: 202623360, val: 400},
                // Spiritbreath Thorn BEFORE C6 infusion
                {type: 'hit', t: 0.5, attacker: FURINA_ENT, damage: 3000, crit: false, element: 'Hydro', ability: thornAb, local: 33339},
                // Enable C6 Chalice of Love + Pneuma alignment
                {type: 'mod', t: 0.8, act: 'add', target: FURINA_ENT, ability: furC2, mod: 5},
                {type: 'mod', t: 0.8, act: 'add', target: FURINA_ENT, ability: furC2, mod: 8},
                // Spiritbreath Thorn WITH C6 infusion (gains +18% Max HP flat DMG)
                {type: 'hit', t: 1.0, attacker: FURINA_ENT, damage: 12000, crit: false, element: 'Hydro', ability: thornAb, local: 33339},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(allOverrides(imported.items).some((it) => it.type === 'condition' && it.charId === charId('Furina') && it.value === 800)).toBe(true);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(furina, compiled)[0].getResultForEditor();
        expect(results).toHaveLength(2);
        // C6 Spiritbreath Thorn deals dramatically more damage than pre-C6 Spiritbreath Thorn.
        expect(results[1].result.normal).toBeGreaterThan(results[0].result.normal * 2);
    });

    test('Alhaitham Burst does not re-enable Mirror before Physical NA1, and Nicole Guidance expires per member', () => {
        const furina = makeMember('Furina');
        const nicole = makeMember('Nicole');
        const alh = makeMember('Alhaitham', {constellation: 0});
        const team = makeTeam([furina, nicole, alh]);

        const nicE = abilityHash('Avatar_Nicole_ElementalArt');
        const alhLotus = abilityHash('Avatar_Alhatham_ForlornLotus');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: FURINA_ENT, skills: [10892], abilities: []},
                {entity: NICOLE_ENT, skills: [11312], abilities: []},
                {entity: ALH_ENT, skills: [10781], abilities: [alhLotus]},
            ],
            events: [
                // Nicole enables Guidance on both Nicole and Furina
                {type: 'switch', t: 0.1, entity: NICOLE_ENT},
                {type: 'mod', t: 0.2, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 15},
                {type: 'mod', t: 0.2, act: 'add', target: FURINA_ENT, ability: nicE, mod: 15},
                // Alhaitham enters ForlornLotus, then loses it right before Burst -> Physical NA1
                {type: 'switch', t: 1.0, entity: ALH_ENT},
                {type: 'mod', t: 1.1, act: 'add', target: ALH_ENT, ability: alhLotus, mod: 9},
                {type: 'mod', t: 2.0, act: 'del', target: ALH_ENT, ability: alhLotus, mod: 9},
                {type: 'hit', t: 2.1, attacker: ALH_ENT, damage: 13000, crit: false, element: 'Dendro', gadget: 41078011, instance: 1, local: 4113},
                {type: 'hit', t: 2.2, attacker: ALH_ENT, damage: 9000, crit: true, element: 'Physical', anim: 2152758737},
                // Switch to Furina; Nicole loses Guidance first (staggered), Furina still keeps it until t=4.0
                {type: 'switch', t: 3.0, entity: FURINA_ENT},
                {type: 'mod', t: 3.1, act: 'del', target: NICOLE_ENT, ability: nicE, mod: 15},
                {type: 'hit', t: 3.5, attacker: FURINA_ENT, damage: 8000, crit: true, element: 'Physical', anim: 2152758737},
                {type: 'mod', t: 4.0, act: 'del', target: FURINA_ENT, ability: nicE, mod: 15},
                {type: 'hit', t: 4.5, attacker: FURINA_ENT, damage: 3000, crit: true, element: 'Physical', anim: 2152758737},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts.imported).toBe(4);

        // Alhaitham's NA1 hit (index 1) must have mirror = 0 (not re-enabled by Dendro Burst!).
        const alhNa1Mirror = (imported.items[1].overrides || []).find((it) => it.type === 'condition' && it.charId === charId('Alhaitham'));
        expect(alhNa1Mirror && alhNa1Mirror.value).toBe(0);

        // Furina NA1 at t=3.5 still has Nicole Guidance, while NA1 at t=4.5 does not!
        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(furina, compiled)[0].getResultForEditor();
        expect(results[2].result.crit).toBeGreaterThan(results[3].result.crit * 1.5);
    });

    test('Nicole C6 DEF ignore is deferred past her triggering Uncreated Light hit and tracked per member', () => {
        const nicole = makeMember('Nicole');
        const furina = makeMember('Furina');
        nicole.setCharLevels({level: 100, ascension: 6, constellation: 6});
        furina.setCharLevels({level: 100, ascension: 6, constellation: 6});
        const team = makeTeam([nicole, furina]);
        team.enemy.setLevels({level: 100});

        const nicE = abilityHash('Avatar_Nicole_ElementalArt');
        const nicC6 = abilityHash('Avatar_Nicole_Constellation_6');
        const nicNA1 = abilityHash('Avatar_Nicole_Attack01');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: NICOLE_ENT, skills: [11312], abilities: [nicNA1]},
                {entity: FURINA_ENT, skills: [10892], abilities: []},
            ],
            events: [
                {type: 'switch', t: 0.1, entity: NICOLE_ENT},
                {type: 'mod', t: 0.15, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 8},
                {type: 'mod', t: 0.17, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 15},
                {type: 'mod', t: 0.17, act: 'add', target: FURINA_ENT, ability: nicE, mod: 15},
                // Arrives at the same millisecond as Uncreated Light, before that hit's event:
                {type: 'mod', t: 0.172, act: 'add', target: NICOLE_ENT, ability: nicC6, mod: 3},
                {type: 'hit', t: 0.172, attacker: NICOLE_ENT, damage: 10000, crit: true, element: 'Pyro', ability: nicE, local: 32835},
                {type: 'mod', t: 0.25, act: 'add', target: FURINA_ENT, ability: nicC6, mod: 3},
                {type: 'mod', t: 0.28, act: 'del', target: NICOLE_ENT, ability: nicE, mod: 8},
                // Second Uncreated Light / NA1 after E hit DOES receive C6 40% DEF ignore (1.25x at Lv100 vs Lv100):
                {type: 'hit', t: 0.5, attacker: NICOLE_ENT, damage: 12500, crit: true, element: 'Pyro', ability: nicE, local: 32835},
                // Switch to Furina: C6 active -> then expires on Furina while still active on Nicole:
                {type: 'switch', t: 1.0, entity: FURINA_ENT},
                {type: 'hit', t: 1.5, attacker: FURINA_ENT, damage: 10000, crit: true, element: 'Physical', anim: 2152758737},
                {type: 'mod', t: 2.0, act: 'del', target: FURINA_ENT, ability: nicC6, mod: 3},
                {type: 'hit', t: 2.5, attacker: FURINA_ENT, damage: 8000, crit: true, element: 'Physical', anim: 2152758737},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts.imported).toBe(4);

        team.setRotation(new Rotation({items: imported.items}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(nicole, compiled)[0].getResultForEditor();
        // At Lv100 vs Lv100, 40% DEF ignore multiplies damage by exact 0.625 / 0.5 = 1.25.
        expect(results[1].result.crit / results[0].result.crit).toBeCloseTo(1.25, 6);
        expect(results[2].result.crit / results[3].result.crit).toBeCloseTo(1.25, 6);
    });

    test('custom adapter resolveHit overrides feature even in combine mode without emitting condition steps', () => {
        const nicole = makeMember('Nicole');
        const team = makeTeam([nicole]);
        const customAdapters = {
            chars: {
                Nicole: (ctx) => ({
                    resolveHit(hit, feature) {
                        if (hit.charId === ctx.charId && feature === 'attack.normal_hit_1') {
                            return 'attack.normal_hit_2';
                        }
                        return feature;
                    },
                }),
            },
        };
        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [{entity: NICOLE_ENT, skills: [11312], abilities: [abilityHash('Avatar_Nicole_Attack01')]}],
            events: [
                {type: 'switch', t: 0.1, entity: NICOLE_ENT},
                {type: 'hit', t: 1.0, attacker: NICOLE_ENT, damage: 500, crit: false, element: 'Pyro', ability: abilityHash('Avatar_Nicole_Attack01'), local: 529},
                {type: 'hit', t: 1.5, attacker: NICOLE_ENT, damage: 500, crit: false, element: 'Pyro', ability: abilityHash('Avatar_Nicole_Attack01'), local: 529},
            ],
        };

        const combined = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: customAdapters,
            combine: true,
            importConditions: false,
        });
        expect(combined.items).toEqual([
            {
                type: 'feature',
                charId: charId('Nicole'),
                feature: 'attack.normal_hit_2',
                count: 2,
                reaction: 0,
                recordedDamage: 1000,
                recordedCrit: 0,
            },
        ]);

        // combine: true WITH importConditions: true preserves per-hit overrides while merging identical hits!
        const combinedWithOv = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: customAdapters,
            combine: true,
            importConditions: true,
        });
        expect(combinedWithOv.items).toHaveLength(1);
        expect(combinedWithOv.items[0].count).toBe(2);
        expect(combinedWithOv.items[0].overrides).toEqual([{type: 'action', action: 'switch', charId: charId('Nicole')}]);
    });

    test('Key of Khaj-Nisut adapter snapshots pre-C2 HP on MasteryUp_Team#6 and re-snapshots on refresh', () => {
        const furina = makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5});
        const yae = makeMember('YaeMiko', {constellation: 0});
        const team = makeTeam([yae, furina]);

        const keyAb = abilityHash('Weapon_Sword_Deshret');
        const furBurst = abilityHash('Avatar_Furina_ElementalBurst');
        const yaeE = abilityHash('Avatar_Yae_ElementalArt');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: YAE_ENT, skills: [10582], abilities: [yaeE]},
                {entity: FURINA_ENT, skills: [10892], abilities: [furBurst, keyAb]},
            ],
            events: [
                // Furina stacks Key to 3 BEFORE Fanfare overflow (Fanfare = 0)
                {type: 'switch', t: 0.5, entity: FURINA_ENT},
                {type: 'gfv', t: 1.0, act: 'set', target: FURINA_ENT, ability: keyAb, key: 3231113212, val: 3},
                {type: 'mod', t: 1.0, act: 'add', target: FURINA_ENT, ability: keyAb, mod: 7},
                {type: 'mod', t: 1.0, act: 'add', target: FURINA_ENT, ability: keyAb, mod: 6},
                // Later Furina is off-field while Fanfare climbs to 800 (+140% C2 HP), Key does NOT refresh yet
                {type: 'switch', t: 2.0, entity: YAE_ENT},
                {type: 'gfv', t: 3.0, act: 'set', target: FURINA_ENT, ability: furBurst, key: 1133864337, val: 400},
                {type: 'gfv', t: 3.0, act: 'set', target: FURINA_ENT, ability: furBurst, key: 202623360, val: 400},
                // Yae Hyperbloom #0 uses pre-C2 snapshotted Key EM
                {type: 'hit', t: 4.0, attacker: YAE_ENT, damage: 20000, crit: false, element: 'Dendro', gadget: 70900411, instance: 1, local: 196619},
                // Furina returns on-field and refreshes Key at Fanfare 800 (+140% C2 HP)
                {type: 'switch', t: 5.0, entity: FURINA_ENT},
                {type: 'mod', t: 5.1, act: 'del', target: FURINA_ENT, ability: keyAb, mod: 6},
                {type: 'mod', t: 5.1, act: 'add', target: FURINA_ENT, ability: keyAb, mod: 6},
                // Yae Hyperbloom #1 now gets higher +140% C2 HP Key EM!
                {type: 'hit', t: 6.0, attacker: YAE_ENT, damage: 22000, crit: false, element: 'Dendro', gadget: 70900411, instance: 1, local: 196619},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.snapshots.length).toBeGreaterThanOrEqual(2);
        expect(imported.items[0].effectSnapshots.some((r) => r.effectKey === 'team_em')).toBe(true);
        expect(imported.items[1].effectSnapshots.some((r) => r.effectKey === 'team_em')).toBe(true);
        const snap0 = imported.items[0].effectSnapshots.find((r) => r.effectKey === 'team_em').snapshotId;
        const snap1 = imported.items[1].effectSnapshots.find((r) => r.effectKey === 'team_em').snapshotId;
        expect(snap1).not.toBe(snap0);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(yae, compiled)[0].getResultForEditor();
        expect(results[1].result.normal).toBeGreaterThan(results[0].result.normal);
    });

    test('Alhaitham burst adapter captures cast snapshot and Nicole C2 tracks monster RES debuffs past Guidance expiry', () => {
        const nicole = makeMember('Nicole', {constellation: 6});
        const furina = makeMember('Furina', {constellation: 6});
        const alh = makeMember('Alhaitham', {constellation: 0});
        const yae = makeMember('YaeMiko', {constellation: 2});
        const team = makeTeam([nicole, furina, alh, yae]);
        team.enemy.set(null);
        team.enemy.setResistances({pyro: 10, hydro: 10, dendro: 10, electro: 10, phys: 10});

        const nicE = abilityHash('Avatar_Nicole_ElementalArt');
        const alhBurst = abilityHash('Avatar_Alhatham_ElementalBurst');
        const yaeP3 = abilityHash('Avatar_Yae_PermanentSkill_3');
        const ALH_ENT = 134217740;
        const MONSTER_ENT = (2 << 27) | 1;

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: NICOLE_ENT, skills: [11312], abilities: [nicE]},
                {entity: FURINA_ENT, skills: [10892], abilities: []},
                {entity: ALH_ENT, skills: [10782], abilities: [alhBurst]},
                {entity: YAE_ENT, skills: [10582], abilities: [yaeP3]},
            ],
            events: [
                // Nicole applies Guidance + monster Water & Grass RES debuffs
                {type: 'switch', t: 0.1, entity: NICOLE_ENT},
                {type: 'mod', t: 0.2, act: 'add', target: NICOLE_ENT, ability: nicE, mod: 15},
                {type: 'mod', t: 0.2, act: 'add', target: FURINA_ENT, ability: nicE, mod: 15},
                {type: 'mod', t: 0.2, act: 'add', target: ALH_ENT, ability: nicE, mod: 15},
                {type: 'mod', t: 0.2, act: 'add', target: MONSTER_ENT, ability: nicE, mod: 19}, // Grass_Debuff
                {type: 'mod', t: 0.2, act: 'add', target: MONSTER_ENT, ability: nicE, mod: 22}, // Water_Debuff
                // Yae C2 Lv4 active (+200 EM to active char), Alhaitham casts Burst on-field
                {type: 'mod', t: 0.3, act: 'add', target: YAE_ENT, ability: yaeP3, mod: 4},
                {type: 'switch', t: 0.5, entity: ALH_ENT},
                {type: 'mod', t: 1.0, act: 'add', target: ALH_ENT, ability: alhBurst, mod: 4}, // ElementalBurst_State
                {type: 'mod', t: 2.0, act: 'del', target: ALH_ENT, ability: alhBurst, mod: 4},
                // Switch to Furina: Alhaitham burst hit #0 uses castSnapshotId from Alhaitham on-field!
                {type: 'switch', t: 2.2, entity: FURINA_ENT},
                {type: 'hit', t: 2.5, attacker: ALH_ENT, damage: 10000, crit: false, element: 'Dendro', gadget: 41078011, instance: 1, local: 4113},
                // Guidance expires on Nicole and Furina at t=3.0, while monster Water_Debuff stays until t=4.0!
                {type: 'mod', t: 3.0, act: 'del', target: NICOLE_ENT, ability: nicE, mod: 15},
                {type: 'mod', t: 3.0, act: 'del', target: FURINA_ENT, ability: nicE, mod: 15},
                // Hit #1: Furina Salon hit while Water_Debuff is STILL on monster (-25% Hydro RES -> 1.075x)
                {type: 'hit', t: 3.5, attacker: FURINA_ENT, damage: 30000, crit: true, element: 'Hydro', gadget: 41089016, instance: 3, local: 1553},
                // Water_Debuff expires on monster at t=4.0 -> Hit #2 loses -25% Hydro RES (0.90x)
                {type: 'mod', t: 4.0, act: 'del', target: MONSTER_ENT, ability: nicE, mod: 22},
                {type: 'hit', t: 4.5, attacker: FURINA_ENT, damage: 25000, crit: true, element: 'Hydro', gadget: 41089016, instance: 3, local: 1553},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.items).toHaveLength(3);
        expect(imported.items[0].castSnapshotId).toBeGreaterThan(0);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(nicole, compiled)[0].getResultForEditor();
        // Hit #1 has -25% Hydro RES (10% -> -15%, mult 1.075) while Hit #2 has 10% RES (mult 0.90).
        expect(results[1].result.crit / results[2].result.crit).toBeCloseTo(1.075 / 0.90, 5);
    });

    test('Linnea + Columbina + Xilonen + Zibai + Team adapters track C1/C4/C6 quotas, staggered C6, Geo Resonance, and Ascendant Gleam', () => {
        const linnea = makeMember('Linnea', {constellation: 6, weaponType: 'bow', weaponKey: 'GoldenFrostboundOath', setKey: 'SilkenMoonsSerenade'});
        const columbina = makeMember('Columbina', {constellation: 6, weaponType: 'catalyst', weaponKey: 'NocturnesCurtainCall', setKey: 'AubadeOfMorningstarAndMoon'});
        const xilonen = makeMember('Xilonen', {constellation: 3, weaponType: 'sword', weaponKey: 'PeakPatrolSong', setKey: 'Instructor'});
        const zibai = makeMember('Zibai', {constellation: 6, weaponType: 'sword', weaponKey: 'LightbearingMoonshard', setKey: 'NightOfTheSkysUnveiling'});
        const team = makeTeam([linnea, columbina, xilonen, zibai]);
        team.enemy.set(null);
        team.enemy.setResistances({pyro: 10, hydro: 10, dendro: 10, electro: 10, anemo: 10, cryo: 10, geo: 10, phys: 10});

        const LIN_ENT = 0x08000010;
        const COL_ENT = 0x08000011;
        const XIL_ENT = 0x08000012;
        const ZIB_ENT = 0x08000013;
        const MON_ENT = (2 << 27) | 2;

        const linPartner = abilityHash('Linnea_Partner_Handler');
        const linP2 = abilityHash('Avatar_Linnea_PermanentSkill_2');
        const linC1 = abilityHash('Avatar_Linnea_Constellation_1');
        const linC2 = abilityHash('Avatar_Linnea_Constellation_2');
        const linC4 = abilityHash('Avatar_Linnea_Constellation_4');
        const colP1 = abilityHash('Avatar_Columbina_PermanentSkill_1');
        const colField = abilityHash('Avatar_Columbina_ElementalBurst_MoonField');
        const colC2 = abilityHash('Avatar_Columbina_Constellation_2');
        const colC4 = abilityHash('Avatar_Columbina_Constellation_4');
        const colGadget = abilityHash('Columbina_ElementalArt_AvatarGadget');
        const xilMove = abilityHash('Avatar_Xilonen_ElementalArt_SpecialMove');
        const xilA4 = abilityHash('Avatar_Xilonen_PermanentSkill_2');
        const zibE = abilityHash('Avatar_Zibai_ElementalArt');
        const zibGhost = abilityHash('Avatar_Zibai_ElementalArt_Ghost_Energy_Driver');
        const zibExtra = abilityHash('Avatar_Zibai_ElementalArt_Extra');
        const zibA1 = abilityHash('Avatar_Zibai_PermanentSkill_1');
        const zibC2 = abilityHash('Avatar_Zibai_Talent_2');
        const geoRes = abilityHash('TeamResonance_Rock_Lv2');
        const moonPhase = abilityHash('TeamAbility_MoonPhase');
        const ghostKey = abilityHash('_ABILITY_Avatar_Zibai_Ghost_Energy');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            avatars: [
                {entity: LIN_ENT, skills: [11301, 11302], abilities: [linC1]},
                {entity: COL_ENT, skills: [11252, 11255], abilities: [colField]},
                {entity: XIL_ENT, skills: [11032], abilities: [xilMove]},
                {entity: ZIB_ENT, skills: [11262], abilities: [zibE]},
            ],
            initial: {
                active: COL_ENT,
                mods: [
                    {target: LIN_ENT, ability: linC1, mod: 6}, // BuffHandler_C6
                    {target: COL_ENT, ability: linP2, mod: 2}, // MasteryUp
                    {target: MON_ENT, ability: linPartner, mod: 27}, // A1 Lv2 Geo RES -30%
                ],
            },
            events: [
                // Geo Resonance shield + Geo RES shred, Xilonen DPS mode (Debuff_Rock#56 must NOT trigger xilonen_samplers!)
                {type: 'mod', t: 0.5, act: 'add', target: COL_ENT, ability: geoRes, mod: 0},
                {type: 'mod', t: 0.5, act: 'add', target: MON_ENT, ability: geoRes, mod: 2},
                {type: 'mod', t: 0.6, act: 'add', target: MON_ENT, ability: xilMove, mod: 56},
                // Ascendant Gleam non-Moonsign buff from Xilonen
                {type: 'mod', t: 0.7, act: 'add', target: 'team', ability: moonPhase, mod: 6},
                {type: 'mod', t: 0.7, act: 'add', target: XIL_ENT, ability: moonPhase, mod: 7},
                // Columbina Burst domain + C2 geo + C6 Rock/Water + A1 stack + C4 armed
                {type: 'mod', t: 1.0, act: 'add', target: 'team', ability: colField, mod: 13},
                {type: 'mod', t: 1.0, act: 'add', target: COL_ENT, ability: colC2, mod: 0},
                {type: 'mod', t: 1.0, act: 'add', target: 'team', ability: colC2, mod: 2},
                {type: 'mod', t: 1.0, act: 'add', target: COL_ENT, ability: colField, mod: 11},
                {type: 'mod', t: 1.0, act: 'add', target: LIN_ENT, ability: colField, mod: 11},
                {type: 'mod', t: 1.0, act: 'add', target: ZIB_ENT, ability: colField, mod: 11},
                {type: 'mod', t: 1.0, act: 'add', target: COL_ENT, ability: colP1, mod: 0},
                {type: 'mod', t: 1.0, act: 'add', target: COL_ENT, ability: colGadget, mod: 4},
                {type: 'mod', t: 1.0, act: 'add', target: COL_ENT, ability: colC4, mod: 0},
                // Hit #0 & #1: AoE C4 Gravity Interference (both targets at same t=1.6 get C4!)
                {type: 'hit', t: 1.6, attacker: COL_ENT, damage: 500000, crit: true, element: 'Geo', gadget: 41125002, instance: 1, local: 68123},
                {type: 'hit', t: 1.6, attacker: COL_ENT, damage: 500000, crit: true, element: 'Geo', gadget: 41125002, instance: 1, local: 68123},
                // Next Gravity Interference spawns without C4 (on CD) -> Hit #2 does NOT get C4!
                {type: 'mod', t: 3.0, act: 'add', target: COL_ENT, ability: colGadget, mod: 4},
                {type: 'hit', t: 3.6, attacker: COL_ENT, damage: 450000, crit: true, element: 'Geo', gadget: 41125002, instance: 1, local: 68123},

                // Staggered C6 expiry: Columbina loses C6 Rock at t=4.0 while Linnea still has it at t=4.1!
                {type: 'mod', t: 4.0, act: 'del', target: COL_ENT, ability: colField, mod: 11},
                // Hit #3: Linnea Heavy Overdrive Hammer still has Columbina C6 +80% Geo CD
                {type: 'hit', t: 4.1, attacker: LIN_ENT, damage: 200000, crit: true, element: 'Geo', gadget: 41130001, instance: 4, local: 196635},
                // Linnea loses C6 Rock at t=4.3 -> Hit #4 loses +80% Geo CD!
                {type: 'mod', t: 4.3, act: 'del', target: LIN_ENT, ability: colField, mod: 11},
                {type: 'hit', t: 4.4, attacker: LIN_ENT, damage: 170000, crit: true, element: 'Geo', gadget: 41130001, instance: 4, local: 196635},

                // Xilonen enters Nightsoul's Blessing + A4 -> Hit #5 evaluates Blade Roller 1!
                {type: 'switch', t: 5.0, entity: XIL_ENT},
                {type: 'mod', t: 5.1, act: 'add', target: XIL_ENT, ability: xilMove, mod: 9},
                {type: 'mod', t: 5.1, act: 'add', target: XIL_ENT, ability: xilA4, mod: 0},
                {type: 'hit', t: 5.2, attacker: XIL_ENT, damage: 4000, crit: false, element: 'Geo', ability: 4145494449, local: 32795},

                // Switch to Zibai: Lunar Phase Shift + A1 + C1 + C2 + C4 + C6 (95 Radiance!)
                {type: 'switch', t: 6.0, entity: ZIB_ENT},
                {type: 'mod', t: 6.1, act: 'add', target: ZIB_ENT, ability: zibE, mod: 8},
                {type: 'mod', t: 6.1, act: 'add', target: ZIB_ENT, ability: zibA1, mod: 0},
                {type: 'mod', t: 6.1, act: 'add', target: ZIB_ENT, ability: zibGhost, mod: 4}, // ZibaiT1FirstDamageUp
                {type: 'mod', t: 6.1, act: 'add', target: ZIB_ENT, ability: zibC2, mod: 0},
                {type: 'mod', t: 6.1, act: 'add', target: ZIB_ENT, ability: zibExtra, mod: 0}, // T4_AtkUp
                {type: 'gfv', t: 6.2, act: 'set', target: ZIB_ENT, ability: 0, key: ghostKey, val: 95},
                {type: 'mod', t: 6.2, act: 'add', target: ZIB_ENT, ability: zibExtra, mod: 5}, // Extra_Attack #1
                {type: 'mod', t: 6.2, act: 'add', target: ZIB_ENT, ability: zibExtra, mod: 1}, // T6_Buff (captures 95!)
                // Hit #6: 1st Spirit Steed 2nd hit gets C1 (+220%) AND C6 (95 radiance) AND Linnea C1/C6!
                {type: 'hit', t: 6.4, attacker: ZIB_ENT, damage: 1500000, crit: true, element: 'Geo', ability: zibExtra, local: 68115},

                // 2nd Spirit Steed cast consumes C1; Linnea Field Catalog consumes its last stack 20ms BEFORE Hit #7!
                {type: 'mod', t: 7.0, act: 'add', target: ZIB_ENT, ability: zibExtra, mod: 5}, // Extra_Attack #2 -> clears C1!
                {type: 'mod', t: 7.18, act: 'add', target: LIN_ENT, ability: linC1, mod: 3}, // BuffCountConsume_Factor
                {type: 'mod', t: 7.18, act: 'del', target: LIN_ENT, ability: linC1, mod: 6}, // BuffHandler_C6 del (deferred!)
                // Hit #7: 2nd Spirit Steed 2nd hit (t=7.20): NO Zibai C1, STILL gets Linnea C1/C6 (deferred)!
                {type: 'hit', t: 7.20, attacker: ZIB_ENT, damage: 1100000, crit: true, element: 'Geo', ability: zibExtra, local: 68115},
                // Hit #8: 3rd Spirit Steed 2nd hit (t=8.00): Linnea C1/C6 NOW exhausted!
                {type: 'hit', t: 8.00, attacker: ZIB_ENT, damage: 1050000, crit: true, element: 'Geo', ability: zibExtra, local: 68115},
                // Linnea C2 + C4 self/on-field active check
                {type: 'mod', t: 8.5, act: 'add', target: LIN_ENT, ability: linC2, mod: 0},
                {type: 'mod', t: 8.5, act: 'add', target: LIN_ENT, ability: linC4, mod: 0},
                {type: 'mod', t: 8.5, act: 'add', target: LIN_ENT, ability: linC4, mod: 1},
                {type: 'mod', t: 8.6, act: 'del', target: 'team', ability: moonPhase, mod: 6},
                // Hit #9: Zibai 4th additional after Ascendant Gleam expires
                {type: 'hit', t: 8.8, attacker: ZIB_ENT, damage: 150000, crit: true, element: 'Geo', ability: zibE, local: 66067},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 10, imported: 10, noMember: 0, unmatched: 0});

        // Verify Xilonen samplers stayed OFF (DPS mode Debuff_Rock#56 did not activate xilonen_samplers)
        const xilSamplers = allOverrides(imported.items).filter(
            (s) => s.type === 'condition' && s.charId === charId('Xilonen') && s.object === 'char' && s.conditionId === 2,
        );
        expect(xilSamplers.every((s) => s.value === 0)).toBe(true);

        // Verify Ascendant Gleam source was Xilonen on Hit #0 and cleared to 0 on Hit #9
        const agStep = (item) => (item.overrides || []).find((s) => s.subtype === 'buffs' && s.conditionId === 80)?.value;
        expect(agStep(imported.items[0])).toBe(charId('Xilonen'));
        expect(agStep(imported.items[9])).toBe(0);

        // Verify Zibai C6 captured 95 Radiance on Hit #6
        const c6Rad = (imported.items[6].overrides || []).find(
            (s) => s.charId === charId('Zibai') && s.object === 'char' && s.conditionId === 3,
        )?.value;
        expect(c6Rad).toBe(95);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(linnea, compiled)[0].getResultForEditor();

        // Hit #0 & #1 (AoE C4) match each other and exceed Hit #2 (no C4)
        expect(results[0].result.crit).toBeCloseTo(results[1].result.crit, 5);
        expect(results[0].result.crit).toBeGreaterThan(results[2].result.crit);

        // Hit #3 (Linnea still has Columbina C6) > Hit #4 (Linnea lost C6)
        expect(results[3].result.crit).toBeGreaterThan(results[4].result.crit);

        // Hit #5 (Xilonen Blade Roller 1 in Nightsoul's Blessing) evaluates non-zero
        expect(results[5].result.normal).toBeGreaterThan(0);

        // Hit #6 (Zibai C1 + Linnea C1/C6) > Hit #7 (no Zibai C1, Linnea C1/C6 deferred) > Hit #8 (Linnea C1/C6 exhausted)
        expect(results[6].result.crit).toBeGreaterThan(results[7].result.crit);
        expect(results[7].result.crit).toBeGreaterThan(results[8].result.crit);
    });
});
