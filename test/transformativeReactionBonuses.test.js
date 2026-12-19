import { Artifact } from "../src/js/classes/Artifact";
import { BuildData } from "../src/js/classes/Build/Data";
import { CalcSet } from "../src/js/classes/CalcSet";
import { FeatureReactionBurning } from "../src/js/classes/Feature2/Reaction/Transformative/Burning";
import { FeatureReactionSuperConduct } from "../src/js/classes/Feature2/Reaction/Transformative/SuperConduct";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import { Reactions } from "../src/js/db/Features/Reactions";
import { reactionDamageValues } from "../src/js/db/generated/ElementScale";

global.DB = DB;

const reactionsByName = Object.fromEntries(Reactions.map((feature) => [feature.name, feature]));

const DEFAULT_WEAPONS = {
    sword: "DullBlade",
    bow: "HuntersBow",
};

function makeFourPieceArtifacts(setKey) {
    return [
        new Artifact(5, 0, "flower", setKey, "hp"),
        new Artifact(5, 0, "plume", setKey, "atk"),
        new Artifact(5, 0, "sands", setKey, "atk_percent"),
        new Artifact(5, 0, "goblet", setKey, "atk_percent"),
    ];
}

function makeMember(charKey, opts = {}) {
    const build = new CalcSet();
    const char = DB.Chars.get(charKey);
    const weaponType = char.getWeapon();

    build.setChar(char);
    build.setCharLevels({
        level: opts.level ?? 90,
        ascension: opts.ascension ?? 6,
        constellation: opts.constellation ?? 0,
    });
    build.setWeapon(DB.Weapons.get(weaponType).get(DEFAULT_WEAPONS[weaponType]));
    build.setWeaponLevels({level: 1, ascension: 0, refine: 1});

    if (opts.setKey) {
        for (const art of makeFourPieceArtifacts(opts.setKey)) {
            build.setArtifact(art);
        }
    }
    if (opts.charSettings) {
        build.setCharSettings(opts.charSettings);
    }

    return build;
}

function makeTeamBuild(charKey, opts = {}) {
    const member = makeMember(charKey, opts);
    const team = Team.fromMember(member);
    team.enemy.set(DB.Enemies.getFirst().getFirst());
    team.enemy.setLevels({level: 90});

    if (opts.teammates) {
        opts.teammates.forEach((teammate, index) => {
            team.setMember(index + 1, teammate);
        });
    }

    return member;
}

function calcReaction(member, name) {
    const data = member.view().getBuildData();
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
    const baseline = calcReaction(makeTeamBuild("Kaeya"), "superconduct");
    const withDisenchantment = calcReaction(
        makeTeamBuild("Kaeya", {setKey: "DisenchantmentInDeepShadow"}),
        "superconduct",
    );
    const withThunderingFury = calcReaction(
        makeTeamBuild("Kaeya", {setKey: "ThunderingFury"}),
        "superconduct",
    );
    const withCrimsonWitch = calcReaction(
        makeTeamBuild("Kaeya", {setKey: "CrimsonWitch"}),
        "superconduct",
    );
    const withQiqiTeammate = calcReaction(
        makeTeamBuild("Kaeya", {
            teammates: [
                makeMember("Qiqi", {
                    charSettings: {
                        qiqi_radiance_stellarconduct: true,
                        qiqi_herald_of_frost_radiance: true,
                    },
                }),
            ],
        }),
        "superconduct",
    );
    const withDionaTeammate = calcReaction(
        makeTeamBuild("Kaeya", {
            teammates: [
                makeMember("Diona", {
                    constellation: 6,
                    charSettings: {
                        diona_radiance_stellarconduct: true,
                        diona_cats_tail_radiance: true,
                    },
                }),
            ],
        }),
        "superconduct",
    );

    expect(withDisenchantment).toBeCloseTo(baseline * 1.8, 5);
    expect(withThunderingFury).toBeCloseTo(baseline * 1.4, 5);
    expect(withCrimsonWitch).toBeCloseTo(baseline, 5);
    expect(withQiqiTeammate).toBeCloseTo(baseline * 1.5, 5);
    expect(withDionaTeammate).toBeCloseTo(baseline * 1.4, 5);

    // Sanity check: Crimson Witch still buffs Overloaded by +40%.
    const overloadedBase = calcReaction(makeTeamBuild("Amber"), "overloaded");
    const overloadedCrimson = calcReaction(
        makeTeamBuild("Amber", {setKey: "CrimsonWitch"}),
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
    const burningBase = calcReaction(makeTeamBuild("Amber"), "burning");
    const burningCrimson = calcReaction(
        makeTeamBuild("Amber", {setKey: "CrimsonWitch"}),
        "burning",
    );
    expect(burningCrimson).toBeCloseTo(burningBase * 1.4, 5);

    const fopl4Member = makeTeamBuild("Amber", {setKey: "FlowerOfParadiseLost"});
    const fopl4Data = fopl4Member.view().getBuildData();
    fopl4Data.applyPostEffects();
    expect(fopl4Data.stats.get("dmg_reaction_bloom")).toBeCloseTo(0.8, 5);
    expect(fopl4Data.stats.get("dmg_reaction_burning")).toBeCloseTo(0, 5);

    const fopl2Member = makeTeamBuild("Amber");
    fopl2Member.setArtifact(new Artifact(5, 0, "flower", "FlowerOfParadiseLost", "hp"));
    fopl2Member.setArtifact(new Artifact(5, 0, "plume", "FlowerOfParadiseLost", "atk"));
    const fopl2Data = fopl2Member.view().getBuildData();
    fopl2Data.applyPostEffects();
    expect(fopl2Data.stats.get("mastery")).toBeCloseTo(fopl4Data.stats.get("mastery"), 5);
    expect(fopl2Data.stats.get("dmg_reaction_bloom")).toBeCloseTo(0, 5);

    expect(calcReaction(fopl4Member, "burning")).toBeCloseTo(calcReaction(fopl2Member, "burning"), 5);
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
