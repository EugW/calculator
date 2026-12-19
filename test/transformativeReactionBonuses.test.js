import { Artifact } from "../src/js/classes/Artifact";
import { BuildData } from "../src/js/classes/Build/Data";
import { CalcSet } from "../src/js/classes/CalcSet";
import { FeatureReactionBurning } from "../src/js/classes/Feature2/Reaction/Transformative/Burning";
import { FeatureReactionSuperConduct } from "../src/js/classes/Feature2/Reaction/Transformative/SuperConduct";
import { DB } from "../src/js/db/DB";
import { Reactions } from "../src/js/db/Features/Reactions";
import { reactionDamageValues } from "../src/js/db/generated/ElementScale";

global.DB = DB;

const reactionsByName = Object.fromEntries(Reactions.map((feature) => [feature.name, feature]));

function makeFourPieceArtifacts(setKey) {
    return [
        new Artifact(5, 0, "flower", setKey, "hp"),
        new Artifact(5, 0, "plume", setKey, "atk"),
        new Artifact(5, 0, "sands", setKey, "atk_percent"),
        new Artifact(5, 0, "goblet", setKey, "atk_percent"),
    ];
}

function makeBuild(charKey, opts = {}) {
    const build = new CalcSet();
    const char = DB.Chars.get(charKey);
    build.setChar(char);
    build.setCharLevels({level: 90, ascension: 6, constellation: 0});
    const defaultWeapons = {
        sword: "DullBlade",
        bow: "HuntersBow",
    };
    const weaponType = char.getWeapon();
    build.setWeapon(DB.Weapons.get(weaponType).get(defaultWeapons[weaponType]));
    build.setWeaponLevels({level: 1, ascension: 0, refine: 1});
    build.setEnemy(DB.Enemies.getFirst().getFirst());
    build.setEnemyLevels({level: 90});

    if (opts.setKey) {
        for (const art of makeFourPieceArtifacts(opts.setKey)) {
            build.setArtifact(art);
        }
    }
    if (opts.partyChars) {
        build.setPartyChars(opts.partyChars);
    }
    if (opts.buffsSettings) {
        build.setBuffsSettings(opts.buffsSettings);
    }

    return build;
}

function calcReaction(build, name) {
    const data = build.getBuildData();
    data.applyPostEffects();
    return reactionsByName[name].getResult(data)["reaction." + name].normal;
}

test("FeatureReactionSuperConduct reads dmg_reaction_superconduct rather than dmg_reaction_overloaded", () => {
    const feature = new FeatureReactionSuperConduct({name: "superconduct", element: "cryo"});

    expect(feature.getStatsReactionBonus()).toContain("dmg_reaction_superconduct");
    expect(feature.getStatsReactionBonus()).not.toContain("dmg_reaction_overloaded");

    const baseDamage = reactionDamageValues.getValue(90) * 1.5;
    const withSuperconductBonus = feature.getResult(new BuildData(
        {char_level: 90, enemy_level: 90, enemy_res_cryo: 0},
        {dmg_reaction_superconduct: 0.8},
    ))["reaction.superconduct"].normal;
    const withOverloadedBonus = feature.getResult(new BuildData(
        {char_level: 90, enemy_level: 90, enemy_res_cryo: 0},
        {dmg_reaction_overloaded: 0.4},
    ))["reaction.superconduct"].normal;

    expect(withSuperconductBonus).toBeCloseTo(baseDamage * 1.8, 5);
    expect(withOverloadedBonus).toBeCloseTo(baseDamage, 5);
});

test("Disenchantment in Deep Shadow, Thundering Fury, Qiqi, and Diona buff regular Superconduct; Crimson Witch does not", () => {
    // Kaeya has 0 base EM and Cryo element; first enemy has 10% Cryo/Pyro RES.
    const baseline = calcReaction(makeBuild("Kaeya"), "superconduct");
    const withDisenchantment = calcReaction(
        makeBuild("Kaeya", {setKey: "DisenchantmentInDeepShadow"}),
        "superconduct",
    );
    const withThunderingFury = calcReaction(
        makeBuild("Kaeya", {setKey: "ThunderingFury"}),
        "superconduct",
    );
    const withCrimsonWitch = calcReaction(
        makeBuild("Kaeya", {setKey: "CrimsonWitch"}),
        "superconduct",
    );
    const withQiqiParty = calcReaction(
        makeBuild("Kaeya", {
            partyChars: [DB.Chars.get("Qiqi").getId()],
            buffsSettings: {"party.qiqi_herald_of_frost_radiance_stellarconduct": true},
        }),
        "superconduct",
    );
    const withDionaParty = calcReaction(
        makeBuild("Kaeya", {
            partyChars: [DB.Chars.get("Diona").getId()],
            buffsSettings: {"party.diona_cats_tail_radiance_stellarconduct": true},
        }),
        "superconduct",
    );

    expect(withDisenchantment).toBeCloseTo(baseline * 1.8, 5);
    expect(withThunderingFury).toBeCloseTo(baseline * 1.4, 5);
    expect(withCrimsonWitch).toBeCloseTo(baseline, 5);
    expect(withQiqiParty).toBeCloseTo(baseline * 1.5, 5);
    expect(withDionaParty).toBeCloseTo(baseline * 1.4, 5);

    // Sanity check: Crimson Witch still buffs Overloaded by +40%.
    const overloadedBase = calcReaction(makeBuild("Amber"), "overloaded");
    const overloadedCrimson = calcReaction(
        makeBuild("Amber", {setKey: "CrimsonWitch"}),
        "overloaded",
    );
    expect(overloadedCrimson).toBeCloseTo(overloadedBase * 1.4, 5);
});

test("FeatureReactionBurning reads dmg_reaction_burning rather than dmg_reaction_bloom", () => {
    const feature = new FeatureReactionBurning({name: "burning", element: "pyro"});

    expect(feature.getStatsReactionBonus()).toContain("dmg_reaction_burning");
    expect(feature.getStatsReactionBonus()).not.toContain("dmg_reaction_bloom");

    const baseDamage = reactionDamageValues.getValue(90) * 0.25;
    const withBurningBonus = feature.getResult(new BuildData(
        {char_level: 90, enemy_level: 90, enemy_res_pyro: 0},
        {dmg_reaction_burning: 0.4},
    ))["reaction.burning"].normal;
    const withBloomBonus = feature.getResult(new BuildData(
        {char_level: 90, enemy_level: 90, enemy_res_pyro: 0},
        {dmg_reaction_bloom: 0.4},
    ))["reaction.burning"].normal;

    expect(withBurningBonus).toBeCloseTo(baseDamage * 1.4, 5);
    expect(withBloomBonus).toBeCloseTo(baseDamage, 5);

    // End-to-end check with Crimson Witch 4pc vs Flower of Paradise Lost 4pc.
    const burningBase = calcReaction(makeBuild("Amber"), "burning");
    const burningCrimson = calcReaction(
        makeBuild("Amber", {setKey: "CrimsonWitch"}),
        "burning",
    );
    expect(burningCrimson).toBeCloseTo(burningBase * 1.4, 5);

    const foplBuild = makeBuild("Amber", {setKey: "FlowerOfParadiseLost"});
    const foplData = foplBuild.getBuildData();
    foplData.applyPostEffects();
    expect(foplData.stats.get("dmg_reaction_bloom")).toBeCloseTo(0.4, 5);
    expect(foplData.stats.get("dmg_reaction_burning")).toBeCloseTo(0, 5);
    const burningWithFopl = reactionsByName.burning.getResult(foplData)["reaction.burning"].normal;
    const burningSameEmNoBonus = reactionsByName.burning.getResult(new BuildData(
        {char_level: 90, char_element: "pyro", enemy_level: 90, enemy_res_pyro: 10},
        {mastery: foplData.stats.get("mastery")},
    ))["reaction.burning"].normal;
    expect(burningWithFopl).toBeCloseTo(burningSameEmNoBonus, 5);
});

test("compiled localization tables define Details-tree labels for transformative reaction bonuses", () => {
    const expectedKeys = [
        "stat_dmg_reaction_overloaded",
        "stat_dmg_reaction_superconduct",
        "stat_dmg_reaction_burning",
        "stat_dmg_reaction_burgeon",
        "stat_dmg_reaction_hyperbloom",
        "stat_dmg_reaction_shatter",
        "stat_dmg_reaction_swirl_cryo",
    ];

    for (const langFile of ["../src/js/lang/eng.js", "../src/js/lang/rus.js"]) {
        global.window = {};
        jest.isolateModules(() => {
            require(langFile);
        });
        const featuresView = global.window.lang_strings.features_view;
        for (const key of expectedKeys) {
            expect(typeof featuresView[key]).toBe("string");
            expect(featuresView[key].length).toBeGreaterThan(0);
        }
    }
});
