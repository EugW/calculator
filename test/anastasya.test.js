import { CalcSet } from "../src/js/classes/CalcSet";
import { Serializer } from "../src/js/classes/Serializer";
import { Team } from "../src/js/classes/Team";
import { Anastasya } from "../src/js/db/Char/Anastasya";
import { DB } from "../src/js/db/DB";
import { Rotation } from "../src/js/db/Features/Rotation";
import { charTalentTables } from "../src/js/db/generated/CharTalentTables";
import { reactionDamageValues } from "../src/js/db/generated/ElementScale";
import { makeBuild } from "./support/team";

global.DB = DB;

function makeAnastasyaTeam(opts = {}) {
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
    if (opts.charSettings) {
        build.setCharSettings(opts.charSettings);
    }
    if (opts.buffsSettings) {
        build.setBuffsSettings(opts.buffsSettings);
    }
    const team = Team.fromMember(build);
    team.enemy.set(DB.Enemies.getFirst().getFirst());
    team.enemy.setLevels({level: 90});
    if (opts.teammates) {
        opts.teammates.forEach((charName, index) => {
            team.setMember(index + 1, makeBuild(charName));
        });
    }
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

    const data = makeAnastasyaTeam().build.getBuildData();
    // Base CD 50% + 38.4% ascension = 88.4%
    expect(data.stats.get('crit_dmg_base')).toBeCloseTo(0.884, 4);
    expect(data.settings.allowed_stellarconduct).toBe(1);
    expect(data.settings.allowed_stellarswirl).toBe(1);

    expect(Rotation.getByName('skill.anastasya_palestar_crown_stellarconduct')).toBe(976);
    expect(Rotation.getByName('burst.anastasya_c6_doom_3_stellarswirl')).toBe(995);
});

test('Blessing of Love vs Honor switches Bow/Palestar Crown and Blessed Spear/Doom features with Radiance priority', () => {
    // Default (Love, no Radiance)
    const {build: loveIdle} = makeAnastasyaTeam();
    const loveIdleNames = getActiveFeatureNames(loveIdle);
    expect(loveIdleNames).toContain('attack.aimed');
    expect(loveIdleNames).toContain('skill.anastasya_palestar_crown_cryo');
    expect(loveIdleNames).not.toContain('skill.anastasya_palestar_crown_stellarconduct');
    expect(loveIdleNames).toContain('burst.anastasya_triumph_stellarconduct');
    expect(loveIdleNames).not.toContain('burst.anastasya_evernight_stellarconduct');
    expect(loveIdle.getFeatureByName('skill.anastasya_palestar_crown_cryo').hits).toBe(2);

    // Love + Radiance: Stellar Swirl
    const {build: loveSwirl} = makeAnastasyaTeam({
        charSettings: {anastasya_radiance_stellarswirl: true},
    });
    expect(loveSwirl.getFeatureByName('skill.anastasya_palestar_crown_cryo').hits || 1).toBe(1);
    expect(loveSwirl.getFeatureByName('skill.anastasya_palestar_crown_stellarswirl')).toBeTruthy();
    expect(loveSwirl.getFeatureByName('burst.anastasya_triumph_stellarswirl')).toBeTruthy();
    expect(loveSwirl.getFeatureByName('burst.anastasya_triumph_stellarconduct')).toBeNull();

    // Radiance priority: Polestar Field overrides Stellar Swirl
    const {build: loveBoth} = makeAnastasyaTeam({
        charSettings: {anastasya_radiance_stellarswirl: true},
        teamSettings: {polestar_field: true},
    });
    expect(loveBoth.getFeatureByName('skill.anastasya_palestar_crown_stellarconduct')).toBeTruthy();
    expect(loveBoth.getFeatureByName('skill.anastasya_palestar_crown_stellarswirl')).toBeNull();

    // Honor mode: Blessed Spear replaces Bow NAs & hides Aimed Shot; Radiance splits final hit
    const {build: honorIdle} = makeAnastasyaTeam({
        charSettings: {anastasya_blessing: 'honor'},
    });
    expect(honorIdle.getFeatureByName('attack.aimed')).toBeNull();
    expect(honorIdle.getFeatureByName('attack.normal_hit_1').element).toBe('cryo');
    expect(honorIdle.getFeatureByName('attack.normal_hit_2').hits).toBe(2);
    expect(honorIdle.getFeatureByName('attack.normal_hit_4').hits).toBe(3);
    expect(honorIdle.getFeatureByName('burst.anastasya_doom_1_cryo').damageType).toBe('skill');

    const {build: honorConduct} = makeAnastasyaTeam({
        charSettings: {anastasya_blessing: 'honor'},
        teamSettings: {polestar_field: true},
    });
    expect(honorConduct.getFeatureByName('attack.normal_hit_1')).toBeNull();
    expect(honorConduct.getFeatureByName('attack.anastasya_spear_hit_1_stellarconduct')).toBeTruthy();
    expect(honorConduct.getFeatureByName('attack.normal_hit_2').hits || 1).toBe(1);
    expect(honorConduct.getFeatureByName('attack.anastasya_spear_hit_2_stellarconduct')).toBeTruthy();
    expect(honorConduct.getFeatureByName('attack.normal_hit_4').hits).toBe(2);
    expect(honorConduct.getFeatureByName('attack.anastasya_spear_hit_4_stellarconduct')).toBeTruthy();
});

test('C2 Honor ×1.3 stacks multiplicatively with C6 Honor Doom 3-Hit ×2.5, and C6 Love Triumph is ×2.0', () => {
    const {build: honorC0} = makeAnastasyaTeam({
        constellation: 0,
        charSettings: {anastasya_blessing: 'honor'},
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {build: honorC2} = makeAnastasyaTeam({
        constellation: 2,
        charSettings: {anastasya_blessing: 'honor', anastasya_c2: true},
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    // C2 also adds 5% Elevation always, so compare ratio removing the 1.05 elevation factor
    const spearC0 = evalMember(honorC0).features['attack.anastasya_spear_hit_1_stellarconduct'].normal;
    const spearC2 = evalMember(honorC2).features['attack.anastasya_spear_hit_1_stellarconduct'].normal;
    expect(spearC2 / (spearC0 * 1.05)).toBeCloseTo(1.3, 5);
    expect(evalMember(honorC2).data.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0, 5);

    const doom1CryoC0 = evalMember(honorC0).features['burst.anastasya_doom_1_cryo'].normal;
    const doom1CryoC2 = evalMember(honorC2).features['burst.anastasya_doom_1_cryo'].normal;
    expect(doom1CryoC2 / doom1CryoC0).toBeCloseTo(1.3, 5);

    // C6 Honor Doom 3-Hit: ×2.5 over normal Doom 3-Hit (both get C2 ×1.3 when active)
    const {build: honorC6} = makeAnastasyaTeam({
        constellation: 6,
        charSettings: {
            anastasya_blessing: 'honor',
            anastasya_c2: true,
            anastasya_c6: true,
        },
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {data: honorC6Data, features: honorC6Features} = evalMember(honorC6);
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
    Team.fromMember(restoredHonorC6);
    expect(evalMember(restoredHonorC6).data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.25, 5);

    // C6 Love Triumph: ×2.0 over normal Triumph; Elevation: 5% (C2) + 10% (C6 Love) = 15%
    const {build: loveC6} = makeAnastasyaTeam({
        constellation: 6,
        charSettings: {
            anastasya_blessing: 'love',
            anastasya_to_the_new_world: true,
            anastasya_c2: true,
            anastasya_c6: true,
        },
        teamSettings: {polestar_field: true, polestar_included_hits: 0},
    });
    const {data: loveData, features: loveFeatures} = evalMember(loveC6);
    // Lv13 (10 + C3 3) Love Burst bonus = 35.4%
    expect(loveData.stats.get('dmg_stellarglimmer')).toBeCloseTo(0.354, 5);
    expect(loveData.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0.50, 5);
    expect(loveData.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.15, 5);

    expect(loveFeatures['burst.anastasya_c6_triumph_stellarconduct'].normal
        / loveFeatures['burst.anastasya_triumph_stellarconduct'].normal).toBeCloseTo(2.0, 5);
});

test('A1/C1/C4 Accolades and Sealing compute exact BinOutput bonuses for Anastasya and teammates', () => {
    // 4-char team: Anastasya (Cryo) + Rosaria (Cryo) + Danica (Electro) + Kazuha (Anemo)
    const teammates = ['Rosaria', 'Danica', 'Kazuha'];

    // Baseline without Accolades (to measure pure Accolades deltas on teammates cleanly)
    const {team: baseTeam} = makeAnastasyaTeam({constellation: 0, teammates});
    const rosariaBase = evalMember(baseTeam.getMember(1)).data.stats;
    const kazuhaBase = evalMember(baseTeam.getMember(3)).data.stats;

    // C0: unsealed = 12% CD for everyone
    const {team: tUnsealedC0} = makeAnastasyaTeam({
        constellation: 0,
        teammates,
        charSettings: {anastasya_accolades: true},
    });
    expect(evalMember(tUnsealedC0.getMember(0)).data.stats.get('crit_dmg')).toBeCloseTo(0.12, 5);
    expect(evalMember(tUnsealedC0.getMember(1)).data.stats.get('crit_dmg') - rosariaBase.get('crit_dmg')).toBeCloseTo(0.12, 5);
    expect(evalMember(tUnsealedC0.getMember(3)).data.stats.get('crit_dmg') - kazuhaBase.get('crit_dmg')).toBeCloseTo(0.12, 5);

    // C0: self_sealed = 0 for Anastasya, 12 + 12/3 = 16% CD for each teammate
    const {team: tSelfSealedC0} = makeAnastasyaTeam({
        constellation: 0,
        teammates,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'self_sealed'},
    });
    expect(evalMember(tSelfSealedC0.getMember(0)).data.stats.get('crit_dmg')).toBeCloseTo(0, 5);
    expect(evalMember(tSelfSealedC0.getMember(3)).data.stats.get('crit_dmg') - kazuhaBase.get('crit_dmg')).toBeCloseTo(0.16, 5);
    expect(evalMember(tSelfSealedC0.getMember(3)).data.stats.get('atk_percent') - kazuhaBase.get('atk_percent')).toBeCloseTo(0, 5);

    // C0: others_sealed = 48% CD for Anastasya, 0 for teammates
    const {team: tOthersSealedC0} = makeAnastasyaTeam({
        constellation: 0,
        teammates,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'others_sealed'},
    });
    expect(evalMember(tOthersSealedC0.getMember(0)).data.stats.get('crit_dmg')).toBeCloseTo(0.48, 5);
    expect(evalMember(tOthersSealedC0.getMember(3)).data.stats.get('crit_dmg') - kazuhaBase.get('crit_dmg')).toBeCloseTo(0, 5);

    // C4 (includes C1): self_sealed
    const {team: tSelfSealedC4} = makeAnastasyaTeam({
        constellation: 4,
        teammates,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'self_sealed'},
    });
    // Anastasya retains own base (12*1.3=15.6% CD, 15*1.3=19.5% ATK)
    const anaSelfC4 = evalMember(tSelfSealedC4.getMember(0)).data.stats;
    expect(anaSelfC4.get('crit_dmg')).toBeCloseTo(0.156, 5);
    expect(anaSelfC4.get('atk_percent')).toBeCloseTo(0.195, 5);
    expect(anaSelfC4.get('mastery')).toBeCloseTo(0, 5);
    // Cryo teammate (Rosaria): CD = 24*1.3 = 31.2%, ATK = (15+15)*1.3 = 39%, EM = 0
    const rosSelfC4 = evalMember(tSelfSealedC4.getMember(1)).data.stats;
    expect(rosSelfC4.get('crit_dmg') - rosariaBase.get('crit_dmg')).toBeCloseTo(0.312, 5);
    expect(rosSelfC4.get('atk_percent') - rosariaBase.get('atk_percent')).toBeCloseTo(0.39, 5);
    expect(rosSelfC4.get('mastery') - rosariaBase.get('mastery')).toBeCloseTo(0, 4);
    // Non-Cryo teammate (Kazuha): CD = 24*1.3 = 31.2%, ATK = 15*1.3 = 19.5%, EM = 60*1.3 = 78
    const kazSelfC4 = evalMember(tSelfSealedC4.getMember(3)).data.stats;
    expect(kazSelfC4.get('crit_dmg') - kazuhaBase.get('crit_dmg')).toBeCloseTo(0.312, 5);
    expect(kazSelfC4.get('atk_percent') - kazuhaBase.get('atk_percent')).toBeCloseTo(0.195, 5);
    expect(kazSelfC4.get('mastery') - kazuhaBase.get('mastery')).toBeCloseTo(78, 4);

    // C4: others_sealed (Anastasya + 1 Cryo + 2 non-Cryo)
    const {team: tOthersSealedC4} = makeAnastasyaTeam({
        constellation: 4,
        teammates,
        charSettings: {anastasya_accolades: true, anastasya_sealing_state: 'others_sealed'},
    });
    const anaOthersC4 = evalMember(tOthersSealedC4.getMember(0)).data.stats;
    expect(anaOthersC4.get('crit_dmg')).toBeCloseTo(0.624, 5);
    expect(anaOthersC4.get('atk_percent')).toBeCloseTo(0.39, 5);
    expect(anaOthersC4.get('mastery')).toBeCloseTo(156, 4);
    // Sealed teammates retain their own C1 Accolades * 1.3
    const kazOthersC4 = evalMember(tOthersSealedC4.getMember(3)).data.stats;
    expect(kazOthersC4.get('crit_dmg') - kazuhaBase.get('crit_dmg')).toBeCloseTo(0.156, 5);
    expect(kazOthersC4.get('mastery') - kazuhaBase.get('mastery')).toBeCloseTo(78, 4);
});

test('A4 Lament for the Lost raises Stellar Swirl base reaction multiplier by 10% and promotes Vortex to Level 2 for the team', () => {
    const {build: preA4} = makeAnastasyaTeam({
        level: 70,
        ascension: 3,
        charSettings: {anastasya_radiance_stellarswirl: true},
    });
    const {build: postA4} = makeAnastasyaTeam({
        level: 70,
        ascension: 4,
        charSettings: {anastasya_radiance_stellarswirl: true},
    });

    // Vortex Level 1 before A4 (0 triggers), immediately Level 2 at A4+ (even at 0 triggers)
    expect(preA4.getFeatureByName('reaction.stellarswirl_vortex_1_contribution')).toBeTruthy();
    expect(preA4.getFeatureByName('reaction.stellarswirl_vortex_2_contribution')).toBeNull();
    expect(postA4.getFeatureByName('reaction.stellarswirl_vortex_1_contribution')).toBeNull();
    expect(postA4.getFeatureByName('reaction.stellarswirl_vortex_2_contribution')).toBeTruthy();

    // Team A4 delivery to Vesna: direct Stellar Swirl and Vortex/Anemo reactions all multiply by 1.1
    const makeVesnaWithAnastasya = (ascension) => {
        const vesna = makeBuild('Vesna');
        vesna.setWeapon(DB.Weapons.get('sword').get('DullBlade'));
        vesna.setCharSettings({vesna_radiance_stellarswirl: true});

        const anastasya = makeBuild('Anastasya');
        anastasya.setCharLevels({level: 70, ascension, constellation: 0});
        anastasya.setBuffsSettings({'custom_buffs.atk': 2000});

        const team = Team.fromMember(vesna);
        team.setMember(1, anastasya);
        team.enemy.set(DB.Enemies.getFirst().getFirst());
        team.enemy.setLevels({level: 90});
        team.modifySettings({stellarswirl_vortex_triggers: 3});
        return vesna;
    };

    const withoutA4 = evalMember(makeVesnaWithAnastasya(3));
    const withA4 = evalMember(makeVesnaWithAnastasya(4));

    expect(withA4.features['burst.vesna_for_the_tsaritsa_stellar'].normal
        / withoutA4.features['burst.vesna_for_the_tsaritsa_stellar'].normal).toBeCloseTo(1.1, 5);
    expect(withA4.features['reaction.stellarswirl_vortex_2_contribution'].normal
        / withoutA4.features['reaction.stellarswirl_vortex_2_contribution'].normal).toBeCloseTo(1.1, 5);
    expect(withA4.features['reaction.stellarswirl_anemo_contribution'].normal
        / withoutA4.features['reaction.stellarswirl_anemo_contribution'].normal).toBeCloseTo(1.1, 5);
    expect(withA4.features['reaction.stellarswirl_anemo_contribution'].normal)
        .toBeGreaterThan(reactionDamageValues.getValue(90) * 0.75 * 0.6);
});

test('Anastasya delivers Jubilee, Love Burst, C2, and C6 Love (not Honor 20%) to teammates + round-trips team serialization', () => {
    const vesna = makeBuild('Vesna');
    vesna.setWeapon(DB.Weapons.get('sword').get('DullBlade'));

    const anastasya = makeBuild('Anastasya');
    anastasya.setCharLevels({level: 90, ascension: 6, constellation: 6});
    anastasya.setCharSkills({attack: 10, elemental: 10, burst: 10});
    anastasya.setBuffsSettings({'custom_buffs.atk': 2000});
    anastasya.setCharSettings({
        anastasya_blessing: 'love',
        anastasya_to_the_new_world: true,
        anastasya_c2: true,
        anastasya_c6: true,
    });

    const team = Team.fromMember(vesna);
    team.setMember(1, anastasya);
    team.enemy.set(DB.Enemies.getFirst().getFirst());

    const {data} = evalMember(vesna);
    // 14% from Vesna's own Jubilee (or capped) + 14% from Anastasya's Jubilee -> check Anastasya's contribution
    expect(data.stats.get('stellarglimmer_multi')).toBeGreaterThanOrEqual(0.14);
    expect(data.stats.get('dmg_stellarglimmer')).toBeCloseTo(0.354, 5);
    expect(data.stats.get('crit_dmg_stellarglimmer')).toBeCloseTo(0.50, 5);
    // 5% (C2) + 10% (C6 Love) = 15%
    expect(data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.15, 5);

    // Switching Anastasya to Honor C6: teammates keep C2 5% elevation, do NOT receive Honor's self-only 20%
    anastasya.setCharSettings({
        anastasya_blessing: 'honor',
        anastasya_c6: true,
    });
    expect(evalMember(vesna).data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.05, 5);
    expect(evalMember(anastasya).data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.25, 5);

    // Team round-trip serialization
    anastasya.setCharSettings({
        anastasya_blessing: 'love',
        anastasya_to_the_new_world: true,
        anastasya_c2: true,
        anastasya_c6: true,
    });
    const restored = Team.deserialize(Serializer.unpack(Serializer.pack(team)));
    expect(restored).not.toBeNull();
    expect(evalMember(restored.getMember(0)).data.stats.get('dmg_stellarglimmer_special')).toBeCloseTo(0.15, 5);
});
