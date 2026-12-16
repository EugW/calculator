import React from 'react';
import fs from 'fs';
import path from 'path';
import NodeModule from 'module';
import { transformSync } from '@babel/core';
import * as capture from '../src/js/classes/Importer/Capture';
import * as gameplay from '../src/js/classes/Importer/Gameplay';
import * as rotation from '../src/js/classes/Rotation';
import * as stats from '../src/js/classes/Stats';
import { Serializer } from '../src/js/classes/Serializer';
import { StorageItemSettings } from '../src/js/ui/classes/StorageItem/Settings';
import { CalcObjectEnemy } from '../src/js/classes/CalcObject/Enemy';
import { Team } from '../src/js/classes/Team';
import { DB } from '../src/js/db/DB';
import table from '../src/js/classes/Importer/Capture/HitTable.json';
import { CAPTURE_ADAPTERS } from '../src/js/classes/Importer/Capture/Adapters/Registry';
import { makeBuild } from './support/team';

global.DB = DB;
global.UI = {Lang: {get: key => key}, ConfirmWindow: {show: (title, text, confirmed) => confirmed()}};
const Probe = props => React.createElement('probe', props);
let fetchTable = () => Promise.resolve(table);
const dependencies = {
    react: React, 'html-react-parser': (s) => s, '__database': DB, '__ui': global.UI,
    '../../classes/Importer/Gameplay': gameplay,
    '../../classes/Importer/Capture/HitTable': {loadHitTable: () => fetchTable()},
    '../../classes/Importer/Capture/Adapters': {loadCaptureAdapters: () => Promise.resolve(CAPTURE_ADAPTERS)},
    '../../../classes/Importer/Capture': capture,
    '../../../classes/Rotation': rotation,
    '../../../classes/Stats': stats,
    '../Lang': {Lang: class {get(key) {return key;}}},
    '../../Lang': {Lang: class {get(key) {return key;}}},
    '../Tab': {Tab: class {}},
    '../../classes/ArtifactActionPredictor': {normalizePrepWorkers: v => Number(v) || 1},
    '../../classes/GPUOptimizerContract': {GPU_TOP_K_MAX_BATCH_COMBINATIONS: 16777216, normalizeGPUOptimizerBatchSize: v => v || 'auto'},
};

function loadUi(file) {
    const filename = path.resolve(__dirname, '../src/js/ui/', file);
    const loaded = new NodeModule(filename, module);
    loaded.filename = filename;
    loaded.require = request => dependencies[request] || new Proxy({}, {get: () => Probe});
    loaded._compile('const DB = require("__database"), UI = require("__ui");\n' + transformSync(fs.readFileSync(filename, 'utf8'), {
        filename, configFile: false, babelrc: false,
        presets: [['@babel/preset-env', {targets: {node: 'current'}}], '@babel/preset-react'],
    }).code, filename);
    return loaded.exports;
}

const {GameplayImportView} = loadUi('Tab/GameplayImport.jsx');
const {RotationEditor} = loadUi('Components/Rotation/Editor.jsx');
const {recordedComparison, summarizeRecordedDamage, formatRecordedDiff} = loadUi('Components/Rotation/List.jsx');
const {SettingsView} = loadUi('Tab/Settings.jsx');

const ZIBAI = 10000126;
const LINNEA = 10000130;
const NICOLE = 10000131;
const FURINA = 10000089;
const KEY_OF_KHAJ_NISUT = 11511;
const ANGELOS_HEPTADES = 14523;
const NIC_E = 2601862245; // Avatar_Nicole_ElementalArt
const NIC_NA1 = 3708452302; // Avatar_Nicole_Attack01

function stateful(component) {
    component.setState = (patch) => {
        Object.assign(component.state, typeof patch === 'function' ? patch(component.state) : patch);
    };
    return component;
}

function elements(node, predicate, result = []) {
    if (Array.isArray(node)) node.forEach(child => elements(child, predicate, result));
    else if (React.isValidElement(node)) {
        if (predicate(node)) result.push(node);
        elements(node.props.children, predicate, result);
    }
    return result;
}

function text(node) {
    if (Array.isArray(node)) return node.map(text).join('');
    if (React.isValidElement(node)) return text(node.props.children);
    return node === null || node === undefined || typeof node === 'boolean' ? '' : String(node);
}

function makeSampleArtifact(overrides = {}) {
    return Object.assign({
        setKey: 'GoldenTroupe',
        slotKey: 'flower',
        level: 20,
        rarity: 5,
        mainStatKey: 'hp',
        lock: true,
        substats: [
            {key: 'critRate_', value: 10.5, initialValue: 3.5},
            {key: 'critDMG_', value: 14.0, initialValue: 7.0},
            {key: 'hp_', value: 9.9, initialValue: 5.0},
            {key: 'enerRech_', value: 5.8, initialValue: 5.8},
        ],
        totalRolls: 9,
        astralMark: false,
        elixirCrafted: false,
        unactivatedSubstats: [],
        itemId: 32543,
    }, overrides);
}

const fullPresetCapture = JSON.stringify({
    format: 'gi-rotation',
    version: 3,
    game: '7.2',
    avatars: [{entity: 10, skills: [11312], abilities: [NIC_NA1]}],
    party: [
        {
            avatar: NICOLE,
            depot: 13101,
            level: 100,
            ascension: 6,
            constellation: 6,
            talent: {auto: 1, skill: 10, burst: 9},
            weapon: {id: ANGELOS_HEPTADES, level: 90, ascension: 6, refinement: 1},
            artifacts: [
                makeSampleArtifact({slotKey: 'flower', mainStatKey: 'hp', itemId: 32543}),
                makeSampleArtifact({slotKey: 'plume', mainStatKey: 'atk', itemId: 32523}),
            ],
        },
        {
            avatar: FURINA,
            depot: 8901,
            level: 95,
            ascension: 6,
            constellation: 6,
            talent: {auto: 10, skill: 10, burst: 10},
            weapon: {id: KEY_OF_KHAJ_NISUT, level: 90, ascension: 6, refinement: 5},
            artifacts: [
                makeSampleArtifact({
                    setKey: 'UnknownSetNameForFallbackTest',
                    slotKey: 'flower',
                    mainStatKey: 'hp',
                    itemId: 32543,
                }),
            ],
        },
    ],
    enemy: {level: 103},
    events: [
        {type: 'switch', t: 0.1, entity: 10},
        {type: 'mod', t: 0.5, act: 'add', target: 10, ability: NIC_E, mod: 15},
        {type: 'hit', t: 1.0, attacker: 10, damage: 1000, crit: false, element: 'Pyro', ability: NIC_NA1, local: 529},
    ],
});

const legacyV2Capture = JSON.stringify({
    format: 'gi-rotation',
    version: 2,
    game: '7.2',
    avatars: [{entity: 1, skills: [11261], abilities: []}],
    events: [
        {type: 'hit', t: 0, attacker: 1, damage: 500, crit: false, element: 'Geo', anim: 0x80507DD1},
    ],
});

describe('ImporterGameplay', () => {
    test('builds complete team with chars, weapons, artifacts, enemy level, and v3 rotation', () => {
        const result = new gameplay.ImporterGameplay().process(fullPresetCapture, {
            table,
            adapters: CAPTURE_ADAPTERS,
            importConditions: true,
        });

        expect(result.code).toBe(gameplay.GAMEPLAY_CODES.OK);
        expect(result.hasBuilds).toBe(true);
        expect(result.enemy).toEqual({level: 103, fromCapture: true});
        expect(result.team.enemy.levels.level).toBe(103);
        expect(result.team.enemy.getResistances().pyro).toBe(10);

        const members = result.team.getMembers();
        expect(members).toHaveLength(2);

        const nicole = members[0];
        expect(nicole.char.get().getId()).toBe(DB.Chars.get('Nicole').getId());
        expect(nicole.char.getLevels()).toEqual({level: 100, ascension: 6, constellation: 6});
        expect(nicole.char.getSkills()).toEqual({attack: 1, elemental: 10, burst: 9});
        expect(nicole.weapon.get().gameId).toBe(ANGELOS_HEPTADES);
        expect(nicole.weapon.getLevels()).toEqual({level: 90, ascension: 6, refine: 1});
        expect(Object.keys(nicole.getArtifacts()).filter(slot => !!nicole.getArtifacts()[slot])).toHaveLength(2);

        const furina = members[1];
        expect(furina.char.get().getId()).toBe(DB.Chars.get('Furina').getId());
        expect(furina.char.getLevels()).toEqual({level: 95, ascension: 6, constellation: 6});
        expect(furina.weapon.get().gameId).toBe(KEY_OF_KHAJ_NISUT);
        expect(furina.weapon.getLevels()).toEqual({level: 90, ascension: 6, refine: 5});
        // Unrecognized GOOD setKey falls back cleanly to numeric itemId.
        expect(furina.getArtifacts().flower).toBeTruthy();
        expect(furina.getArtifacts().flower.getMetadata().totalRolls).toBe(9);

        const rotItems = result.team.getRotation().getItems();
        expect(rotItems.every(item => item.type === 'feature')).toBe(true);
        expect(rotItems.some(item => (item.overrides || []).some(o => o.type === 'action' && o.action === 'switch'))).toBe(true);
        expect(rotItems.some(item => (item.overrides || []).some(o => o.type === 'condition'))).toBe(true);
    });

    test('keeps current enemy when capture omits enemy level', () => {
        const customEnemy = new CalcObjectEnemy();
        customEnemy.setLevels({level: 92});
        customEnemy.setResistances({pyro: 50, hydro: 10, cryo: 10, electro: 10, dendro: 10, anemo: 10, geo: 10, phys: 10});

        const parsed = JSON.parse(fullPresetCapture);
        delete parsed.enemy;

        const result = new gameplay.ImporterGameplay().process(JSON.stringify(parsed), {
            table,
            adapters: CAPTURE_ADAPTERS,
            currentEnemy: customEnemy,
        });

        expect(result.code).toBe(gameplay.GAMEPLAY_CODES.OK);
        expect(result.enemy).toEqual({level: 92, fromCapture: false});
        expect(result.team.enemy.levels.level).toBe(92);
        expect(result.team.enemy.getResistances().pyro).toBe(50);
    });

    test('loads legacy captures without embedded party using default builds', () => {
        const result = new gameplay.ImporterGameplay().process(legacyV2Capture, {table});

        expect(result.code).toBe(gameplay.GAMEPLAY_CODES.OK);
        expect(result.hasBuilds).toBe(false);
        expect(result.party).toHaveLength(1);
        expect(result.party[0].char.getId()).toBe(DB.Chars.get('Zibai').getId());
        expect(result.party[0].artifactCount).toBe(0);
        expect(result.team.getRotation().getItems().map(i => i.feature)).toEqual(['attack.normal_hit_1']);
    });

    test('rejects invalid files, non-capture JSON, and empty parties', () => {
        const imp = new gameplay.ImporterGameplay();
        expect(imp.process('not json').code).toBe(gameplay.GAMEPLAY_CODES.ERROR_INVALID_FILE);
        expect(imp.process('{"format": "GOOD", "artifacts": []}').code).toBe(gameplay.GAMEPLAY_CODES.ERROR_INVALID_FORMAT);
        expect(imp.process(JSON.stringify({format: 'gi-rotation', version: 99, events: []})).code)
            .toBe(gameplay.GAMEPLAY_CODES.ERROR_NEWER_VERSION);
        expect(imp.process(legacyV2Capture).code).toBe(gameplay.GAMEPLAY_CODES.ERROR_NO_TABLE);
        expect(imp.process(JSON.stringify({format: 'gi-rotation', version: 1, events: []})).code)
            .toBe(gameplay.GAMEPLAY_CODES.ERROR_NO_PARTY);
    });

    test('imports Imaginarium Theater Fantastical Blessings onto blessed characters (v2 and v3)', () => {
        const OUTSIDER_BUFF = 1289494599; // ActivityAbility_RoleCombat_OutsiderBuff_01
        const parsed = JSON.parse(fullPresetCapture);
        parsed.avatars.push({entity: 20, skills: [10891], abilities: [OUTSIDER_BUFF]});
        parsed.initial = {
            mods: [{ability: OUTSIDER_BUFF, mod: 0, target: 20}],
        };

        const result = new gameplay.ImporterGameplay().process(JSON.stringify(parsed), {
            table,
            adapters: CAPTURE_ADAPTERS,
            importConditions: true,
        });

        expect(result.code).toBe(gameplay.GAMEPLAY_CODES.OK);
        expect(result.party.map(p => p.imaginariumTheatre)).toEqual([false, true]);
        const [nicole, furina] = result.team.getMembers();
        expect(!!nicole.char.settings.imaginarium_theatre).toBe(false);
        expect(furina.char.settings.imaginarium_theatre).toBe(true);

        // Preserved across team clone / serialization and reflected in stats (+20% HP).
        const cloned = result.team.clone();
        expect(cloned.getMember(1).char.settings.imaginarium_theatre).toBe(true);
        const baseline = new gameplay.ImporterGameplay().process(fullPresetCapture, {
            table,
            adapters: CAPTURE_ADAPTERS,
            importConditions: true,
        });
        const hpWithTheater = result.team.view().member(furina).getStats().stats.getTotal('hp');
        const hpWithoutTheater = baseline.team.view().member(baseline.team.getMember(1)).getStats().stats.getTotal('hp');
        const baseHp = furina.char.getStats().stats.get('hp_base');
        expect(hpWithTheater - hpWithoutTheater).toBeCloseTo(baseHp * 0.2, 4);

        // Also works on legacy v2 recordings (avatars[].abilities without initial.mods or party[]).
        const v2Parsed = JSON.parse(legacyV2Capture);
        v2Parsed.avatars[0].abilities = [OUTSIDER_BUFF];
        const v2Result = new gameplay.ImporterGameplay().process(JSON.stringify(v2Parsed), {table});
        expect(v2Result.code).toBe(gameplay.GAMEPLAY_CODES.OK);
        expect(v2Result.party[0].imaginariumTheatre).toBe(true);
        expect(v2Result.team.getMember(0).char.settings.imaginarium_theatre).toBe(true);
    });
});

describe('GameplayImportView and RotationEditor', () => {
    function makeApp(initialTeam) {
        const setTeams = [];
        const storageWrites = [];
        return {
            setTeams,
            storageWrites,
            app: {
                team: initialTeam || Team.fromMember(makeBuild('Zibai')),
                getTeam() { return this.team; },
                setTeam(nextTeam) { this.team = nextTeam; setTeams.push(nextTeam); },
                showBetaContent() { return false; },
                storage: {artifacts: {addArtifacts: (...args) => storageWrites.push(args)}},
            },
        };
    }

    function openView(initialTeam) {
        const ctx = makeApp(initialTeam);
        const view = stateful(new GameplayImportView({app: ctx.app, title: 'tab_header.gameplay_import'}));
        return {...ctx, view};
    }

    function load(view, value) {
        view.handleChangeText(value);
        view.componentDidUpdate();
    }

    function status(view) {
        return text(elements(view.render(), node => node.props.className === 'gameplay-status'));
    }

    function importButton(view) {
        return elements(view.render(), node => node.props.title === 'gameplay_import.import_team')[0];
    }

    test('disables import when empty and fetches hit table + adapters on demand', async () => {
        let fetches = 0;
        fetchTable = () => { ++fetches; return Promise.resolve(table); };
        const {view, setTeams, storageWrites} = openView();

        expect(status(view)).toBe('gameplay_import.source_empty');
        expect(importButton(view).props.disabled).toBe(true);

        load(view, fullPresetCapture);
        expect(status(view)).toBe('gameplay_import.loading_data');
        expect(importButton(view).props.disabled).toBe(true);

        await Promise.resolve();
        await Promise.resolve();
        expect(fetches).toBe(1);
        expect(status(view)).toBe('gameplay_import.ready');
        expect(importButton(view).props.disabled).toBe(false);

        view.handleImport();
        expect(setTeams).toHaveLength(1);
        expect(setTeams[0].getMembers().map(m => m.char.get().getId())).toEqual([
            DB.Chars.get('Nicole').getId(),
            DB.Chars.get('Furina').getId(),
        ]);
        expect(setTeams[0].enemy.levels.level).toBe(103);
        expect(setTeams[0].getRotation().getItems().some(item => (item.overrides || []).some(o => o.type === 'condition'))).toBe(true);
        // Artifact storage is never modified.
        expect(storageWrites).toEqual([]);
        expect(status(view)).toBe('gameplay_import.import_applied');
    });

    test('renders Imaginarium Theatre badge on blessed party members in import preview', async () => {
        const OUTSIDER_BUFF = 1289494599;
        const parsed = JSON.parse(fullPresetCapture);
        parsed.avatars.push({entity: 20, skills: [10891], abilities: [OUTSIDER_BUFF]});
        fetchTable = () => Promise.resolve(table);
        const {view, setTeams} = openView();

        load(view, JSON.stringify(parsed));
        await Promise.resolve();
        await Promise.resolve();

        const badges = elements(view.render(), node => node.props.className === 'gameplay-party-badge');
        expect(badges).toHaveLength(1);
        expect(text(badges[0])).toBe('talent_name.imaginarium_theatre');

        view.handleImport();
        expect(setTeams[0].getMember(0).char.settings.imaginarium_theatre).toBeUndefined();
        expect(setTeams[0].getMember(1).char.settings.imaginarium_theatre).toBe(true);
    });

    test('asks for confirmation before replacing the team', async () => {
        fetchTable = () => Promise.resolve(table);
        const asked = [];
        const origConfirm = global.UI.ConfirmWindow.show;
        global.UI.ConfirmWindow.show = (title, message) => { asked.push(message); };
        try {
            const {view, setTeams} = openView();
            load(view, fullPresetCapture);
            await Promise.resolve();
            await Promise.resolve();

            view.handleImport();
            expect(asked).toEqual(['gameplay_import.confirm_replace']);
            expect(setTeams).toEqual([]);
        } finally {
            global.UI.ConfirmWindow.show = origConfirm;
        }
    });

    test('reports failed hit-table fetches and retries on a different text', async () => {
        fetchTable = () => Promise.reject(new Error('offline'));
        const {view} = openView();

        load(view, legacyV2Capture);
        await Promise.resolve();
        await Promise.resolve();
        expect(status(view)).toBe('gameplay_import.error_4');
        expect(importButton(view).props.disabled).toBe(true);

        let fetches = 0;
        fetchTable = () => { ++fetches; return Promise.resolve(table); };
        view.componentDidUpdate();
        expect(fetches).toBe(0);

        load(view, legacyV2Capture + ' ');
        expect(fetches).toBe(1);
        await Promise.resolve();
        await Promise.resolve();
        expect(status(view)).toBe('gameplay_import.ready');
        const warnings = elements(view.render(), node => node.props.className === 'gameplay-warning');
        expect(warnings.map(text)).toContain('gameplay_import.legacy_no_builds');
    });

    test('shows damage lost warning for partial v1 fights and lets user disable conditions or combine hits', async () => {
        fetchTable = () => Promise.resolve(table);
        const {view, setTeams} = openView();

        const partialV1 = JSON.stringify({
            format: 'gi-rotation',
            version: 1,
            team: [{avatar: ZIBAI}, {avatar: LINNEA}],
            events: [
                {type: 'hit', avatar: ZIBAI, talents: ['s2.p1'], damage: 100},
                {type: 'hit', avatar: ZIBAI, talents: ['c6.p1'], damage: 900},
            ],
        });
        load(view, partialV1);
        const warnings = elements(view.render(), node => node.props.className === 'gameplay-warning').map(text);
        expect(warnings.some(w => w.includes('gameplay_import.damage_lost: 90%'))).toBe(true);

        load(view, fullPresetCapture);
        await Promise.resolve();
        await Promise.resolve();
        view.setState({importConditions: false});
        view.handleImport();
        expect(setTeams[0].getRotation().getItems().every(item => item.type === 'feature' && !item.overrides)).toBe(true);
    });

    test('RotationEditor no longer has the Import recorded fight button', () => {
        const team = Team.fromMember(makeBuild('Zibai'));
        const editor = new RotationEditor({build: team.getMembers()[0], onRotationChange: () => {}});
        expect(editor.handleImportCapture).toBeUndefined();
        expect(editor.menuButtons.some(b => b.title === 'rotation_view.import_capture')).toBe(false);
    });
});

describe('recorded damage serialization, comparison, and Settings toggle', () => {
    test('Rotation stays v5 without recorded damage and round-trips recorded damage as v6', () => {
        const charId = DB.Chars.get('Nicole').getId();
        const plain = new rotation.Rotation({
            items: [{type: 'feature', charId, feature: 'attack.normal_hit_1', count: 1, reaction: 0}],
        });
        expect(plain.serialize()[0]).toBe(5);

        const withRec = new rotation.Rotation({
            items: [
                {type: 'feature', charId, feature: 'attack.normal_hit_1', count: 1, reaction: 0, recordedDamage: 123456.7, recordedCrit: 1},
                {type: 'feature', charId, feature: 'attack.normal_hit_2', count: 2, reaction: 2, recordedDamage: 98765.4, recordedCrit: 2},
                {type: 'feature', charId, feature: 'attack.normal_hit_3', count: 1, reaction: 0},
            ],
        });
        const raw = withRec.serialize();
        expect(raw[0]).toBe(6);

        const packed = Serializer.pack(withRec);
        const restored = rotation.Rotation.deserialize(Serializer.unpack(packed));
        expect(restored.getItems()).toMatchObject([
            {feature: 'attack.normal_hit_1', recordedDamage: 123456.7, recordedCrit: 1},
            {feature: 'attack.normal_hit_2', recordedDamage: 98765.4, recordedCrit: 2},
            {feature: 'attack.normal_hit_3'},
        ]);
        expect(restored.getItems()[2].recordedDamage).toBeUndefined();
    });

    test('ImporterGameplay preserves recorded damage and crit state on imported hits (including combined)', () => {
        const res = new gameplay.ImporterGameplay().process(fullPresetCapture, {
            table,
            adapters: CAPTURE_ADAPTERS,
            importConditions: true,
        });
        const hitItem = res.team.getRotation().getItems().find(i => i.type === 'feature');
        expect(hitItem.recordedDamage).toBe(1000);
        expect(hitItem.recordedCrit).toBe(0);

        // Cloning the team preserves recorded damage through Rotation.serialize/deserialize.
        const clonedHit = res.team.clone().getRotation().getItems().find(i => i.type === 'feature');
        expect(clonedHit.recordedDamage).toBe(1000);
        expect(clonedHit.recordedCrit).toBe(0);

        // Combining hits sums recordedDamage and marks mixed crit/non-crit as 2.
        const mixed = JSON.stringify({
            format: 'gi-rotation',
            version: 1,
            team: [{avatar: ZIBAI}],
            events: [
                {type: 'hit', avatar: ZIBAI, talents: ['s2.p1'], damage: 1000.4, crit: false},
                {type: 'hit', avatar: ZIBAI, talents: ['s2.p1'], damage: 2500.5, crit: true},
            ],
        });
        const comb = new gameplay.ImporterGameplay().process(mixed, {combine: true});
        expect(comb.team.getRotation().getItems()).toMatchObject([
            {feature: 'skill.zibai_spirit_steed_hit_1', count: 2, recordedDamage: 3500.9, recordedCrit: 2},
        ]);
    });

    test('recordedComparison and summarizeRecordedDamage match crit, non-crit, reactions, and repeats', () => {
        const critCmp = recordedComparison(
            {type: 'feature', count: 1, recordedDamage: 20000, recordedCrit: 1},
            {count: 1, result: {normal: 10000, crit: 20100, average: 18000}},
        );
        expect(critCmp.critLabel).toBe('crit');
        expect(critCmp.calc).toBe(20100);
        expect(formatRecordedDiff(critCmp.diffPct)).toBe('+0.50%');

        const reactionCmp = recordedComparison(
            {type: 'feature', count: 1, recordedDamage: 5000, recordedCrit: 0},
            {count: 1, result: {normal: 5000, crit: 0, average: 5000}},
        );
        expect(reactionCmp.critLabel).toBeNull();
        expect(reactionCmp.calc).toBe(5000);

        const summary = summarizeRecordedDamage(
            [
                {type: 'feature', count: 1, recordedDamage: 10000, recordedCrit: 0},
                {type: 'feature', count: 1, disabled: true, recordedDamage: 99999, recordedCrit: 1},
                {type: 'repeat', count: 2, items: [
                    {type: 'feature', count: 1, recordedDamage: 20000, recordedCrit: 1},
                ]},
            ],
            [
                {count: 1, result: {normal: 10000, crit: 20000, average: 15000}},
                {count: 1, result: {normal: 10000, crit: 20200, average: 15000}},
            ],
        );
        expect(summary.count).toBe(2);
        expect(summary.recorded).toBe(50000);
        expect(summary.calc).toBe(50400);
        expect(formatRecordedDiff(summary.diffPct)).toBe('+0.80%');
    });

    test('Settings toggle persists show_recorded_damage and triggers app refresh', () => {
        const store = {};
        const prevLocalStorage = global.localStorage;
        global.localStorage = {
            getItem: (k) => (k in store ? store[k] : null),
            setItem: (k, v) => { store[k] = String(v); },
            removeItem: (k) => { delete store[k]; },
        };
        try {
            const settings = new StorageItemSettings();
            expect(settings.showRecordedDamage()).toBe(false);
            settings.set('show_recorded_damage', 1);
            expect(settings.showRecordedDamage()).toBe(true);

            let refreshed = 0;
            const app = {
                getSetting: (k) => settings.get(k),
                setSetting: (k, v) => settings.set(k, v),
                showBetaContent: () => false,
                showRecordedDamage: () => settings.showRecordedDamage(),
                refresh: () => { ++refreshed; },
                storage: {sync: {isScriptsLoaded: () => false}},
            };
            const view = stateful(new SettingsView({app}));
            const checkbox = elements(view.render(), node => node.props.title === 'settings_view.show_recorded_damage')[0];
            expect(checkbox).toBeTruthy();
            expect(checkbox.props.checked).toBe(true);

            checkbox.props.onChange(false);
            expect(settings.showRecordedDamage()).toBe(false);
            expect(refreshed).toBe(1);
        } finally {
            global.localStorage = prevLocalStorage;
        }
    });
});
