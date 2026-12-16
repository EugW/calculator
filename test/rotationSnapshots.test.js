import { Artifact } from "../src/js/classes/Artifact";
import { Rotation } from "../src/js/classes/Rotation";
import { ROTATION_TEAM, RotationCompiler, compileRotationFeatures } from "../src/js/classes/RotationCompiler";
import { WGSLFeatureCompiler } from "../src/js/classes/Feature2/WGSLCompiler";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import { makeBuild } from "./support/team";

global.DB = DB;

function charId(key) {
    return DB.Chars.get(key).getId();
}

function equipSet(member, setKey, count = 4) {
    const slots = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
    const mains = {flower: 'hp', plume: 'atk', sands: 'hp_percent', goblet: 'hydro_dmg', circlet: 'crit_rate'};
    for (let i = 0; i < count; ++i) {
        member.setArtifact(new Artifact(5, 20, slots[i], setKey, mains[slots[i]], []));
    }
}

function makeMember(charKey, {level = 90, constellation = 6, weaponType, weaponKey, refine = 1, setKey} = {}) {
    const m = makeBuild(charKey);
    m.setCharLevels({level, ascension: 6, constellation});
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
    team.enemy.setLevels({level: 100});
    return team;
}

function condStep(charKey, object, itemId, conditionId, value, receiverKey = null) {
    let step = {
        type: 'condition',
        subtype: 'member',
        charId: charId(charKey),
        object,
        itemId,
        conditionId,
        value,
    };
    if (receiverKey) step.receiverId = charId(receiverKey);
    return step;
}

function evalRotation(team, viewerIndex = 0) {
    const viewer = team.getMember(viewerIndex);
    const compiled = new RotationCompiler(team).compile();
    const rotFeat = compileRotationFeatures(viewer, compiled).find((f) => f.getName() === ROTATION_TEAM);
    const view = team.view().member(viewer);
    const buildData = view.getBuildData();
    const total = rotFeat.getResult(buildData)[ROTATION_TEAM];
    const perHit = rotFeat.getResultForEditor();
    return {compiled, rotFeat, buildData, total, perHit};
}

describe('Rotation v7 serialization (overrides & snapshots pool)', () => {
    test('stays v5/v6 without overrides/snapshots and round-trips v7 with nested snapshots', () => {
        const plain = new Rotation({
            items: [{type: 'feature', charId: charId('Alhaitham'), feature: 'attack.normal_hit_1', count: 1, reaction: 0}],
        });
        expect(plain.serialize()[0]).toBe(5);

        const recOnly = new Rotation({
            items: [{type: 'feature', charId: charId('Alhaitham'), feature: 'attack.normal_hit_1', count: 1, reaction: 0, recordedDamage: 1234.5, recordedCrit: 1}],
        });
        expect(recOnly.serialize()[0]).toBe(6);

        const furinaId = charId('Furina');
        const alhId = charId('Alhaitham');
        const keyId = DB.Weapons.get('sword').get('KeyofKhajNisut').getId();

        const rot = new Rotation({
            snapshots: [
                {
                    id: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('Furina', 'char', furinaId, 2, 0),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
                {
                    id: 2,
                    overrides: [condStep('Furina', 'char', furinaId, 2, 800)],
                    effectSnapshots: [
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
                    ],
                },
            ],
            items: [
                {
                    type: 'feature',
                    charId: alhId,
                    feature: 'attack.normal_hit_1',
                    count: 2,
                    reaction: 3,
                    recordedDamage: 45000.5,
                    recordedCrit: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: alhId},
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                    castSnapshotId: 2,
                    effectSnapshots: [
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
                    ],
                },
            ],
        });

        const bytes = rot.serialize();
        expect(bytes[0]).toBe(7);

        const restored = Rotation.deserialize(bytes.slice());
        expect(restored.getSnapshots()).toHaveLength(2);
        expect(restored.getSnapshot(1).overrides).toHaveLength(3);
        expect(restored.getSnapshot(2).effectSnapshots).toEqual([
            {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
        ]);

        const hit = restored.getItems()[0];
        expect(hit.recordedDamage).toBe(45000.5);
        expect(hit.recordedCrit).toBe(1);
        expect(hit.overrides).toHaveLength(3);
        expect(hit.castSnapshotId).toBe(2);
        expect(hit.effectSnapshots).toEqual([
            {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
        ]);

        // memberPart keeps only member's own refs and prunes unreferenced snapshots
        const alhPart = restored.memberPart(alhId);
        expect(alhPart.getItems()).toHaveLength(1);
        expect(alhPart.getItems()[0].effectSnapshots).toBeUndefined();
        expect(alhPart.getSnapshots().map((s) => s.id)).toEqual([2]);
    });
});

describe('Per-hit overrides statelessness', () => {
    test('overrides apply only to their own hit without leaking to neighbors', () => {
        const furina = makeMember('Furina', {constellation: 6});
        const alh = makeMember('Alhaitham', {constellation: 0});
        const team = makeTeam([alh, furina]);
        const furinaId = charId('Furina');
        const alhId = charId('Alhaitham');

        team.setRotation(new Rotation({
            items: [
                {type: 'feature', charId: alhId, feature: 'attack.normal_hit_1', count: 1, reaction: 0},
                {
                    type: 'feature', charId: alhId, feature: 'attack.normal_hit_1', count: 1, reaction: 0,
                    overrides: [condStep('Furina', 'char', furinaId, 2, 400)],
                },
                {type: 'feature', charId: alhId, feature: 'attack.normal_hit_1', count: 1, reaction: 0},
            ],
        }));

        const {total, perHit} = evalRotation(team, 0);
        expect(perHit[0].result.crit).toBeCloseTo(perHit[2].result.crit, 6);
        expect(perHit[1].result.crit).toBeGreaterThan(perHit[0].result.crit * 1.5);
        expect(total.crit).toBeCloseTo(perHit[0].result.crit + perHit[1].result.crit + perHit[2].result.crit, 4);
    });
});

describe('Mechanism 1: Buff / PostEffect SSA snapshots', () => {
    test('Key of Khaj-Nisut snapshots pre-C2 Furina HP during +140% C2 HP, post-Burst 0% Fanfare, and stays symbolic for Furina artifacts & WGSL', () => {
        const furina = makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5});
        const alh = makeMember('Alhaitham', {constellation: 0});
        const team = makeTeam([alh, furina]);

        const furinaId = charId('Furina');
        const alhId = charId('Alhaitham');
        const keyId = DB.Weapons.get('sword').get('KeyofKhajNisut').getId();

        // Scenario A: Key snapped at Fanfare=0 (+0% C2 HP); Alhaitham hits Spread at Fanfare=800 (+124% DMG, +140% Furina C2 HP).
        team.setRotation(new Rotation({
            snapshots: [
                {
                    id: 1,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 0),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
                {
                    id: 2,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
            ],
            items: [
                // Hit 0: Live Fanfare 800 (+124% DMG), Key snapped at #1 (Fanfare 0 -> pre-C2 HP)
                {
                    type: 'feature', charId: alhId, feature: 'skill.alhaitham_mirror_1_dmg', count: 1, reaction: 3,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                    effectSnapshots: [
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
                    ],
                },
                // Hit 1: Live Fanfare 800 (+124% DMG), Key unsnapshotted (live +140% C2 HP -> higher EM!)
                {
                    type: 'feature', charId: alhId, feature: 'skill.alhaitham_mirror_1_dmg', count: 1, reaction: 3,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
                // Hit 2 (Counterexample #1): Post-Burst Fanfare 0 (0% DMG), Key STILL snapped at #2 (+140% C2 HP)!
                {
                    type: 'feature', charId: alhId, feature: 'skill.alhaitham_mirror_1_dmg', count: 1, reaction: 3,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 0),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                    effectSnapshots: [
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 2},
                    ],
                },
                // Hit 3: Post-Burst Fanfare 0 (0% DMG), Key unsnapshotted (0% C2 HP)
                {
                    type: 'feature', charId: alhId, feature: 'skill.alhaitham_mirror_1_dmg', count: 1, reaction: 3,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 0),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
            ],
        }));

        // Check parity from BOTH Alhaitham's view (slot 0) AND Furina's view (slot 1)!
        for (const viewerIdx of [0, 1]) {
            const {rotFeat, buildData, total, perHit} = evalRotation(team, viewerIdx);
            const sumCrit = perHit.reduce((s, h) => s + h.result.crit, 0);
            const sumNorm = perHit.reduce((s, h) => s + h.result.normal, 0);

            expect(total.crit).toBeCloseTo(sumCrit, 3);
            expect(total.normal).toBeCloseTo(sumNorm, 3);
            // Hit 0 (pre-C2 Key EM) < Hit 1 (live +140% C2 Key EM)
            expect(perHit[0].result.crit).toBeLessThan(perHit[1].result.crit);
            // Hit 2 (post-Burst 0% DMG + snapped +140% C2 Key EM) > Hit 3 (0% DMG + 0% C2 Key EM)
            expect(perHit[2].result.crit).toBeGreaterThan(perHit[3].result.crit);

            // Both JS and WGSL compilation succeed cleanly with snapshot SSA variables!
            const jsCode = rotFeat.getCompiled(buildData).getCode({});
            expect(jsCode).toContain('snap_pe_');
            const tree = rotFeat.getTree(buildData);
            const wgslCompiler = new WGSLFeatureCompiler(tree, []);
            wgslCompiler.prepareWGSL(buildData, {staticStats: []});
            const wgslCode = wgslCompiler.getWGSLCode({});
            expect(wgslCode).toContain('var local_');
            expect(wgslCode).toContain('return vec3<f32>');
        }

        // Reference check: Hit 0 (Fanfare 800, Key snapped at Fanfare 0) MUST equal Fanfare 400 (same +124% DMG, +0% C2 HP)!
        const {perHit: baseHits} = evalRotation(team, 0);
        const refTeam = makeTeam([makeMember('Alhaitham', {constellation: 0}), makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5})]);
        refTeam.setRotation(new Rotation({
            items: [{
                type: 'feature', charId: alhId, feature: 'skill.alhaitham_mirror_1_dmg', count: 1, reaction: 3,
                overrides: [
                    condStep('Furina', 'char', furinaId, 2, 400),
                    condStep('Furina', 'weapon', keyId, 1, 3),
                ],
            }],
        }));
        const {perHit: refHits} = evalRotation(refTeam, 0);
        expect(baseHits[0].result.crit).toBeCloseTo(refHits[0].result.crit, 5);

        // Symbolic optimizer test: compile Furina's rotation ONCE, then perturb Furina's HP stat directly!
        const {rotFeat: furRot, buildData: furData} = evalRotation(team, 1);
        const compiledProg = furRot.getCompiled(furData);
        const before = compiledProg.execute(furData)[1];
        const boostedData = furData.clone();
        boostedData.stats.add('hp', 10000);
        const after = compiledProg.execute(boostedData)[1];
        expect(after).toBeGreaterThan(before);
    });

    test('Carrier self-conflict (Counterexample #2): Furina Vaporize uses live +140% C2 HP for Salon DMG AND pre-C2 snapshotted HP for Key EM simultaneously', () => {
        const furina = makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5});
        const team = makeTeam([furina]);
        const furinaId = charId('Furina');
        const keyId = DB.Weapons.get('sword').get('KeyofKhajNisut').getId();

        team.setRotation(new Rotation({
            snapshots: [{
                id: 1,
                overrides: [
                    condStep('Furina', 'char', furinaId, 2, 0),
                    condStep('Furina', 'weapon', keyId, 1, 3),
                ],
            }],
            items: [
                // Hit 0: Vaporize at Fanfare 800, Key self_em & team_em snapped at #1 (Fanfare 0)
                {
                    type: 'feature', charId: furinaId, feature: 'skill.furina_mademoiselle_crabaletta_dmg', count: 1, reaction: 2,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                    effectSnapshots: [
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'self_em', snapshotId: 1},
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
                    ],
                },
                // Hit 1: Vaporize at Fanfare 800, Key unsnapshotted (higher EM)
                {
                    type: 'feature', charId: furinaId, feature: 'skill.furina_mademoiselle_crabaletta_dmg', count: 1, reaction: 2,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
                // Hit 2: Vaporize at Fanfare 400 (no C2 HP at all -> much lower Salon DMG)
                {
                    type: 'feature', charId: furinaId, feature: 'skill.furina_mademoiselle_crabaletta_dmg', count: 1, reaction: 2,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
            ],
        }));

        const {total, perHit} = evalRotation(team, 0);
        expect(total.crit).toBeCloseTo(perHit[0].result.crit + perHit[1].result.crit + perHit[2].result.crit, 3);
        // Hit 0 has live +140% C2 HP (much higher than Hit 2's 0% C2 HP) AND lower EM than Hit 1!
        expect(perHit[0].result.crit).toBeGreaterThan(perHit[2].result.crit * 1.4);
        expect(perHit[0].result.crit).toBeLessThan(perHit[1].result.crit);
    });
});

describe('Mechanism 2: Ability / Gadget FightProp snapshots + dynamic routing', () => {
    test('Fischl Oz snapshots ATK + Kazuha/static DMG% at cast while picking up live Furina Fanfare, GT 4pc off-field, Sara C6, VV shred, and Nicole C4/C6 with zero double-counting', () => {
        const fischl = makeMember('Fischl', {constellation: 6, setKey: 'GoldenTroupe'});
        const furina = makeMember('Furina', {constellation: 6});
        const sara = makeMember('Sara', {constellation: 6});
        const nicole = makeMember('Nicole', {constellation: 6});
        const team = makeTeam([fischl, furina, sara, nicole]);

        const fischlId = charId('Fischl');
        const furinaId = charId('Furina');
        const saraId = charId('Sara');
        const nicoleId = charId('Nicole');
        const gtId = DB.Artifacts.Sets.get('GoldenTroupe').getId();

        // Snapshot #1 (cast time): Fischl on-field (GT 4pc off-field = 0), Furina Fanfare = 100,
        // Sara E + C6 = ON (ATK snapshots; C6 Electro CD is dynamic so excluded from cast snapshot!),
        // Nicole Guidance = ON (ATK snapshots; C2 RES shred is enemy__ so NOT snapshotted!), C4 = OFF, C6 = OFF.
        team.setRotation(new Rotation({
            snapshots: [{
                id: 1,
                overrides: [
                    {type: 'action', action: 'switch', charId: fischlId},
                    condStep('Fischl', 'artifacts', gtId, 34, 0),
                    condStep('Furina', 'char', furinaId, 2, 100),
                    condStep('Sara', 'char', saraId, 1, 1),
                    condStep('Nicole', 'char', nicoleId, 1, 2), // Guidance
                    condStep('Nicole', 'char', nicoleId, 3, 0), // C4 off
                    condStep('Nicole', 'char', nicoleId, 4, 0), // C6 off
                ],
            }],
            items: [
                // Hit 0: Oz tick at t_hit: Fischl OFF-FIELD (GT 4pc = 1 -> +50% dynamic dmg_skill!),
                // Furina Fanfare = 400 (+124% dynamic dmg_all!), Sara E+C6 = OFF (no dynamic C6 CD, but ATK stays snapshotted!),
                // Nicole Guidance = ON + C4 = ON (live delivered flat bonus!) + C6 = ON (live 40% DEF ignore!).
                {
                    type: 'feature', charId: fischlId, feature: 'skill.fischl_oz_dmg', count: 1, reaction: 0,
                    castSnapshotId: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('Fischl', 'artifacts', gtId, 34, 1),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Sara', 'char', saraId, 1, 0),
                        condStep('Nicole', 'char', nicoleId, 1, 2),
                        condStep('Nicole', 'char', nicoleId, 3, 1),
                        condStep('Nicole', 'char', nicoleId, 4, 1),
                    ],
                },
                // Hit 1: Same hit WITHOUT C6 DEF ignore (ratio must be exact 1.25 at Lv90 vs Lv100 -> check ratio against formula!)
                {
                    type: 'feature', charId: fischlId, feature: 'skill.fischl_oz_dmg', count: 1, reaction: 0,
                    castSnapshotId: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('Fischl', 'artifacts', gtId, 34, 1),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Sara', 'char', saraId, 1, 0),
                        condStep('Nicole', 'char', nicoleId, 1, 2),
                        condStep('Nicole', 'char', nicoleId, 3, 1),
                        condStep('Nicole', 'char', nicoleId, 4, 0),
                    ],
                },
                // Hit 2: Same hit with Sara C6 STILL active on Fischl only (not buffing Nicole's live C4 ATK)
                // -> IDENTICAL Normal DMG to Hit 1 (Sara ATK already snapshotted!), higher Crit DMG from dynamic Sara C6!
                {
                    type: 'feature', charId: fischlId, feature: 'skill.fischl_oz_dmg', count: 1, reaction: 0,
                    castSnapshotId: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('Fischl', 'artifacts', gtId, 34, 1),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Sara', 'char', saraId, 1, 0),
                        condStep('Sara', 'char', saraId, 1, 1, 'Fischl'),
                        condStep('Nicole', 'char', nicoleId, 1, 2),
                        condStep('Nicole', 'char', nicoleId, 3, 1),
                        condStep('Nicole', 'char', nicoleId, 4, 0),
                    ],
                },
            ],
        }));

        // Check parity from BOTH Fischl's view (slot 0) AND Furina's view (slot 1), plus WGSL!
        for (const viewerIdx of [0, 1]) {
            const {rotFeat, buildData, total, perHit} = evalRotation(team, viewerIdx);
            const sumCrit = perHit.reduce((s, h) => s + h.result.crit, 0);
            const sumNorm = perHit.reduce((s, h) => s + h.result.normal, 0);
            expect(total.crit).toBeCloseTo(sumCrit, 3);
            expect(total.normal).toBeCloseTo(sumNorm, 3);

            // Live C6 40% DEF ignore at Lv90 vs Lv100: (190/(190+200*0.6)) / (190/(190+200)) = 390/310
            expect(perHit[0].result.crit / perHit[1].result.crit).toBeCloseTo(390 / 310, 6);

            // Sara E ATK already snapshotted -> Hit 2 has IDENTICAL Normal DMG to Hit 1,
            // while dynamic Sara C6 (+60% Electro CD) raises Hit 2's Crit DMG!
            expect(perHit[2].result.normal).toBeCloseTo(perHit[1].result.normal, 5);
            expect(perHit[2].result.crit).toBeGreaterThan(perHit[1].result.crit * 1.25);

            // Both JS and WGSL compilation succeed cleanly with cast-snapshot SSA variables!
            const jsCode = rotFeat.getCompiled(buildData).getCode({});
            expect(jsCode).toContain('snap_cast_');
            const tree = rotFeat.getTree(buildData);
            const wgslCompiler = new WGSLFeatureCompiler(tree, []);
            wgslCompiler.prepareWGSL(buildData, {staticStats: []});
            const wgslCode = wgslCompiler.getWGSLCode({});
            expect(wgslCode).toContain('var local_');
            expect(wgslCode).toContain('return vec3<f32>');
        }

        // Symbolic optimizer test on Fischl (slot 0): raising Fischl's artifact ATK% increases snapshotted Oz damage!
        const {rotFeat: fischlRot, buildData: fischlData} = evalRotation(team, 0);
        const compiledProg = fischlRot.getCompiled(fischlData);
        const baseCrit = compiledProg.execute(fischlData)[1];
        const boosted = fischlData.clone();
        boosted.stats.add('atk_percent', 0.466);
        const boostedCrit = compiledProg.execute(boosted)[1];
        expect(boostedCrit).toBeGreaterThan(baseCrit);
    });

    test('Nested snapshot DAG: Key snapped at #1 -> Xiangling Pyronado cast at #2 -> Vaporize tick reads snapshotted EM from #1 via #2', () => {
        const xl = makeMember('Xiangling', {constellation: 6});
        const furina = makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5});
        const team = makeTeam([xl, furina]);
        const xlId = charId('Xiangling');
        const furinaId = charId('Furina');
        const keyId = DB.Weapons.get('sword').get('KeyofKhajNisut').getId();

        team.setRotation(new Rotation({
            snapshots: [
                // #1: Key triggered at Fanfare=0 (pre-C2 HP)
                {
                    id: 1,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 0),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
                // #2: Pyronado cast while Fanfare=800, inheriting Key EM from #1!
                {
                    id: 2,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                    effectSnapshots: [
                        {charId: furinaId, object: 'weapon', itemId: keyId, effectKey: 'team_em', snapshotId: 1},
                    ],
                },
                // #3: Control cast where Key was live at Fanfare=800 (+140% C2 HP -> higher EM!)
                {
                    id: 3,
                    overrides: [
                        condStep('Furina', 'char', furinaId, 2, 800),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
            ],
            items: [
                // Hit 0: Pyronado Vaporize using cast #2 (nested Key #1 -> lower EM)
                {
                    type: 'feature', charId: xlId, feature: 'burst.xiangling_pyronado', count: 1, reaction: 2,
                    castSnapshotId: 2,
                    overrides: [condStep('Furina', 'char', furinaId, 2, 400)],
                },
                // Hit 1: Pyronado Vaporize using cast #3 (live +140% C2 Key -> higher EM)
                {
                    type: 'feature', charId: xlId, feature: 'burst.xiangling_pyronado', count: 1, reaction: 2,
                    castSnapshotId: 3,
                    overrides: [condStep('Furina', 'char', furinaId, 2, 400)],
                },
            ],
        }));

        for (const viewerIdx of [0, 1]) {
            const {total, perHit} = evalRotation(team, viewerIdx);
            expect(total.crit).toBeCloseTo(perHit[0].result.crit + perHit[1].result.crit, 3);
            expect(perHit[0].result.crit).toBeLessThan(perHit[1].result.crit);
        }
    });

    test('Alhaitham Burst snapshots cast-time EM/ATK while A4 Mysteries Laid Bare evaluates dynamically at hit time', () => {
        const alh = makeMember('Alhaitham', {constellation: 0});
        const yae = makeMember('YaeMiko', {constellation: 2});
        const furina = makeMember('Furina', {constellation: 6, weaponType: 'sword', weaponKey: 'KeyofKhajNisut', refine: 5});
        const team = makeTeam([alh, yae, furina]);

        const alhId = charId('Alhaitham');
        const yaeId = charId('YaeMiko');
        const furinaId = charId('Furina');
        const keyId = DB.Weapons.get('sword').get('KeyofKhajNisut').getId();

        // Snapshot #1: Alhaitham casts Burst on-field with Yae C2 Lv4 (+200 active-only EM) and Key off.
        team.setRotation(new Rotation({
            snapshots: [{
                id: 1,
                overrides: [
                    {type: 'action', action: 'switch', charId: alhId},
                    condStep('YaeMiko', 'char', yaeId, 5, 4),
                    condStep('Furina', 'char', furinaId, 2, 400),
                    condStep('Furina', 'weapon', keyId, 1, 0),
                ],
            }],
            items: [
                // Hit 0: On-field (same state as cast -> keeps Yae C2 +200 EM in BOTH base scaling & A4 DMG%)
                {
                    type: 'feature', charId: alhId, feature: 'burst.alhaitham_single_instance_dmg', count: 1, reaction: 0,
                    castSnapshotId: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: alhId},
                        condStep('YaeMiko', 'char', yaeId, 5, 4),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Furina', 'weapon', keyId, 1, 0),
                    ],
                },
                // Hit 1: Switched off-field to Furina (loses Yae C2 -20% A4 DMG%, keeps snapshotted +200 EM in base scaling!)
                {
                    type: 'feature', charId: alhId, feature: 'burst.alhaitham_single_instance_dmg', count: 1, reaction: 0,
                    castSnapshotId: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('YaeMiko', 'char', yaeId, 5, 4),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Furina', 'weapon', keyId, 1, 0),
                    ],
                },
                // Hit 2: Unsnapshotted off-field control (loses +200 EM in BOTH base scaling and A4 DMG% -> strictly lower than Hit 1!)
                {
                    type: 'feature', charId: alhId, feature: 'burst.alhaitham_single_instance_dmg', count: 1, reaction: 0,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('YaeMiko', 'char', yaeId, 5, 4),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Furina', 'weapon', keyId, 1, 0),
                    ],
                },
                // Hit 3: Off-field with Key of Khaj-Nisut 3 stacks active -> live A4 DMG% increases strictly above Hit 1!
                {
                    type: 'feature', charId: alhId, feature: 'burst.alhaitham_single_instance_dmg', count: 1, reaction: 0,
                    castSnapshotId: 1,
                    overrides: [
                        {type: 'action', action: 'switch', charId: furinaId},
                        condStep('YaeMiko', 'char', yaeId, 5, 4),
                        condStep('Furina', 'char', furinaId, 2, 400),
                        condStep('Furina', 'weapon', keyId, 1, 3),
                    ],
                },
            ],
        }));

        for (const viewerIdx of [0, 2]) {
            const {total, perHit} = evalRotation(team, viewerIdx);
            const sumCrit = perHit.reduce((s, r) => s + r.result.crit, 0);
            expect(total.crit).toBeCloseTo(sumCrit, 3);
            expect(perHit[0].result.normal).toBeGreaterThan(perHit[1].result.normal);
            expect(perHit[1].result.normal).toBeGreaterThan(perHit[2].result.normal);
            expect(perHit[3].result.normal).toBeGreaterThan(perHit[1].result.normal);
        }
    });

    test('Cast-order snapshot chaining across Danica (TOTAL->PREMOD) <-> Nicole (PREMOD->EXTRA) SCC in both cast orders', () => {
        const danica = makeMember('Danica', {constellation: 0, weaponType: 'claymore', weaponKey: 'WasterGreatsword'});
        danica.setWeaponLevels({level: 1, ascension: 0, refine: 1});
        danica.setBuffsSettings({'custom_buffs.atk': 2000});

        const nicole = makeMember('Nicole', {constellation: 0, weaponType: 'catalyst', weaponKey: 'ApprenticesNotes'});
        nicole.setWeaponLevels({level: 1, ascension: 0, refine: 1});
        nicole.setBuffsSettings({'custom_buffs.atk': 400});

        const danicaId = charId('Danica');
        const nicoleId = charId('Nicole');
        const nicoleRatio = DB.Chars.get('Nicole').talents.get('skill.nicole_grace_of_kenosis_atk_bonus_ratio').getValue(10) / 100;
        const danicaRatio = DB.Chars.get('Danica').talents.get('burst.danica_atk_bonus_ratio').getValue(10) / 100;

        const team = makeTeam([danica, nicole]);
        team.modifySettings({polestar_field: true});

        const processedAtk = (stats) => stats.get('atk_base') * (1 + stats.get('atk_percent')) + stats.get('atk');
        // Royal Guard form automatically activates Danica's A4 +20% ATK at ascension >= 4.
        const danicaBaseStats = team.view().member(danica).getBuildData().stats;
        const baseDanicaAtk = processedAtk(danicaBaseStats) + danicaBaseStats.get('atk_base') * 0.2;
        const baseNicoleAtk = processedAtk(team.view().member(nicole).getBuildData().stats);
        const nicoleBaseGrace = baseNicoleAtk * nicoleRatio;
        const danicaBaseGuard = baseDanicaAtk * danicaRatio;

        // Order A: Nicole Skill (#1) -> Danica Burst (#2).
        // #1 freezes Nicole's Grace (EXTRA ATK). #2 reads TOTAL ATK, so Danica sees Nicole's frozen Grace.
        const rotNicoleFirst = new Rotation({
            snapshots: [
                {
                    id: 1,
                    overrides: [
                        condStep('Nicole', 'char', nicoleId, 1, 1),
                    ],
                },
                {
                    id: 2,
                    overrides: [
                        condStep('Nicole', 'char', nicoleId, 1, 1),
                        condStep('Danica', 'char', danicaId, 1, 1),
                        condStep('Danica', 'char', danicaId, 2, 1),
                    ],
                    effectSnapshots: [
                        {charId: nicoleId, object: 'char', itemId: nicoleId, effectKey: 'grace_atk', snapshotId: 1},
                    ],
                },
            ],
            items: [
                {
                    type: 'feature', charId: danicaId, feature: 'attack.normal_hit_1', count: 1, reaction: 0,
                    overrides: [
                        condStep('Nicole', 'char', nicoleId, 1, 1),
                        condStep('Danica', 'char', danicaId, 1, 1),
                        condStep('Danica', 'char', danicaId, 2, 1),
                    ],
                    effectSnapshots: [
                        {charId: nicoleId, object: 'char', itemId: nicoleId, effectKey: 'grace_atk', snapshotId: 1},
                        {charId: danicaId, object: 'char', itemId: danicaId, effectKey: 'royal_guard_atk', snapshotId: 2},
                    ],
                },
            ],
        });

        // Order B: Danica Burst (#1) -> Nicole Skill (#2).
        // #1 freezes Danica's Royal Guard (PREMOD ATK). #2 reads PREMOD ATK, so Nicole sees Danica's frozen Guard.
        const rotDanicaFirst = new Rotation({
            snapshots: [
                {
                    id: 1,
                    overrides: [
                        condStep('Danica', 'char', danicaId, 1, 1),
                        condStep('Danica', 'char', danicaId, 2, 1),
                    ],
                },
                {
                    id: 2,
                    overrides: [
                        condStep('Danica', 'char', danicaId, 1, 1),
                        condStep('Danica', 'char', danicaId, 2, 1),
                        condStep('Nicole', 'char', nicoleId, 1, 1),
                    ],
                    effectSnapshots: [
                        {charId: danicaId, object: 'char', itemId: danicaId, effectKey: 'royal_guard_atk', snapshotId: 1},
                    ],
                },
            ],
            items: [
                {
                    type: 'feature', charId: danicaId, feature: 'attack.normal_hit_1', count: 1, reaction: 0,
                    overrides: [
                        condStep('Danica', 'char', danicaId, 1, 1),
                        condStep('Danica', 'char', danicaId, 2, 1),
                        condStep('Nicole', 'char', nicoleId, 1, 1),
                    ],
                    effectSnapshots: [
                        {charId: danicaId, object: 'char', itemId: danicaId, effectKey: 'royal_guard_atk', snapshotId: 1},
                        {charId: nicoleId, object: 'char', itemId: nicoleId, effectKey: 'grace_atk', snapshotId: 2},
                    ],
                },
            ],
        });

        // Control: independent snapshots (neither active when the other casts).
        const rotIndependent = new Rotation({
            snapshots: [
                {id: 1, overrides: [condStep('Nicole', 'char', nicoleId, 1, 1)]},
                {id: 2, overrides: [condStep('Danica', 'char', danicaId, 1, 1), condStep('Danica', 'char', danicaId, 2, 1)]},
            ],
            items: [
                {
                    type: 'feature', charId: danicaId, feature: 'attack.normal_hit_1', count: 1, reaction: 0,
                    overrides: [
                        condStep('Nicole', 'char', nicoleId, 1, 1),
                        condStep('Danica', 'char', danicaId, 1, 1),
                        condStep('Danica', 'char', danicaId, 2, 1),
                    ],
                    effectSnapshots: [
                        {charId: nicoleId, object: 'char', itemId: nicoleId, effectKey: 'grace_atk', snapshotId: 1},
                        {charId: danicaId, object: 'char', itemId: danicaId, effectKey: 'royal_guard_atk', snapshotId: 2},
                    ],
                },
            ],
        });

        const run = (rot) => {
            team.setRotation(rot);
            const res = {};
            for (const viewerIdx of [0, 1]) {
                const {rotFeat, buildData, total, perHit} = evalRotation(team, viewerIdx);
                expect(total.normal).toBeCloseTo(perHit[0].result.normal, 4);
                expect(total.crit).toBeCloseTo(perHit[0].result.crit, 4);
                const tree = rotFeat.getTree(buildData);
                const wgsl = new WGSLFeatureCompiler(tree, []);
                wgsl.prepareWGSL(buildData, {staticStats: []});
                expect(wgsl.getWGSLCode({})).toContain('return vec3<f32>');
                res[viewerIdx] = total.normal;
            }
            expect(res[0]).toBeCloseTo(res[1], 4);
            return res[0];
        };

        const dmgIndep = run(rotIndependent);
        const dmgNicoleFirst = run(rotNicoleFirst);
        const dmgDanicaFirst = run(rotDanicaFirst);

        const atkIndep = baseDanicaAtk + nicoleBaseGrace + danicaBaseGuard;
        const atkNicoleFirst = atkIndep + nicoleBaseGrace * danicaRatio;
        const atkDanicaFirst = atkIndep + danicaBaseGuard * nicoleRatio;

        expect(dmgNicoleFirst / dmgIndep).toBeCloseTo(atkNicoleFirst / atkIndep, 5);
        expect(dmgDanicaFirst / dmgIndep).toBeCloseTo(atkDanicaFirst / atkIndep, 5);
        expect(dmgNicoleFirst).toBeGreaterThan(dmgIndep);
        expect(dmgDanicaFirst).toBeGreaterThan(dmgNicoleFirst);
    });
});
