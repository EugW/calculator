import { ConditionEnemyStatus } from '../src/js/classes/Condition/Boolean/EnemyStatus';
import { CalcObjectEnemy } from '../src/js/classes/CalcObject/Enemy';
import { ImporterCapture } from '../src/js/classes/Importer/Capture';
import { CAPTURE_ADAPTERS } from '../src/js/classes/Importer/Capture/Adapters/Registry';
import { abilityHash, resolveRecording } from '../src/js/classes/Importer/Capture/Resolver';
import table from '../src/js/classes/Importer/Capture/HitTable.json';
import { Rotation } from '../src/js/classes/Rotation';
import { Team } from '../src/js/classes/Team';
import { DB } from '../src/js/db/DB';
import { makeBuild } from './support/team';

global.DB = DB;
const first = 0x10000001;
const second = first + 1;
const attacker = 0x08000001;
const hit = (targetId = first) => ({
    type: 'hit', t: 1, attacker, targetId, damage: 100, element: 'Pyro',
    ability: abilityHash('Avatar_Nicole_Attack01'), local: 529,
});
const add = (name, instance = 1, targetId = first, mod = 0) => ({
    type: 'mod', t: 1, act: 'add', caster: 'elements', target: 'monster',
    targetId, instance, ability: abilityHash('ElementAbility_' + name), mod,
});
const del = (m) => ({...m, act: 'del'});
const recording = (events, mods) => ({
    format: 'gi-rotation', version: 3, auraEvents: true,
    avatars: [{entity: attacker, skills: [11312]}],
    ...(mods ? {initial: {mods}} : {}), events,
});
const states = rec => resolveRecording(rec, table).events.filter(e => e.type === 'hit').map(e => e.auras);

test.each([
    ['Fire', 0, 'pyro'], ['StickWater', 0, 'hydro'], ['Wet', 5, 'hydro'],
    ['StickGrass', 0, 'dendro'], ['StickElectric', 0, 'electro'], ['Electric', 2, 'electro'],
    ['Ice', 0, 'cryo'], ['Wind', 0, 'anemo'], ['Rock', 0, 'geo'],
])('%s modifier %i is resolved on the site', (name, mod, element) => {
    const m = add(name, 5, first, mod);
    expect(states(recording([hit(), m, hit(), del(m), hit()])).map(s => s.elements))
        .toEqual([[], [element], []]);
});

test('wire order, warm state, overlapping instances, and target identity are independent', () => {
    const ice = add('Ice');
    const extra = add('Ice', 2);
    const electro = add('StickElectric', 1, second);
    const application = {type: 'element', t: 1, targetId: first, incoming: 4, existing: 5, reaction: 43};
    const rec = recording([
        hit(), electro, extra, del(ice), application, hit(), hit(second),
        del(extra), hit(), hit(second), add('Unknown', 1, second), hit(second),
    ], [{...ice, act: undefined}]);
    expect(states(rec).map(s => s.elements))
        .toEqual([['cryo'], ['cryo'], ['electro'], [], ['electro'], []]);
    expect(resolveRecording(rec, table).events).toContainEqual(application);
});

test('explicit hashes take priority, instance-only commands can be reinterpreted with a new table', () => {
    const scene = {...add('Fire'), sceneInstance: 1};
    const rec = recording([scene, hit(), {...scene, ability: 0}, hit(), {...scene, mod: 88}, hit()]);
    for (const [ability, element] of [['StickGrass', 'dendro'], ['Ice', 'cryo']]) {
        const newer = {...table, scene: {elements: [abilityHash('ElementAbility_' + ability)]}};
        const hits = resolveRecording(rec, newer).events.filter(e => e.type === 'hit');
        expect(hits.map(h => h.auras.elements)).toEqual([['pyro'], [element], []]);
    }
    expect(states(recording([{...scene, ability: 0, sceneInstance: 9999}, hit()]))[0].elements).toEqual([]);
});

test('a missing target or a legacy capture does not imply a known empty aura', () => {
    const rec = recording([{...hit(), targetId: undefined}, {...hit(), targetId: -1}]);
    expect(states(rec)).toEqual([undefined, undefined]);
    const legacy = {...recording([{...hit(), cryoAura: true}]), auraEvents: undefined};
    const old = resolveRecording(legacy, table).events[0];
    expect(old.auras).toBeUndefined();
    expect(old.cryoAura).toBe(true);
});

test('single-element IDs survive and every simultaneous combination round-trips', () => {
    const elements = DB.Conditions.Enemy.find(c => c.getName() === 'common.enemy_status');
    const list = ['', 'cryo', 'electro', 'hydro', 'pyro', 'geo', 'anemo', 'dendro'];
    const ids = new Set();
    for (let mask = 0; mask < 128; mask++) {
        const value = list.slice(1).filter((_, i) => mask & (1 << i)).join(';');
        const id = elements.getSelectedId({'common.enemy_status': value});
        if (list.includes(value)) expect(id).toBe(list.indexOf(value));
        expect(elements.getValueById(id)).toBe(value);
        ids.add(id);
    }
    expect(ids.size).toBe(128);
});

test.each([false, true])('hit overrides combine and serialize for custom resistances = %s', custom => {
    const team = Team.fromMember(makeBuild('Nicole'));
    if (custom) team.enemy = new CalcObjectEnemy();
    team.enemy.modifySettings({'common.enemy_status': 'pyro'});
    const hydro = add('StickWater', 2);
    const electro = add('StickElectric');
    const rec = recording([
        hydro, electro, hit(), hit(), del(electro), hit(), del(hydro),
        add('Frozen'), hit(), add('Burning'), hit(), add('Burning', 1, first, 6), hit(),
    ]);
    const options = {table, combine: true, adapters: CAPTURE_ADAPTERS};
    const imported = new ImporterCapture().process(rec, team, options);
    expect(imported.items.map(i => i.count)).toEqual([2, 1, 1, 1, 1]);
    team.setRotation(new Rotation({items: imported.items}));
    const copy = Team.deserialize(team.serialize());
    const states = copy.getRotation().getItems().map(hit => {
        const settings = {};
        for (const step of hit.overrides.filter(s => s.subtype === 'enemy')) {
            const data = Rotation.getConditionData(step, copy);
            expect(data.invalid).toBe(false);
            settings[data.cond.getName()] = data.cond.getValueById?.(step.value) ?? step.value;
        }
        return settings;
    });
    const affected = status => new ConditionEnemyStatus({status: [status]}).isActive(states[0]);
    expect(affected('hydro')).toBe(true);
    expect(affected('electro')).toBe(true);
    expect(affected('pyro')).toBe(false);
    expect(states[1]['common.enemy_status']).toBe('hydro');
    expect(states[2]).toMatchObject({'common.enemy_status': 'cryo', enemy_frozen: 1});
    expect(states[3]).toMatchObject({'common.enemy_status': 'pyro', enemy_frozen: 0, enemy_burning: 1});
    expect(states[4]).toMatchObject({'common.enemy_status': '', enemy_burning: 0});
    expect(copy.enemy.getSettings()['common.enemy_status']).toBe('pyro');
    const plain = new ImporterCapture().process(rec, team, {...options, importConditions: false});
    expect(plain.items).toHaveLength(1);
    expect(plain.items[0].overrides).toBeUndefined();
});
