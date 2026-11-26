import React from 'react';
import fs from 'fs';
import path from 'path';
import NodeModule from 'module';
import { transformSync } from '@babel/core';
import { App } from '../src/js/classes/App';
import { CalcSet } from '../src/js/classes/CalcSet';
import * as feedClasses from '../src/js/classes/Preset/Feed';
import * as recordClasses from '../src/js/classes/Preset/Record';
import * as serializerClasses from '../src/js/classes/Serializer';
import * as teamClasses from '../src/js/classes/Team';
import * as legacyClasses from '../src/js/classes/Team/Legacy';
import { DB } from '../src/js/db/DB';
import { makeBuild } from './support/team';
import released from './fixtures/public-main-builds.json';

global.DB = DB;
global.UI = {Layout: {refresh: () => {}}};

const {PRESET_KINDS, teamPresetRecord} = recordClasses;
const {Team} = teamClasses;
const {VirtualCharacter} = legacyClasses;
const {Serializer} = serializerClasses;

// The Presets tab, without a browser: the module is loaded with its
// components replaced by probes, as in teamTabUi, and with the endpoints
// replaced by lists.

/** The endpoints of both kinds over plain lists, in pages of ten. */
class FakeApi {
    constructor() {
        FakeApi.instance = this;
        this.reset();
    }

    reset() {
        this.records = {[PRESET_KINDS.TEAM]: [], [PRESET_KINDS.CHARACTER]: []};
        this.calls = [];
        this.saved = [];
        this.error = null;
    }

    async list(kind, filters, offset) {
        this.calls.push(['list', kind, offset]);
        if (this.error) return {ok: false, presets: [], total: 0, hasMore: false, error: this.error};
        const all = this.records[kind];
        return {ok: true, presets: all.slice(offset, offset + 10), total: all.length, hasMore: offset + 10 < all.length};
    }

    async saveTeam(preset) {
        this.saved.push(preset);
        return this.error ? {ok: false, error: this.error} : {ok: true, preset_id: 1};
    }

    async like(kind, id) {
        this.calls.push(['like', kind, id]);
        return this.error ? {ok: false, error: this.error} : {ok: true, liked: true, likes: 5};
    }

    async delete(kind, id) {
        this.calls.push(['delete', kind, id]);
        return this.error ? {ok: false, error: this.error} : {ok: true};
    }
}

const Probe = props => React.createElement('probe', props);
const dependencies = {
    react: React, '__database': DB, '__ui': global.UI,
    // The browser's globals the tab uses: no user is logged in, and an
    // alert goes to the test's.
    '__storage': {getItem: () => null, setItem: () => {}, removeItem: () => {}},
    '__alert': (message) => global.alert(message),
    '../../classes/Serializer': serializerClasses,
    '../../classes/Preset/Feed': feedClasses,
    '../../classes/Preset/Record': recordClasses,
    '../../classes/Team/Legacy': legacyClasses,
    '../../classes/API/Preset': {PresetApi: FakeApi},
    '../../../classes/Team': teamClasses,
    '../Components/SourceName': {sourceName: (source) => 'name of ' + source.getSourceId()},
    '../Lang': {Lang: class {get(key) {return key;}}},
    '../../Lang': {Lang: class {get(key) {return key;}}},
    '../Tab': {Tab: class {}},
};

function loadUi(file) {
    const filename = path.resolve(__dirname, '../src/js/ui/', file);
    const loaded = new NodeModule(filename, module);
    loaded.filename = filename;
    loaded.require = request => dependencies[request] || new Proxy({}, {get: () => Probe});
    loaded._compile('const DB = require("__database"), UI = require("__ui"), localStorage = require("__storage"), alert = require("__alert");\n' + transformSync(fs.readFileSync(filename, 'utf8'), {
        filename, configFile: false, babelrc: false,
        presets: [['@babel/preset-env', {targets: {node: 'current'}}], '@babel/preset-react'],
    }).code, filename);
    return loaded.exports;
}

const slotButtons = loadUi('Components/Character/LoadToSlot.jsx');
dependencies['../Components/Character/LoadToSlot'] = slotButtons;
const {PresetView, PresetTab} = loadUi('Tab/Preset.jsx');
const api = FakeApi.instance;

const charId = (key) => DB.Chars.get(key).getId();
const ids = (team) => team.getSlots().map((member) => member ? member.char.getId() : 0);

/** Every element of a rendered tree, the children of probes included. */
function elements(tree, found = []) {
    if (Array.isArray(tree)) {
        tree.forEach((child) => elements(child, found));
    } else if (tree && typeof tree == 'object' && tree.props) {
        found.push(tree);
        elements(tree.props.children, found);
    }
    return found;
}

const withClass = (tree, name) => elements(tree).filter((item) => typeof item.props.className == 'string'
    && item.props.className.split(' ').includes(name));

/** Hu Tao, with Xingqiu in the third slot and a virtual Sucrose. */
function makeTeam() {
    const team = Team.fromMember(makeBuild('Hutao'));
    team.setMember(2, makeBuild('Xingqiu'));
    team.addLegacy(new VirtualCharacter(DB.Chars.get('Sucrose')));
    team.enemy.setLevels({level: 95});
    return team;
}

/** A preset as its endpoint lists it. */
function listed(id, record, more) {
    return Object.assign({id, title: 'Preset ' + id, description: '', likes: 0, submitter: 'someone', liked_by_user: false}, record, more);
}

const teamRecord = (id, more) => {
    const team = makeTeam();
    return listed(id, teamPresetRecord(team, team.getMember(2)), more);
};

const characterRecord = (id, fixture = released.fixtures.hutaoBennett, more) => listed(id, {
    char_id: String(CalcSet.deserialize(Serializer.unpack(fixture.packed)).char.getId()),
    weapon_id: '85',
    party_ids: fixture.party,
    data_blob: fixture.packed,
}, more);

/**
 * An App without the browser, as in appTeam, with Bennett in the first slot
 * and Kaeya in the second, and its Presets tab.
 */
function setup(records = {}) {
    api.reset();
    Object.assign(api.records, records);

    const app = Object.create(App.prototype);
    app.beta = true;
    app.storage = {
        settings: {get: () => undefined, set: () => {}, showBetaContent: () => app.beta},
        artifacts: {enrichBuild: () => {}},
    };
    app.team = Team.fromMember(makeBuild('Bennet'));
    app.viewedSlot = 0;
    app.newMember(1, DB.Chars.get('Kaeya'));
    app.viewMember(0);

    const view = new PresetView({app, title: 'preset.tab_title'});
    // The tab is not mounted: its state changes at once.
    view.setState = (state, callback) => {
        Object.assign(view.state, typeof state == 'function' ? state(view.state) : state);
        if (callback) callback();
    };

    const asked = [];
    global.UI.ConfirmWindow = {show: (title, message, callback) => asked.push({message, callback})};
    global.alert = jest.fn();

    /** The cards of the list, each as it is rendered. */
    const cards = () => elements(view.render()).filter((item) => typeof item.type == 'function' && item.type.name == 'PresetCard')
        .map((item) => {
            const card = new item.type(item.props);
            card.setState = (state) => Object.assign(card.state, state);
            return {card, props: item.props, tree: card.render()};
        });

    return {app, view, cards, asked};
}

afterEach(() => {
    delete global.alert;
});

describe("the list", () => {
    test("shows the team presets, then the character presets of the released calculator", async () => {
        const {view, cards} = setup({
            [PRESET_KINDS.TEAM]: [teamRecord(1), teamRecord(2)],
            [PRESET_KINDS.CHARACTER]: [characterRecord(1), characterRecord(3)],
        });
        await view.reload();

        expect(view.state.presets.map((item) => item.key)).toEqual(['team-1', 'team-2', 'character-1', 'character-3']);
        expect(view.state.hasMore).toBe(false);
        expect(view.state.loading).toBe(false);
        expect(cards()).toHaveLength(4);
    });

    test("goes on with the next page where the last one ended", async () => {
        const team = Array.from({length: 12}, (unused, index) => teamRecord(index + 1));
        const {view} = setup({[PRESET_KINDS.TEAM]: team, [PRESET_KINDS.CHARACTER]: [characterRecord(1)]});
        await view.reload();

        expect(view.state.presets).toHaveLength(10);
        expect(view.state.hasMore).toBe(true);

        await view._loadMore();
        expect(view.state.presets.map((item) => item.key).slice(10)).toEqual(['team-11', 'team-12', 'character-1']);
        expect(view.state.hasMore).toBe(false);
        expect(api.calls).toEqual([['list', 'team', 0], ['list', 'team', 10], ['list', 'character', 0]]);

        // Nothing is asked for past the end.
        await view._loadMore();
        expect(api.calls).toHaveLength(3);
    });

    test("leaves out a preset it cannot read", async () => {
        const {view} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1), listed(2, {char_id: 1, data_blob: 'zz'}), teamRecord(3)]});
        await view.reload();

        expect(view.state.presets.map((item) => item.key)).toEqual(['team-1', 'team-3']);
    });

    test("leaves out presets with beta content while that is hidden", async () => {
        const {app, view, cards} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)], [PRESET_KINDS.CHARACTER]: [characterRecord(1)]});
        const beta = jest.spyOn(Team.prototype, 'hasBetaContent').mockImplementation(function () {
            return this.getMembers().length == 2;
        });
        await view.reload();
        beta.mockRestore();

        expect(cards()).toHaveLength(2);
        app.beta = false;
        expect(cards().map((item) => item.props.item.key)).toEqual(['character-1']);
    });

    test("reports a failed request and keeps what it had", async () => {
        const {view} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)]});
        await view.reload();

        api.error = 'preset.err_fetch';
        await view.reload();
        expect(global.alert).toHaveBeenCalledWith('preset.err_fetch');
        expect(view.state.presets.map((item) => item.key)).toEqual(['team-1']);
        expect(view.state.loading).toBe(false);
    });

    test("is asked for when the tab is shown for the first time, and follows the team afterwards", async () => {
        const {view} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)]});
        const tab = new PresetTab();
        tab.component = view;
        let shown = false;
        // The tab's container, as the layout shows and hides it.
        tab.root = {is: (what) => what == ':visible' && shown};

        // The page refreshes every tab when it starts: a tab that is not
        // shown asks for nothing, so a page without a server reports nothing.
        tab.refresh();
        await Promise.resolve();
        expect(api.calls).toEqual([]);
        expect(view.hasLoaded).toBe(false);
        expect(view.state.version).toBe(0);

        shown = true;
        tab.refresh();
        tab.refresh();
        await Promise.resolve();
        expect(api.calls.filter(([call, kind]) => call == 'list' && kind == 'team')).toHaveLength(1);
        // Every refresh renders the tab again: its slot buttons show the team.
        expect(view.state.version).toBe(2);
    });

    test("is not asked for by a tab that has no container yet", () => {
        const {view} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)]});
        const tab = new PresetTab();
        tab.component = view;

        tab.refresh();
        expect(api.calls).toEqual([]);
    });
});

describe("a team preset", () => {
    test("is shown by the member it was published from, with its teammates and its virtual characters", async () => {
        const {view, cards} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)]});
        await view.reload();
        const [{tree}] = cards();

        expect(tree.props.className.split(' ')).toEqual(['char-info', 'preset-card', 'team']);

        const icons = elements(tree).filter((item) => item.type == Probe && item.props.char);
        expect(icons.map((item) => [item.props.char.getId(), item.props.size])).toEqual([
            [charId('Xingqiu'), 80], [charId('Hutao'), 40], [charId('Sucrose'), 40],
        ]);
        expect(withClass(tree, 'preset-card-member').map((item) => item.props.className)).toEqual([
            'preset-card-member', 'preset-card-member virtual',
        ]);
        expect(withClass(tree, 'preset-card-member').map((item) => item.props['data-tooltip'])).toEqual([
            'name of ' + charId('Hutao'), 'name of ' + charId('Sucrose'),
        ]);
        // Its weapon is that member's.
        const weapon = elements(tree).find((item) => item.type == Probe && item.props.weapon);
        expect(weapon.props.weapon.getId()).toBe(makeBuild('Xingqiu').weapon.getId());

        // A team is not loaded into a slot.
        expect(withClass(tree, 'preset-card-slots')).toEqual([]);
        expect(withClass(tree, 'preset-card-extra')).toEqual([]);
    });

    test("replaces the team after a confirmation, and its member is viewed", async () => {
        const {app, view, cards, asked} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)]});
        await view.reload();
        const before = app.getTeam();

        cards()[0].props.onLoad();
        expect(asked.map((item) => item.message)).toEqual(['preset.confirm_load']);
        expect(app.getTeam()).toBe(before);

        asked[0].callback();
        const team = app.getTeam();
        expect(ids(team)).toEqual([charId('Hutao'), 0, charId('Xingqiu'), 0]);
        expect(team.legacy.getEntries().map((entry) => entry.getSourceId())).toEqual([charId('Sucrose')]);
        expect(team.enemy.getLevels().level).toBe(95);
        expect(app.getViewedSlot()).toBe(2);

        // The listed preset stays as it is: it loads again.
        const item = view.state.presets[0];
        expect(team).not.toBe(item.team);
        team.removeMember(0);
        expect(ids(item.team)).toEqual([charId('Hutao'), 0, charId('Xingqiu'), 0]);
        cards()[0].props.onLoad();
        asked[1].callback();
        expect(ids(app.getTeam())).toEqual([charId('Hutao'), 0, charId('Xingqiu'), 0]);
    });

    test("counts the additional buffs that are not in its party", async () => {
        const team = makeTeam();
        team.setMember(1, makeBuild('Kaeya'));
        team.setMember(3, makeBuild('Lisa'));
        team.addLegacy(new legacyClasses.FloatingSet('NoblesseOblige'));
        const {view, cards} = setup({[PRESET_KINDS.TEAM]: [listed(1, teamPresetRecord(team, team.getMember(0)))]});
        await view.reload();
        const [{tree}] = cards();

        // A full team: the virtual character fills no slot.
        expect(withClass(tree, 'preset-card-member').map((item) => item.props.className)).toEqual([
            'preset-card-member', 'preset-card-member', 'preset-card-member',
        ]);
        const [extra] = withClass(tree, 'preset-card-extra');
        expect(extra.props.children).toEqual(['+', 2]);
        expect(extra.props['data-tooltip']).toBe('legacy.title: 2');
    });

    test("of one member is a character: it loads into a slot too", async () => {
        const team = makeTeam();
        const {app, view, cards, asked} = setup({[PRESET_KINDS.TEAM]: [listed(1, teamPresetRecord(team, team.getMember(2), {only: true}))]});
        await view.reload();
        const [{tree}] = cards();

        expect(tree.props.className.split(' ')).toContain('team');
        const [slots] = withClass(tree, 'preset-card-slots');
        const loader = slots.props.children;
        expect(loader.type).toBe(slotButtons.LoadToSlot);
        expect(loader.props.build.char.getId()).toBe(charId('Xingqiu'));

        // A click on the buttons is not a click on the card.
        const stopped = jest.fn();
        slots.props.onClick({stopPropagation: stopped});
        expect(stopped).toHaveBeenCalled();

        // An empty slot is filled at once, with the character only.
        const buttons = loader.type(loader.props).props.children[1].props.children;
        buttons[3].props.onClick();
        expect(asked).toEqual([]);
        expect(ids(app.getTeam())).toEqual([charId('Bennet'), charId('Kaeya'), 0, charId('Xingqiu')]);
        expect(app.getTeam().legacy.getEntries()).toEqual([]);
    });
});

describe("a character preset of the released calculator", () => {
    test("is shown as its character with its party rows, without the border of a team preset", async () => {
        const {view, cards} = setup({[PRESET_KINDS.CHARACTER]: [characterRecord(1)]});
        await view.reload();
        const [{tree}] = cards();

        expect(tree.props.className.split(' ')).toEqual(['char-info', 'preset-card']);
        const icons = elements(tree).filter((item) => item.type == Probe && item.props.char);
        expect(icons.map((item) => [item.props.char.getId(), item.props.size])).toEqual([[charId('Hutao'), 80], [charId('Bennet'), 40]]);
        expect(withClass(tree, 'preset-card-member').map((item) => item.props.className)).toEqual(['preset-card-member virtual']);
        expect(withClass(tree, 'preset-card-slots')).toHaveLength(1);
    });

    test("loads in full as its link does: its character with its party rows as virtual characters", async () => {
        const {app, view, cards, asked} = setup({[PRESET_KINDS.CHARACTER]: [characterRecord(1)]});
        await view.reload();

        cards()[0].props.onLoad();
        asked[0].callback();

        const team = app.getTeam();
        expect(ids(team)).toEqual([charId('Hutao'), 0, 0, 0]);
        expect(app.getViewedSlot()).toBe(0);
        const [bennett] = team.legacy.getEntries();
        expect(bennett.getSourceId()).toBe(charId('Bennet'));
        expect(bennett.stated).toEqual({atk_base: 800});
        expect(team.enemy.getLevels().level).toBe(90);

        const linked = Object.create(App.prototype);
        linked.storage = app.storage;
        linked.loadSerialized(Serializer.unpack(released.fixtures.hutaoBennett.packed));
        expect(team.serialize()).toEqual(linked.getTeam().serialize());
    });

    test("loads into a slot as its character only", async () => {
        const {app, view, cards, asked} = setup({[PRESET_KINDS.CHARACTER]: [characterRecord(1)]});
        await view.reload();
        const loader = withClass(cards()[0].tree, 'preset-card-slots')[0].props.children;
        const buttons = loader.type(loader.props).props.children[1].props.children;

        // Replacing a member asks first.
        buttons[1].props.onClick();
        expect(asked.map((item) => item.message)).toEqual(['team.confirm_replace']);
        asked[0].callback();

        expect(ids(app.getTeam())).toEqual([charId('Bennet'), charId('Hutao'), 0, 0]);
        expect(app.getTeam().legacy.getEntries()).toEqual([]);
        expect(app.getViewedSlot()).toBe(1);
    });
});

describe("publishing", () => {
    test("the team is published as it is, shown by the viewed member", async () => {
        const {app, view} = setup();
        app.viewMember(1);
        const packed = Serializer.pack(app.getTeam());

        await view.handleSaveConfirm({name: 'Freeze', description: 'Two of four', only: false});

        expect(api.saved).toEqual([{
            title: 'Freeze',
            description: 'Two of four',
            char_id: charId('Kaeya'),
            char_ids: [charId('Bennet'), charId('Kaeya')],
            weapon_ids: app.getTeam().getMembers().map((member) => member.weapon.getId()),
            data_blob: packed,
        }]);
        // The list is read again, with the new preset in it.
        expect(api.calls.filter(([call]) => call == 'list')).toHaveLength(2);
        expect(Serializer.pack(app.getTeam())).toBe(packed);
    });

    test("the viewed member can be published without its teammates", async () => {
        const {app, view} = setup();
        app.viewMember(1);
        let offered = null;
        view.saveModal = {show: (options, callback) => { offered = {options, callback}; }};

        view.handleSaveClick();
        expect(offered.options).toEqual({only: DB.Chars.get('Kaeya').getName()});

        await offered.callback({name: 'Kaeya', description: '', only: true});
        expect(api.saved[0].char_ids).toEqual([charId('Kaeya')]);
        expect(ids(Team.deserialize(Serializer.unpack(api.saved[0].data_blob)))).toEqual([charId('Kaeya'), 0, 0, 0]);
        expect(ids(app.getTeam())).toEqual([charId('Bennet'), charId('Kaeya'), 0, 0]);
    });

    test("a team of one has no teammates to leave out", () => {
        const {app, view} = setup();
        app.removeMember(1);
        let offered = null;
        view.saveModal = {show: (options) => { offered = options; }};

        view.handleSaveClick();
        expect(offered).toEqual({only: ''});
    });

    test("a refusal is reported and the list stays", async () => {
        const {view} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1)]});
        await view.reload();
        api.error = 'preset.err_backend_title_too_long';

        await view.handleSaveConfirm({name: 'x', description: '', only: false});
        expect(global.alert).toHaveBeenCalledWith('preset.err_save: preset.err_backend_title_too_long');
        expect(view.state.presets.map((item) => item.key)).toEqual(['team-1']);
    });

    test("an expired session logs the user out", async () => {
        const {view} = setup();
        view.state.currentUser = 'someone';
        api.error = 'preset.err_session_expired';

        await view.handleSaveConfirm({name: 'x', description: '', only: false});
        expect(view.state.currentUser).toBeNull();
    });
});

describe("likes and deletion", () => {
    const both = () => ({
        [PRESET_KINDS.TEAM]: [teamRecord(1, {submitter: 'me'})],
        [PRESET_KINDS.CHARACTER]: [characterRecord(1, undefined, {submitter: 'me'})],
    });

    test("a like goes to the preset's own kind and changes that preset only", async () => {
        const {view, cards} = setup(both());
        view.state.currentUser = 'me';
        await view.reload();

        // Both kinds have a preset number 1.
        await cards()[1].card.handleLikeClick({stopPropagation: () => {}});
        expect(api.calls.filter(([call]) => call == 'like')).toEqual([['like', 'character', 1]]);
        expect(view.state.presets.map((item) => [item.key, item.record.likes, item.record.liked_by_user])).toEqual([
            ['team-1', 0, false], ['character-1', 5, true],
        ]);

        await cards()[0].card.handleLikeClick({stopPropagation: () => {}});
        expect(api.calls.filter(([call]) => call == 'like')).toEqual([['like', 'character', 1], ['like', 'team', 1]]);
        expect(view.state.presets.map((item) => item.record.likes)).toEqual([5, 5]);
    });

    test("a deletion asks first, goes to the preset's own kind and takes that preset off the list", async () => {
        const {view, cards, asked} = setup(both());
        view.state.currentUser = 'me';
        await view.reload();

        cards()[0].props.onDelete();
        expect(asked.map((item) => item.message)).toEqual(['preset.confirm_delete']);
        expect(view.state.presets).toHaveLength(2);

        await asked[0].callback();
        expect(api.calls.filter(([call]) => call == 'delete')).toEqual([['delete', 'team', 1]]);
        expect(view.state.presets.map((item) => item.key)).toEqual(['character-1']);
    });

    test("only the user's own presets can be deleted", async () => {
        const {view, cards} = setup({[PRESET_KINDS.TEAM]: [teamRecord(1, {submitter: 'me'}), teamRecord(2)]});
        view.state.currentUser = 'me';
        await view.reload();

        expect(cards().map(({tree}) => withClass(tree, 'icon-delete').length)).toEqual([1, 0]);
    });
});
