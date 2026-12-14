import { CalcSet } from "../src/js/classes/CalcSet";
import { Serializer } from "../src/js/classes/Serializer";
import { Stats } from "../src/js/classes/Stats";
import { Danica } from "../src/js/db/Char/Danica";
import { DB } from "../src/js/db/DB";
import { Rotation } from "../src/js/db/Features/Rotation";
import { charTalentTables } from "../src/js/db/generated/CharTalentTables";

global.DB = DB;

function makeDanicaBuild(opts = {}) {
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
    build.setEnemy(DB.Enemies.getFirst().getFirst());
    build.setEnemyLevels({level: 90});
    if (opts.charSettings) {
        build.setCharSettings(opts.charSettings);
    }
    if (opts.buffsSettings) {
        build.setBuffsSettings(opts.buffsSettings);
    }
    return build;
}

function evalBuild(build, bonusStats) {
    const data = build.getBuildData(bonusStats ? new Stats(bonusStats) : undefined);
    const features = build.getFeatures(data);
    data.applyPostEffects();
    return {data, features};
}

function getActiveFeatureNames(build) {
    const data = build.getBuildData();
    return Object.keys(build.getFeatures(data));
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

    const build = makeDanicaBuild();
    const data = build.getBuildData();
    // L90/A6 Danica base ATK ~337.24 + WasterGreatsword L1 23.25 = ~360.49; +28.8% ATK ascension
    expect(data.stats.get('atk_base')).toBeCloseTo(360.49, 1);
    expect(data.stats.get('atk_percent')).toBeCloseTo(0.288, 4);

    expect(Rotation.getByName('skill.danica_will_to_purge')).toBe(956);
    expect(Rotation.getByName('burst.danica_burst_hit_5_stellarconduct')).toBe(962);
});

test('Storm Anchor replaces Physical NAs with Electro Skill-scaled NAs and hides CA/Plunge in all active states', () => {
    const idle = makeDanicaBuild();
    const idleFeatures = getActiveFeatureNames(idle);
    expect(idleFeatures).toContain('attack.normal_hit_1');
    expect(idleFeatures).toContain('attack.charged_spin');
    expect(idleFeatures).toContain('attack.plunge');
    expect(idle.getFeatureByName('attack.normal_hit_1').element).toBe('phys');

    for (const form of ['storm_anchor', 'cleaner', 'royal_guard']) {
        const active = makeDanicaBuild({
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
    const preFormC6 = makeDanicaBuild({
        constellation: 6,
        charSettings: {danica_attendant_form: 'storm_anchor'},
        buffsSettings: {polestar_field: true},
    });
    const {data: preFormData} = evalBuild(preFormC6, {atk: 4000});
    expect(preFormData.stats.get('enemy_res_electro')).toBeCloseTo(-0.30, 5);
    expect(preFormData.stats.get('dmg_stellarconduct_special')).toBeCloseTo(0.15, 5);
    expect(preFormData.stats.get('dmg_stellarconduct')).toBeCloseTo(0, 5);
    expect(preFormData.stats.get('crit_rate_danica_will_to_purge')).toBeCloseTo(0, 5);
    expect(preFormData.stats.get('crit_dmg_danica_will_to_purge')).toBeCloseTo(0, 5);
});

test('Burst deals unconditional 1-Hit & 5-Hit Electro DMG plus additional Stellar-Conduct in Polestar Field', () => {
    const noField = makeDanicaBuild();
    const noFieldNames = getActiveFeatureNames(noField);
    expect(noFieldNames).toContain('burst.danica_burst_hit_1');
    expect(noFieldNames).toContain('burst.danica_burst_hit_5');
    expect(noFieldNames).not.toContain('burst.danica_burst_hit_1_stellarconduct');
    expect(noFieldNames).not.toContain('burst.danica_burst_hit_5_stellarconduct');

    const inField = makeDanicaBuild({buffsSettings: {polestar_field: true}});
    const inFieldNames = getActiveFeatureNames(inField);
    expect(inFieldNames).toContain('burst.danica_burst_hit_1');
    expect(inFieldNames).toContain('burst.danica_burst_hit_5');
    expect(inFieldNames).toContain('burst.danica_burst_hit_1_stellarconduct');
    expect(inFieldNames).toContain('burst.danica_burst_hit_5_stellarconduct');
});

test('Will to Purge multiplies Burst (×1 / ×2.2 at C1) and C2 Cleansing Edict (×1.5) multiplicatively', () => {
    const baseBuild = makeDanicaBuild({
        constellation: 0,
        charSettings: {danica_attendant_form: 'cleaner'},
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const burstC0Build = makeDanicaBuild({
        constellation: 0,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_rite_to_cleanse_the_world: true,
        },
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const burstC1Build = makeDanicaBuild({
        constellation: 1,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_rite_to_cleanse_the_world: true,
        },
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const burstC2EdictBuild = makeDanicaBuild({
        constellation: 2,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_rite_to_cleanse_the_world: true,
            danica_c2_cleansing_edict: true,
        },
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });

    const baseDmg = evalBuild(baseBuild).features['skill.danica_will_to_purge'].normal;
    const burstC0Dmg = evalBuild(burstC0Build).features['skill.danica_will_to_purge'].normal;
    const burstC1Dmg = evalBuild(burstC1Build).features['skill.danica_will_to_purge'].normal;
    const burstC2Dmg = evalBuild(burstC2EdictBuild).features['skill.danica_will_to_purge'].normal;

    const p8Lv10 = charTalentTables.Danica.s3.p8[9] / 100; // 0.70272
    expect(burstC0Dmg / baseDmg).toBeCloseTo(1 + p8Lv10, 5);
    expect(burstC1Dmg / baseDmg).toBeCloseTo(1 + p8Lv10 * 2.2, 5);
    expect(burstC2Dmg / burstC1Dmg).toBeCloseTo(1.5, 5);
});

test('Burst Maid: Royal Guard grants flat ATK scaled by ratio and cap, doubled at C1 and raised by C3', () => {
    const c0Low = makeDanicaBuild({
        constellation: 0,
        charSettings: {
            danica_attendant_form: 'royal_guard',
            danica_rite_to_cleanse_the_world: true,
        },
        buffsSettings: {polestar_field: true},
    });
    const c1Low = makeDanicaBuild({
        constellation: 1,
        charSettings: {
            danica_attendant_form: 'royal_guard',
            danica_rite_to_cleanse_the_world: true,
        },
        buffsSettings: {polestar_field: true},
    });
    const c0Eval = evalBuild(c0Low);
    const c1Eval = evalBuild(c1Low);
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
    const makeHighAtk = (constellation) => makeDanicaBuild({
        constellation,
        charSettings: {
            danica_attendant_form: 'royal_guard',
            danica_rite_to_cleanse_the_world: true,
        },
        buffsSettings: {polestar_field: true},
    });
    expect(evalBuild(makeHighAtk(0), {atk: 6000}).features['other.danica_rite_to_cleanse_the_world_atk'].normal).toBeCloseTo(400, 4);
    expect(evalBuild(makeHighAtk(1), {atk: 6000}).features['other.danica_rite_to_cleanse_the_world_atk'].normal).toBeCloseTo(800, 4);
    expect(evalBuild(makeHighAtk(3), {atk: 6000}).features['other.danica_rite_to_cleanse_the_world_atk'].normal).toBeCloseTo(944, 4);
});

test('A1 RES shred, A4 ATK SPD / ATK%, A0 Jubilee, C2 Raise a Chorus (80% vs 500%), and C6 bonuses work accurately', () => {
    const cleaner = makeDanicaBuild({
        constellation: 6,
        charSettings: {
            danica_attendant_form: 'cleaner',
            danica_a4_cleaner_stacks: 3,
            danica_c2_raise_a_chorus: true,
        },
        buffsSettings: {polestar_field: true},
    });
    const {data: cleanerData, features: cleanerFeatures} = evalBuild(cleaner, {atk: 2000});
    expect(cleanerData.stats.get('enemy_res_electro')).toBeCloseTo(-0.30, 5);
    expect(cleanerData.stats.get('enemy_res_cryo')).toBeCloseTo(-0.30, 5);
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
    const cleanerNoChorus = makeDanicaBuild({
        constellation: 2,
        charSettings: {danica_attendant_form: 'cleaner'},
    });
    const cleanerWithChorus = makeDanicaBuild({
        constellation: 2,
        charSettings: {danica_attendant_form: 'cleaner', danica_c2_raise_a_chorus: true},
    });
    const stormNoChorus = makeDanicaBuild({
        constellation: 2,
        charSettings: {danica_attendant_form: 'storm_anchor'},
    });
    const stormWithChorus = makeDanicaBuild({
        constellation: 2,
        charSettings: {danica_attendant_form: 'storm_anchor', danica_c2_raise_a_chorus: true},
    });
    const guardNoChorus = makeDanicaBuild({
        constellation: 2,
        charSettings: {danica_attendant_form: 'royal_guard'},
    });
    const guardWithChorus = makeDanicaBuild({
        constellation: 2,
        charSettings: {danica_attendant_form: 'royal_guard', danica_c2_raise_a_chorus: true},
    });

    const cleanerEval = evalBuild(cleanerWithChorus, {atk: 1000});
    const cleanerDelta = cleanerEval.features['skill.danica_will_to_protect'].normal
        - evalBuild(cleanerNoChorus, {atk: 1000}).features['skill.danica_will_to_protect'].normal;
    const stormDelta = evalBuild(stormWithChorus, {atk: 1000}).features['skill.danica_will_to_protect'].normal
        - evalBuild(stormNoChorus, {atk: 1000}).features['skill.danica_will_to_protect'].normal;
    const guardEval = evalBuild(guardWithChorus, {atk: 1000});
    const guardDelta = guardEval.features['skill.danica_will_to_protect'].normal
        - evalBuild(guardNoChorus, {atk: 1000}).features['skill.danica_will_to_protect'].normal;
    expect(cleanerDelta / stormDelta).toBeCloseTo(500 / 80, 4);
    // Royal Guard includes automatic A4 +20% ATK, so normalize by total ATK
    const cleanerAtk = cleanerEval.data.stats.getTotalPercent('atk');
    const guardAtk = guardEval.data.stats.getTotalPercent('atk');
    expect((cleanerDelta / cleanerAtk) / (guardDelta / guardAtk)).toBeCloseTo(500 / 80, 4);

    // A4 Royal Guard +20% ATK is automatic in Maid: Royal Guard form (at A4+ only) + C6 Royal Guard Stellar-Conduct DMG%
    const guardC6 = makeDanicaBuild({
        constellation: 6,
        charSettings: {
            danica_attendant_form: 'royal_guard',
        },
    });
    const {data: guardData} = evalBuild(guardC6, {atk: 4000});
    expect(guardData.stats.get('atk_percent')).toBeCloseTo(0.288 + 0.20, 5);
    expect(guardData.stats.get('dmg_stellarconduct')).toBeCloseTo(0.40, 5);

    // Pre-A4 Royal Guard does not get the A4 +20% ATK bonus
    const guardPreA4 = makeDanicaBuild({
        level: 70,
        ascension: 3,
        charSettings: {
            danica_attendant_form: 'royal_guard',
        },
    });
    expect(evalBuild(guardPreA4).data.stats.get('atk_percent')).toBeCloseTo(0.144, 5);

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

    // Split C2 and C6 descriptions are distinct on both self and party conditions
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
    expect(evalBuild(restoredCleaner, {atk: 2000}).data.stats.get('atk_speed')).toBeCloseTo(0.60, 5);
});

test('Danica partyData applies Jubilee, A1 RES shred, Burst ATK (C0/C1/C3), C2 80% Chorus, and C6 buffs + round-trips serialization', () => {
    const build = new CalcSet();
    build.setChar(DB.Chars.get('Keqing'));
    build.setCharLevels({level: 90, ascension: 6, constellation: 0});
    build.setWeapon(DB.Weapons.get('sword').get('DullBlade'));
    build.setEnemy(DB.Enemies.getFirst().getFirst());
    build.setPartyChars([Danica.getId()]);
    build.setBuffsSettings({
        polestar_field: true,
        danica_atk_total: 3000,
        danica_char_skill_burst: 10,
        'party.danica_storm_anchor': true,
        'party.danica_rite_to_cleanse_the_world': true,
        'party.danica_constellation_1': true,
        'party.danica_constellation_3': true,
        'party.danica_c2_raise_a_chorus': true,
        'party.danica_c6_storm_anchor': true,
        'party.danica_c6_royal_guard': true,
    });

    const {data} = evalBuild(build);
    expect(data.settings.allowed_stellarconduct).toBe(1);
    expect(data.stats.get('stellarconduct_multi')).toBeCloseTo(0.14, 5);
    expect(data.stats.get('enemy_res_electro')).toBeCloseTo(-0.30, 5);
    expect(data.stats.get('enemy_res_cryo')).toBeCloseTo(-0.30, 5);
    // Lv13 ratio = 11.8% * 2 = 23.6% * 3000 = 708 (cap 944)
    expect(data.stats.get('atk')).toBeCloseTo(708, 3);
    expect(data.stats.get('dmg_stellarconduct_special')).toBeCloseTo(0.15, 5);
    // 3000 * 10 / 1000 = 30%
    expect(data.stats.get('dmg_stellarconduct')).toBeCloseTo(0.30, 5);

    const packed = Serializer.pack(build);
    const restored = CalcSet.deserialize(Serializer.unpack(packed));
    expect(evalBuild(restored).data.stats.get('atk')).toBeCloseTo(708, 3);
});
