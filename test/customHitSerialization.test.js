import { CalcSet } from "../src/js/classes/CalcSet";
import { Rotation } from "../src/js/classes/Rotation";
import { Serializer } from "../src/js/classes/Serializer";
import { DB } from "../src/js/db/DB";

global.DB = DB;

function makeDefaultBuild() {
    const build = new CalcSet();
    const char = DB.Chars.getFirst();

    build.setChar(char);
    build.setWeapon(DB.Weapons.get(char.weapon).getFirst());
    build.setEnemy(DB.Enemies.getFirst().getFirst());

    return build;
}

test("builds without custom hits emit v1 format and deserialize legacy v1 hashes cleanly", () => {
    const build = makeDefaultBuild();
    const serialized = build.serialize();

    expect(serialized[0]).toBe(1);
    const repacked = CalcSet.deserialize(Serializer.unpack(Serializer.pack(build)));
    expect(repacked).not.toBeNull();
    expect(repacked.getCustomHits()).toEqual([]);
    expect(Serializer.pack(repacked)).toBe(Serializer.pack(build));

    // Legacy v1 default hash from App.js still deserializes cleanly
    const legacy = CalcSet.deserialize(Serializer.unpack("bbbaabbbabbabaaabcbabrabadaaa"));
    expect(legacy).not.toBeNull();
    expect(legacy.getCustomHits()).toEqual([]);
    expect(legacy.serialize()[0]).toBe(1);
});

test("v2 CalcSet round-trips custom hits with UTF-8 titles, multiscaling, signed bonuses, and stable IDs", () => {
    const build = makeDefaultBuild();

    const hit1 = build.addCustomHit({
        title: "Пользовательский <удар> & #1",
        formulaType: "damage",
        damageType: "plunge",
        element: "char",
        baseMultiplier: 161.75,
        reactionMode: "vaporize",
        canCrit: true,
        alwaysCrit: false,
        allowInfusion: true,
        plungeShockwave: true,
        weakSpotShot: false,
        includeExternalBuffs: false,
        ignoreDef: false,
        ignoreRes: false,
        bonusDmg: 42.5,
        bonusCritRate: -15.25,
        bonusCritDmg: 75.5,
        bonusDefIgnore: 20,
        bonusResShred: -10.5,
        multipliers: [
            { scaling: "atk*", value: 185.75, multiplyStat: "bond_of_life", exceedStatValue: 0, capValue: 25000 },
            { scaling: "recharge*", value: 150.5, exceedStatValue: 100, capValue: 5000 },
            { scaling: "flat", value: 1234.5 },
        ],
    });

    const hit2 = build.addCustomHit({
        title: "",
        formulaType: "lunar_bloom",
        element: "dendro",
        canCrit: true,
        bonusDmg: 30,
        bonusElevation: 15.5,
        multipliers: [
            { scaling: "mastery*", value: 240.25 },
        ],
    });

    // Delete hit1, then add hit3 to verify monotonic IDs survive serialization
    build.removeCustomHit(hit1.id);
    const hit3 = build.addCustomHit({
        title: "Stellar Strike",
        formulaType: "stellar_conduct",
        element: "electro",
        ignoreRes: true,
        bonusElevation: 22.5,
        multipliers: [{ scaling: "atk_bonus", value: 190 }],
    });
    const dup = build.duplicateCustomHit(hit2.id);

    expect(hit3.id).toBe(3);
    expect(dup.id).toBe(4);

    // Pack and unpack through URL hash serializer
    const raw = build.serialize();
    expect(raw[0]).toBe(2);

    const packed = Serializer.pack(build);
    const restored = CalcSet.deserialize(Serializer.unpack(packed));
    expect(restored).not.toBeNull();

    const hits = restored.getCustomHits();
    expect(hits.map((h) => h.id)).toEqual([2, 3, 4]);
    expect(restored.customHits.getNextId()).toBe(5);

    expect(hits[0].formulaType).toBe("lunar_bloom");
    expect(hits[0].title).toBe("");
    expect(hits[0].bonusDmg).toBeCloseTo(30, 5);
    expect(hits[0].bonusElevation).toBeCloseTo(15.5, 5);
    expect(hits[0].multipliers[0]).toMatchObject({ scaling: "mastery*", value: 240.25 });

    expect(hits[1].title).toBe("Stellar Strike");
    expect(hits[1].formulaType).toBe("stellar_conduct");
    expect(hits[1].ignoreRes).toBe(true);
    expect(hits[1].bonusElevation).toBeCloseTo(22.5, 5);

    // Also verify hit1 full rich payload round-trip
    const richBuild = makeDefaultBuild();
    richBuild.addCustomHit(hit1);
    const richRestored = CalcSet.deserialize(Serializer.unpack(Serializer.pack(richBuild)));
    const rHit1 = richRestored.getCustomHits()[0];

    expect(rHit1.title).toBe("Пользовательский <удар> & #1");
    expect(rHit1.damageType).toBe("plunge");
    expect(rHit1.element).toBe("char");
    expect(rHit1.baseMultiplier).toBeCloseTo(161.75, 5);
    expect(rHit1.reactionMode).toBe("vaporize");
    expect(rHit1.includeExternalBuffs).toBe(false);
    expect(rHit1.bonusDmg).toBeCloseTo(42.5, 5);
    expect(rHit1.bonusCritRate).toBeCloseTo(-15.25, 5);
    expect(rHit1.bonusCritDmg).toBeCloseTo(75.5, 5);
    expect(rHit1.bonusDefIgnore).toBeCloseTo(20, 5);
    expect(rHit1.bonusResShred).toBeCloseTo(-10.5, 5);
    expect(rHit1.multipliers).toEqual([
        { scaling: "atk*", value: 185.75, multiplyStat: "bond_of_life", exceedStatValue: 0, capValue: 25000 },
        { scaling: "recharge*", value: 150.5, multiplyStat: "", exceedStatValue: 100, capValue: 5000 },
        { scaling: "flat", value: 1234.5, multiplyStat: "", exceedStatValue: 0, capValue: 0 },
    ]);
});

test("rotations serialize, deserialize, and evaluate custom hits inside top-level and repeat blocks", () => {
    const build = new CalcSet();
    const amber = DB.Chars.get("Amber");
    build.setChar(amber);
    build.setWeapon(DB.Weapons.get(amber.weapon).getFirst());
    build.setEnemy(DB.Enemies.getFirst().getFirst());
    build.setCharLevels({ level: 90, ascension: 6, constellation: 0 });
    build.setEnemyLevels({ level: 90 });

    const hit = build.addCustomHit({
        title: "Rot Nuke",
        formulaType: "damage",
        damageType: "skill",
        element: "pyro",
        ignoreDef: true,
        ignoreRes: true,
        canCrit: false,
        includeExternalBuffs: false,
        multipliers: [{ scaling: "flat", value: 1000 }],
    });

    const rotation = new Rotation({
        items: [
            { type: "feature", feature: hit.getFeatureName(), count: 2, reaction: 0 },
            {
                type: "repeat",
                count: 3,
                items: [
                    { type: "feature", feature: hit.getFeatureName(), count: 1, reaction: 1 }, // Melt 2.0x -> 2000 each
                ],
            },
        ],
    });

    build.setRotation(rotation);

    const restored = CalcSet.deserialize(Serializer.unpack(Serializer.pack(build)));
    const rotResult = restored.getFeatureResultByName("rotation.total");

    // 2 * 1000 + 3 * (1 * 2000) = 8000
    expect(rotResult.normal).toBeCloseTo(8000, 3);
    expect(rotResult.average).toBeCloseTo(8000, 3);

    // Loading that rotation on a build without custom hits fails gracefully without crashing
    const emptyBuild = makeDefaultBuild();
    emptyBuild.setRotation(restored.getRotation());
    expect(emptyBuild.compileRotation()).toBeNull();
});
