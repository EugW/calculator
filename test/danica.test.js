import { CalcSet } from "../src/js/classes/CalcSet";
import { Serializer } from "../src/js/classes/Serializer";
import { Team } from "../src/js/classes/Team";
import { enemyStatName } from "../src/js/classes/Team/EnemyStats";
import { Danica } from "../src/js/db/Char/Danica";
import { DB } from "../src/js/db/DB";
import { Rotation } from "../src/js/db/Features/Rotation";
import { charTalentTables } from "../src/js/db/generated/CharTalentTables";
import { makeBuild } from "./support/team";

global.DB = DB;

function makeDanicaTeam(opts = {}) {
    const build = new CalcSet();
    build.setChar(Danica);
    build.setCharLevels({
        level: opts.level ?? 90,
        ascension: opts.ascension ?? 6,
        constellation: opts.constellation ?? 0,
    });
    build.setCharSkills({
        attack: opts.attack ?? 10,
        elemental: opts.elemental ?? 10,
        burst: opts.burst ?? 10,
    });
    build.setWeapon(DB.Weapons.get('claymore').get('WasterGreatsword'));
    build.setWeaponLevels({level: 1, ascension: 0, refine: 1});
    if (opts.charSettings) {
        build.setCharSettings(opts.charSettings);
    }
    if (opts.buffsSettings) {
        build.setBuffsSettings(opts.buffsSettings);
    }
    const team = Team.fromMember(build);
    team.enemy.set(DB.Enemies.getFirst().getFirst());
    team.enemy.setLevels({level: 90});
    if (opts.teamSettings) {
        team.modifySettings(opts.teamSettings);
    }
    return {team, build};
}

function evalMember(member) {
    const view = member.view();
    const data = view.getBuildData();
    const features = view.getFeatures(data);
    data.applyPostEffects();
    return {data, features};
}

function getActiveFeatureNames(member) {
    const view = member.view();
    return Object.keys(view.getFeatures(view.getBuildData()));
}

test('Danica registers identity, L90 stats, and generated skill/rotation IDs', () => {
    expect(DB.Chars.get('Danica')).toBe(Danica);
    expect(DB.Chars.getById(131)).toBe(Danica);
    expect(Danica.getId()).toBe(131);
    expect(Danica.getGameId()).toEqual([10000147]);
    expect(Danica.getElement()).toBe('electro');
    expect(Danica.getWeapon()).toBe('claymore');

    expect(charTalentTables.Danica.s1_id).toBe(11471);
    expect(charTalentTables.Danica.s2_id).toBe(11472);
    expect(charTalentTables.Danica.s3_id).toBe(11475);

    const {build} = makeDanicaTeam();
    const data = build.getBuildData();
    // L90/A6 Danica base ATK ~337.24 + WasterGreatsword L1 23.25 = ~360.49; +28.8% ATK ascension
    expect(data.stats.get('atk_base')).toBeCloseTo(360.49, 1);
    expect(data.stats.get('atk_percent')).toBeCloseTo(0.288, 4);

    expect(Rotation.getByName('skill.danica_will_to_purge')).toBe(956);
    expect(Rotation.getByName('burst.danica_burst_hit_5_stellarconduct')).toBe(962);
});

test('Storm Anchor replaces Physical NAs with Electro Skill-scaled NAs and hides CA/Plunge in all active states', () => {
    const {build: idle} = makeDanicaTeam();
    const idleFeatures = getActiveFeatureNames(idle);
    expect(idleFeatures).toContain('attack.normal_hit_1');
    expect(idleFeatures).toContain('attack.charged_spin');
    expect(idleFeatures).toContain('attack.plunge');
    expect(idle.getFeatureByName('attack.normal_hit_1').element).toBe('phys');

    for (const form of ['storm_anchor', 'cleaner', 'royal_guard']) {
        const {build: active} = makeDanicaTeam({
            charSettings: {danica_attendant_form: form},
        });
        const activeFeatures = getActiveFeatureNames(active);
        expect(activeFeatures).toContain('attack.normal_hit_1');
        expect(activeFeatures).not.toContain('attack.charged_spin');
        expect(activeFeatures).not.toContain('attack.plunge');

        const hit1 = active.getFeatureByName('attack.normal_hit_1');
        expect(hit1.element).toBe('electro');
        expect(hit1.multipliers[0].leveling).toBe('char_skill_elemental');
    }

    // Pre-form Storm Anchor at C6 grants A1 RES shred + C6 15% Elevation without Royal Guard 40% SC DMG% or Cleaner CR/CD
    const {build: preFormC6} = makeDanicaTeam({
        constellation: 6,
        charSettings: {danica_attendant_form: 'storm_anchor'},
        buffsSettings: {'custom_buffs.atk': 4000},
        teamSettings: {polestar_field: true},
    });
    const {data: preFormData} = evalMember(preFormC6);
    // Base Hilichurl RES 10% - 30% A1 shred = -20%
    expect(preFormData.stats.get(enemyStatName('enemy_res_electro'))).toBeCloseTo(-0.20, 5);
    expect(preFormData.stats.get('dmg_stellarconduct_special')).toBeCloseTo(0.15, 5);
    expect(preFormData.stats.get('dmg_stellarconduct')).toBeCloseTo(0, 5);
    expect(preFormData.stats.get('crit_rate_danica_will_to_purge')).toBeCloseTo(0, 5);
    expect(preFormData.stats.get('crit_dmg_danica_will_to_purge')).toBeCloseTo(0, 5);
});

test('Burst deals unconditional 1-Hit & 5-Hit Electro DMG plus additional Stellar-Conduct in Polestar Field', () => {
    const {build: noField} = makeDanicaTeam();
    const noFieldNames = getActiveFeatureNames(noField);
    expect(noFieldNames).toContain('burst.danica_burst_hit_1');
    expect(noFieldNames).toContain('burst.danica_burst_hit_5');
    expect(noFieldNames).not.toContain('burst.danica_burst_hit_1_stellarconduct');
    expect(noFieldNames).not.toContain('burst.danica_burst_hit_5_stellarconduct');

    const {build: inField} = makeDanicaTeam({teamSettings: {polestar_field: true}});
    const inFieldNames = getActiveFeatureNames(inField);
    expect(inFieldNames).toContain('burst.danica_burst_hit_1');
    expect(inFieldNames).toContain('burst.danica_burst_hit_5');
    expect(inFieldNames).toContain('burst.danica_burst_hit_1_stellarconduct');
    expect(inFieldNames).toContain('burst.danica_burst_hit_5_stellarconduct');
});

test('Will to Purge multiplies Burst (×1 / ×2.2 at C1) and C2 Cleansing Edict (×1.5) multiplicatively', () => {
    const {build: baseBuild} = makeDanicaTeam({
        constellation: 0,
        charSettings: {danica_attendant_form: 'cleaner'},
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {build: burstC0Build} = makeDanicaTeam({
        constellation: 0,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_rite_to_cleanse_the_world: true,
        },
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {build: burstC1Build} = makeDanicaTeam({
        constellation: 1,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_rite_to_cleanse_the_world: true,
        },
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {build: burstC2EdictBuild} = makeDanicaTeam({
        constellation: 2,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_rite_to_cleanse_the_world: true,
            danica_c2_cleansing_edict: true,
        },
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });

    const baseDmg = evalMember(baseBuild).features['skill.danica_will_to_purge'].normal;
    const burstC0Dmg = evalMember(burstC0Build).features['skill.danica_will_to_purge'].normal;
    const burstC1Dmg = evalMember(burstC1Build).features['skill.danica_will_to_purge'].normal;
    const burstC2Dmg = evalMember(burstC2EdictBuild).features['skill.danica_will_to_purge'].normal;

    const p8Lv10 = charTalentTables.Danica.s3.p8[9] / 100; // 0.70272
    expect(burstC0Dmg / baseDmg).toBeCloseTo(1 + p8Lv10, 5);
    expect(burstC1Dmg / baseDmg).toBeCloseTo(1 + p8Lv10 * 2.2, 5);
    expect(burstC2Dmg / burstC1Dmg).toBeCloseTo(1.5, 5);
});

test('Burst Maid: Royal Guard grants flat ATK scaled by ratio and cap, doubled at C1 and raised by C3', () => {
    const {build: c0Low} = makeDanicaTeam({
        constellation: 0,
        charSettings: {
            danica_attendant_form: 'royal_guard',
            danica_rite_to_cleanse_the_world: true,
        },
        teamSettings: {polestar_field: true},
    });
    const {build: c1Low} = makeDanicaTeam({
        constellation: 1,
        charSettings: {
            danica_attendant_form: 'royal_guard',
            danica_rite_to_cleanse_the_world: true,
        },
        teamSettings: {polestar_field: true},
    });
    const c0Eval = evalMember(c0Low);
    const c1Eval = evalMember(c1Low);
    const c0AtkVal = c0Eval.features['other.danica_rite_to_cleanse_the_world_atk'].normal;
    const c1AtkVal = c1Eval.features['other.danica_rite_to_cleanse_the_world_atk'].normal;
    expect(c1AtkVal).toBeCloseTo(c0AtkVal * 2, 4);

    // Jubilee reads post-Burst total ATK (0.7% per 100 ATK, cap 14%)
    const expectedC0Jubilee = Math.min(0.14, c0Eval.data.stats.getTotalPercent('atk') * 0.007 / 100);
    expect(c0Eval.data.stats.get('stellarconduct_multi')).toBeCloseTo(expectedC0Jubilee, 5);
    expect(c0Eval.features['other.danica_nothing_overlooked'].normal).toBeCloseTo(expectedC0Jubilee * 100, 4);
    expect(c1Eval.data.stats.get('stellarconduct_multi')).toBeGreaterThan(
        c0Eval.data.stats.get('stellarconduct_multi'),
    );

    // High ATK (hits cap): Lv10 cap = 400 (C0), 800 (C1), Lv13 C3 cap = 472 * 2 = 944
    const makeHighAtk = (constellation) => makeDanicaTeam({
        constellation,
        charSettings: {
            danica_attendant_form: 'royal_guard',
            danica_rite_to_cleanse_the_world: true,
        },
        buffsSettings: {'custom_buffs.atk': 6000},
        teamSettings: {polestar_field: true},
    }).build;
    expect(evalMember(makeHighAtk(0)).features['other.danica_rite_to_cleanse_the_world_atk'].normal).toBeCloseTo(400, 4);
    expect(evalMember(makeHighAtk(1)).features['other.danica_rite_to_cleanse_the_world_atk'].normal).toBeCloseTo(800, 4);
    expect(evalMember(makeHighAtk(3)).features['other.danica_rite_to_cleanse_the_world_atk'].normal).toBeCloseTo(944, 4);
});

test('A1 RES shred, A4 ATK SPD / ATK%, A0 Jubilee, C2 Raise a Chorus (80% vs 500%), and C6 bonuses work accurately', () => {
    const {build: cleaner} = makeDanicaTeam({
        constellation: 6,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_a4_cleaner_stacks: 3,
            danica_c2_raise_a_chorus: true,
        },
        buffsSettings: {'custom_buffs.atk': 2000},
        teamSettings: {polestar_field: true},
    });
    const {data: cleanerData, features: cleanerFeatures} = evalMember(cleaner);
    // Base Hilichurl RES 10% - 30% A1 shred = -20%
    expect(cleanerData.stats.get(enemyStatName('enemy_res_electro'))).toBeCloseTo(-0.20, 5);
    expect(cleanerData.stats.get(enemyStatName('enemy_res_cryo'))).toBeCloseTo(-0.20, 5);
    expect(cleanerData.stats.get('atk_speed')).toBeCloseTo(0.60, 5);
    expect(cleanerData.stats.get('stellarconduct_multi')).toBeCloseTo(0.14, 5);
    expect(cleanerData.stats.get('dmg_stellarconduct_special')).toBeCloseTo(0.15, 5);
    // C6 Cleaner CR/CD applies ONLY to Will to Purge (capped at 10% CR / 100% CD at >= 2000 ATK)
    expect(cleanerData.stats.get('crit_rate_danica_will_to_purge')).toBeCloseTo(0.10, 5);
    expect(cleanerData.stats.get('crit_dmg_danica_will_to_purge')).toBeCloseTo(1.00, 5);

    const purge = cleanerFeatures['skill.danica_will_to_purge'];
    const protect = cleanerFeatures['skill.danica_will_to_protect'];
    // Base CD 50% + C6 100% = 150% -> crit/normal = 2.5
    expect(purge.crit / purge.normal).toBeCloseTo(2.5, 5);
    // Will to Protect does NOT get C6 Cleaner CR/CD -> crit/normal = 1.5
    expect(protect.crit / protect.normal).toBeCloseTo(1.5, 5);

    // C2 Raise a Chorus: 500% ATK in Cleaner vs 80% ATK outside Cleaner
    const {build: cleanerNoChorus} = makeDanicaTeam({
        constellation: 2,
        charSettings: {danica_attendant_form: 'cleaner'},
        buffsSettings: {'custom_buffs.atk': 1000},
    });
    const {build: cleanerWithChorus} = makeDanicaTeam({
        constellation: 2,
        charSettings: {danica_attendant_form: 'cleaner', danica_c2_raise_a_chorus: true},
        buffsSettings: {'custom_buffs.atk': 1000},
    });
    const {build: stormNoChorus} = makeDanicaTeam({
        constellation: 2,
        charSettings: {danica_attendant_form: 'storm_anchor'},
        buffsSettings: {'custom_buffs.atk': 1000},
    });
    const {build: stormWithChorus} = makeDanicaTeam({
        constellation: 2,
        charSettings: {danica_attendant_form: 'storm_anchor', danica_c2_raise_a_chorus: true},
        buffsSettings: {'custom_buffs.atk': 1000},
    });
    const {build: guardNoChorus} = makeDanicaTeam({
        constellation: 2,
        charSettings: {danica_attendant_form: 'royal_guard'},
        buffsSettings: {'custom_buffs.atk': 1000},
    });
    const {build: guardWithChorus} = makeDanicaTeam({
        constellation: 2,
        charSettings: {danica_attendant_form: 'royal_guard', danica_c2_raise_a_chorus: true},
        buffsSettings: {'custom_buffs.atk': 1000},
    });

    const cleanerEval = evalMember(cleanerWithChorus);
    const cleanerDelta = cleanerEval.features['skill.danica_will_to_protect'].normal
        - evalMember(cleanerNoChorus).features['skill.danica_will_to_protect'].normal;
    const stormDelta = evalMember(stormWithChorus).features['skill.danica_will_to_protect'].normal
        - evalMember(stormNoChorus).features['skill.danica_will_to_protect'].normal;
    const guardEval = evalMember(guardWithChorus);
    const guardDelta = guardEval.features['skill.danica_will_to_protect'].normal
        - evalMember(guardNoChorus).features['skill.danica_will_to_protect'].normal;
    expect(cleanerDelta / stormDelta).toBeCloseTo(500 / 80, 4);
    // Royal Guard includes automatic A4 +20% ATK, so normalize by total ATK
    const cleanerAtk = cleanerEval.data.stats.getTotalPercent('atk');
    const guardAtk = guardEval.data.stats.getTotalPercent('atk');
    expect((cleanerDelta / cleanerAtk) / (guardDelta / guardAtk)).toBeCloseTo(500 / 80, 4);

    // A4 Royal Guard +20% ATK is automatic in Maid: Royal Guard form (at A4+ only) + C6 Royal Guard Stellar-Conduct DMG% (on-field)
    const {build: guardC6} = makeDanicaTeam({
        constellation: 6,
        charSettings: {
            danica_attendant_form: 'royal_guard',
        },
        buffsSettings: {'custom_buffs.atk': 4000},
    });
    const {data: guardData} = evalMember(guardC6);
    expect(guardData.stats.get('atk_percent')).toBeCloseTo(0.288 + 0.20, 5);
    expect(guardData.stats.get('dmg_stellarconduct')).toBeCloseTo(0.40, 5);

    // Pre-A4 Royal Guard does not get the A4 +20% ATK bonus
    const {build: guardPreA4} = makeDanicaTeam({
        level: 70,
        ascension: 3,
        charSettings: {
            danica_attendant_form: 'royal_guard',
        },
    });
    expect(evalMember(guardPreA4).data.stats.get('atk_percent')).toBeCloseTo(0.144, 5);

    // Exactly one A4 card is visible in every form and ascension state
    const a4Conds = Danica.getConditions().filter((c) => c.params.info?.ascension === 4);
    for (const ascension of [3, 6]) {
        for (const form of ['', 'storm_anchor', 'cleaner', 'royal_guard']) {
            const visible = a4Conds.filter((c) => !c.isHidden({char_ascension: ascension, danica_attendant_form: form}));
            expect(visible).toHaveLength(1);
            if (ascension >= 4 && form === 'royal_guard') {
                expect(visible[0].getType()).toBe('static');
                expect(visible[0].isActive({char_ascension: ascension, danica_attendant_form: form})).toBe(true);
            } else {
                expect(visible[0].getType()).toBe('stacks');
            }
        }
    }

    // Split C2 and C6 descriptions are distinct
    const selfC2Descrs = Danica.constellation.getConditions(2)
        .filter((c) => c.params.info?.constellation === 2)
        .map((c) => c.params.description);
    expect(selfC2Descrs).toEqual([
        'talent_descr.danica_stillness_amid_searing_sands_1',
        'talent_descr.danica_stillness_amid_searing_sands_2',
    ]);
    const selfC6Descrs = Danica.constellation.getConditions(6)
        .filter((c) => c.params.info?.constellation === 6)
        .map((c) => c.params.description);
    expect(selfC6Descrs).toEqual([
        'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_1',
        'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_2',
        'talent_descr.danica_the_star_that_wakes_ere_dawn_breaks_3',
    ]);

    // Self Cleaner + A4 stacks + C2 build round-trips serialization
    const restoredCleaner = CalcSet.deserialize(Serializer.unpack(Serializer.pack(cleaner)));
    Team.fromMember(restoredCleaner);
    expect(evalMember(restoredCleaner).data.stats.get('atk_speed')).toBeCloseTo(0.60, 5);
});

test('Danica delivers Jubilee, A1 RES shred, Burst Royal Guard ATK, C2 80% Chorus, and C6 active-only DMG to teammates', () => {
    const danica = makeBuild('Danica');
    danica.setCharLevels({level: 90, ascension: 6, constellation: 6});
    danica.setCharSkills({attack: 10, elemental: 10, burst: 10});
    danica.setWeapon(DB.Weapons.get('claymore').get('WasterGreatsword'));
    danica.setWeaponLevels({level: 1, ascension: 0, refine: 1});
    // Set Danica's pre-burst total ATK to ~3000 via integer custom flat ATK (includes automatic A4 Royal Guard +20% ATK)
    const baseAtk = danica.char.getStats().stats.get('atk_base') + danica.weapon.getStats().stats.get('atk_base');
    const preAtk = baseAtk * (1 + 0.288 + 0.20);
    const customAtk = Math.round(3000 - preAtk);
    const actualPreAtk = preAtk + customAtk;
    const expectedBurstAtk = actualPreAtk * 0.236;
    danica.setBuffsSettings({'custom_buffs.atk': customAtk});
    danica.setCharSettings({
        danica_attendant_form: 'royal_guard',
        danica_rite_to_cleanse_the_world: true,
        danica_c2_raise_a_chorus: true,
    });

    const teammate = makeBuild('Anastasya');
    const team = Team.fromMember(teammate);
    team.setMember(1, danica);
    team.enemy.set(DB.Enemies.getFirst().getFirst());
    team.enemy.setLevels({level: 90});
    team.modifySettings({polestar_field: true});

    // Teammate is on-field
    team.setOnFieldMember(teammate);
    const {data: mateData} = evalMember(teammate);
    expect(mateData.settings.allowed_stellarconduct).toBe(1);
    expect(mateData.stats.get('stellarconduct_multi')).toBeCloseTo(0.14, 5);
    expect(mateData.stats.get(enemyStatName('enemy_res_electro'))).toBeCloseTo(-0.20, 5);
    expect(mateData.stats.get(enemyStatName('enemy_res_cryo'))).toBeCloseTo(-0.20, 5);
    // Lv13 (10 + C3) ratio = 11.8% * 2 (C1) = 23.6% * actualPreAtk (cap 944)
    expect(mateData.stats.get('atk')).toBeCloseTo(expectedBurstAtk, 3);
    expect(mateData.stats.get('dmg_stellarconduct_special')).toBeCloseTo(0.15, 5);
    // C6 Royal Guard: active character receives 10% per 1000 ATK (after Burst Royal Guard self-ATK)
    expect(mateData.stats.get('dmg_stellarconduct')).toBeCloseTo((actualPreAtk + expectedBurstAtk) * 0.0001, 4);
    // Danica off-field does NOT get C6 Royal Guard active-only DMG
    expect(evalMember(danica).data.stats.get('dmg_stellarconduct')).toBeCloseTo(0, 5);

    // Switch Danica on-field: teammate loses active-only C6 Royal Guard DMG, Danica gains it
    team.setOnFieldMember(danica);
    expect(evalMember(teammate).data.stats.get('dmg_stellarconduct')).toBeCloseTo(0, 5);
    expect(evalMember(danica).data.stats.get('dmg_stellarconduct')).toBeCloseTo((actualPreAtk + expectedBurstAtk) * 0.0001, 4);

    // Team round-trip serialization preserves Danica's deliveries
    team.setOnFieldMember(teammate);
    const restored = Team.deserialize(Serializer.unpack(Serializer.pack(team)));
    expect(restored).not.toBeNull();
    expect(evalMember(restored.getMember(0)).data.stats.get('atk')).toBeCloseTo(expectedBurstAtk, 3);
});

test('Danica Burst Royal Guard writes PREMOD ATK (feeds Sandrone A4) and reads TOTAL ATK (counts Bennett)', () => {
    const danica = makeBuild('Danica');
    danica.setCharLevels({level: 90, ascension: 6, constellation: 0});
    danica.setCharSkills({attack: 8, elemental: 8, burst: 8});
    danica.setWeapon(DB.Weapons.get('claymore').get('WasterGreatsword'));
    danica.setWeaponLevels({level: 1, ascension: 0, refine: 1});
    danica.setBuffsSettings({'custom_buffs.atk': 2000});

    const sandrone = makeBuild('Sandrone');
    sandrone.setCharLevels({level: 90, ascension: 6, constellation: 0});
    sandrone.setWeapon(DB.Weapons.get('polearm').get('BeginnersProtector'));
    sandrone.setWeaponLevels({level: 1, ascension: 0, refine: 1});
    sandrone.setCharSettings({sandrone_a4_mastery: true});

    const bennett = makeBuild('Bennet');
    bennett.setCharLevels({level: 90, ascension: 6, constellation: 0});
    bennett.setCharSkills({attack: 8, elemental: 8, burst: 10});
    bennett.setWeapon(DB.Weapons.get('sword').get('AquilaFavonia'));
    bennett.setWeaponLevels({level: 90, ascension: 6, refine: 1});

    const team = Team.fromMember(sandrone);
    team.setMember(1, danica);
    team.setMember(2, bennett);
    team.setOnFieldMember(sandrone);
    team.modifySettings({polestar_field: true});

    const processedAtk = (stats) => stats.get('atk_base') * (1 + stats.get('atk_percent')) + stats.get('atk');

    // Baseline: Royal Guard form (includes automatic A4 +20% ATK), neither Danica Burst nor Bennett Burst active
    danica.setCharSettings({
        danica_attendant_form: 'royal_guard',
    });
    const baseEm = evalMember(sandrone).data.stats.get('mastery');
    const baseAtk = processedAtk(evalMember(sandrone).data.stats);
    const danicaPreAtk = processedAtk(evalMember(danica).data.stats);

    // Danica Burst Royal Guard ON (writes PREMOD ATK) -> Sandrone A4 EM rises by 8% of Danica's bonus
    danica.setCharSettings({
        danica_attendant_form: 'royal_guard',
        danica_rite_to_cleanse_the_world: true,
    });
    const guardBonusNoBennett = processedAtk(evalMember(sandrone).data.stats) - baseAtk;
    expect(guardBonusNoBennett).toBeCloseTo(danicaPreAtk * 0.09, 2);
    expect(evalMember(sandrone).data.stats.get('mastery') - baseEm).toBeCloseTo(guardBonusNoBennett * 0.08, 3);

    // Add Bennett Burst ON:
    // Bennett writes EXTRA ATK -> Danica reads TOTAL ATK (her Royal Guard bonus grows by 9% of Bennett's ATK),
    // and Sandrone A4 reads PREMOD ATK -> counts Danica's grown PREMOD ATK, NOT Bennett's EXTRA ATK directly!
    bennett.setCharSettings({bennet_fantastic_voyage: true});
    const sandroneStats = evalMember(sandrone).data.stats;
    const bennettExtraAtk = sandroneStats.get('atk_extra');
    const danicaGuardWithBennett = processedAtk(sandroneStats) - bennettExtraAtk - baseAtk;
    expect(bennettExtraAtk).toBeGreaterThan(800);
    expect(danicaGuardWithBennett).toBeCloseTo(guardBonusNoBennett + bennettExtraAtk * 0.09, 2);
    expect(sandroneStats.get('mastery') - baseEm).toBeCloseTo(danicaGuardWithBennett * 0.08, 3);
});
