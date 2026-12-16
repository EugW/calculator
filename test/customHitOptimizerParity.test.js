import { Artifact } from "../src/js/classes/Artifact";
import { ArtifactsSuggest } from "../src/js/classes/ArtifactsSuggest";
import { CalcSet } from "../src/js/classes/CalcSet";
import { Condition } from "../src/js/classes/Condition";
import { WGSLMegaKernelCompiler } from "../src/js/classes/Feature2/WGSLCompiler";
import { Rotation } from "../src/js/classes/Rotation";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";

global.DB = DB;

function makeBuild() {
    const build = new CalcSet();
    const char = DB.Chars.get("Amber");

    build.setChar(char);
    build.setCharLevels({ level: 90, ascension: 6, constellation: 0 });
    build.setWeapon(DB.Weapons.get(char.weapon).getFirst());
    build.setWeaponLevels({ level: 90, ascension: 6, refine: 1 });

    const team = Team.fromMember(build);
    team.enemy.set(DB.Enemies.getFirst().getFirst());
    team.enemy.setLevels({ level: 90 });

    return build;
}

function makeArtifacts() {
    return [
        new Artifact(5, 20, "flower", "CrimsonWitch", "hp", [
            { stat: "crit_rate", value: 10 },
            { stat: "crit_dmg", value: 20 },
            { stat: "mastery", value: 40 },
        ]),
        new Artifact(5, 20, "plume", "CrimsonWitch", "atk", [
            { stat: "crit_rate", value: 8 },
            { stat: "recharge", value: 18 },
        ]),
        new Artifact(5, 20, "sands", "CrimsonWitch", "atk_percent", [
            { stat: "crit_dmg", value: 22 },
            { stat: "mastery", value: 60 },
        ]),
        new Artifact(5, 20, "sands", "EmblemofSeveredFate", "recharge", [
            { stat: "crit_rate", value: 10 },
            { stat: "crit_dmg", value: 15 },
        ]),
        new Artifact(5, 20, "goblet", "CrimsonWitch", "dmg_pyro", [
            { stat: "crit_rate", value: 12 },
            { stat: "atk_percent", value: 15 },
        ]),
        new Artifact(5, 20, "circlet", "EmblemofSeveredFate", "crit_dmg", [
            { stat: "crit_rate", value: 11 },
            { stat: "recharge", value: 16 },
        ]),
    ];
}

test("ArtifactsSuggest CPU optimizer matches CalcSet feature evaluation and lowers to WGSL for multiscaling custom hit", () => {
    const build = makeBuild();
    const hit = build.addCustomHit({
        title: "Dual Vaporize Nuke",
        formulaType: "damage",
        damageType: "burst",
        element: "pyro",
        reactionMode: "vaporize",
        baseMultiplier: 125,
        bonusDmg: 15,
        bonusDefIgnore: 20,
        bonusResShred: 10,
        multipliers: [
            { scaling: "atk*", value: 180 },
            { scaling: "recharge*", value: 120, exceedStatValue: 100, capValue: 400 },
            { scaling: "mastery*", value: 150 },
        ],
    });

    const artifacts = makeArtifacts();
    const suggester = new ArtifactsSuggest({
        build,
        artifacts,
        featureName: hit.getFeatureName(),
        featureType: "average",
        settings: {},
        limit: 5,
    });

    suggester.prepare();
    const results = suggester.getResult();
    expect(results.length).toBeGreaterThan(0);

    // Top optimizer result must match full CalcSet evaluation (with active set conditions)
    const best = results[0];
    const checkBuild = build.clone();
    checkBuild.replaceArtifacts(best.artifacts.filter(Boolean));
    checkBuild.artifacts.modifySettings(Condition.allConditionsOn(checkBuild.getArtifactsConditions()));
    const direct = checkBuild.getFeatureResultByName(hit.getFeatureName());
    expect(best.value).toBeCloseTo(direct.average, 4);

    // WGSL lowering succeeds cleanly from the exact OptimizationPlan
    const wgsl = new WGSLMegaKernelCompiler();
    wgsl.addOptimizationPlan(suggester.optimizationPlan);
    const kernel = wgsl.getMegaKernel({});
    expect(kernel).toContain("fn eval_v0(");
    expect(kernel).toContain("clamp(");
    expect(kernel).toContain("min(");
    expect(kernel).toContain("max(");
});

test("0-stat pure-flat custom hit optimizes and compiles to WGSL cleanly", () => {
    const build = makeBuild();
    const hit = build.addCustomHit({
        title: "Pure Flat",
        formulaType: "damage",
        damageType: "none",
        element: "phys",
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: false,
        multipliers: [{ scaling: "flat", value: 4242 }],
    });

    const suggester = new ArtifactsSuggest({
        build,
        artifacts: makeArtifacts(),
        featureName: hit.getFeatureName(),
        featureType: "average",
        settings: {},
        limit: 3,
    });

    suggester.prepare();
    const results = suggester.getResult();
    expect(results[0].value).toBeCloseTo(4242, 4);

    const wgsl = new WGSLMegaKernelCompiler();
    wgsl.addOptimizationPlan(suggester.optimizationPlan);
    const kernel = wgsl.getMegaKernel({});
    expect(kernel).toContain("fn eval_v0(");
});

test("Rotation containing custom hits compiles for both CPU optimizer and WGSL", () => {
    const build = makeBuild();
    const hit = build.addCustomHit({
        title: "Rot Custom",
        formulaType: "damage",
        damageType: "skill",
        element: "pyro",
        multipliers: [
            { scaling: "atk*", value: 150 },
            { scaling: "mastery*", value: 200 },
        ],
    });

    build.team.setRotation(new Rotation({
        items: [
            { type: "feature", charId: build.char.getId(), feature: hit.getFeatureName(), count: 3, reaction: 2 }, // Vaporize
        ],
    }));

    const suggester = new ArtifactsSuggest({
        build,
        artifacts: makeArtifacts(),
        featureName: "rotation.total",
        featureType: "average",
        settings: {},
        limit: 3,
    });

    suggester.prepare();
    const results = suggester.getResult();
    expect(results.length).toBeGreaterThan(0);

    const best = results[0];
    const checkBuild = build.clone();
    checkBuild.replaceArtifacts(best.artifacts.filter(Boolean));
    checkBuild.artifacts.modifySettings(Condition.allConditionsOn(checkBuild.getArtifactsConditions()));
    const direct = checkBuild.getFeatureResultByName("rotation.total");
    expect(best.value).toBeCloseTo(direct.average, 4);

    const wgsl = new WGSLMegaKernelCompiler();
    wgsl.addOptimizationPlan(suggester.optimizationPlan);
    const kernel = wgsl.getMegaKernel({});
    expect(kernel).toContain("fn eval_v0(");
});
