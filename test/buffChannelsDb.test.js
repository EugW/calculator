import { CHANNELS } from '../src/js/classes/PostEffect/Channels';
import { stageCycles } from '../src/js/classes/PostEffect/Stages';
import { DB } from '../src/js/db/DB';

global.DB = DB;

// Content declares what its post-effects read and write (md/buff_chains.md);
// no synthetic effects here, so the stage graph is the database's own.

describe('the database', () => {
    function allPostEffects() {
        const result = [];
        for (const char of DB.Chars.getList(true)) result.push(...char.getPostEffects());
        for (const type of ['sword', 'bow', 'claymore', 'catalyst', 'polearm']) {
            for (const weapon of DB.Weapons.get(type).getList(true)) result.push(...weapon.getPostEffects());
        }
        for (const set of DB.Artifacts.Sets.getList(true)) result.push(...set.getPostEffects());
        return result;
    }

    test('content declares channels, never a stage', () => {
        const effects = allPostEffects();
        expect(effects.length).toBeGreaterThan(100);
        for (const post of effects) {
            expect(post.params.global).toBeUndefined();
            if (post.constructor.name != 'PostEffectSetBonus') {
                expect(post.params.priority).toBeUndefined();
            }
            expect([undefined, CHANNELS.PREMOD, CHANNELS.TOTAL]).toContain(post.params.reads);
            expect([undefined, CHANNELS.PREMOD, CHANNELS.TOTAL]).toContain(post.params.writes);
        }
    });

    function postEffectOwners() {
        const owners = new Map();
        for (const char of DB.Chars.getList(true)) {
            for (const post of char.getPostEffects()) owners.set(post, char.name);
        }
        for (const type of ['sword', 'bow', 'claymore', 'catalyst', 'polearm']) {
            for (const weapon of DB.Weapons.get(type).getList(true)) {
                for (const post of weapon.getPostEffects()) owners.set(post, weapon.name);
            }
        }
        for (const set of DB.Artifacts.Sets.getList(true)) {
            for (const post of set.getPostEffects()) owners.set(post, set.name);
        }
        return owners;
    }

    test('only known real-game cast-order cycles exist', () => {
        // Danica's Burst Royal Guard ATK (7.3) is the first ability in the game
        // that reads TOTAL ATK (FIGHT_PROP_CUR_ATTACK) and writes PREMOD ATK
        // (Actor_AttackDelta), creating a real cast-order cycle with Nicole and
        // Iansan (PREMOD ATK -> EXTRA ATK). Pin the exact cycle so any other
        // accidental cycle still fails loudly.
        const owners = postEffectOwners();
        const cycles = stageCycles()
            .map((cycle) => cycle.map((post) => `${owners.get(post) || 'unknown'}:${JSON.stringify(post.getWriteStats())}`).sort())
            .sort();
        expect(cycles).toEqual([
            ['danica:["atk"]', 'iansan:["atk"]', 'nicole:["atk"]'],
        ]);
    });
});
