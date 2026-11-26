import { PresetFeed } from "../src/js/classes/Preset/Feed";
import { PRESET_KINDS } from "../src/js/classes/Preset/Kinds";

// The published presets as one list: the team presets, then the character
// presets of the released calculator. Each kind is a list of its own on the
// server, in pages of ten.

const {TEAM, CHARACTER} = PRESET_KINDS;
const PAGE = 10;

/**
 * The endpoints over plain lists, as the server pages them.
 *
 * @param {Object} counts how many presets each kind has
 */
function makeApi(counts) {
    const api = {
        calls: [],
        fail: null,
        async list(kind, filters, offset) {
            api.calls.push([kind, offset]);
            api.filters = filters;
            if (api.fail && api.fail(kind, offset)) {
                return {ok: false, presets: [], total: 0, hasMore: false, error: 'preset.err_fetch'};
            }
            const count = counts[kind] || 0;
            const presets = [];
            for (let id = offset + 1; id <= Math.min(count, offset + PAGE); ++id) {
                presets.push({id});
            }
            return {ok: true, presets, total: count, hasMore: offset + PAGE < count};
        },
    };
    return api;
}

const names = (presets) => presets.map((item) => item.kind + item.record.id);
const range = (kind, from, to) => Array.from({length: to - from + 1}, (unused, index) => kind + (from + index));

test("lists every team preset, then every character preset", async () => {
    const api = makeApi({[TEAM]: 25, [CHARACTER]: 12});
    const feed = new PresetFeed(api, {search: 'vape'});
    const listedNames = [];

    expect(feed.hasMore()).toBe(true);
    while (feed.hasMore()) {
        const result = await feed.more();
        expect(result.ok).toBe(true);
        expect(result.hasMore).toBe(feed.hasMore());
        listedNames.push(...names(result.presets));
    }

    expect(listedNames).toEqual(range(TEAM, 1, 25).concat(range(CHARACTER, 1, 12)));
    expect(api.filters).toEqual({search: 'vape'});
});

test("a kind is paged through by what it has listed", async () => {
    const api = makeApi({[TEAM]: 25, [CHARACTER]: 12});
    const feed = new PresetFeed(api);

    expect(names((await feed.more()).presets)).toEqual(range(TEAM, 1, 10));
    expect(names((await feed.more()).presets)).toEqual(range(TEAM, 11, 20));
    expect(api.calls).toEqual([[TEAM, 0], [TEAM, 10]]);
});

test("a kind that ends on a short page is followed at once by the next kind", async () => {
    const api = makeApi({[TEAM]: 23, [CHARACTER]: 12});
    const feed = new PresetFeed(api);
    await feed.more();
    await feed.more();

    // The last three team presets do not fill a page.
    const result = await feed.more();
    expect(names(result.presets)).toEqual(range(TEAM, 21, 23).concat(range(CHARACTER, 1, 10)));
    expect(result.hasMore).toBe(true);
    expect(api.calls.slice(2)).toEqual([[TEAM, 20], [CHARACTER, 0]]);

    const last = await feed.more();
    expect(names(last.presets)).toEqual(range(CHARACTER, 11, 12));
    expect(last.hasMore).toBe(false);
});

test("with no team presets the list begins with the character presets", async () => {
    const api = makeApi({[CHARACTER]: 4});
    const feed = new PresetFeed(api);

    const result = await feed.more();
    expect(names(result.presets)).toEqual(range(CHARACTER, 1, 4));
    expect(result.hasMore).toBe(false);
    expect(api.calls).toEqual([[TEAM, 0], [CHARACTER, 0]]);
});

test("a full last page of a kind is followed by the next kind on the next call", async () => {
    const api = makeApi({[TEAM]: 10, [CHARACTER]: 3});
    const feed = new PresetFeed(api);

    const first = await feed.more();
    expect(names(first.presets)).toEqual(range(TEAM, 1, 10));
    expect(first.hasMore).toBe(true);

    const second = await feed.more();
    expect(names(second.presets)).toEqual(range(CHARACTER, 1, 3));
    expect(second.hasMore).toBe(false);
});

test("nothing published is an empty list with no more to come", async () => {
    const feed = new PresetFeed(makeApi({}));

    expect(await feed.more()).toEqual({ok: true, presets: [], hasMore: false});
    expect(await feed.more()).toEqual({ok: true, presets: [], hasMore: false});
});

test("a failed page is asked for again", async () => {
    const api = makeApi({[TEAM]: 15, [CHARACTER]: 2});
    const feed = new PresetFeed(api);
    await feed.more();

    api.fail = (kind, offset) => kind == TEAM && offset == 10;
    const failed = await feed.more();
    expect(failed).toEqual({ok: false, presets: [], hasMore: true, error: 'preset.err_fetch'});

    api.fail = null;
    const result = await feed.more();
    expect(names(result.presets)).toEqual(range(TEAM, 11, 15).concat(range(CHARACTER, 1, 2)));
    expect(api.calls.filter(([kind, offset]) => kind == TEAM && offset == 10)).toHaveLength(2);
});

test("what a call listed before a request of it failed is not lost", async () => {
    const api = makeApi({[TEAM]: 3, [CHARACTER]: 2});
    const feed = new PresetFeed(api);

    api.fail = (kind) => kind == CHARACTER;
    const failed = await feed.more();
    expect(failed.ok).toBe(false);
    expect(failed.error).toBe('preset.err_fetch');
    expect(names(failed.presets)).toEqual(range(TEAM, 1, 3));
    expect(failed.hasMore).toBe(true);

    // The team presets are not listed twice.
    api.fail = null;
    expect(names((await feed.more()).presets)).toEqual(range(CHARACTER, 1, 2));
});

test("a page with nothing on it ends its kind, whatever it says", async () => {
    const api = makeApi({[CHARACTER]: 2});
    const list = api.list;
    api.list = async (kind, filters, offset) => kind == TEAM
        ? {ok: true, presets: [], total: 99, hasMore: true}
        : list(kind, filters, offset);
    const feed = new PresetFeed(api);

    const result = await feed.more();
    expect(names(result.presets)).toEqual(range(CHARACTER, 1, 2));
    expect(result.hasMore).toBe(false);
});

test("the kinds and their order are the caller's", async () => {
    const api = makeApi({[TEAM]: 2, [CHARACTER]: 2});
    const feed = new PresetFeed(api, {}, [CHARACTER]);

    const result = await feed.more();
    expect(names(result.presets)).toEqual(range(CHARACTER, 1, 2));
    expect(result.hasMore).toBe(false);
    expect(api.calls).toEqual([[CHARACTER, 0]]);
});
