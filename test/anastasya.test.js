import { CalcSet } from "../src/js/classes/CalcSet";
import { Serializer } from "../src/js/classes/Serializer";
import { Anastasya } from "../src/js/db/Char/Anastasya";
import { DB } from "../src/js/db/DB";
import { Rotation } from "../src/js/db/Features/Rotation";
import { charTalentTables } from "../src/js/db/generated/CharTalentTables";
import { reactionDamageValues } from "../src/js/db/generated/ElementScale";

global.DB = DB;

function makeAnastasyaBuild(opts = {}) {
    const build = new CalcSet();
    build.setChar(Anastasya);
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
    build.setWeapon(DB.Weapons.get('bow').get('HuntersBow'));
    build.setWeaponLevels({level: 1, ascension: 0, refine: 1});
    build.setEnemy(DB.Enemies.getFirst().getFirst());
    build.setEnemyLevels({level: 90});
    if (opts.partyChars) {
        build.setPartyChars(opts.partyChars);
    }
    if (opts.charSettings) {
        build.setCharSettings(opts.charSettings);
    }
    if (opts.buffsSettings) {
        build.setBuffsSettings(opts.buffsSettings);
    }
    return build;
}

function evalBuild(build) {
    const data = build.getBuildData();
    const features = build.getFeatures(data);
    data.applyPostEffects();
    return {data, features};
}

function getActiveFeatureNames(build) {
    const data = build.getBuildData();
    return Object.keys(build.getFeatures(data));
}

test('Anastasya registers identity, L90 stats, and generated skill/rotation IDs', () => {
    expect(DB.Chars.get('Anastasya')).toBe(Anastasya);
    expect(DB.Chars.getById(132)).toBe(Anastasya);
    expect(Anastasya.getId()).toBe(132);
    expect(Anastasya.getGameId()).toEqual([10000149]);
    expect(Anastasya.getElement()).toBe('cryo');
    expect(Anastasya.getWeapon()).toBe('bow');

    expect(charTalentTables.Anastasya.s1_id).toBe(11491);
    expect(charTalentTables.Anastasya.s2_id).toBe(11492);
    expect(charTalentTables.Anastasya.s3_id).toBe(11495);

    const data = makeAnastasyaBuild().getBuildData();
    // Base CD 50% + 38.4% ascension = 88.4%
    expect(data.stats.get('crit_dmg_base')).toBeCloseTo(0.884, 4);
    expect(data.settings.allowed_stellarconduct).toBe(1);
    expect(data.settings.allowed_stellarswirl).toBe(1);

    expect(Rotation.getByName('skill.anastasya_palestar_crown_stellarconduct')).toBe(976);
    expect(Rotation.getByName('burst.anastasya_c6_doom_3_stellarswirl')).toBe(995);
});

test('Blessing of Love vs Honor switches Bow/Palestar Crown and Blessed Spear/Doom features with Radiance priority', () => {
    // Default (Love, no Radiance)
    const loveIdle = makeAnastasyaBuild();
    const loveIdleNames = getActiveFeatureNames(loveIdle);
    expect(loveIdleNames).toContain('attack.aimed');
    expect(loveIdleNames).toContain('skill.anastasya_palestar_crown_cryo');
    expect(loveIdleNames).not.toContain('skill.anastasya_palestar_crown_stellarconduct');
    expect(loveIdleNames).toContain('burst.anastasya_triumph_stellarconduct');
    expect(loveIdleNames).not.toContain('burst.anastasya_evernight_stellarconduct');
    expect(loveIdle.getFeatureByName('skill.anastasya_palestar_crown_cryo').hits).toBe(2);

    // Love + Radiance: Stellar Swirl
    const loveSwirl = makeAnastasyaBuild({
        charSettings: {anastasya_radiance_stellarswirl: true},
    });
    expect(loveSwirl.getFeatureByName('skill.anastasya_palestar_crown_cryo').hits || 1).toBe(1);
    expect(loveSwirl.getFeatureByName('skill.anastasya_palestar_crown_stellarswirl')).toBeTruthy();
    expect(loveSwirl.getFeatureByName('burst.anastasya_triumph_stellarswirl')).toBeTruthy();
    expect(loveSwirl.getFeatureByName('burst.anastasya_triumph_stellarconduct')).toBeNull();

    // Radiance priority: Polestar Field overrides Stellar Swirl
    const loveBoth = makeAnastasyaBuild({
        charSettings: {anastasya_radiance_stellarswirl: true},
        buffsSettings: {polestar_field: true},
    });
    expect(loveBoth.getFeatureByName('skill.anastasya_palestar_crown_stellarconduct')).toBeTruthy();
    expect(loveBoth.getFeatureByName('skill.anastasya_palestar_crown_stellarswirl')).toBeNull();

    // Honor mode: Blessed Spear replaces Bow NAs & hides Aimed Shot; Radiance splits final hit
    const honorIdle = makeAnastasyaBuild({
        charSettings: {anastasya_blessing: 'honor'},
    });
    expect(honorIdle.getFeatureByName('attack.aimed')).toBeNull();
    expect(honorIdle.getFeatureByName('attack.normal_hit_1').element).toBe('cryo');
    expect(honorIdle.getFeatureByName('attack.normal_hit_2').hits).toBe(2);
    expect(honorIdle.getFeatureByName('attack.normal_hit_4').hits).toBe(3);
    expect(honorIdle.getFeatureByName('burst.anastasya_doom_1_cryo').damageType).toBe('skill');

    const honorConduct = makeAnastasyaBuild({
        charSettings: {anastasya_blessing: 'honor'},
        buffsSettings: {polestar_field: true},
    });
    expect(honorConduct.getFeatureByName('attack.normal_hit_1')).toBeNull();
    expect(honorConduct.getFeatureByName('attack.anastasya_spear_hit_1_stellarconduct')).toBeTruthy();
    expect(honorConduct.getFeatureByName('attack.normal_hit_2').hits || 1).toBe(1);
    expect(honorConduct.getFeatureByName('attack.anastasya_spear_hit_2_stellarconduct')).toBeTruthy();
    expect(honorConduct.getFeatureByName('attack.normal_hit_4').hits).toBe(2);
    expect(honorConduct.getFeatureByName('attack.anastasya_spear_hit_4_stellarconduct')).toBeTruthy();
});

test('C2 Honor ×1.3 stacks multiplicatively with C6 Honor Doom 3-Hit ×2.5, and C6 Love Triumph is ×2.0', () => {
    const honorC0 = makeAnastasyaBuild({
        constellation: 0,
        charSettings: {anastasya_blessing: 'honor'},
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const honorC2 = makeAnastasyaBuild({
        constellation: 2,
        charSettings: {anastasya_blessing: 'honor', anastasya_c2: true},
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    // C2 also adds 5% Elevation always, so compare ratio removing the 1.05 elevation factor
    const spearC0 = evalBuild(honorC0).features['attack.anastasya_spear_hit_1_stellarconduct'].normal;
    const spearC2 = evalBuild(honorC2).features['attack.anastasya_spear_hit_1_stellarconduct'].normal;
    expect(spearC2 / (spearC0 * 1.05)).toBeCloseTo(1.3, 5);
    expect(evalBuild(honorC2).data.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0, 5);

    const doom1CryoC0 = evalBuild(honorC0).features['burst.anastasya_doom_1_cryo'].normal;
    const doom1CryoC2 = evalBuild(honorC2).features['burst.anastasya_doom_1_cryo'].normal;
    expect(doom1CryoC2 / doom1CryoC0).toBeCloseTo(1.3, 5);

    // C6 Honor Doom 3-Hit: ×2.5 over normal Doom 3-Hit (both get C2 ×1.3 when active)
    const honorC6 = makeAnastasyaBuild({
        constellation: 6,
        charSettings: {
            anastasya_blessing: 'honor',
            anastasya_c2: true,
            anastasya_c6: true,
        },
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {data: honorC6Data, features: honorC6Features} = evalBuild(honorC6);
    expect(honorC6Features['burst.anastasya_c6_doom_3_stellarconduct'].normal
        / honorC6Features['burst.anastasya_doom_3_stellarconduct'].normal).toBeCloseTo(2.5, 5);
    // Elevation at C6 Honor: 5% (C2) + 20% (C6 Honor) = 25%, and Love C2 CD does not apply
    expect(honorC6Data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.25, 5);
    expect(honorC6Data.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0, 5);

    // C2 and C6 each expose only a single visible condition (no duplicate Love/Honor toggles)
    const visibleConstConds = Anastasya.constellation.getConditions(6).filter((c) => c.getType() && !c.params.isHidden);
    expect(visibleConstConds.filter((c) => c.params.info?.constellation === 2).map((c) => c.getName())).toEqual(['anastasya_c2']);
    expect(visibleConstConds.filter((c) => c.params.info?.constellation === 6).map((c) => c.getName())).toEqual(['anastasya_c6']);

    // Honor C6 build round-trips serialization with unified C2/C6 toggles
    const restoredHonorC6 = CalcSet.deserialize(Serializer.unpack(Serializer.pack(honorC6)));
    expect(evalBuild(restoredHonorC6).data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.25, 5);

    // C6 Love Triumph: ×2.0 over normal Triumph; Elevation: 5% (C2) + 10% (C6 Love) = 15%
    const loveC6 = makeAnastasyaBuild({
        constellation: 6,
        charSettings: {
            anastasya_blessing: 'love',
            anastasya_to_the_new_world: true,
            anastasya_c2: true,
            anastasya_c6: true,
        },
        buffsSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {data: loveData, features: loveFeatures} = evalBuild(loveC6);
    // Lv13 (10 + C3 3) Love Burst bonus = 35.4%
    expect(loveData.stats.get('dmg_stellarglimmer')).toBeCloseTo(0.354, 5);
    expect(loveData.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0.50, 5);
    expect(loveData.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.15, 5);

    expect(loveFeatures['burst.anastasya_c6_triumph_stellarconduct'].normal
        / loveFeatures['burst.anastasya_triumph_stellarconduct'].normal).toBeCloseTo(2.0, 5);
});

test('A1/C1/C4 Accolades and Sealing compute exact BinOutput bonuses for self and party', () => {
    // 4-char team: Anastasya (Cryo) + Rosaria (Cryo) + Danica (Electro) + Kazuha (Anemo)
    const party3 = [
        DB.Chars.get('Rosaria').getId(),
        DB.Chars.get('Danica').getId(),
        DB.Chars.get('Kazuha').getId(),
    ];

    // Self C0: unsealed = 12% CD, self_sealed = 0, others_sealed = 48% CD
    const selfUnsealedC0 = makeAnastasyaBuild({
        constellation: 0,
        partyChars: party3,
        charSettings: {anastasya_accolades: true},
    }).getBuildData().stats;
    expect(selfUnsealedC0.get('crit_dmg')).toBeCloseTo(0.12, 5);

    const selfSealedC0 = makeAnastasyaBuild({
        constellation: 0,
        partyChars: party3,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'self_sealed'},
    }).getBuildData().stats;
    expect(selfSealedC0.get('crit_dmg')).toBeCloseTo(0, 5);

    const selfOthersSealedC0 = makeAnastasyaBuild({
        constellation: 0,
        partyChars: party3,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'others_sealed'},
    }).getBuildData().stats;
    expect(selfOthersSealedC0.get('crit_dmg')).toBeCloseTo(0.48, 5);

    // Self C1 + C4: self_sealed retains own base (12*1.3=15.6% CD, 15*1.3=19.5% ATK)
    const selfSealedC4 = makeAnastasyaBuild({
        constellation: 4,
        partyChars: party3,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'self_sealed'},
    }).getBuildData().stats;
    expect(selfSealedC4.get('crit_dmg')).toBeCloseTo(0.156, 5);
    expect(selfSealedC4.get('atk_percent')).toBeCloseTo(0.195, 5);
    expect(selfSealedC4.get('mastery')).toBeCloseTo(0, 5);

    // Self others_sealed (Anastasya + 1 Cryo + 2 non-Cryo) at C4:
    // CD = 48 * 1.3 = 62.4%, ATK = 30 * 1.3 = 39%, EM = 120 * 1.3 = 156
    const selfOthersC4 = makeAnastasyaBuild({
        constellation: 4,
        partyChars: party3,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'others_sealed'},
    }).getBuildData().stats;
    expect(selfOthersC4.get('crit_dmg')).toBeCloseTo(0.624, 5);
    expect(selfOthersC4.get('atk_percent')).toBeCloseTo(0.39, 5);
    expect(selfOthersC4.get('mastery')).toBeCloseTo(156, 4);

    // Party helper (compare delta against baseline without Accolades so ascension stats cancel out)
    const makePartyTarget = (charName, partyIds, buffOpts) => {
        const b = new CalcSet();
        b.setChar(DB.Chars.get(charName));
        b.setCharLevels({level: 90, ascension: 6, constellation: 0});
        b.setWeapon(DB.Weapons.get(DB.Chars.get(charName).getWeapon()).getFirst());
        b.setEnemy(DB.Enemies.getFirst().getFirst());
        b.setPartyChars(partyIds);
        b.setBuffsSettings(buffOpts);
        return b.getBuildData().stats;
    };

    const nonCryoBase = makePartyTarget('Kazuha', [
        Anastasya.getId(),
        DB.Chars.get('Rosaria').getId(),
        DB.Chars.get('Danica').getId(),
    ], {});
    const nonCryoPartyC0 = makePartyTarget('Kazuha', [
        Anastasya.getId(),
        DB.Chars.get('Rosaria').getId(),
        DB.Chars.get('Danica').getId(),
    ], {
        'party.anastasya_accolades': true,
        'party.anastasya_sealing_state': 'anastasya_sealed',
    });
    // C0: (12 + 12/3) = 16% CD
    expect(nonCryoPartyC0.get('crit_dmg') - nonCryoBase.get('crit_dmg')).toBeCloseTo(0.16, 5);
    expect(nonCryoPartyC0.get('atk_percent') - nonCryoBase.get('atk_percent')).toBeCloseTo(0, 5);

    const nonCryoPartyC4 = makePartyTarget('Kazuha', [
        Anastasya.getId(),
        DB.Chars.get('Rosaria').getId(),
        DB.Chars.get('Danica').getId(),
    ], {
        'party.anastasya_accolades': true,
        'party.anastasya_sealing_state': 'anastasya_sealed',
        'party.anastasya_constellation_1': true,
        'party.anastasya_constellation_4': true,
    });
    // C1+C4 non-Cryo in 4-char team: CD = 24*1.3=31.2%, ATK = 15*1.3=19.5%, EM = 60*1.3=78
    expect(nonCryoPartyC4.get('crit_dmg') - nonCryoBase.get('crit_dmg')).toBeCloseTo(0.312, 5);
    expect(nonCryoPartyC4.get('atk_percent') - nonCryoBase.get('atk_percent')).toBeCloseTo(0.195, 5);
    expect(nonCryoPartyC4.get('mastery') - nonCryoBase.get('mastery')).toBeCloseTo(78, 4);

    // Cryo teammate (Rosaria) in 4-char team at C1+C4: CD = 31.2%, ATK = (15 + 15)*1.3 = 39%, EM = 0
    const cryoBase = makePartyTarget('Rosaria', [
        Anastasya.getId(),
        DB.Chars.get('Kazuha').getId(),
        DB.Chars.get('Danica').getId(),
    ], {});
    const cryoPartyC4 = makePartyTarget('Rosaria', [
        Anastasya.getId(),
        DB.Chars.get('Kazuha').getId(),
        DB.Chars.get('Danica').getId(),
    ], {
        'party.anastasya_accolades': true,
        'party.anastasya_sealing_state': 'anastasya_sealed',
        'party.anastasya_constellation_1': true,
        'party.anastasya_constellation_4': true,
    });
    expect(cryoPartyC4.get('crit_dmg') - cryoBase.get('crit_dmg')).toBeCloseTo(0.312, 5);
    expect(cryoPartyC4.get('atk_percent') - cryoBase.get('atk_percent')).toBeCloseTo(0.39, 5);
    expect(cryoPartyC4.get('mastery') - cryoBase.get('mastery')).toBeCloseTo(0, 4);
});

test('A4 Lament for the Lost raises Stellar Swirl base reaction multiplier by 10% and promotes Vortex to Level 2', () => {
    const preA4 = makeAnastasyaBuild({
        level: 70,
        ascension: 3,
        charSettings: {anastasya_radiance_stellarswirl: true},
    });
    const postA4 = makeAnastasyaBuild({
        level: 70,
        ascension: 4,
        charSettings: {anastasya_radiance_stellarswirl: true},
    });

    // Vortex Level 1 before A4 (0 triggers), immediately Level 2 at A4+ (even at 0 triggers)
    expect(preA4.getFeatureByName('reaction.stellarswirl_vortex_1_contribution')).toBeTruthy();
    expect(preA4.getFeatureByName('reaction.stellarswirl_vortex_2_contribution')).toBeNull();
    expect(postA4.getFeatureByName('reaction.stellarswirl_vortex_1_contribution')).toBeNull();
    expect(postA4.getFeatureByName('reaction.stellarswirl_vortex_2_contribution')).toBeTruthy();

    // Party A4 toggle on Vesna: direct Stellar Swirl and Vortex/Anemo reactions all multiply by 1.1
    const makeVesnaWithAnastasya = (a4On) => {
        const b = new CalcSet();
        b.setChar(DB.Chars.get('Vesna'));
        b.setCharLevels({level: 90, ascension: 6, constellation: 0});
        b.setWeapon(DB.Weapons.get('sword').get('DullBlade'));
        b.setEnemy(DB.Enemies.getFirst().getFirst());
        b.setEnemyLevels({level: 90});
        b.setPartyChars([Anastasya.getId()]);
        b.setCharSettings({vesna_radiance_stellarswirl: true});
        b.setBuffsSettings({
            anastasya_atk_total: 2000,
            stellarswirl_vortex_triggers: 3,
            'party.anastasya_lament_for_the_lost': a4On,
        });
        return b;
    };

    const withoutA4 = evalBuild(makeVesnaWithAnastasya(false));
    const withA4 = evalBuild(makeVesnaWithAnastasya(true));

    expect(withA4.features['burst.vesna_for_the_tsaritsa_stellar'].normal
        / withoutA4.features['burst.vesna_for_the_tsaritsa_stellar'].normal).toBeCloseTo(1.1, 5);
    expect(withA4.features['reaction.stellarswirl_vortex_2_contribution'].normal
        / withoutA4.features['reaction.stellarswirl_vortex_2_contribution'].normal).toBeCloseTo(1.1, 5);
    expect(withA4.features['reaction.stellarswirl_anemo_contribution'].normal
        / withoutA4.features['reaction.stellarswirl_anemo_contribution'].normal).toBeCloseTo(1.1, 5);
    expect(withA4.features['reaction.stellarswirl_anemo_contribution'].normal)
        .toBeGreaterThan(reactionDamageValues.getValue(90) * 0.75 * 0.6);
});

test('Anastasya partyData applies Jubilee, Love Burst, C2, and C6 Love (not Honor 20%) + round-trips serialization', () => {
    const build = new CalcSet();
    build.setChar(DB.Chars.get('Vesna'));
    build.setCharLevels({level: 90, ascension: 6, constellation: 0});
    build.setWeapon(DB.Weapons.get('sword').get('DullBlade'));
    build.setEnemy(DB.Enemies.getFirst().getFirst());
    build.setPartyChars([Anastasya.getId()]);
    build.setBuffsSettings({
        anastasya_atk_total: 2000,
        anastasya_char_skill_burst: 10,
        'party.anastasya_to_the_new_world': true,
        'party.anastasya_constellation_2': true,
        'party.anastasya_c2_love': true,
        'party.anastasya_constellation_3': true,
        'party.anastasya_c6_love': true,
    });

    const {data} = evalBuild(build);
    expect(data.stats.get('stellarglimmer_multi')).toBeCloseTo(0.14, 5);
    expect(data.stats.get('dmg_stellarglimmer')).toBeCloseTo(0.354, 5);
    expect(data.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0.50, 5);
    // 5% (C2) + 10% (C6 Love) = 15% (Honor 20% is self-only)
    expect(data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.15, 5);

    const packed = Serializer.pack(build);
    const restored = CalcSet.deserialize(Serializer.unpack(packed));
    expect(evalBuild(restored).data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.15, 5);
});
