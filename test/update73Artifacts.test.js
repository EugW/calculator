import { BuildData } from "../src/js/classes/Build/Data";
import { FeatureDamageNormal } from "../src/js/classes/Feature2/Damage/Normal";
import { FeatureDamageStellarConduct } from "../src/js/classes/Feature2/Damage/StellarConduct";
import { FeatureDamageStellarSwirl } from "../src/js/classes/Feature2/Damage/StellarSwirl";
import { FeatureMultiplier } from "../src/js/classes/Feature2/Multiplier";
import { StatTable } from "../src/js/classes/StatTable";
import { DB } from "../src/js/db/DB";
import { Reactions } from "../src/js/db/Features/Reactions";
import { Lang } from "../src/js/ui/Lang";

global.window = {};
global.localStorage = {};
global.DB = DB;

function loadLang(file) {
    jest.resetModules();
    require(file);
    global.UI = {Lang: new Lang()};
}

function applySet(set, pieces, settings = {}) {
    const data = new BuildData(settings, {});
    for (const condition of set.getConditions(pieces)) {
        const condData = condition.getData(data.settings);
        data.addSettings(condData.settings);
        data.addStats(condData.stats);
    }
    return data.stats;
}

test('Epochal Advent and Empyrean Sojourn register metadata, GOOD IDs, and 30 item IDs each', () => {
    const epochal = DB.Artifacts.Sets.get('EpochalAdvent');
    const empyrean = DB.Artifacts.Sets.get('EmpyreanSojourn');

    expect(epochal).toBeDefined();
    expect(epochal.getId()).toBe(64);
    expect(epochal.gameId).toBe(15049);
    expect(epochal.goodId).toBe('EpochalAdvent');
    expect(epochal.getImage()).toBe('artifact-icon-epochal-advent');
    expect(epochal.itemIds).toHaveLength(30);
    expect(epochal.itemIds).toContain(49514);
    expect(epochal.itemIds).toContain(23861);

    expect(empyrean).toBeDefined();
    expect(empyrean.getId()).toBe(65);
    expect(empyrean.gameId).toBe(15050);
    expect(empyrean.goodId).toBe('EmpyreanSojourn');
    expect(empyrean.getImage()).toBe('artifact-icon-empyrean-sojourn');
    expect(empyrean.itemIds).toHaveLength(30);
    expect(empyrean.itemIds).toContain(50514);
    expect(empyrean.itemIds).toContain(23871);
});

test('Epochal Advent grants +18% ATK (2pc), +20% Cryo CRIT Rate, and +20% extra CRIT Rate only to Cryo Stellar Glimmer (4pc)', () => {
    const epochal = DB.Artifacts.Sets.get('EpochalAdvent');

    const twoPiece = applySet(epochal, 2);
    expect(twoPiece.get('atk_percent')).toBe(18);
    expect(twoPiece.get('crit_rate_cryo')).toBe(0);

    const fourPieceOff = applySet(epochal, 4, {'set.epochal_advent_4': false});
    expect(fourPieceOff.get('atk_percent')).toBe(18);
    expect(fourPieceOff.get('crit_rate_cryo')).toBe(0);

    const fourPieceOn = applySet(epochal, 4, {'set.epochal_advent_4': true});
    expect(fourPieceOn.get('atk_percent')).toBe(18);
    expect(fourPieceOn.get('crit_rate_cryo')).toBe(20);
    expect(fourPieceOn.get('crit_rate_cryo_stellarconduct')).toBe(20);
    expect(fourPieceOn.get('crit_rate_cryo_stellarswirl')).toBe(20);

    const makeData = () => {
        const data = new BuildData({
            char_level: 90,
            enemy_level: 90,
            enemy_res_cryo: 10,
            enemy_res_electro: 10,
            enemy_res_anemo: 10,
            allowed_stellarswirl: 1,
            char_element: 'cryo',
        }, {
            atk_base: 1000,
            crit_rate_base: 5,
            crit_dmg_base: 100,
            crit_rate_cryo: 20,
            crit_rate_cryo_stellarconduct: 20,
            crit_rate_cryo_stellarswirl: 20,
        });
        data.stats.processPercent();
        return data;
    };

    const cryoNormal = new FeatureDamageNormal({
        element: 'cryo',
        multipliers: [new FeatureMultiplier({values: new StatTable('test', [100])})],
    });
    const cryoConduct = new FeatureDamageStellarConduct({
        category: 'skill',
        element: 'cryo',
        multipliers: [new FeatureMultiplier({values: new StatTable('test', [100])})],
    });
    const electroConduct = new FeatureDamageStellarConduct({
        category: 'skill',
        element: 'electro',
        multipliers: [new FeatureMultiplier({values: new StatTable('test', [100])})],
    });
    const cryoSwirl = new FeatureDamageStellarSwirl({
        category: 'skill',
        element: 'cryo',
        multipliers: [new FeatureMultiplier({values: new StatTable('test', [100])})],
    });
    const anemoSwirl = new FeatureDamageStellarSwirl({
        category: 'skill',
        element: 'anemo',
        multipliers: [new FeatureMultiplier({values: new StatTable('test', [100])})],
    });

    const data = makeData();
    // Normal Cryo: 5% base + 20% Cryo CR = 25% CR -> average = normal * (1 + 0.25 * 1.0)
    const normalRes = cryoNormal.getResult(data)['attack.test'];
    expect(normalRes.average / normalRes.normal).toBeCloseTo(1.25, 5);

    // Cryo Stellar-Conduct: 5% + 20% + 20% = 45% CR
    const cryoConductRes = cryoConduct.getResult(data)['skill.test'];
    expect(cryoConductRes.average / cryoConductRes.normal).toBeCloseTo(1.45, 5);

    // Electro Stellar-Conduct: 5% base only (0% from Epochal Advent)
    const electroConductRes = electroConduct.getResult(data)['skill.test'];
    expect(electroConductRes.average / electroConductRes.normal).toBeCloseTo(1.05, 5);

    // Cryo Stellar Swirl direct: 45% CR
    const cryoSwirlRes = cryoSwirl.getResult(data)['skill.test'];
    expect(cryoSwirlRes.average / cryoSwirlRes.normal).toBeCloseTo(1.45, 5);

    // Anemo Stellar Swirl direct: 5% base only
    const anemoSwirlRes = anemoSwirl.getResult(data)['skill.test'];
    expect(anemoSwirlRes.average / anemoSwirlRes.normal).toBeCloseTo(1.05, 5);

    // Reaction contributions: Cryo Vortex gets 45% CR; Anemo immediate gets 5% CR
    const byName = Object.fromEntries(Reactions.map((f) => [f.name, f]));
    const vortexRes = byName.stellarswirl_vortex_1_contribution.getResult(data)['reaction.stellarswirl_vortex_1_contribution'];
    expect(vortexRes.average / vortexRes.normal).toBeCloseTo(1.45, 5);
    const immediateRes = byName.stellarswirl_anemo_contribution.getResult(data)['reaction.stellarswirl_anemo_contribution'];
    expect(immediateRes.average / immediateRes.normal).toBeCloseTo(1.05, 5);
});

test('Empyrean Sojourn grants +20% Energy Recharge (2pc) and static +25% Skill & Burst DMG (4pc)', () => {
    const empyrean = DB.Artifacts.Sets.get('EmpyreanSojourn');

    const twoPiece = applySet(empyrean, 2);
    expect(twoPiece.get('recharge')).toBe(20);
    expect(twoPiece.get('dmg_skill')).toBe(0);
    expect(twoPiece.get('dmg_burst')).toBe(0);

    const fourPiece = applySet(empyrean, 4);
    expect(fourPiece.get('recharge')).toBe(20);
    expect(fourPiece.get('dmg_skill')).toBe(25);
    expect(fourPiece.get('dmg_burst')).toBe(25);
});

test.each([
    ['eng', '../src/js/lang/eng.js'],
    ['rus', '../src/js/lang/rus.js'],
])('7.3 artifact set descriptions render cleanly in %s without unresolved tokens', (_lang, langFile) => {
    loadLang(langFile);
    for (const key of ['EpochalAdvent', 'EmpyreanSojourn']) {
        const set = DB.Artifacts.Sets.get(key);
        for (const cond of set.getConditions(4)) {
            const descr = cond.getDescription(cond.getStats({}));
            expect(descr).toBeTruthy();
            expect(descr).not.toContain('?');
            expect(descr).not.toContain('%{');
        }
    }
});
