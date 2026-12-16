import { CalcSet } from "../src/js/classes/CalcSet";
import { createCustomHitFromFeature, evaluateCustomTermPreview } from "../src/js/classes/Feature2/CustomHit";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import { getFeatureTitleInfo } from "../src/js/ui/FeatureTitle";

global.DB = DB;

function makeBuild(charName) {
    const build = new CalcSet();
    const char = charName ? DB.Chars.get(charName) : DB.Chars.getFirst();

    build.setChar(char);
    build.setCharLevels({ level: 90, ascension: 6, constellation: 0 });
    build.setCharSkills({ attack: 9, elemental: 9, burst: 9 });
    build.setWeapon(DB.Weapons.get(char.weapon).getFirst());
    build.setWeaponLevels({ level: 90, ascension: 6, refine: 1 });

    const team = Team.fromMember(build);
    team.enemy.set(DB.Enemies.getFirst().getFirst());
    team.enemy.setLevels({ level: 90 });

    return build;
}

test("standard dual-scaling custom hit matches Alhaitham Rush damage formula", () => {
    const build = makeBuild("Alhaitham");
    build.modifyBuffsSettings({
        "custom_buffs.atk": 500,
        "custom_buffs.mastery": 400,
        "custom_buffs.crit_rate": 50,
        "custom_buffs.crit_dmg": 100,
        "custom_buffs.dmg_dendro": 46.6,
    });

    const buildData = build.getBuildData();
    const skill = build.getFeatureByName("skill.alhaitham_rush_dmg", buildData);
    const expected = skill.getResult(buildData)["skill.alhaitham_rush_dmg"];

    const copied = createCustomHitFromFeature(skill, buildData, 1);
    const added = build.addCustomHit(copied);
    const actual = build.getFeatureResultByName(added.getFeatureName());

    expect(copied.multipliers).toHaveLength(2);
    expect(copied.multipliers[0].scaling).toBe("atk*");
    expect(copied.multipliers[1].scaling).toBe("mastery*");
    expect(Math.abs(actual.normal - expected.normal) / expected.normal).toBeLessThan(0.0005);
    expect(Math.abs(actual.crit - expected.crit) / expected.crit).toBeLessThan(0.0005);
    expect(Math.abs(actual.average - expected.average) / expected.average).toBeLessThan(0.0005);
});

test("multiscaling supports normalized percentage stats, multiplicative secondary stat, threshold, cap, and bonus stats", () => {
    const build = makeBuild("Amber");
    build.modifyBuffsSettings({
        "custom_buffs.atk": 1000,
        "custom_buffs.recharge": 150, // Total ER = 250% (100% base + 150%)
        "custom_buffs.healing": 40,   // 40% Healing Bonus -> 0.40 secondary factor
    });

    // Pure True DMG hit (ignoreDef + ignoreRes + no crit) to verify exact Base DMG math
    const hit = build.addCustomHit({
        title: "Multi Test",
        formulaType: "damage",
        damageType: "none",
        element: "phys",
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: false,
        multipliers: [
            // Row 1: 200% of ER above 100%, capped at 250 -> min(2.0 * (250 - 100), 250) = min(300, 250) = 250
            { scaling: "recharge*", value: 200, exceedStatValue: 100, capValue: 250 },
            // Row 2: 50% of Bonus ATK * Healing Bonus (0.40) -> 0.5 * bonusAtk * 0.40
            { scaling: "atk_bonus", value: 50, multiplyStat: "healing*" },
            // Row 3: 500 Flat
            { scaling: "flat", value: 500 },
        ],
    });

    const data = build.getBuildData();
    const atkBonus = data.stats.get("atk_base") * data.stats.get("atk_percent") + data.stats.get("atk");
    const expectedRow1 = 250;
    const expectedRow2 = 0.5 * atkBonus * 0.4;
    const expectedRow3 = 500;
    const expectedTotal = expectedRow1 + expectedRow2 + expectedRow3;

    const result = build.getFeatureResultByName(hit.getFeatureName());
    expect(result.noCritValues).toBe(true);
    expect(result.normal).toBeCloseTo(expectedTotal, 4);
    expect(result.crit).toBeCloseTo(expectedTotal, 4);
    expect(result.average).toBeCloseTo(expectedTotal, 4);

    // Per-row live preview matches individual row contributions
    expect(evaluateCustomTermPreview(hit.multipliers[0], 100, data)).toBeCloseTo(expectedRow1, 4);
    expect(evaluateCustomTermPreview(hit.multipliers[1], 100, data)).toBeCloseTo(expectedRow2, 4);
    expect(evaluateCustomTermPreview(hit.multipliers[2], 100, data)).toBeCloseTo(expectedRow3, 4);
});

test("Arlecchino-style Bond of Life multiplicative scaling works via multiplyStat", () => {
    const build = makeBuild("Arlecchino");
    build.setCharSettings({ "common.bond_of_life": 145 });

    const hit = build.addCustomHit({
        formulaType: "damage",
        damageType: "none",
        element: "phys",
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: false,
        multipliers: [
            { scaling: "atk*", value: 200, multiplyStat: "bond_of_life" },
        ],
    });

    const data = build.getBuildData();
    const totalAtk = data.stats.getTotalPercent("atk");
    const result = build.getFeatureResultByName(hit.getFeatureName());

    expect(result.normal).toBeCloseTo(2.0 * totalAtk * 1.45, 3);
});

test("independent baseMultiplier scales hit terms before external flat buffs", () => {
    const build = makeBuild("Amber");
    const xianyun = new CalcSet();
    xianyun.setChar(DB.Chars.get("Xianyun"));
    xianyun.setCharLevels({ level: 90, ascension: 6, constellation: 0 });
    xianyun.setWeapon(DB.Weapons.get("catalyst").getFirst());
    xianyun.setWeaponLevels({ level: 90, ascension: 6, refine: 1 });
    xianyun.setCharSettings({ xianyun_consider_the_adeptus_in_her_realm: true });
    build.team.setMember(1, xianyun);

    // Calibrate Xianyun's total ATK to exactly 3000 so her A4 adds 200% * 3000 = 6000 flat plunge shockwave dmg
    const baseData = xianyun.getBuildData();
    const baseAtk = baseData.stats.getTotalPercent("atk");
    xianyun.modifyBuffsSettings({ "custom_buffs.atk": 3000 - baseAtk });

    const baseHit = build.addCustomHit({
        formulaType: "damage",
        damageType: "plunge",
        element: "pyro",
        plungeShockwave: true,
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: true,
        baseMultiplier: 100,
        multipliers: [{ scaling: "flat", value: 1000 }],
    });

    const scaledHit = build.addCustomHit({
        formulaType: "damage",
        damageType: "plunge",
        element: "pyro",
        plungeShockwave: true,
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: true,
        baseMultiplier: 160,
        multipliers: [{ scaling: "flat", value: 1000 }],
    });

    const noExternalHit = build.addCustomHit({
        formulaType: "damage",
        damageType: "plunge",
        element: "pyro",
        plungeShockwave: true,
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: false,
        baseMultiplier: 160,
        multipliers: [{ scaling: "flat", value: 1000 }],
    });

    const rBase = build.getFeatureResultByName(baseHit.getFeatureName()).normal;
    const rScaled = build.getFeatureResultByName(scaledHit.getFeatureName()).normal;
    const rNoExt = build.getFeatureResultByName(noExternalHit.getFeatureName()).normal;

    // Xianyun A4 adds 200% * 3000 = 6000 flat plunge shockwave dmg
    expect(rBase).toBeCloseTo(1000 + 6000, 2);
    // 160% baseMultiplier multiplies 1000 -> 1600, then + 6000 external = 7600 (NOT 1.6 * 7000)
    expect(rScaled).toBeCloseTo(1600 + 6000, 2);
    expect(rNoExt).toBeCloseTo(1600, 3);
});

test("per-hit bonuses, DEF ignore cap, RES shred, alwaysCrit, and forced reactions compute accurately", () => {
    const build = makeBuild("Amber"); // Pyro character
    build.team.enemy.set(null);
    build.team.enemy.setResistances({
        phys: 10, pyro: 10, hydro: 10, cryo: 10, electro: 10, anemo: 10, geo: 10, dendro: 10,
    });
    build.modifyBuffsSettings({
        "custom_buffs.def_ignore": 70,
        "custom_buffs.mastery": 0,
        "custom_buffs.crit_rate": 10,
        "custom_buffs.crit_dmg": 50,
    });

    const hit = build.addCustomHit({
        formulaType: "damage",
        damageType: "burst",
        element: "char", // Resolves dynamically to Pyro
        reactionMode: "melt", // Forward melt (2.0x) on Pyro
        alwaysCrit: true,
        includeExternalBuffs: false,
        bonusDmg: 50,
        bonusCritDmg: 25,
        bonusDefIgnore: 60, // 70% + 60% = 130% -> capped at 100% -> DEF multiplier = 1.0
        bonusResShred: 30,  // 10% - 30% = -20% -> RES multiplier = 1 - (-0.20 / 2) = 1.1
        multipliers: [{ scaling: "flat", value: 1000 }],
    });

    const result = build.getFeatureResultByName(hit.getFeatureName());
    // Base 1000 * DMG(1.5) * RES(1.1) * DEF(1.0) * Melt(2.0) = 3300 normal
    // Crit DMG = 50% base + 50% custom buff + 25% per-hit = 125% -> 2.25x
    expect(result.element).toBe("pyro");
    expect(result.isReacted).toBe(true);
    expect(result.normal).toBeCloseTo(3300, 3);
    expect(result.crit).toBeCloseTo(3300 * 2.25, 3);
    expect(result.average).toBeCloseTo(result.crit, 3); // alwaysCrit -> 100% CR
});

test("Direct Lunar-Charged custom hit matches Flins built-in direct Lunar-Charged hit", () => {
    const build = makeBuild("Flins");
    build.modifyBuffsSettings({
        "custom_buffs.atk": 800,
        "custom_buffs.mastery": 300,
        "custom_buffs.crit_rate": 50,
        "custom_buffs.crit_dmg": 120,
        "custom_buffs.dmg_reaction_lunarcharged": 30,
        "custom_buffs.lunarcharged_multi": 14,
        "custom_buffs.dmg_lunarcharged_special": 20,
    });

    const data = build.getBuildData();
    const flinsLunar = build.getFeatureByName("burst.flins_middle_phase_dmg", data);
    const expected = flinsLunar.getResult(data)["burst.flins_middle_phase_dmg"];

    const copied = createCustomHitFromFeature(flinsLunar, data, 1);
    expect(copied.formulaType).toBe("lunar_charged");

    const added = build.addCustomHit(copied);
    const actual = build.getFeatureResultByName(added.getFeatureName());

    // CustomHit stores multiplier values rounded to 0.01%
    expect(Math.abs(actual.normal - expected.normal) / expected.normal).toBeLessThan(0.0005);
    expect(Math.abs(actual.crit - expected.crit) / expected.crit).toBeLessThan(0.0005);
    expect(Math.abs(actual.average - expected.average) / expected.average).toBeLessThan(0.0005);
});

test("Direct Stellar-Conduct custom hit matches Sandrone built-in Stellar-Conduct hit", () => {
    const build = makeBuild("Sandrone");
    build.setCharSettings({
        "sandrone_radiance_stellarconduct": true,
    });
    build.modifyBuffsSettings({
        "custom_buffs.atk": 600,
        "custom_buffs.mastery": 250,
        "custom_buffs.crit_rate": 60,
        "custom_buffs.crit_dmg": 140,
        "custom_buffs.dmg_stellarconduct": 25,
        "custom_buffs.stellarconduct_multi": 10,
        "custom_buffs.dmg_stellarconduct_special": 15,
    });

    const data = build.getBuildData();
    const sandroneConduct = build.getFeatureByName("skill.sandrone_prism_shot_stellarconduct", data);
    const expected = sandroneConduct.getResult(data)["skill.sandrone_prism_shot_stellarconduct"];

    const copied = createCustomHitFromFeature(sandroneConduct, data, 1);
    expect(copied.formulaType).toBe("stellar_conduct");

    const added = build.addCustomHit(copied);
    const actual = build.getFeatureResultByName(added.getFeatureName());

    // CustomHit stores multiplier values rounded to 0.01%
    expect(Math.abs(actual.normal - expected.normal) / expected.normal).toBeLessThan(0.0005);
    expect(Math.abs(actual.crit - expected.crit) / expected.crit).toBeLessThan(0.0005);
    expect(Math.abs(actual.average - expected.average) / expected.average).toBeLessThan(0.0005);
});

test("custom hit titles are flagged as raw text to prevent HTML/XSS parsing", () => {
    const build = makeBuild("Amber");
    const xssTitle = '<img src=x onerror="alert(1)"> < 50%';
    const added = build.addCustomHit({ title: xssTitle });
    const feature = build.getFeatureByName(added.getFeatureName());
    const result = build.getFeatureResultByName(added.getFeatureName());

    const fromFeature = getFeatureTitleInfo(added.getFeatureName(), feature, null);
    const fromResult = getFeatureTitleInfo(added.getFeatureName(), result, null);

    expect(fromFeature.isRaw).toBe(true);
    expect(fromFeature.text).toBe(xssTitle);
    expect(fromResult.isRaw).toBe(true);
    expect(fromResult.text).toBe(xssTitle);
});
