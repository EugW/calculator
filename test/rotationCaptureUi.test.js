import React from 'react';
import fs from 'fs';
import path from 'path';
import NodeModule from 'module';
import { transformSync } from '@babel/core';
import * as capture from '../src/js/classes/Importer/Capture';
import * as rotation from '../src/js/classes/Rotation';
import { Team } from '../src/js/classes/Team';
import { DB } from '../src/js/db/DB';
import table from '../src/js/classes/Importer/Capture/HitTable.json';
import { makeBuild } from './support/team';

global.DB = DB;
global.UI = {Lang: {get: key => key}, ConfirmWindow: {show: (title, text, confirmed) => confirmed()}};
const Probe = props => React.createElement('probe', props);
// The hit table is fetched when a file needs it: each test says how that goes.
let fetchTable = () => Promise.resolve(table);
const dependencies = {
    react: React, '__database': DB, '__ui': global.UI,
    '../../../classes/Importer/Capture': capture,
    '../../../classes/Importer/Capture/HitTable': {loadHitTable: () => fetchTable()},
    '../../../classes/Rotation': rotation,
    '../../Lang': {Lang: class {get(key) {return key;}}},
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
const {RotationCaptureModal} = loadUi('Components/Rotation/CaptureModal.jsx');
const {RotationEditor} = loadUi('Components/Rotation/Editor.jsx');

const ZIBAI = 10000126;
const LINNEA = 10000130;
const COLUMBINA = 10000125;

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

function makeTeam(...charKeys) {
    const members = charKeys.map(makeBuild);
    const team = Team.fromMember(members[0]);
    members.slice(1).forEach((member, index) => team.setMember(index + 1, member));
    return team;
}

const fight = JSON.stringify({format: 'gi-rotation', version: 1, events: [
    {type: 'hit', avatar: ZIBAI, talents: ['s2.p1']},
    {type: 'hit', avatar: LINNEA, talents: ['s2.p1']},
    {type: 'hit', avatar: ZIBAI, talents: ['s2.p1']},
    {type: 'hit', avatar: COLUMBINA, talents: ['s2.p1']},
]});

function openModal(team) {
    const saved = [];
    const modal = stateful(new RotationCaptureModal({build: team.getMembers()[0]}));
    modal.show({}, (items, opts) => saved.push({items, opts}));
    return {modal, saved};
}

function status(modal) {
    return text(elements(modal.render(), node => node.props.className === 'capture-status'));
}

function confirmButton(modal) {
    return elements(modal.render(), node => node.props.title === 'modal_buttons.confirm')[0];
}

function warning(modal) {
    return text(elements(modal.render(), node => node.props.className === 'capture-warning'));
}

// A fight as the recorder writes it now: what the game said, nothing named.
const rawFight = JSON.stringify({format: 'gi-rotation', version: 2, game: '7.2',
    avatars: [{entity: 1, skills: [11261], abilities: []}],
    events: [
        // Zibai's first normal attack, by the hash of its animation event's name.
        {type: 'hit', t: 0, attacker: 1, damage: 500, crit: false, element: 'Geo', anim: 0x80507DD1},
    ]});

/** Loads a text as React would: the window looks at it again after the change. */
function load(modal, value) {
    modal.handleChangeText(value);
    modal.componentDidUpdate();
}

describe('the window that loads a recorded fight into the rotation', () => {
    test('nothing can be imported until a fight is loaded', () => {
        const {modal, saved} = openModal(makeTeam('Zibai', 'Linnea'));

        expect(status(modal)).toBe('rotation_view.capture_empty');
        expect(confirmButton(modal).props.disabled).toBe(true);

        modal.handleSave();
        expect(saved).toEqual([]);
    });

    test('a loaded fight shows what will be imported and what is left out', () => {
        const {modal} = openModal(makeTeam('Zibai', 'Linnea'));
        modal.handleChangeText(fight);

        expect(status(modal)).toBe(
            'rotation_view.capture_count_hits: 4 · rotation_view.capture_count_imported: 3'
            + ' · rotation_view.capture_count_no_member: 1 · rotation_view.capture_count_unmatched: 0'
        );
        expect(confirmButton(modal).props.disabled).toBe(false);

        // Columbina is not in the team: named with her number of hits.
        const skipped = elements(modal.render(), node => node.props.className === 'capture-skipped-row');
        expect(skipped.map(text)).toEqual([DB.Chars.get('Columbina').getName() + '1']);
    });

    test('the import gives the items, separate or combined, and whether they are added', () => {
        const {modal, saved} = openModal(makeTeam('Zibai', 'Linnea'));
        modal.handleChangeText(fight);
        modal.handleSave();

        expect(saved[0].items.map(item => [item.feature, item.count])).toEqual([
            ['skill.zibai_spirit_steed_hit_1', 1],
            ['skill.lumi_pound_pound_pummeler_dmg', 1],
            ['skill.zibai_spirit_steed_hit_1', 1],
        ]);
        expect(saved[0].opts).toEqual({append: false});
        expect(modal.state.isVisible).toBe(false);

        modal.show({}, modal.saveCallback);
        modal.handleChangeText(fight);
        modal.setState({combine: true, append: true});
        modal.handleSave();

        expect(saved[1].items.map(item => [item.feature, item.count])).toEqual([
            ['skill.zibai_spirit_steed_hit_1', 2],
            ['skill.lumi_pound_pound_pummeler_dmg', 1],
        ]);
        expect(saved[1].opts).toEqual({append: true});
    });

    test('a fight that says only what the game said is read once the game data is fetched', async () => {
        let fetches = 0;
        fetchTable = () => { ++fetches; return Promise.resolve(table); };
        const {modal, saved} = openModal(makeTeam('Zibai'));

        load(modal, rawFight);
        expect(status(modal)).toBe('rotation_view.capture_loading_data');
        expect(confirmButton(modal).props.disabled).toBe(true);

        await Promise.resolve();
        await Promise.resolve();
        expect(status(modal)).toContain('rotation_view.capture_count_imported: 1');
        modal.handleSave();
        expect(saved[0].items.map(item => item.feature)).toEqual(['attack.normal_hit_1']);

        // It is fetched once: the next file is read at once.
        modal.show({}, modal.saveCallback);
        load(modal, rawFight);
        expect(status(modal)).toContain('rotation_view.capture_count_imported: 1');
        expect(fetches).toBe(1);
    });

    test('game data that cannot be fetched is said, and tried again for the next file', async () => {
        fetchTable = () => Promise.reject(new Error('offline'));
        const {modal} = openModal(makeTeam('Zibai'));

        load(modal, rawFight);
        await Promise.resolve();
        await Promise.resolve();
        expect(status(modal)).toBe('rotation_view.capture_error_4');
        expect(confirmButton(modal).props.disabled).toBe(true);
        // Not again and again for the same text.
        let fetches = 0;
        fetchTable = () => { ++fetches; return Promise.resolve(table); };
        modal.componentDidUpdate();
        expect(fetches).toBe(0);

        load(modal, rawFight + ' ');
        expect(fetches).toBe(1);
        await Promise.resolve();
        await Promise.resolve();
        expect(status(modal)).toContain('rotation_view.capture_count_imported: 1');
    });

    test('how much of the recorded damage is left out is said', () => {
        const {modal} = openModal(makeTeam('Zibai', 'Linnea'));
        const fought = (events) => JSON.stringify({format: 'gi-rotation', version: 1, events});

        // A tenth of the hits and nine tenths of the damage.
        modal.handleChangeText(fought([
            {type: 'hit', avatar: ZIBAI, talents: ['s2.p1'], damage: 100},
            {type: 'hit', avatar: COLUMBINA, talents: ['s2.p1'], damage: 900},
        ]));
        expect(warning(modal)).toBe('rotation_view.capture_damage_lost: 90%');

        modal.handleChangeText(fought([
            {type: 'hit', avatar: ZIBAI, talents: ['s2.p1'], damage: 970},
            {type: 'hit', avatar: ZIBAI, talents: ['c6.p1'], damage: 30},
        ]));
        expect(warning(modal)).toBe('rotation_view.capture_damage_lost: 3.0%');

        // Nothing is left out, or the file has no damage in it: nothing is said.
        modal.handleChangeText(fought([{type: 'hit', avatar: ZIBAI, talents: ['s2.p1'], damage: 100}]));
        expect(warning(modal)).toBe('');
        modal.handleChangeText(fight);
        expect(warning(modal)).toBe('');
    });

    test('a file that is no recorded fight says so and imports nothing', () => {
        const {modal, saved} = openModal(makeTeam('Zibai'));

        modal.handleChangeText('{"format": "GOOD", "artifacts": []}');
        expect(status(modal)).toBe('rotation_view.capture_error_2');
        expect(confirmButton(modal).props.disabled).toBe(true);

        modal.handleChangeText('not json');
        expect(status(modal)).toBe('rotation_view.capture_error_1');

        modal.handleSave();
        expect(saved).toEqual([]);
    });
});

describe('the rotation editor importing a recorded fight', () => {
    function makeEditor(team, imported, opts) {
        const changes = [];
        const editor = new RotationEditor({
            build: team.getMembers()[0],
            onRotationChange: (value) => changes.push(value),
        });
        // As render() leaves it: a copy of the team's rotation.
        editor.rotation = team.getRotation().clone();
        editor.captureModal = {show: (data, callback) => callback(imported, opts)};
        return {editor, changes};
    }

    const hit = (charKey, feature) => ({type: 'feature', charId: DB.Chars.get(charKey).getId(), feature, count: 1, reaction: 0});

    test('replaces the rotation, or adds to it', () => {
        const team = makeTeam('Zibai', 'Linnea');
        team.setRotation(new rotation.Rotation({items: [hit('Zibai', 'attack.normal_hit_1')]}));
        const imported = [hit('Zibai', 'skill.zibai_spirit_steed_hit_1'), hit('Linnea', 'skill.lumi_pound_pound_pummeler_dmg')];

        let {editor, changes} = makeEditor(team, imported, {append: false});
        editor.handleImportCapture();
        expect(changes[0].getItems().map(item => item.feature)).toEqual([
            'skill.zibai_spirit_steed_hit_1', 'skill.lumi_pound_pound_pummeler_dmg',
        ]);

        ({editor, changes} = makeEditor(team, imported, {append: true}));
        editor.handleImportCapture();
        expect(changes[0].getItems().map(item => item.feature)).toEqual([
            'attack.normal_hit_1', 'skill.zibai_spirit_steed_hit_1', 'skill.lumi_pound_pound_pummeler_dmg',
        ]);
    });

    test('asks before replacing a rotation that has items, and only then', () => {
        const asked = [];
        const confirm = global.UI.ConfirmWindow.show;
        global.UI.ConfirmWindow.show = (title, message) => { asked.push(message); };
        try {
            const team = makeTeam('Zibai');
            const imported = [hit('Zibai', 'skill.zibai_spirit_steed_hit_1')];

            // An empty rotation is replaced without asking.
            let {editor, changes} = makeEditor(team, imported, {append: false});
            editor.handleImportCapture();
            expect(asked).toEqual([]);
            expect(changes.length).toBe(1);

            team.setRotation(new rotation.Rotation({items: [hit('Zibai', 'attack.normal_hit_1')]}));
            ({editor, changes} = makeEditor(team, imported, {append: false}));
            editor.handleImportCapture();
            expect(asked).toEqual(['rotation_view.confirm_load']);
            // Not confirmed: the rotation is left as it was.
            expect(changes).toEqual([]);

            // Adding to it loses nothing, so it is not asked about.
            ({editor, changes} = makeEditor(team, imported, {append: true}));
            editor.handleImportCapture();
            expect(asked.length).toBe(1);
            expect(changes.length).toBe(1);
        } finally {
            global.UI.ConfirmWindow.show = confirm;
        }
    });
});
