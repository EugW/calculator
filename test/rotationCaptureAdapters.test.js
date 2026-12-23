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
    test('Cryo resonance follows the pre-hit target, including Frozen, after combining and saving', () => {
        const nicole = makeMember('Nicole');
        const team = makeTeam([nicole, makeMember('Odette'), makeMember('Sandrone')]);
        const ability = abilityHash('Avatar_Nicole_Attack01');
        const hit = {type: 'hit', t: 1, attacker: NICOLE_ENT, damage: 100, element: 'Pyro', ability, local: 529};
        const rec = {
            format: 'gi-rotation', version: 3,
            avatars: [{entity: NICOLE_ENT, skills: [11312], abilities: [ability]}],
            events: [
                {...hit, cryoAura: true, frozenAura: false},
                {...hit, cryoAura: false, frozenAura: false},
                {...hit, cryoAura: false, frozenAura: true},
                {...hit, cryoAura: true, frozenAura: false},
            ],
        };
        const options = {table, combine: true, adapters: CAPTURE_ADAPTERS};
        const capture = new ImporterCapture();
        const imported = capture.process(JSON.stringify(rec), team, options);
        expect(imported.items.map(item => item.count)).toEqual([2, 1, 1]);
        const rotation = new Rotation({items: imported.items});
        team.setRotation(Rotation.deserialize(rotation.serialize()));
        const results = compileRotationFeatures(nicole, new RotationCompiler(team).compile())[0].getResultForEditor();
        const rates = results.map(({result}) => (result.average - result.normal) / (result.crit - result.normal));
        expect(rates[0] - rates[1]).toBeCloseTo(0.15);
        expect(rates[2]).toBeCloseTo(rates[0]);
        expect(team.enemy.getSettings()['common.enemy_status']).toBeFalsy();
        const plain = capture.process(JSON.stringify(rec), team, {...options, importConditions: false});
        expect(plain.items).toHaveLength(1);
        expect(plain.items[0].overrides).toBeUndefined();
    });

    test('missing target telemetry preserves legacy enemy settings and does not inherit the last hit', () => {
        const team = makeTeam([makeMember('Nicole')]);
        team.enemy.modifySettings({'common.enemy_status': 'hydro'});
        const ability = abilityHash('Avatar_Nicole_Attack01');
        const hit = {type: 'hit', t: 1, attacker: NICOLE_ENT, damage: 100, element: 'Cryo', ability, local: 529};
        const rec = {
            format: 'gi-rotation', version: 3,
            avatars: [{entity: NICOLE_ENT, skills: [11312], abilities: [ability]}],
            events: [
                {...hit, cryoAura: true, frozenAura: false},
                {...hit, cryoAura: 'false'}, // malformed data is not a positive observation
                {...hit, cryoAura: false, frozenAura: false},
            ],
        };
        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {table, adapters: CAPTURE_ADAPTERS});
        const enemy = imported.items.map(it => (it.overrides || []).filter(o => o.subtype === 'enemy'));
        const status = DB.Conditions.Enemy.find(c => c.getName() === 'common.enemy_status').getId();
        expect(enemy[0]).toContainEqual(expect.objectContaining({conditionId: status, value: 1}));
        expect(enemy[1]).toEqual([]);
        expect(enemy[2].some(o => o.conditionId === status)).toBe(false);
    });

    test('Yae C1 and Disenchantment follow separate team and monster modifiers', () => {
        const yae = makeMember('YaeMiko', {setKey: 'DisenchantmentInDeepShadow'});
        const team = makeTeam([yae]);
        const hit = {type: 'hit', attacker: YAE_ENT, damage: 10, element: 'Electro', gadget: 41058014, instance: 1, local: 2049};
        const c1 = {type: 'mod', target: YAE_ENT, ability: abilityHash('Avatar_Yae_PermanentSkill_3'), mod: 10};
        const debuff = {type: 'mod', target: 'monster', ability: abilityHash('TeamAbility_StarSuperconductor'), mod: 1};
        const rec = {
            format: 'gi-rotation', version: 3,
            avatars: [{entity: YAE_ENT, skills: [10582], abilities: []}],
            events: [
                {...debuff, act: 'add'}, hit, {...c1, act: 'add'}, hit,
                {...debuff, act: 'del'}, hit, {...c1, act: 'del'}, hit,
            ].map((e, t) => ({...e, t})),
        };
        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {table, adapters: CAPTURE_ADAPTERS});
        const values = (object, id) => imported.items.map(it => it.overrides.find(
            o => o.object === object && o.conditionId === id
        )?.value || 0);
        expect(values('char', 4)).toEqual([0, 1, 1, 0]);
        expect(values('artifacts', 54)).toEqual([1, 1, 0, 0]);
    });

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
            {type: 'mod', t: 0.0, act: 'add', target: ODETTE_ENT, ability: odP1, mod: 9},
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

    test('Danica + Sandrone + Qiqi adapters track Royal Guard/Cleaner forms, Burst ATK snapshot, TorrentsOfSpring, and Polestar Field', () => {
        const danica = makeMember('Danica', {constellation: 0, weaponType: 'claymore', weaponKey: 'TorrentsOfSpring', setKey: 'HeartOfTheFurnace'});
        const sandrone = makeMember('Sandrone', {constellation: 0, weaponType: 'claymore', weaponKey: 'ATeaspoonOfTranscendence'});
        const qiqi = makeMember('Qiqi', {constellation: 0, weaponType: 'sword', weaponKey: 'SkywardBlade'});
        const team = makeTeam([danica, sandrone, qiqi]);

        const DAN_ENT = 0x08000147;
        const SAN_ENT = 0x08000133;
        const QIQ_ENT = 0x08000035;

        const danInsert = abilityHash('Avatar_Danica_ElementalArt_Insert');
        const danCombat = abilityHash('Avatar_Danica_ElementalArt_CombatMaid');
        const danGuard = abilityHash('Avatar_Danica_ElementalArt_GuardMaid');
        const danE2 = abilityHash('Avatar_Danica_ElementalArt_E2');
        const danQ = abilityHash('Avatar_Danica_ElementalBurst');
        const torWep = abilityHash('Weapon_Claymore_Anchor');
        const hotf = abilityHash('Relic_7.0_StarSupport_4');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: DAN_ENT, skills: [11472], abilities: [danInsert, danCombat, danGuard, danE2, danQ]},
                {entity: SAN_ENT, skills: [11332], abilities: []},
                {entity: QIQ_ENT, skills: [10352], abilities: []},
            ],
            initial: {active: DAN_ENT, mods: [], gfvs: []},
            events: [
                // Drop Storm Anchor + base TorrentsOfSpring (before Polestar Field)
                {type: 'mod', t: 0.4, act: 'add', target: DAN_ENT, ability: danCombat, mod: 23}, // A1_AnchorDebuffHandler
                {type: 'mod', t: 0.4, act: 'add', target: DAN_ENT, ability: torWep, mod: 1}, // CommandBuff_OnSelf
                // Hit #0: Skill DMG (no Polestar Field yet)
                {type: 'hit', t: 0.5, attacker: DAN_ENT, damage: 1226.7, crit: false, element: 'Electro', ability: danInsert, local: 393259},

                // Enter Polestar Field + Royal Guard form + A4 +20% ATK + Torrents Enhanced + Heart of the Furnace 4pc
                {type: 'mod', t: 1.0, act: 'add', target: DAN_ENT, ability: fieldChk, mod: 0}, // Field_In
                {type: 'mod', t: 1.1, act: 'add', target: DAN_ENT, ability: danE2, mod: 31}, // GuardMaid_Form
                {type: 'mod', t: 1.1, act: 'add', target: DAN_ENT, ability: danE2, mod: 24}, // A2_Enter_AtkBuff
                {type: 'mod', t: 1.2, act: 'add', target: DAN_ENT, ability: torWep, mod: 3}, // EnhancedAttackBuff
                {type: 'mod', t: 1.3, act: 'add', target: DAN_ENT, ability: hotf, mod: 1}, // StarSupport_4_SelfBuff
                // Cast Royal Guard Burst -> snapshots royal_guard_atk!
                {type: 'mod', t: 1.5, act: 'add', target: DAN_ENT, ability: danQ, mod: 24}, // FormalDress_State
                {type: 'mod', t: 1.5, act: 'add', target: DAN_ENT, ability: danQ, mod: 22}, // FormalDress_Guard_TeamBuff
                // Hit #1: Burst 1-Hit Stellar-Conduct (in Royal Guard + Field + Burst + Enhanced + HotF4)
                {type: 'hit', t: 2.0, attacker: DAN_ENT, damage: 16116.1, crit: false, element: 'Electro', ability: danQ, local: 32779},

                // Switch to Cleaner form + A4 stacks -> Burst stays active -> Will to Purge gets Cleaner Burst bonus!
                {type: 'mod', t: 3.0, act: 'del', target: DAN_ENT, ability: danE2, mod: 31},
                {type: 'mod', t: 3.0, act: 'del', target: DAN_ENT, ability: danE2, mod: 24},
                {type: 'mod', t: 3.0, act: 'del', target: DAN_ENT, ability: danQ, mod: 22},
                {type: 'mod', t: 3.0, act: 'add', target: DAN_ENT, ability: danE2, mod: 28}, // CombatMaid_Form
                {type: 'mod', t: 3.1, act: 'add', target: DAN_ENT, ability: danCombat, mod: 15}, // AtkSpeed_Stack2
                // Hit #2: Will to Purge Stellar-Conduct (Cleaner + Burst + Polestar Field)
                {type: 'hit', t: 3.5, attacker: DAN_ENT, damage: 50000.0, crit: true, element: 'Electro', ability: danE2, local: 131163},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 3, imported: 3, noMember: 0, unmatched: 0});

        const danId = charId('Danica');
        const polestarId = DB.Buffs.getList()
            .flatMap((b) => b.getConditions())
            .find((c) => c.getName && c.getName() === 'polestar_field')
            .getId();
        const getVal = (item, obj, cid) => (item.overrides || []).find(
            (s) => s.type === 'condition' && (obj === 'buffs' ? s.subtype === 'buffs' : (s.charId === danId && s.object === obj)) && s.conditionId === cid,
        )?.value;

        // Hit #0: Pre-form Storm Anchor (3), Torrents base (1), Torrents enhanced (0), no Polestar Field yet
        expect(getVal(imported.items[0], 'char', 1)).toBe(3);
        expect(getVal(imported.items[0], 'weapon', 1)).toBe(1);
        expect(getVal(imported.items[0], 'weapon', 2)).toBe(0);
        expect(getVal(imported.items[0], 'buffs', polestarId)).toBeUndefined();

        // Hit #1: Royal Guard form (1, automatic A4 +20% ATK), Polestar Field (1), Burst (1), Torrents Enhanced (1), royal_guard_atk snapshot attached!
        expect(getVal(imported.items[1], 'char', 1)).toBe(1);
        expect(getVal(imported.items[1], 'buffs', polestarId)).toBe(1);
        expect(getVal(imported.items[1], 'char', 2)).toBe(1);
        expect(getVal(imported.items[1], 'weapon', 2)).toBe(1);
        expect((imported.items[1].effectSnapshots || []).some((r) => r.effectKey === 'royal_guard_atk')).toBe(true);

        // Hit #2: Cleaner form (2), A4 Cleaner stacks (2), royal_guard_atk snapshot cleared
        expect(getVal(imported.items[2], 'char', 1)).toBe(2);
        expect(getVal(imported.items[2], 'char', 3)).toBe(2);
        expect((imported.items[2].effectSnapshots || []).length).toBe(0);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(danica, compiled)[0].getResultForEditor();
        expect(results[0].result.normal).toBeGreaterThan(0);
        expect(results[1].result.normal).toBeGreaterThan(0);
        expect(results[2].result.crit).toBeGreaterThan(results[1].result.crit);
    });

    test('Anastasya + Odette + Yae + Qiqi adapters track Love/Honor, Accolades sealing states, Silverdawn, and Epochal Advent', () => {
        const anastasya = makeMember('Anastasya', {constellation: 0, weaponType: 'bow', weaponKey: 'Silverdawn', setKey: 'EpochalAdvent'});
        const odette = makeMember('Odette', {constellation: 0, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather', setKey: 'HeartOfTheFurnace'});
        const yae = makeMember('YaeMiko', {constellation: 0, weaponType: 'catalyst', weaponKey: 'KagurasVerity'});
        const qiqi = makeMember('Qiqi', {constellation: 0, weaponType: 'sword', weaponKey: 'SkywardBlade'});
        const team = makeTeam([anastasya, odette, yae, qiqi]);

        const ANA_ENT = 0x08000149;
        const ODE_ENT = 0x08000150;
        const YAE_ENT = 0x08000058;
        const QIQ_ENT = 0x08000035;

        const anaClick = abilityHash('Avatar_Anastasya_ElementalArt_Click');
        const anaMercy = abilityHash('Avatar_Anastasya_ElementalBurst_Mercy');
        const anaDesc = abilityHash('Avatar_Anastasya_ElementalBurst_Descender');
        const anaBreak = abilityHash('Avatar_Anastasya_Breaking_Descender');
        const anaP1 = abilityHash('Avatar_Anastasya_PermanentSkill_1');
        const ullr = abilityHash('Weapon_Bow_Ullr');
        const queen = abilityHash('Relic_7.3_Queen');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: ANA_ENT, skills: [11492], abilities: [anaClick, anaMercy, anaDesc, anaBreak, anaP1]},
                {entity: ODE_ENT, skills: [11502], abilities: []},
                {entity: YAE_ENT, skills: [10582], abilities: []},
                {entity: QIQ_ENT, skills: [10352], abilities: []},
            ],
            initial: {active: ANA_ENT, mods: [], gfvs: []},
            events: [
                // Silverdawn + Epochal Advent 4pc + Polestar Field + Accolades unsealed on all 4
                {type: 'mod', t: 0.5, act: 'add', target: ANA_ENT, ability: ullr, mod: 0},
                {type: 'mod', t: 0.5, act: 'add', target: ANA_ENT, ability: queen, mod: 2},
                {type: 'mod', t: 0.5, act: 'add', target: ANA_ENT, ability: fieldChk, mod: 0},
                {type: 'mod', t: 0.6, act: 'add', target: ANA_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 0.6, act: 'add', target: ODE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 0.6, act: 'add', target: YAE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 0.6, act: 'add', target: QIQ_ENT, ability: anaP1, mod: 1},

                // Honor Burst seals teammates -> others_sealed (+48% CD on Anastasya!)
                {type: 'mod', t: 1.0, act: 'add', target: ANA_ENT, ability: anaDesc, mod: 30}, // Descender_Handler -> honor
                {type: 'mod', t: 1.0, act: 'del', target: ODE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 1.0, act: 'del', target: YAE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 1.0, act: 'del', target: QIQ_ENT, ability: anaP1, mod: 1},
                // Hit #0: Evernight SC (others_sealed -> +48% CD)
                {type: 'hit', t: 1.2, attacker: ANA_ENT, damage: 144697.1, crit: true, element: 'Cryo', ability: anaDesc, local: 262283},

                // Teammates unseal -> back to unsealed (+12% CD)
                {type: 'mod', t: 2.0, act: 'add', target: ODE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 2.0, act: 'add', target: YAE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 2.0, act: 'add', target: QIQ_ENT, ability: anaP1, mod: 1},
                // Hit #1: Evernight SC (unsealed -> +12% CD, lower crit than Hit #0!)
                {type: 'hit', t: 2.2, attacker: ANA_ENT, damage: 130000.0, crit: true, element: 'Cryo', ability: anaDesc, local: 262283},

                // Love Skill + Love Burst + self-sealing -> self_sealed (+16% CD on Odette, 0% CD on Anastasya, +27% SG DMG!)
                {type: 'mod', t: 3.0, act: 'add', target: ANA_ENT, ability: anaClick, mod: 6}, // Click_Handler -> love
                {type: 'mod', t: 3.1, act: 'add', target: ANA_ENT, ability: anaMercy, mod: 25}, // Mercy_StarReact_DamageUp
                {type: 'mod', t: 3.1, act: 'del', target: ANA_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 3.1, act: 'add', target: ANA_ENT, ability: anaMercy, mod: 22}, // FrozenSelf_State
                // Hit #2: Palestar Crown SC (love + Love Burst + self_sealed)
                {type: 'hit', t: 3.5, attacker: ANA_ENT, damage: 35000.0, crit: true, element: 'Cryo', ability: anaClick, local: 133643},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 3, imported: 3, noMember: 0, unmatched: 0});

        const anaId = charId('Anastasya');
        const getVal = (item, obj, cid) => (item.overrides || []).find(
            (s) => s.type === 'condition' && s.charId === anaId && s.object === obj && s.conditionId === cid,
        )?.value;

        // Hit #0: Honor (2), Accolades (1), others_sealed (2), Silverdawn (1), EpochalAdvent (1)
        expect(getVal(imported.items[0], 'char', 2)).toBe(2);
        expect(getVal(imported.items[0], 'char', 4)).toBe(1);
        expect(getVal(imported.items[0], 'char', 5)).toBe(2);
        expect(getVal(imported.items[0], 'weapon', 1)).toBe(1);
        expect(getVal(imported.items[0], 'artifacts', 58)).toBe(1);

        // Hit #1: unsealed (0)
        expect(getVal(imported.items[1], 'char', 5)).toBe(0);

        // Hit #2: Love (1), Love Burst (1), Accolades STILL ON (1), self_sealed (1)
        expect(getVal(imported.items[2], 'char', 2)).toBe(1);
        expect(getVal(imported.items[2], 'char', 3)).toBe(1);
        expect(getVal(imported.items[2], 'char', 4)).toBe(1);
        expect(getVal(imported.items[2], 'char', 5)).toBe(1);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(anastasya, compiled)[0].getResultForEditor();
        // Hit #0 (+48% CD) > Hit #1 (+12% CD), same normal damage!
        expect(results[0].result.normal).toBeCloseTo(results[1].result.normal, 4);
        expect(results[0].result.crit).toBeGreaterThan(results[1].result.crit);
        expect(results[2].result.crit).toBeGreaterThan(0);
    });

    test('Anastasya Hold Skill modifier (#43), shifted local_id, and Bow NA anim hash resolve cleanly', () => {
        const anastasya = makeMember('Anastasya', {constellation: 0, weaponType: 'bow', weaponKey: 'Silverdawn'});
        const team = makeTeam([anastasya]);

        const ANA_ENT = 0x08000149;
        const anaHold = abilityHash('Avatar_Anastasya_ElementalArt_Hold');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: ANA_ENT, skills: [11492], abilities: [anaHold]},
            ],
            initial: {active: ANA_ENT, mods: [], gfvs: []},
            events: [
                // mod 41 is SpecialSprintBS_HideSelf after the live 7.3 +2 shift: must NOT flip Blessing to Honor.
                {type: 'mod', t: 0.5, act: 'add', target: ANA_ENT, ability: anaHold, mod: 41},
                // Hit #0: Bow NA 1-Hit via anim hash (ATK01 = 2152758737) while still in Love mode
                {type: 'hit', t: 0.8, attacker: ANA_ENT, damage: 5000, crit: false, element: 'Physical', anim: 2152758737},
                // mod 43 is UNIQUE_Avatar_Anastasya_ElementalArt_Hold_Handler: flips Blessing to Honor.
                {type: 'mod', t: 1.0, act: 'add', target: ANA_ENT, ability: anaHold, mod: 43},
                // Hit #1: Hold Skill DMG via shifted local_id 32875
                {type: 'hit', t: 1.2, attacker: ANA_ENT, damage: 15000, crit: true, element: 'Cryo', ability: anaHold, local: 32875},
                // Removing mod 43 flips Blessing back to Love.
                {type: 'mod', t: 2.0, act: 'del', target: ANA_ENT, ability: anaHold, mod: 43},
                // Hit #2: Bow NA 1-Hit again after Hold ends
                {type: 'hit', t: 2.2, attacker: ANA_ENT, damage: 5000, crit: false, element: 'Physical', anim: 2152758737},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 3, imported: 3, noMember: 0, unmatched: 0});
        expect(imported.items.map((item) => item.feature)).toEqual([
            'attack.normal_hit_1',
            'skill.anastasya_hold_skill',
            'attack.normal_hit_1',
        ]);

        const anaId = charId('Anastasya');
        const blessing = (item) => (item.overrides || []).find(
            (s) => s.type === 'condition' && s.charId === anaId && s.object === 'char' && s.conditionId === 2,
        )?.value;
        expect(blessing(imported.items[0])).toBe(1); // Love (mod 41 did not flip)
        expect(blessing(imported.items[1])).toBe(2); // Honor (mod 43 added)
        expect(blessing(imported.items[2])).toBe(1); // Love (mod 43 removed)
    });

    test('Yae Edict enhanced bolt upgrade, Qiqi Radiance + Song of Days Past 4pc, Sandrone Power Overdrive, and Odette Snow Swan Dream', () => {
        const yae = makeMember('YaeMiko', {constellation: 0, weaponType: 'catalyst', weaponKey: 'KagurasVerity'});
        const qiqi = makeMember('Qiqi', {constellation: 0, weaponType: 'sword', weaponKey: 'SkywardBlade', setKey: 'SongOfDaysPast'});
        const sandrone = makeMember('Sandrone', {constellation: 0, weaponType: 'claymore', weaponKey: 'ATeaspoonOfTranscendence'});
        const odette = makeMember('Odette', {constellation: 0, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather'});
        const team = makeTeam([yae, qiqi, sandrone, odette]);

        const YAE_ENT = 0x08000058;
        const QIQ_ENT = 0x08000035;
        const SAN_ENT = 0x08000133;
        const ODE_ENT = 0x08000150;

        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');
        const yaeP3 = abilityHash('Avatar_Yae_PermanentSkill_3');
        const yaeSak = abilityHash('Avatar_Yae_ElementalArt_Foxtail');
        const qiqiP3 = abilityHash('Avatar_Qiqi_PermanentSkill_3');
        const sodp = abilityHash('Relic_HealToDamageExtra');
        const sanFrost = abilityHash('Avatar_Marionette_FrostValue_Driver');
        const sanE = abilityHash('Avatar_MarionetteNew_ElementalArt');
        const odeQ = abilityHash('Avatar_Odette_ElementalBurst');
        const odeE = abilityHash('Avatar_Odette_ElementalArt');
        const healKey = abilityHash('_HealSumToBuff');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: YAE_ENT, skills: [10582], abilities: [yaeP3, yaeSak]},
                {entity: QIQ_ENT, skills: [10352], abilities: [qiqiP3, sodp]},
                {entity: SAN_ENT, skills: [11332], abilities: [sanFrost, sanE]},
                {entity: ODE_ENT, skills: [11502], abilities: [odeQ, odeE]},
            ],
            initial: {active: YAE_ENT, mods: [], gfvs: []},
            events: [
                {type: 'mod', t: 0.2, act: 'add', target: YAE_ENT, ability: fieldChk, mod: 0}, // Polestar Field ON
                {type: 'mod', t: 0.3, act: 'add', target: QIQ_ENT, ability: qiqiP3, mod: 3},   // Qiqi Herald Radiance ON
                {type: 'gfv', t: 0.4, act: 'set', target: QIQ_ENT, ability: sodp, key: healKey, val: 12000},
                {type: 'mod', t: 0.4, act: 'add', target: YAE_ENT, ability: sodp, mod: 1},    // Song of Days Past 4pc ON
                {type: 'mod', t: 0.5, act: 'add', target: YAE_ENT, ability: yaeP3, mod: 13},   // EnhanceEAReady_Star ON
                {type: 'mod', t: 0.5, act: 'add', target: SAN_ENT, ability: sanFrost, mod: 4}, // Sandrone Power Overdrive ON
                {type: 'mod', t: 0.5, act: 'add', target: ODE_ENT, ability: odeQ, mod: 16},   // Odette FinalAct (Snow Swan's Dream) ON
                // Hit #0: Yae Sakura Lv3 while EnhanceEAReady_Star ON -> upgraded to enhanced_sesshou_sakura_3 (+ SoDP 12000!)
                {type: 'hit', t: 0.6, attacker: YAE_ENT, damage: 19928.0, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049},
                {type: 'mod', t: 0.7, act: 'del', target: YAE_ENT, ability: yaeP3, mod: 13},   // EnhanceEAReady_Star OFF
                {type: 'mod', t: 0.7, act: 'del', target: YAE_ENT, ability: sodp, mod: 1},    // SoDP OFF
                // Hit #1: Yae Edict of Cleansing Stellar-Conduct (still active after EnhanceEAReady_Star del!)
                {type: 'hit', t: 0.75, attacker: YAE_ENT, damage: 38246.0, crit: true, element: 'Electro', ability: yaeP3, local: 67179},
                // Hit #2: Yae Sakura Lv3 normal bolt (after EnhanceEAReady_Star cleared)
                {type: 'hit', t: 0.8, attacker: YAE_ENT, damage: 13046.8, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049},
                // Hit #3: Qiqi Herald of Frost Coordinated Attack (active via Qiqi Radiance)
                {type: 'hit', t: 0.9, attacker: QIQ_ENT, damage: 462.1, crit: false, element: 'Cryo', ability: qiqiP3, local: 65555},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.items[0].feature).toBe('skill.yae_miko_enhanced_sesshou_sakura_3');
        expect(imported.items[1].feature).toBe('skill.yae_miko_radiance_sesshou_sakura_stellarconduct');
        expect(imported.items[2].feature).toBe('skill.miko_sesshou_sakura_3_dmg');
        expect(imported.items[3].feature).toBe('skill.qiqi_herald_of_frost_coordinated_attack');

        // Verify Sandrone Power Overdrive + Radiance, Odette Snow Swan's Dream + Radiance, Qiqi SoDP 12000 recorded
        const hasCond = (item, charKey, obj, cid, val) => (item.overrides || []).some(
            (s) => s.type === 'condition' && s.charId === charId(charKey) && s.object === obj && s.conditionId === cid && s.value === val,
        );
        expect(hasCond(imported.items[0], 'Qiqi', 'artifacts', 35, 12000)).toBe(true);
        expect(hasCond(imported.items[0], 'Qiqi', 'artifacts', 36, 1)).toBe(true);
        expect(hasCond(imported.items[0], 'Sandrone', 'char', 3, 1)).toBe(true);
        expect(hasCond(imported.items[0], 'Sandrone', 'char', 4, 1)).toBe(true);
        expect(hasCond(imported.items[0], 'Odette', 'char', 3, 1)).toBe(true);
        expect(hasCond(imported.items[0], 'Odette', 'char', 5, 1)).toBe(true);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(yae, compiled)[0].getResultForEditor();
        expect(results[0].result.crit).toBeGreaterThan(results[2].result.crit);
        expect(results[1].result.crit).toBeGreaterThan(0);
        expect(results[3].result.normal).toBeGreaterThan(0);
    });

    test('Odette Splendor drops to 0 on final stack del, Sandrone upgrades Overload Prism Shot to Refined, and SoDP 4pc is per-receiver', () => {
        const sandrone = makeMember('Sandrone', {constellation: 0, weaponType: 'claymore', weaponKey: 'ATeaspoonOfTranscendence'});
        const odette = makeMember('Odette', {constellation: 0, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather'});
        const qiqi = makeMember('Qiqi', {constellation: 0, weaponType: 'sword', weaponKey: 'SkywardBlade', setKey: 'SongOfDaysPast'});
        const team = makeTeam([sandrone, odette, qiqi]);

        const SAN_ENT = 0x08000133;
        const ODE_ENT = 0x08000150;
        const QIQ_ENT = 0x08000035;

        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');
        const sanFrost = abilityHash('Avatar_Marionette_FrostValue_Driver');
        const sanE = abilityHash('Avatar_MarionetteNew_ElementalArt');
        const odeE = abilityHash('Avatar_Odette_ElementalArt');
        const odeP1 = abilityHash('Avatar_Odette_PermanentSkill_1');
        const sodp = abilityHash('Relic_HealToDamageExtra');
        const healKey = abilityHash('_HealSumToBuff');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: SAN_ENT, skills: [11332], abilities: [sanFrost, sanE]},
                {entity: ODE_ENT, skills: [11502], abilities: [odeE, odeP1]},
                {entity: QIQ_ENT, skills: [10352], abilities: [sodp]},
            ],
            initial: {active: SAN_ENT, mods: [], gfvs: []},
            events: [
                {type: 'mod', t: 0.1, act: 'add', target: SAN_ENT, ability: fieldChk, mod: 0}, // Polestar Field ON
                // Song of Days Past 4pc active on Qiqi only (not yet transferred to Sandrone)
                {type: 'gfv', t: 0.2, act: 'set', target: QIQ_ENT, ability: sodp, key: healKey, val: 15000},
                {type: 'mod', t: 0.2, act: 'add', target: QIQ_ENT, ability: sodp, mod: 1},
                // Odette gains 4 own Splendor, transfers 1->0 while teammates reach 4
                {type: 'mod', t: 0.2, act: 'add', target: ODE_ENT, ability: odeP1, mod: 9},
                {type: 'mod', t: 0.2, act: 'add', target: ODE_ENT, ability: odeE, mod: 15},
                {type: 'mod', t: 0.2, act: 'add', target: ODE_ENT, ability: odeP1, mod: 21},
                {type: 'mod', t: 0.2, act: 'add', target: ODE_ENT, ability: odeP1, mod: 6},  // OnSelf_4
                {type: 'mod', t: 0.3, act: 'del', target: ODE_ENT, ability: odeP1, mod: 6},
                {type: 'mod', t: 0.3, act: 'add', target: ODE_ENT, ability: odeP1, mod: 3},  // OnSelf_1
                {type: 'mod', t: 0.3, act: 'add', target: SAN_ENT, ability: odeP1, mod: 17}, // TeamLayer_Extra_3
                {type: 'mod', t: 0.4, act: 'del', target: ODE_ENT, ability: odeP1, mod: 3},  // Own drops 1 -> 0!
                {type: 'mod', t: 0.4, act: 'del', target: SAN_ENT, ability: odeP1, mod: 17},
                {type: 'mod', t: 0.4, act: 'add', target: SAN_ENT, ability: odeP1, mod: 18}, // TeamLayer_Extra_4
                // Hit #0: Off-field Odette Wing SC when own Splendor = 0, others = 4 (and no SoDP on Odette!)
                {type: 'hit', t: 0.5, attacker: ODE_ENT, damage: 20000, crit: true, element: 'Cryo', ability: odeE, local: 229515},
                // Sandrone enters E while Power Overdrive is active -> Refined Prism Shot (4x)!
                {type: 'mod', t: 0.6, act: 'add', target: SAN_ENT, ability: sanFrost, mod: 4}, // Overload ON
                {type: 'mod', t: 0.7, act: 'add', target: SAN_ENT, ability: sanE, mod: 4},     // ReduceFrostAtk ON
                {type: 'mod', t: 0.7, act: 'del', target: SAN_ENT, ability: sanFrost, mod: 4}, // Overload consumed
                {type: 'mod', t: 0.7, act: 'add', target: SAN_ENT, ability: sanE, mod: 1},     // CanShoot ON
                // Hit #1: Sandrone Prism Shot SC during ReduceFrostAtk (after Overload) -> Refined Prism Shot SC!
                {type: 'hit', t: 0.8, attacker: SAN_ENT, damage: 110540, crit: true, element: 'Cryo', gadget: 41133007, instance: 1, local: 1041},
                {type: 'mod', t: 0.9, act: 'del', target: SAN_ENT, ability: sanE, mod: 4},     // ReduceFrostAtk OFF
                // Next E without Overload -> normal Prism Shot SC
                {type: 'mod', t: 1.0, act: 'add', target: SAN_ENT, ability: sanE, mod: 4},
                // Hit #2: Normal Prism Shot SC (no Overload prior to ReduceFrostAtk)
                {type: 'hit', t: 1.1, attacker: SAN_ENT, damage: 29986, crit: true, element: 'Cryo', gadget: 41133007, instance: 1, local: 1041},
                // Also verify Odette teammate stacks < maxSplendor clear cleanly on del
                {type: 'mod', t: 1.2, act: 'del', target: SAN_ENT, ability: odeP1, mod: 18},
                {type: 'mod', t: 1.2, act: 'add', target: SAN_ENT, ability: odeP1, mod: 16}, // 2 stacks
                {type: 'mod', t: 1.3, act: 'del', target: SAN_ENT, ability: odeP1, mod: 16}, // cleared -> 0!
                // Hit #3: Sandrone Prism Shot Cryo hit when SoDP is still on Qiqi (not Sandrone)
                {type: 'hit', t: 1.4, attacker: SAN_ENT, damage: 3179, crit: true, element: 'Cryo', gadget: 41133005, instance: 1, local: 529},
                // Transfer SoDP to Sandrone -> Hit #4 gets the flat DMG bonus
                {type: 'mod', t: 1.5, act: 'del', target: QIQ_ENT, ability: sodp, mod: 1},
                {type: 'mod', t: 1.5, act: 'add', target: SAN_ENT, ability: sodp, mod: 1},
                {type: 'hit', t: 1.6, attacker: SAN_ENT, damage: 4500, crit: true, element: 'Cryo', gadget: 41133005, instance: 1, local: 529},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.items).toHaveLength(5);

        const condVal = (item, charKey, obj, cid, receiverKey = null) => {
            const wantRec = receiverKey ? charId(receiverKey) : 0;
            const matches = (item.overrides || []).filter(
                (s) => s.type === 'condition'
                    && s.charId === charId(charKey)
                    && s.object === obj
                    && s.conditionId === cid
                    && (s.receiverId || 0) === wantRec,
            );
            return matches.length ? matches[matches.length - 1].value : undefined;
        };

        // Hit #0: Odette own Splendor dropped to 0 while others = 4; SoDP = 0 on Odette, 1 on Qiqi
        expect(condVal(imported.items[0], 'Odette', 'char', 4)).toBe(0);
        expect(condVal(imported.items[0], 'Odette', 'char', 7)).toBe(4);
        expect(condVal(imported.items[0], 'Qiqi', 'artifacts', 36, 'Odette')).toBe(0);
        expect(condVal(imported.items[0], 'Qiqi', 'artifacts', 36, 'Qiqi')).toBe(1);

        // Hit #1: Upgraded to Refined Prism Shot SC (4x) with decoding power 100
        expect(imported.items[1].feature).toBe('skill.sandrone_refined_prism_shot_stellarconduct');
        expect(condVal(imported.items[1], 'Sandrone', 'char', 2)).toBe(100);

        // Hit #2: Normal Prism Shot SC (1x)
        expect(imported.items[2].feature).toBe('skill.sandrone_prism_shot_stellarconduct');

        // Hit #3: Odette teammate Splendor cleared cleanly to 0; SoDP = 0 on Sandrone
        expect(condVal(imported.items[3], 'Odette', 'char', 7)).toBe(0);
        expect(condVal(imported.items[3], 'Qiqi', 'artifacts', 36, 'Sandrone')).toBe(0);
        // Hit #4: SoDP transferred to Sandrone -> 1 on Sandrone
        expect(condVal(imported.items[4], 'Qiqi', 'artifacts', 36, 'Sandrone')).toBe(1);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(sandrone, compiled)[0].getResultForEditor();
        // Refined Prism Shot SC (#1) must be ~4x Normal Prism Shot SC (#2)
        expect(results[1].result.crit / results[2].result.crit).toBeCloseTo(4, 2);
        // Sandrone Prism Shot with SoDP (#4) must exceed Prism Shot without SoDP (#3)
        expect(results[4].result.crit).toBeGreaterThan(results[3].result.crit);
    });

    test('Yae EnhanceEAReady consumes 1 charge, Qiqi Herald snapshots cast stats, and SoDP 4pc enforces 5-hit quota across Buff_Remover delay', () => {
        const yae = makeMember('YaeMiko', {constellation: 0, weaponType: 'catalyst', weaponKey: 'KagurasVerity'});
        const qiqi = makeMember('Qiqi', {constellation: 0, weaponType: 'sword', weaponKey: 'SkywardBlade', setKey: 'SongOfDaysPast'});
        const team = makeTeam([yae, qiqi]);

        const QIQ_ENT = 0x08000018;
        const yaeP3 = abilityHash('Avatar_Yae_PermanentSkill_3');
        const qiqiBullet = abilityHash('Avatar_Qiqi_ElementalArt_Bullet');
        const polestarChecker = abilityHash('Avatar_StarSuperconductor_Field_Checker');
        const sodp = abilityHash('Relic_HealToDamageExtra');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: YAE_ENT, skills: [10581, 10582, 10585], abilities: [yaeP3]},
                {entity: QIQ_ENT, skills: [10351, 10352, 10353], abilities: [qiqiBullet, sodp]},
            ],
            initial: {active: QIQ_ENT, mods: [], gfvs: []},
            events: [
                // Polestar Field ON when Qiqi summons Herald of Frost -> cast snapshot captures Polestar Field Cryo DMG
                {type: 'mod', t: 0.1, act: 'add', target: QIQ_ENT, ability: polestarChecker, mod: 0},
                {type: 'mod', t: 0.2, act: 'add', target: QIQ_ENT, ability: qiqiBullet, mod: 13},
                // Polestar Field OFF before Herald tick lands
                {type: 'mod', t: 0.3, act: 'del', target: QIQ_ENT, ability: polestarChecker, mod: 0},
                // Hit #0: Qiqi Herald of Frost tick (uses castSnapshotId with Polestar Field ON)
                {type: 'hit', t: 0.4, attacker: QIQ_ENT, damage: 609, crit: false, element: 'Cryo', anim: 2339758871},
                // Switch to Yae + start 5-hit SoDP wave
                {type: 'switch', t: 0.5, avatar: YAE_ENT},
                {type: 'gfv', t: 0.5, target: QIQ_ENT, ability: sodp, key: abilityHash('_HealSumToBuff'), val: 15000},
                {type: 'mod', t: 0.5, act: 'add', target: 'team', ability: sodp, mod: 2}, // Handler
                {type: 'mod', t: 0.5, act: 'add', target: YAE_ENT, ability: sodp, mod: 1}, // DamageExtraBuff on Yae
                // Yae EnhanceEAReady_Star added (1 charge)
                {type: 'mod', t: 0.6, act: 'add', target: YAE_ENT, ability: yaeP3, mod: 13},
                // Hit #1 (SoDP charge 1/5): Yae Sakura Lv3 -> upgraded to enhanced_sesshou_sakura_3 (consumes 1 enhance charge!)
                {type: 'hit', t: 0.7, attacker: YAE_ENT, damage: 17368, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049},
                // Hit #2 (SoDP charge 2/5): 2nd Sakura Lv3 BEFORE delayed EnhanceEAReady_Star del -> stays normal miko_sesshou_sakura_3_dmg!
                {type: 'hit', t: 0.8, attacker: YAE_ENT, damage: 11370, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049},
                {type: 'mod', t: 0.9, act: 'del', target: YAE_ENT, ability: yaeP3, mod: 13},
                // Hit #3 (SC hit — must NOT consume a SoDP charge!)
                {type: 'hit', t: 1.0, attacker: YAE_ENT, damage: 79023, crit: true, element: 'Electro', ability: abilityHash('Avatar_Yae_PermanentSkill_3'), local: 67179},
                // Hit #4 (SoDP charge 3/5)
                {type: 'hit', t: 1.1, attacker: YAE_ENT, damage: 11370, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049},
                // Same tick: Buff_Remover arrives BEFORE hits #4 & #5 of the 5-hit wave (both still get SoDP!),
                // followed by a 6th hit inside the 0.1s remover delay (must NOT get SoDP!)
                {type: 'mod', t: 1.2, act: 'add', target: 'team', ability: sodp, mod: 0}, // UNIQUE_Relic_Buff_Remover
                {type: 'hit', t: 1.2, attacker: YAE_ENT, damage: 37000, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049}, // Hit #5 (charge 4/5)
                {type: 'hit', t: 1.2, attacker: YAE_ENT, damage: 37000, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049}, // Hit #6 (charge 5/5)
                {type: 'hit', t: 1.25, attacker: YAE_ENT, damage: 34602, crit: true, element: 'Electro', gadget: 41058013, instance: 1, local: 2049}, // Hit #7 (6th eligible -> SoDP=0!)
                {type: 'mod', t: 1.3, act: 'del', target: YAE_ENT, ability: sodp, mod: 1},
                {type: 'mod', t: 1.3, act: 'del', target: 'team', ability: sodp, mod: 2},
                {type: 'mod', t: 1.3, act: 'del', target: 'team', ability: sodp, mod: 0},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.items).toHaveLength(8);

        const condVal = (item, charKey, obj, cid, receiverKey = null) => {
            const wantRec = receiverKey ? charId(receiverKey) : 0;
            const matches = (item.overrides || []).filter(
                (s) => s.type === 'condition'
                    && s.charId === charId(charKey)
                    && s.object === obj
                    && s.conditionId === cid
                    && (s.receiverId || 0) === wantRec,
            );
            return matches.length ? matches[matches.length - 1].value : undefined;
        };

        // Hit #0: Qiqi Herald of Frost captured a castSnapshotId with polestar_field = 1
        expect(imported.items[0].feature).toBe('skill.qiqi_herald_of_frost');
        expect(imported.items[0].castSnapshotId).toBeGreaterThan(0);
        const qiqiSnap = imported.snapshots.find((s) => s.id === imported.items[0].castSnapshotId);
        expect((qiqiSnap.overrides || []).some((o) => o.subtype === 'buffs' && o.conditionId === 70 && o.value === 1)).toBe(true);

        // Hit #1 upgraded to Enhanced Sakura; Hit #2 stays normal Sakura despite delayed EnhanceEAReady_Star del
        expect(imported.items[1].feature).toBe('skill.yae_miko_enhanced_sesshou_sakura_3');
        expect(imported.items[2].feature).toBe('skill.miko_sesshou_sakura_3_dmg');

        // SoDP 5-hit quota: eligible hits #1, #2, #4, #5, #6 get SoDP=1 (SC hit #3 does not consume a charge);
        // 6th eligible hit (#7) inside the 0.1s Buff_Remover delay gets SoDP=0!
        expect(condVal(imported.items[1], 'Qiqi', 'artifacts', 36, 'YaeMiko')).toBe(1);
        expect(condVal(imported.items[2], 'Qiqi', 'artifacts', 36, 'YaeMiko')).toBe(1);
        expect(condVal(imported.items[4], 'Qiqi', 'artifacts', 36, 'YaeMiko')).toBe(1);
        expect(condVal(imported.items[5], 'Qiqi', 'artifacts', 36, 'YaeMiko')).toBe(1);
        expect(condVal(imported.items[6], 'Qiqi', 'artifacts', 36, 'YaeMiko')).toBe(1);
        expect(condVal(imported.items[7], 'Qiqi', 'artifacts', 36, 'YaeMiko')).toBe(0);
    });

    test('Anastasya C2/C6 adapter distinguishes C6 Doom 3 & Triumph hits, tracks C2 DescenderHandler (#0) not StarReactionDamageUp (#3), and preserves Virtual Sealed', () => {
        const anastasya = makeMember('Anastasya', {constellation: 6, weaponType: 'bow', weaponKey: 'Silverdawn', setKey: 'EpochalAdvent'});
        const odette = makeMember('Odette', {constellation: 0, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather'});
        const team = makeTeam([anastasya, odette]);

        const ANA_ENT = 0x08000149;
        const ODE_ENT = 0x08000150;

        const anaP1 = abilityHash('Avatar_Anastasya_PermanentSkill_1');
        const anaC2 = abilityHash('Avatar_Anastasya_Constellation_2');
        const anaC6 = abilityHash('Avatar_Anastasya_Constellation_6');
        const anaBreakDesc = abilityHash('Avatar_Anastasya_Breaking_Descender');
        const anaBreakMercy = abilityHash('Avatar_Anastasya_Breaking_Mercy');
        const anaDesc = abilityHash('Avatar_Anastasya_ElementalBurst_Descender');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: ANA_ENT, skills: [11492], abilities: [anaP1, anaC2, anaC6, anaBreakDesc, anaBreakMercy, anaDesc]},
                {entity: ODE_ENT, skills: [11502], abilities: []},
            ],
            initial: {active: ANA_ENT, mods: [], gfvs: []},
            events: [
                // Polestar Field + passive C2 StarReactionDamageUp#3 (must NOT enable anastasya_c2!)
                {type: 'mod', t: 0.1, act: 'add', target: ANA_ENT, ability: fieldChk, mod: 0},
                {type: 'mod', t: 0.1, act: 'add', target: ANA_ENT, ability: anaC2, mod: 3},
                {type: 'mod', t: 0.2, act: 'add', target: ANA_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 0.2, act: 'add', target: ODE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 0.3, act: 'add', target: ANA_ENT, ability: anaDesc, mod: 30}, // Honor
                // Hit #0: Normal Doom 3 SC (mod #18 = local 98451) WITHOUT C2 Honor (c2_honor must be 0!)
                {type: 'hit', t: 0.5, attacker: ANA_ENT, damage: 100000, crit: true, element: 'Cryo', ability: anaBreakDesc, local: 98451},
                // Enable C2 Honor via DescenderHandler#0 + C6 Honor Elevation (#11) + Virtual Sealed (#7 removes #1 from self!)
                {type: 'mod', t: 0.8, act: 'add', target: ANA_ENT, ability: anaC2, mod: 0},
                {type: 'mod', t: 0.8, act: 'add', target: ANA_ENT, ability: anaC6, mod: 11},
                {type: 'mod', t: 0.9, act: 'del', target: ANA_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 0.9, act: 'add', target: ANA_ENT, ability: anaC6, mod: 7}, // VirtualSealed_Bonus
                // Hit #1: C6 Doom 3 SC (mod #15 = local 98427) during Virtual Sealed -> c6_doom_3 + others_sealed!
                {type: 'hit', t: 1.0, attacker: ANA_ENT, damage: 350000, crit: true, element: 'Cryo', ability: anaBreakDesc, local: 98427},
                // Virtual Sealed ends, Anastasya regains normal Accolades (#1) -> Normal Doom 3 SC with same C2/C6 Honor buffs
                {type: 'mod', t: 1.1, act: 'del', target: ANA_ENT, ability: anaC6, mod: 7},
                {type: 'mod', t: 1.1, act: 'add', target: ANA_ENT, ability: anaP1, mod: 1},
                // Seal teammate genuinely so Hit #2 has the exact same others_sealed + C2 Honor + C6 Honor as Hit #1
                {type: 'mod', t: 1.1, act: 'del', target: ODE_ENT, ability: anaP1, mod: 1},
                // Hit #2: Normal Doom 3 SC (mod #18 = local 98451) with identical buffs -> Hit #1 / Hit #2 === 2.5!
                {type: 'hit', t: 1.2, attacker: ANA_ENT, damage: 140000, crit: true, element: 'Cryo', ability: anaBreakDesc, local: 98451},
                // Switch to Love C2 (#1/#2) + C6 Love (#14/#13)
                {type: 'mod', t: 1.5, act: 'del', target: ANA_ENT, ability: anaC2, mod: 0},
                {type: 'mod', t: 1.5, act: 'del', target: ANA_ENT, ability: anaC6, mod: 11},
                {type: 'mod', t: 1.5, act: 'add', target: ODE_ENT, ability: anaP1, mod: 1},
                {type: 'mod', t: 1.6, act: 'add', target: ANA_ENT, ability: anaC2, mod: 1},
                {type: 'mod', t: 1.6, act: 'add', target: ODE_ENT, ability: anaC2, mod: 2},
                {type: 'mod', t: 1.6, act: 'add', target: ANA_ENT, ability: anaC6, mod: 14},
                {type: 'mod', t: 1.6, act: 'add', target: ODE_ENT, ability: anaC6, mod: 13},
                // Hit #3: Normal Triumph SC (Breaking_Mercy local 98339)
                {type: 'hit', t: 1.8, attacker: ANA_ENT, damage: 90000, crit: true, element: 'Cryo', ability: anaBreakMercy, local: 98339},
                // Hit #4: C6 Love Triumph SC (Constellation_6 local 100867, talents: ['c6.p3']) -> 2.0x Hit #3!
                {type: 'hit', t: 2.0, attacker: ANA_ENT, damage: 180000, crit: true, element: 'Cryo', ability: anaC6, local: 100867},
                // Leave Polestar Field -> Hit #5: C6 Love Triumph SS (Constellation_6 local 68099, tag: StarSwirlIceDamage)
                {type: 'mod', t: 2.1, act: 'del', target: ANA_ENT, ability: fieldChk, mod: 0},
                {type: 'hit', t: 2.2, attacker: ANA_ENT, damage: 180000, crit: true, element: 'Cryo', ability: anaC6, local: 68099},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 6, imported: 6, noMember: 0, unmatched: 0});
        expect(imported.items.map((i) => i.feature)).toEqual([
            'burst.anastasya_doom_3_stellarconduct',
            'burst.anastasya_c6_doom_3_stellarconduct',
            'burst.anastasya_doom_3_stellarconduct',
            'burst.anastasya_triumph_stellarconduct',
            'burst.anastasya_c6_triumph_stellarconduct',
            'burst.anastasya_c6_triumph_stellarswirl',
        ]);

        const anaId = charId('Anastasya');
        const condVal = (item, cid) => (item.overrides || []).find(
            (s) => s.type === 'condition' && s.charId === anaId && s.object === 'char' && s.conditionId === cid,
        )?.value;

        // Hit #0: StarReactionDamageUp#3 must NOT set anastasya_c2 (cid 6)
        expect(condVal(imported.items[0], 6)).toBe(0);
        // Hit #1: C2 (cid 6 = 1), C6 (cid 7 = 1), Accolades (cid 4 = 1), Virtual Sealed -> others_sealed (cid 5 = 2)
        expect(condVal(imported.items[1], 6)).toBe(1);
        expect(condVal(imported.items[1], 7)).toBe(1);
        expect(condVal(imported.items[1], 4)).toBe(1);
        expect(condVal(imported.items[1], 5)).toBe(2);
        // Hit #4: Love (cid 2 = 1), C2 (cid 6 = 1), C6 (cid 7 = 1)
        expect(condVal(imported.items[4], 2)).toBe(1);
        expect(condVal(imported.items[4], 6)).toBe(1);
        expect(condVal(imported.items[4], 7)).toBe(1);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(anastasya, compiled)[0].getResultForEditor();
        // C6 Honor Doom 3 (#1) === 2.5x Normal Doom 3 (#2) with identical buffs
        expect(results[1].result.crit / results[2].result.crit).toBeCloseTo(2.5, 4);
        // C6 Love Triumph SC (#4) === 2.0x Normal Triumph SC (#3) with identical buffs
        expect(results[4].result.crit / results[3].result.crit).toBeCloseTo(2.0, 4);
        expect(results[5].result.crit).toBeGreaterThan(0);
    });

    test('Danica C2/C6 adapter separates pre-form Storm Anchor, snapshots Burst on Guard_State (#21) once, and enforces per-receiver C2 Chorus quotas', () => {
        const danica = makeMember('Danica', {constellation: 6, weaponType: 'claymore', weaponKey: 'TorrentsOfSpring'});
        const sandrone = makeMember('Sandrone', {constellation: 0, weaponType: 'claymore', weaponKey: 'ATeaspoonOfTranscendence'});
        const team = makeTeam([danica, sandrone]);

        const DAN_ENT = 0x08000147;
        const SAN_ENT = 0x08000133;

        const danCombat = abilityHash('Avatar_Danica_ElementalArt_CombatMaid');
        const danE2 = abilityHash('Avatar_Danica_ElementalArt_E2');
        const danQ = abilityHash('Avatar_Danica_ElementalBurst');
        const danC2 = abilityHash('Avatar_Danica_Constellation_2');
        const torWep = abilityHash('Weapon_Claymore_Anchor');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');

        const events = [
            // Polestar Field + Storm Anchor active (NO Attendant Form yet -> 'storm_anchor', NOT 'royal_guard')
            {type: 'mod', t: 0.1, act: 'add', target: DAN_ENT, ability: fieldChk, mod: 0},
            {type: 'mod', t: 0.2, act: 'add', target: DAN_ENT, ability: danCombat, mod: 23},
            // Hit #0: Danica Burst Hit 1 SC in pre-form Storm Anchor (no Royal Guard C6 +40% SC DMG%!)
            {type: 'hit', t: 0.3, attacker: DAN_ENT, damage: 25000, crit: true, element: 'Electro', ability: danQ, local: 32779},
            // Enter Royal Guard + FormalDress + Guard_State#21 (snapshots ATK BEFORE TorrentsOfSpring ATK buff arrives!)
            {type: 'mod', t: 0.5, act: 'add', target: DAN_ENT, ability: danE2, mod: 31},
            {type: 'mod', t: 0.5, act: 'add', target: DAN_ENT, ability: danQ, mod: 24},
            {type: 'mod', t: 0.5, act: 'add', target: DAN_ENT, ability: danQ, mod: 21}, // Guard_State -> snapshot ONCE
            {type: 'mod', t: 0.5, act: 'add', target: DAN_ENT, ability: danQ, mod: 22}, // Guard_TeamBuff
            // TorrentsOfSpring ATK buff arrives later, followed by periodic 1s Guard_TeamBuff#22 refresh (must NOT re-snapshot!)
            {type: 'mod', t: 1.0, act: 'add', target: DAN_ENT, ability: torWep, mod: 1},
            {type: 'mod', t: 1.5, act: 'add', target: DAN_ENT, ability: danQ, mod: 22},
            // Hit #1: Danica Burst Hit 1 SC in Royal Guard (now gets C6 Royal Guard SC DMG% + snapshotted Burst ATK)
            {type: 'hit', t: 1.6, attacker: DAN_ENT, damage: 32000, crit: true, element: 'Electro', ability: danQ, local: 32779},
            // Exit Royal Guard -> Enter Cleaner + C2 Raise a Chorus (#8 self, #9 teammate + self ignored)
            {type: 'mod', t: 2.0, act: 'del', target: DAN_ENT, ability: danQ, mod: 21},
            {type: 'mod', t: 2.0, act: 'del', target: DAN_ENT, ability: danQ, mod: 22},
            {type: 'mod', t: 2.0, act: 'del', target: DAN_ENT, ability: danQ, mod: 24},
            {type: 'mod', t: 2.0, act: 'del', target: DAN_ENT, ability: danE2, mod: 31},
            {type: 'mod', t: 2.0, act: 'add', target: DAN_ENT, ability: danE2, mod: 28}, // Cleaner
            {type: 'mod', t: 2.1, act: 'add', target: DAN_ENT, ability: danC2, mod: 8},  // SelfDamageExtra (10 stacks)
            {type: 'mod', t: 2.1, act: 'add', target: DAN_ENT, ability: danC2, mod: 9},  // TeamDamageExtra on caster (must ignore!)
            {type: 'mod', t: 2.1, act: 'add', target: SAN_ENT, ability: danC2, mod: 9},  // TeamDamageExtra on Sandrone (10 stacks)
        ];

        // Hits #2..#6: 5 Cleaner Will to Purge SC hits (consume 2 stacks each -> exhaust Danica's 10 stacks!)
        for (let i = 0; i < 5; ++i) {
            events.push({type: 'hit', t: 2.2 + i * 0.2, attacker: DAN_ENT, damage: 50000, crit: true, element: 'Electro', ability: danE2, local: 131163});
        }
        // Hit #7: 6th Cleaner Will to Purge SC hit (Danica exhausted -> chorus=0; Sandrone still has 10 stacks -> chorus=1!)
        events.push({type: 'hit', t: 3.4, attacker: DAN_ENT, damage: 30000, crit: true, element: 'Electro', ability: danE2, local: 131163});
        // Hit #8: Sandrone Prism Shot SC hit (still gets Chorus=1 despite Danica being exhausted!)
        events.push({type: 'hit', t: 3.6, attacker: SAN_ENT, damage: 40000, crit: true, element: 'Cryo', gadget: 41133007, instance: 1, local: 1041});
        // DamageExtraReset#4 refreshes quotas -> Hit #9 gets Chorus=1 again!
        events.push({type: 'mod', t: 4.0, act: 'add', target: DAN_ENT, ability: danC2, mod: 4});
        events.push({type: 'hit', t: 4.2, attacker: DAN_ENT, damage: 50000, crit: true, element: 'Electro', ability: danE2, local: 131163});

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: DAN_ENT, skills: [11472], abilities: [danCombat, danE2, danQ, danC2]},
                {entity: SAN_ENT, skills: [11332], abilities: []},
            ],
            initial: {active: DAN_ENT, mods: [], gfvs: []},
            events,
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 10, imported: 10, noMember: 0, unmatched: 0});

        const danId = charId('Danica');
        const condVal = (item, cid, receiverKey = null) => {
            const wantRec = receiverKey ? charId(receiverKey) : 0;
            const matches = (item.overrides || []).filter(
                (s) => s.type === 'condition'
                    && s.charId === danId
                    && s.object === 'char'
                    && s.conditionId === cid
                    && (s.receiverId || 0) === wantRec,
            );
            return matches.length ? matches[matches.length - 1].value : undefined;
        };

        // Hit #0: pre-form storm_anchor (3); Hit #1: royal_guard (1) with Guard_State snapshot that did NOT capture later TorrentsOfSpring ATK buff (weapon cid 1)
        expect(condVal(imported.items[0], 1)).toBe(3);
        expect(condVal(imported.items[1], 1)).toBe(1);
        const snapRef = (imported.items[1].effectSnapshots || []).find((r) => r.effectKey === 'royal_guard_atk');
        expect(snapRef).toBeTruthy();
        const snap = imported.snapshots.find((s) => s.id === snapRef.snapshotId);
        expect((snap.overrides || []).some((o) => o.charId === danId && o.object === 'weapon' && o.conditionId === 1 && o.value === 1)).toBe(false);

        // Hits #2..#6: Danica C2 Chorus (cid 5) = 1; Hit #7 (6th Cleaner hit): Danica = 0 while Sandrone = 1!
        for (let i = 2; i <= 6; ++i) {
            expect(condVal(imported.items[i], 5, 'Danica')).toBe(1);
        }
        expect(condVal(imported.items[7], 5, 'Danica')).toBe(0);
        expect(condVal(imported.items[7], 5, 'Sandrone')).toBe(1);
        expect(condVal(imported.items[8], 5, 'Sandrone')).toBe(1);
        // Hit #9: reset via DamageExtraReset#4 -> Danica Chorus = 1 again!
        expect(condVal(imported.items[9], 5, 'Danica')).toBe(1);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(danica, compiled)[0].getResultForEditor();
        // Royal Guard C6 (#1) > Pre-form Storm Anchor C6 (#0)
        expect(results[1].result.crit).toBeGreaterThan(results[0].result.crit);
        // 5th Cleaner Will to Purge with Chorus (#6) > 6th without Chorus (#7), and Reset (#9) === #6!
        expect(results[6].result.crit).toBeGreaterThan(results[7].result.crit);
        expect(results[9].result.crit).toBeCloseTo(results[6].result.crit, 4);
    });

    test('Polestar Field adapter reconstructs polestar_included_hits from Cryo/Electro ICD applications and Anastasya A4', () => {
        const mitya = makeMember('Mitya', {constellation: 0, weaponType: 'catalyst', weaponKey: 'StarsealedEdict'});
        const odette = makeMember('Odette', {constellation: 0, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather'});
        const anastasya = makeMember('Anastasya', {constellation: 0, weaponType: 'bow', weaponKey: 'Silverdawn'});
        const team = makeTeam([mitya, odette, anastasya]);

        const MIT_ENT = 0x08000136;
        const ODE_ENT = 0x08000150;
        const ANA_ENT = 0x08000149;

        const starSc = abilityHash('TeamAbility_StarSuperconductor');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');
        const anaP2 = abilityHash('Avatar_Anastasya_PermanentSkill_2');
        const mitE = abilityHash('Avatar_Mitya_ElementalArt');
        const odeE = abilityHash('Avatar_Odette_ElementalArt');
        const odeP1 = abilityHash('Avatar_Odette_PermanentSkill_1');
        const odeQ = abilityHash('Avatar_Odette_ElementalBurst');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: MIT_ENT, skills: [11362], abilities: [mitE]},
                {entity: ODE_ENT, skills: [11502], abilities: [odeE, odeP1, odeQ]},
                {entity: ANA_ENT, skills: [11492], abilities: [anaP2]},
            ],
            initial: {
                active: ODE_ENT,
                mods: [
                    {target: 'team', ability: anaP2, mod: 1}, // Anastasya A4 TeamMark
                ],
                gfvs: [],
            },
            events: [
                // Polestar Field starts: Listen#9 + Buff#3 on all 3 avatars (same tick -> deduplicated) + Debuff#1 on monster
                {type: 'mod', t: 0.6, act: 'add', target: ODE_ENT, ability: fieldChk, mod: 0},
                {type: 'mod', t: 0.6, act: 'add', target: ODE_ENT, ability: odeP1, mod: 9},
                {type: 'mod', t: 0.6, act: 'add', target: ODE_ENT, ability: odeE, mod: 15},
                {type: 'mod', t: 0.6, act: 'add', target: 'team', ability: starSc, mod: 9},
                {type: 'mod', t: 0.601, act: 'add', target: MIT_ENT, ability: starSc, mod: 3},
                {type: 'mod', t: 0.601, act: 'add', target: ODE_ENT, ability: starSc, mod: 3},
                {type: 'mod', t: 0.602, act: 'add', target: ANA_ENT, ability: starSc, mod: 3},
                {type: 'mod', t: 0.602, act: 'add', target: 'monster', ability: starSc, mod: 1},
                // Window 0 (InitStack = 1 from Anastasya A4):
                // Hit #0: Odette Skill DMG (Cryo, app=1 -> +1 app; windowApps=1)
                {type: 'hit', t: 1.0, attacker: ODE_ENT, damage: 10000, crit: true, element: 'Cryo', ability: odeE, local: 65739},
                // Hit #1: Odette Coda DoT (Cryo, DuoDance 3s '1000' -> 1st hit +1 app; windowApps=2)
                {type: 'hit', t: 1.5, attacker: ODE_ENT, damage: 12000, crit: true, element: 'Cryo', ability: odeE, local: 68259},
                // Hit #2: Odette Coda DoT 0.12s later (within 3s DuoDance ICD -> seq[1]='0', NO app!)
                {type: 'hit', t: 1.62, attacker: ODE_ENT, damage: 12000, crit: true, element: 'Cryo', ability: odeE, local: 68259},
                // Hit #3: Odette Coda SC (direct Stellar-Conduct, no elementDurability -> NO app!)
                {type: 'hit', t: 1.8, attacker: ODE_ENT, damage: 50000, crit: true, element: 'Cryo', ability: odeE, local: 229515},
                // Hit #4: Mitya Tap Skill (Electro, app=1 -> +1 app; windowApps=3)
                {type: 'hit', t: 2.0, attacker: MIT_ENT, damage: 5000, crit: true, element: 'Electro', ability: mitE, local: 229427},
                // Hit #5: Mitya Core DMG 0.05s after Tap Skill (within 0.1s per-attacker gate -> NO app!)
                {type: 'hit', t: 2.05, attacker: MIT_ENT, damage: 8000, crit: true, element: 'Electro', gadget: 41136001, instance: 2, local: 363043},
                // Window 1 refresh (t=4.05): 3 apps + 1 Anastasya A4 ExtraStack = 4!
                {type: 'mod', t: 4.05, act: 'del', target: MIT_ENT, ability: starSc, mod: 3},
                {type: 'mod', t: 4.05, act: 'add', target: MIT_ENT, ability: starSc, mod: 3},
                {type: 'mod', t: 4.051, act: 'del', target: ODE_ENT, ability: starSc, mod: 3},
                {type: 'mod', t: 4.051, act: 'add', target: ODE_ENT, ability: starSc, mod: 3},
                // Hit #6: Odette Coda SC inside Window 1 -> gets polestar_included_hits = 4!
                {type: 'hit', t: 4.5, attacker: ODE_ENT, damage: 55000, crit: true, element: 'Cryo', ability: odeE, local: 229515},
                // Polestar Debuff ends on monster -> resets polestar_included_hits to 0!
                {type: 'mod', t: 5.0, act: 'del', target: 'monster', ability: starSc, mod: 1},
                {type: 'hit', t: 5.2, attacker: ODE_ENT, damage: 45000, crit: true, element: 'Cryo', ability: odeE, local: 229515},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 8, imported: 8, noMember: 0, unmatched: 0});

        const hitsCondId = DB.Buffs.getList()
            .flatMap((b) => b.getConditions())
            .find((c) => c.getName && c.getName() === 'polestar_included_hits')
            .getId();
        const includedHits = (item) => (item.overrides || []).find(
            (s) => s.type === 'condition' && s.subtype === 'buffs' && s.conditionId === hitsCondId,
        )?.value;

        // Window 0 (Hits #0..#5): InitStack = 1
        expect(includedHits(imported.items[0])).toBe(1);
        expect(includedHits(imported.items[3])).toBe(1);
        // Window 1 (Hit #6): 3 counted apps + 1 Anastasya A4 = 4
        expect(includedHits(imported.items[6])).toBe(4);
        // After StarSuperconductor_Debuff del (Hit #7): reset to 0
        expect(includedHits(imported.items[7])).toBe(0);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(odette, compiled)[0].getResultForEditor();
        // Window 1 SC (#6, 4 included hits) > Window 0 SC (#3, 1 included hit) > Post-debuff SC (#7, 0 hits)
        expect(results[6].result.crit).toBeGreaterThan(results[3].result.crit);
        expect(results[3].result.crit).toBeGreaterThan(results[7].result.crit);
    });

    test('Mitya and Starsealed Edict adapters track core modes, detonation beacon handoff across recast, A4/C1/C2, and weapon stacks', () => {
        const mitya = makeMember('Mitya', {constellation: 6, weaponType: 'catalyst', weaponKey: 'StarsealedEdict'});
        const odette = makeMember('Odette', {constellation: 0, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather'});
        const team = makeTeam([mitya, odette]);

        const MIT_ENT = 0x08000136;
        const ODE_ENT = 0x08000150;

        const mitE = abilityHash('Avatar_Mitya_ElementalArt');
        const mitShard = abilityHash('Avatar_Mitya_Shard_CreateShard');
        const mitP1 = abilityHash('Avatar_Mitya_PermanentSkill_1');
        const mitP2 = abilityHash('Avatar_Mitya_PermanentSkill_2');
        const mitC1 = abilityHash('Avatar_Mitya_Constellation_1');
        const mitC2 = abilityHash('Avatar_Mitya_Constellation_2');
        const edict = abilityHash('Weapon_Catalyst_Chernaya');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');
        const ps1Key = abilityHash('PS1_MasteryValue');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: MIT_ENT, skills: [11362], abilities: [mitE, mitShard, mitP1, mitP2, mitC1, mitC2, edict]},
                {entity: ODE_ENT, skills: [11502], abilities: []},
            ],
            initial: {active: MIT_ENT, mods: [], gfvs: []},
            events: [
                // Polestar Field + Starsealed Edict Harmony + 3 stacks + Mitya Tap E (Steady) + 5 beacons + 3x A4 + C1
                {type: 'mod', t: 0.1, act: 'add', target: MIT_ENT, ability: fieldChk, mod: 0},
                {type: 'mod', t: 0.1, act: 'add', target: MIT_ENT, ability: edict, mod: 2},
                {type: 'mod', t: 0.2, act: 'add', target: MIT_ENT, ability: edict, mod: 4},
                {type: 'mod', t: 0.3, act: 'del', target: MIT_ENT, ability: edict, mod: 4},
                {type: 'mod', t: 0.3, act: 'add', target: MIT_ENT, ability: edict, mod: 6},
                {type: 'mod', t: 0.4, act: 'add', target: MIT_ENT, ability: mitE, mod: 6}, // Trigger -> steady
                {type: 'gfv', t: 0.5, act: 'set', target: MIT_ENT, ability: mitP1, key: ps1Key, val: 150}, // 5 beacons
                {type: 'mod', t: 0.5, act: 'add', target: MIT_ENT, ability: mitP2, mod: 0},
                {type: 'mod', t: 0.5, act: 'add', target: MIT_ENT, ability: mitP2, mod: 0},
                {type: 'mod', t: 0.5, act: 'add', target: MIT_ENT, ability: mitP2, mod: 0},
                {type: 'mod', t: 0.5, act: 'add', target: MIT_ENT, ability: mitC1, mod: 3},
                // Hit #0: Steady State Core DMG with 5 beacons, 3 A4 stacks, C1, Starsealed Edict 3 stacks + Radiance
                {type: 'hit', t: 1.0, attacker: MIT_ENT, damage: 15000, crit: true, element: 'Electro', gadget: 41136001, instance: 2, local: 363043},
                // Recast E: old core resets PS1_MasteryValue -> 0 (saving 5 detonationBeacons), then new E immediately sets 30 (1 beacon)
                {type: 'gfv', t: 2.0, act: 'set', target: MIT_ENT, ability: mitP1, key: ps1Key, val: 0},
                {type: 'gfv', t: 2.001, act: 'set', target: MIT_ENT, ability: mitP1, key: ps1Key, val: 30},
                // Hit #1: Old core's Steady State Core Detonation SC lands 200ms later -> MUST scale on 5 beacons (not 1)!
                {type: 'hit', t: 2.2, attacker: MIT_ENT, damage: 2000000, crit: true, element: 'Electro', gadget: 41136004, instance: 1, local: 66059},
                // Hit #2: Subsequent Steady State Core DMG -> restored to 1 beacon!
                {type: 'hit', t: 2.5, attacker: MIT_ENT, damage: 12000, crit: true, element: 'Electro', gadget: 41136001, instance: 2, local: 363043},
                // Switch to Overloaded + C2 Overloaded EM + Harmony expires (clears Lice stacks)
                {type: 'mod', t: 3.0, act: 'add', target: MIT_ENT, ability: mitE, mod: 4}, // Hold -> overloaded
                {type: 'mod', t: 3.0, act: 'add', target: MIT_ENT, ability: mitC2, mod: 1}, // C2 FrontMastery
                {type: 'mod', t: 3.0, act: 'del', target: MIT_ENT, ability: edict, mod: 2}, // Harmony off
                {type: 'hit', t: 3.2, attacker: MIT_ENT, damage: 5000, crit: true, element: 'Electro', ability: mitE, local: 229427},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 4, imported: 4, noMember: 0, unmatched: 0});

        const mitId = charId('Mitya');
        const condVal = (item, obj, cid) => (item.overrides || []).find(
            (s) => s.type === 'condition' && s.charId === mitId && s.object === obj && s.conditionId === cid,
        )?.value;

        // Hit #0: steady (1), 5 beacons, 3 A4 stacks, C1 (1), Starsealed Edict Harmony (1), 3 Lice stacks, Radiance (1)
        expect(condVal(imported.items[0], 'char', 1)).toBe(1);
        expect(condVal(imported.items[0], 'char', 2)).toBe(5);
        expect(condVal(imported.items[0], 'char', 3)).toBe(3);
        expect(condVal(imported.items[0], 'char', 4)).toBe(1);
        expect(condVal(imported.items[0], 'weapon', 1)).toBe(1);
        expect(condVal(imported.items[0], 'weapon', 2)).toBe(3);
        expect(condVal(imported.items[0], 'weapon', 3)).toBe(1);

        // Hit #1: Detonation handoff used all 5 consumed beacons despite recast setting beacons=1!
        expect(imported.items[1].feature).toBe('skill.mitya_steady_state_core_detonation_stellarconduct');
        expect(condVal(imported.items[1], 'char', 2)).toBe(5);
        // Hit #2: Restored back to 1 beacon after Detonation
        expect(condVal(imported.items[2], 'char', 2)).toBe(1);
        // Hit #3: Overloaded (2), C2 FrontMastery (1), Harmony (0), Lice cleared (0)
        expect(condVal(imported.items[3], 'char', 1)).toBe(2);
        expect(condVal(imported.items[3], 'char', 5)).toBe(1);
        expect(condVal(imported.items[3], 'weapon', 1)).toBe(0);
        expect(condVal(imported.items[3], 'weapon', 2)).toBe(0);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(mitya, compiled)[0].getResultForEditor();
        expect(results[1].result.crit).toBeGreaterThan(0);
    });

    test('Noblesse Oblige tracks per-receiver staggered expiry and Odette activates solo_dance_double on Talent1_PartnerActive (#9)', () => {
        const odette = makeMember('Odette', {constellation: 2, weaponType: 'sword', weaponKey: 'WhitelakeFrostfeather', setKey: 'NoblesseOblige'});
        const anastasya = makeMember('Anastasya', {constellation: 0, weaponType: 'bow', weaponKey: 'Silverdawn'});
        const team = makeTeam([odette, anastasya]);

        const ODE_ENT = 0x08000150;
        const ANA_ENT = 0x08000149;

        const odeE = abilityHash('Avatar_Odette_ElementalArt');
        const odeP1 = abilityHash('Avatar_Odette_PermanentSkill_1');
        const odeC2 = abilityHash('Avatar_Odette_Constellation_2');
        const anaClick = abilityHash('Avatar_Anastasya_ElementalArt_Click');
        const noblesse = abilityHash('Relic_TeamAtkupAfterElementalBurst');
        const fieldChk = abilityHash('Avatar_StarSuperconductor_Field_Checker');

        const rec = {
            format: 'gi-rotation',
            version: 3,
            game: '7.3',
            avatars: [
                {entity: ODE_ENT, skills: [11502], abilities: [odeE, odeP1, odeC2, noblesse]},
                {entity: ANA_ENT, skills: [11492], abilities: [anaClick]},
            ],
            initial: {active: ODE_ENT, mods: [], gfvs: []},
            events: [
                {type: 'mod', t: 0.1, act: 'add', target: ODE_ENT, ability: fieldChk, mod: 0},
                // E1_SelectTarget#21 fires before Skill DMG — must NOT activate odette_solo_dance_double yet!
                {type: 'mod', t: 0.2, act: 'add', target: ODE_ENT, ability: odeE, mod: 21},
                // Hit #0: Odette E1 Skill DMG BEFORE Talent1_PartnerActive#9 -> solo_dance_double = 0
                {type: 'hit', t: 0.3, attacker: ODE_ENT, damage: 14000, crit: true, element: 'Cryo', ability: odeE, local: 65739},
                // Talent1_PartnerActive#9 activates -> solo_dance_double = 1; Noblesse applied to both members
                {type: 'mod', t: 0.4, act: 'add', target: ODE_ENT, ability: odeP1, mod: 9},
                {type: 'mod', t: 0.5, act: 'add', target: ODE_ENT, ability: noblesse, mod: 0},
                {type: 'mod', t: 0.5, act: 'add', target: ANA_ENT, ability: noblesse, mod: 0},
                // Partner expires (Talent1_PartnerActive#9 del) while C2 debuff persists — solo_dance_double stays 1!
                {type: 'mod', t: 1.0, act: 'del', target: ODE_ENT, ability: odeP1, mod: 9},
                // Noblesse expires on Odette first while still active on Anastasya!
                {type: 'mod', t: 1.1, act: 'del', target: ODE_ENT, ability: noblesse, mod: 0},
                // Hit #1: Anastasya Tap Skill while Noblesse is OFF on Odette, STILL ON for Anastasya!
                {type: 'hit', t: 1.2, attacker: ANA_ENT, damage: 20000, crit: true, element: 'Cryo', ability: anaClick, local: 133643},
                // Noblesse expires on Anastasya -> Hit #2 loses Noblesse +20% ATK
                {type: 'mod', t: 1.5, act: 'del', target: ANA_ENT, ability: noblesse, mod: 0},
                {type: 'hit', t: 1.6, attacker: ANA_ENT, damage: 18000, crit: true, element: 'Cryo', ability: anaClick, local: 133643},
            ],
        };

        const imported = new ImporterCapture().process(JSON.stringify(rec), team, {
            table,
            adapters: CAPTURE_ADAPTERS,
        });
        expect(imported.code).toBe(CODES.OK);
        expect(imported.counts).toEqual({hits: 3, imported: 3, noMember: 0, unmatched: 0});

        const condVal = (item, charKey, obj, cid, receiverKey = null) => {
            const wantRec = receiverKey ? charId(receiverKey) : 0;
            const matches = (item.overrides || []).filter(
                (s) => s.type === 'condition'
                    && s.charId === charId(charKey)
                    && s.object === obj
                    && s.conditionId === cid
                    && (s.receiverId || 0) === wantRec,
            );
            return matches.length ? matches[matches.length - 1].value : undefined;
        };

        // Hit #0: Odette solo_dance_double (cid 1) === 0 before Talent1_PartnerActive#9
        expect(condVal(imported.items[0], 'Odette', 'char', 1)).toBe(0);
        // Hit #1: solo_dance_double === 1 (persists after Talent1_PartnerActive#9 del); Noblesse (cid 12) OFF on Odette, ON on Anastasya!
        expect(condVal(imported.items[1], 'Odette', 'char', 1)).toBe(1);
        expect(condVal(imported.items[1], 'Odette', 'artifacts', 12, 'Odette')).toBe(0);
        expect(condVal(imported.items[1], 'Odette', 'artifacts', 12, 'Anastasya')).toBe(1);
        // Hit #2: Noblesse OFF on Anastasya too
        expect(condVal(imported.items[2], 'Odette', 'artifacts', 12, 'Anastasya')).toBe(0);

        team.setRotation(new Rotation({items: imported.items, snapshots: imported.snapshots}));
        const compiled = new RotationCompiler(team).compile();
        const results = compileRotationFeatures(anastasya, compiled)[0].getResultForEditor();
        // Hit #1 (with Noblesse on Anastasya) > Hit #2 (without Noblesse)
        expect(results[1].result.crit).toBeGreaterThan(results[2].result.crit);
    });
});
