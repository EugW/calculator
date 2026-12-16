import { BuildData } from "../src/js/classes/Build/Data";
import { CalcSet } from "../src/js/classes/CalcSet";
import { Team } from "../src/js/classes/Team";
import { DB } from "../src/js/db/DB";
import { Rotation } from "../src/js/db/Features/Rotation";
import { Lang } from "../src/js/ui/Lang";
import { finalStats, makeBuild } from "./support/team";

global.window = {};
global.localStorage = {};
global.DB = DB;

function loadLang(file) {
    jest.resetModules();
    require(file);
    global.UI = {Lang: new Lang()};
}

function applyWeapon(weapon, settings) {
    const data = new BuildData(settings, {});
    for (const condition of weapon.getConditions()) {
        const condData = condition.getData(data.settings);
        data.addSettings(condData.settings);
        data.addStats(condData.stats);
    }
    return data.stats;
}

test('Blazing Lionfang has L90 stats, Revitalizing Spark ATK%, and Physical AoE proc feature', () => {
    const weapon = DB.Weapons.get('claymore').get('BlazingLionfang');
    expect(weapon).toBeDefined();
    expect(weapon.getId()).toBe(270);
    expect(weapon.getGameId()).toBe(12438);
    expect(weapon.getIcon()).toBe('weapon-icon-claymore-blazing-lionfang');
    expect(weapon.statTable[0].getValue(90, 6)).toBeCloseTo(510, 0);
    expect(weapon.statTable[1].getName()).toBe('recharge_base');
    expect(weapon.statTable[1].getValue(90, 6)).toBeCloseTo(45.9, 1);

    expect(applyWeapon(weapon, {weapon_refine: 1}).get('atk_percent')).toBe(0);
    expect(applyWeapon(weapon, {weapon_refine: 1, weapon_blazing_lionfang: true}).get('atk_percent')).toBe(20);
    expect(applyWeapon(weapon, {weapon_refine: 5, weapon_blazing_lionfang: true}).get('atk_percent')).toBe(40);

    const proc = weapon.getFeatures().find((f) => f.getName() === 'weapon.blazing_lionfang_aoe');
    expect(proc).toBeDefined();
    expect(proc.element).toBe('phys');
    expect(Rotation.getByName('weapon.blazing_lionfang_aoe')).toBe(953);

    const r1Data = new BuildData({weapon_refine: 1, char_level: 90, enemy_level: 90}, {atk_base: 1000, enemy__res_phys: 0});
    r1Data.stats.processPercent();
    const r5Data = new BuildData({weapon_refine: 5, char_level: 90, enemy_level: 90}, {atk_base: 1000, enemy__res_phys: 0});
    r5Data.stats.processPercent();
    expect(proc.getResult(r1Data)['weapon.blazing_lionfang_aoe'].normal).toBeCloseTo(1000 * 2.8 * 0.5, 4);
    expect(proc.getResult(r5Data)['weapon.blazing_lionfang_aoe'].normal).toBeCloseTo(1000 * 5.6 * 0.5, 4);
});

test('Torrents of Spring delivers ATK% to wielder and non-stacking active-only Stellar-Conduct DMG to team', () => {
    const weapon = DB.Weapons.get('claymore').get('TorrentsOfSpring');
    expect(weapon).toBeDefined();
    expect(weapon.getId()).toBe(271);
    expect(weapon.getGameId()).toBe(12517);
    expect(weapon.getIcon()).toBe('weapon-icon-claymore-torrents-of-spring');
    expect(weapon.statTable[0].getValue(90, 6)).toBeCloseTo(741, 0);
    expect(weapon.statTable[1].getName()).toBe('atk_percent');
    expect(weapon.statTable[1].getValue(90, 6)).toBeCloseTo(16.5, 1);

    const makeHolder = (charName, refine, settings = {}) => {
        const b = makeBuild(charName);
        b.setWeapon(weapon);
        b.setWeaponLevels({level: 90, ascension: 6, refine});
        b.setWeaponSettings(settings);
        return b;
    };

    // Solo (wielder on-field) at R1 and R5
    for (const [refine, atk, dmg] of [[1, 16, 20], [5, 32, 40]]) {
        const baseAtk = 0.165 + atk / 100; // weapon substat 16.5% + passive base ATK%

        const idle = makeHolder('Diluc', refine, {});
        Team.fromMember(idle);
        expect(finalStats(idle).get('atk_percent')).toBeCloseTo(baseAtk, 3);
        expect(finalStats(idle).get('dmg_stellarconduct')).toBeCloseTo(0, 5);

        const active = makeHolder('Diluc', refine, {weapon_torrents_of_spring: true});
        Team.fromMember(active);
        expect(finalStats(active).get('atk_percent')).toBeCloseTo(baseAtk, 3);
        expect(finalStats(active).get('dmg_stellarconduct')).toBeCloseTo(dmg / 100, 5);

        const enhanced = makeHolder('Diluc', refine, {
            weapon_torrents_of_spring: true,
            weapon_torrents_of_spring_enhanced: true,
        });
        Team.fromMember(enhanced);
        expect(finalStats(enhanced).get('atk_percent')).toBeCloseTo(baseAtk + atk / 100, 3);
        expect(finalStats(enhanced).get('dmg_stellarconduct')).toBeCloseTo((dmg * 2) / 100, 5);

        // Enhanced requires Attendant's Measure
        const enhancedAlone = makeHolder('Diluc', refine, {weapon_torrents_of_spring_enhanced: true});
        Team.fromMember(enhancedAlone);
        expect(finalStats(enhancedAlone).get('atk_percent')).toBeCloseTo(baseAtk, 3);
        expect(finalStats(enhancedAlone).get('dmg_stellarconduct')).toBeCloseTo(0, 5);
    }

    // Team delivery: Stellar-Conduct DMG follows the on-field member, while extra ATK% stays on the wielder
    const holder = makeHolder('Danica', 5, {
        weapon_torrents_of_spring: true,
        weapon_torrents_of_spring_enhanced: true,
    });
    const carry = makeBuild('Anastasya');
    const team = Team.fromMember(carry);
    team.setMember(1, holder);

    // Anastasya on-field: gets 80% Stellar-Conduct DMG, no extra ATK% from weapon; Danica off-field gets 0% DMG but keeps +64% passive ATK%
    team.setOnFieldMember(carry);
    expect(finalStats(carry).get('dmg_stellarconduct')).toBeCloseTo(0.80, 5);
    expect(finalStats(holder).get('dmg_stellarconduct')).toBeCloseTo(0, 5);

    // Switch Danica on-field: Danica gets 80%, Anastasya off-field gets 0%
    team.setOnFieldMember(holder);
    expect(finalStats(holder).get('dmg_stellarconduct')).toBeCloseTo(0.80, 5);
    expect(finalStats(carry).get('dmg_stellarconduct')).toBeCloseTo(0, 5);

    // Non-stacking: two wielders cannot stack the Stellar-Conduct DMG bonus
    const holder2 = makeHolder('Diluc', 1, {
        weapon_torrents_of_spring: true,
        weapon_torrents_of_spring_enhanced: true,
    });
    team.setMember(2, holder2);
    team.setOnFieldMember(carry);
    // Earliest wielder (slot 1, R5 -> 80%) wins by default
    expect(finalStats(carry).get('dmg_stellarconduct')).toBeCloseTo(0.80, 5);
    // Switching stack source to slot 2 (R1 -> 40%) switches to 40%
    team.setStackSource('torrents_of_spring', holder2);
    expect(finalStats(carry).get('dmg_stellarconduct')).toBeCloseTo(0.40, 5);
});

test('Silverdawn has L90 stats, ATK%, and Stellar Glimmer CRIT DMG at R1 and R5', () => {
    const weapon = DB.Weapons.get('bow').get('Silverdawn');
    expect(weapon).toBeDefined();
    expect(weapon.getId()).toBe(272);
    expect(weapon.getGameId()).toBe(15517);
    expect(weapon.getIcon()).toBe('weapon-icon-bow-silverdawn');
    expect(weapon.statTable[0].getValue(90, 6)).toBeCloseTo(674, 0);
    expect(weapon.statTable[1].getName()).toBe('crit_dmg_base');
    expect(weapon.statTable[1].getValue(90, 6)).toBeCloseTo(44.1, 1);

    expect(applyWeapon(weapon, {weapon_refine: 1}).get('atk_percent')).toBe(0);

    const r1 = applyWeapon(weapon, {weapon_refine: 1, weapon_silverdawn: true});
    expect(r1.get('atk_percent')).toBe(40);
    expect(r1.get('crit_dmg_stellarglimmer')).toBe(40);

    const r5 = applyWeapon(weapon, {weapon_refine: 5, weapon_silverdawn: true});
    expect(r5.get('atk_percent')).toBe(88);
    expect(r5.get('crit_dmg_stellarglimmer')).toBe(88);
});

test.each([
    ['eng', '../src/js/lang/eng.js'],
    ['rus', '../src/js/lang/rus.js'],
])('7.3 weapon descriptions render cleanly in %s at R1, R2, and R5', (_lang, langFile) => {
    loadLang(langFile);

    const weapons = [
        DB.Weapons.get('claymore').get('BlazingLionfang'),
        DB.Weapons.get('claymore').get('TorrentsOfSpring'),
        DB.Weapons.get('bow').get('Silverdawn'),
    ];

    for (const weapon of weapons) {
        for (const refine of [1, 2, 5]) {
            for (const cond of weapon.getConditions()) {
                if (!cond.params.description) continue;
                const descr = cond.getDescription(cond.getDisplayStats({weapon_refine: refine}));
                expect(descr).toBeTruthy();
                expect(descr).not.toContain('?');
                expect(descr).not.toContain('%{');
            }
        }
    }

    // Silverdawn R2 decimal energy (10.5) renders without integer rounding
    const silverdawn = DB.Weapons.get('bow').get('Silverdawn');
    const silverR2 = silverdawn.getConditions()[0].getDescription(
        silverdawn.getConditions()[0].getDisplayStats({weapon_refine: 2}),
    );
    expect(silverR2).toContain('10.5');

    // Torrents of Spring base and enhanced descriptions show display stats cleanly
    const torrents = DB.Weapons.get('claymore').get('TorrentsOfSpring');
    const baseCond = torrents.getConditions().find((c) => c.getName() === 'weapon_torrents_of_spring');
    const enhCond = torrents.getConditions().find((c) => c.getName() === 'weapon_torrents_of_spring_enhanced');
    expect(baseCond.getDescription(baseCond.getDisplayStats({weapon_refine: 1}))).toContain('20%');
    expect(enhCond.getDescription(enhCond.getDisplayStats({weapon_refine: 5}))).toContain('40%');
    expect(enhCond.getDescription(enhCond.getDisplayStats({weapon_refine: 5}))).toContain('32%');
});
