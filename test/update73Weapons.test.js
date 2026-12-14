import { BuildData } from "../src/js/classes/Build/Data";
import { DB } from "../src/js/db/DB";
import { Weapons as PartyWeaponBuffs } from "../src/js/db/Buffs/Weapons";
import { Rotation } from "../src/js/db/Features/Rotation";
import { Lang } from "../src/js/ui/Lang";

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

    const r1Data = new BuildData({weapon_refine: 1, char_level: 90, enemy_level: 90, enemy_res_phys: 0}, {atk_base: 1000});
    r1Data.stats.processPercent();
    const r5Data = new BuildData({weapon_refine: 5, char_level: 90, enemy_level: 90, enemy_res_phys: 0}, {atk_base: 1000});
    r5Data.stats.processPercent();
    expect(proc.getResult(r1Data)['weapon.blazing_lionfang_aoe'].normal).toBeCloseTo(1000 * 2.8 * 0.5, 4);
    expect(proc.getResult(r5Data)['weapon.blazing_lionfang_aoe'].normal).toBeCloseTo(1000 * 5.6 * 0.5, 4);
});

test('Torrents of Spring has L90 stats, base + enhanced self bonuses, and party buff with mutual exclusion', () => {
    const weapon = DB.Weapons.get('claymore').get('TorrentsOfSpring');
    expect(weapon).toBeDefined();
    expect(weapon.getId()).toBe(271);
    expect(weapon.getGameId()).toBe(12517);
    expect(weapon.getIcon()).toBe('weapon-icon-claymore-torrents-of-spring');
    expect(weapon.statTable[0].getValue(90, 6)).toBeCloseTo(741, 0);
    expect(weapon.statTable[1].getName()).toBe('atk_percent');
    expect(weapon.statTable[1].getValue(90, 6)).toBeCloseTo(16.5, 1);

    // Self R1 / R5
    for (const [refine, atk, dmg] of [[1, 16, 20], [5, 32, 40]]) {
        const idle = applyWeapon(weapon, {weapon_refine: refine});
        expect(idle.get('atk_percent')).toBe(atk);
        expect(idle.get('dmg_stellarconduct')).toBe(0);

        const base = applyWeapon(weapon, {weapon_refine: refine, weapon_torrents_of_spring: true});
        expect(base.get('atk_percent')).toBe(atk);
        expect(base.get('dmg_stellarconduct')).toBe(dmg);

        const enhanced = applyWeapon(weapon, {
            weapon_refine: refine,
            weapon_torrents_of_spring: true,
            weapon_torrents_of_spring_enhanced: true,
        });
        expect(enhanced.get('atk_percent')).toBe(atk * 2);
        expect(enhanced.get('dmg_stellarconduct')).toBe(dmg * 2);

        // Enhanced requires Attendant's Measure
        const enhancedAlone = applyWeapon(weapon, {
            weapon_refine: refine,
            weapon_torrents_of_spring_enhanced: true,
        });
        expect(enhancedAlone.get('atk_percent')).toBe(atk);
        expect(enhancedAlone.get('dmg_stellarconduct')).toBe(0);
    }

    // Party buff
    const partyCond = PartyWeaponBuffs.getConditions()
        .find((c) => c.getName() === 'weapon_other.weapon_torrents_of_spring');
    expect(partyCond).toBeDefined();
    expect(partyCond.params.serializeIds).toEqual([79]);
    expect(partyCond.params.modeSerializeIds).toEqual([80]);

    const partyR1Base = partyCond.getData({'weapon_other.weapon_torrents_of_spring': 1}).stats;
    expect(partyR1Base.get('dmg_stellarconduct')).toBe(20);
    expect(partyR1Base.get('atk_percent')).toBe(0);

    const partyR1Enhanced = partyCond.getData({
        'weapon_other.weapon_torrents_of_spring': 1,
        'weapon_other.weapon_torrents_of_spring_mode': 'enhanced',
    }).stats;
    expect(partyR1Enhanced.get('dmg_stellarconduct')).toBe(40);
    expect(partyR1Enhanced.get('atk_percent')).toBe(0);

    const partyR5Enhanced = partyCond.getData({
        'weapon_other.weapon_torrents_of_spring': 5,
        'weapon_other.weapon_torrents_of_spring_mode': 'enhanced',
    }).stats;
    expect(partyR5Enhanced.get('dmg_stellarconduct')).toBe(80);

    // Mutually excluded when active character already has Torrents of Spring active
    const excluded = partyCond.getData({
        'weapon_other.weapon_torrents_of_spring': 5,
        'weapon_other.weapon_torrents_of_spring_mode': 'enhanced',
        weapon_torrents_of_spring: true,
    }).stats;
    expect(excluded.get('dmg_stellarconduct')).toBe(0);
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
                const descr = cond.getDescription(cond.getStats({weapon_refine: refine}));
                expect(descr).toBeTruthy();
                expect(descr).not.toContain('?');
                expect(descr).not.toContain('%{');
            }
        }
    }

    // Silverdawn R2 decimal energy (10.5) renders without integer rounding
    const silverdawn = DB.Weapons.get('bow').get('Silverdawn');
    const silverR2 = silverdawn.getConditions()[0].getDescription(
        silverdawn.getConditions()[0].getStats({weapon_refine: 2}),
    );
    expect(silverR2).toContain('10.5');

    // Torrents of Spring party description renders cleanly before and after refinement selection
    const partyCond = PartyWeaponBuffs.getConditions()
        .find((c) => c.getName() === 'weapon_other.weapon_torrents_of_spring');
    const idlePartyDescr = partyCond.getDescription(partyCond.getStats({}));
    expect(idlePartyDescr).toContain('20%');
    expect(idlePartyDescr).toContain('16%');
    expect(idlePartyDescr).not.toContain('?');
    expect(idlePartyDescr).not.toContain('%{');

    const r5EnhancedDescr = partyCond.getDescription(partyCond.getStats({
        'weapon_other.weapon_torrents_of_spring': 5,
        'weapon_other.weapon_torrents_of_spring_mode': 'enhanced',
    }));
    expect(r5EnhancedDescr).toContain('40%');
    expect(r5EnhancedDescr).toContain('32%');
    expect(r5EnhancedDescr).not.toContain('80%');
});
