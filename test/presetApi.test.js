import { PresetApi } from "../src/js/ui/classes/API/Preset";
import { PRESET_KINDS } from "../src/js/classes/Preset/Kinds";

// The two kinds of presets have their own endpoints with the same calls. The
// character presets are the released calculator's: this version reads,
// likes and deletes them where they are and publishes only team presets.

const {TEAM, CHARACTER} = PRESET_KINDS;

/**
 * A server that answers every request in turn with the given responses
 * ({status, body}; a body that is not an object is not JSON), and the
 * browser's storage over a plain object.
 */
function setup(responses = []) {
    const requests = [];
    const store = {preset_auth_username: 'someone', preset_auth_token: 'token-1'};

    global.localStorage = {
        getItem: (key) => store[key] === undefined ? null : store[key],
        setItem: (key, value) => { store[key] = String(value); },
        removeItem: (key) => { delete store[key]; },
    };
    global.fetch = jest.fn(async (url, options = {}) => {
        requests.push({url, method: options.method || 'GET', headers: Object.assign({}, options.headers), body: options.body ? JSON.parse(options.body) : undefined});
        const response = responses.shift();
        if (!response) throw new Error('network down');
        return {
            ok: response.status >= 200 && response.status < 300,
            status: response.status,
            json: async () => {
                if (typeof response.body != 'object') throw new Error('not JSON');
                return response.body;
            },
        };
    });

    return {api: new PresetApi(), requests, store};
}

afterEach(() => {
    delete global.localStorage;
    delete global.fetch;
});

describe("listing", () => {
    test("a kind is listed from its own endpoint, with the filters and the caller's token", async () => {
        const page = {presets: [{id: 3}], total: 31, hasMore: true};
        const {api, requests} = setup([{status: 200, body: page}, {status: 200, body: page}]);

        const filters = {search: 'vape team', char_id: 11, weapon_id: 85, liked: true};
        expect(await api.list(TEAM, filters, 20)).toEqual({ok: true, presets: [{id: 3}], total: 31, hasMore: true});
        expect(await api.list(CHARACTER, filters, 20)).toEqual({ok: true, presets: [{id: 3}], total: 31, hasMore: true});

        expect(requests.map((request) => request.url)).toEqual([
            '/api/presets/v2?search=vape+team&char_id=11&weapon_id=85&liked=true&offset=20',
            '/api/presets?search=vape+team&char_id=11&weapon_id=85&liked=true&offset=20',
        ]);
        expect(requests.map((request) => request.method)).toEqual(['GET', 'GET']);
        expect(requests[0].headers.Authorization).toBe('Bearer token-1');
    });

    test("without filters only the offset is sent", async () => {
        const {api, requests} = setup([{status: 200, body: {presets: [], total: 0, hasMore: false}}]);

        expect(await api.list(TEAM)).toEqual({ok: true, presets: [], total: 0, hasMore: false});
        expect(requests[0].url).toBe('/api/presets/v2?offset=0');
    });

    test("an answer that is not a list is an error, not a list of nothing", async () => {
        // A server without the endpoint may answer with a page.
        const {api} = setup([{status: 200, body: '<html>'}, {status: 404, body: '<html>'}]);

        expect(await api.list(TEAM)).toEqual({ok: false, presets: [], total: 0, hasMore: false, error: 'preset.err_fetch'});
        expect(await api.list(TEAM)).toEqual({ok: false, presets: [], total: 0, hasMore: false, error: 'preset.err_fetch'});
    });

    test("a server that cannot be reached is a network error", async () => {
        const {api} = setup([]);

        expect((await api.list(CHARACTER)).error).toBe('preset.err_fetch');
    });
});

describe("publishing", () => {
    const preset = {title: 'Vape', description: 'Hu Tao and friends', char_id: 11, char_ids: [11, 22], weapon_ids: [85, 3], data_blob: 'jabc'};

    test("a team is published to the endpoint of the team presets", async () => {
        const {api, requests} = setup([{status: 201, body: {preset_id: 42}}]);

        expect(await api.saveTeam(preset)).toEqual({ok: true, preset_id: 42});
        expect(requests).toEqual([{
            url: '/api/presets/v2',
            method: 'POST',
            headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-1'},
            body: preset,
        }]);
    });

    test("nothing is published to the endpoint the released calculator reads", () => {
        // Its builds have the released layout, which this version does not write.
        const {api} = setup();

        expect(api.save).toBeUndefined();
        expect(Object.getOwnPropertyNames(PresetApi.prototype).filter((name) => /^save/.test(name))).toEqual(['saveTeam']);
    });

    test("a refusal names its reason", async () => {
        const {api} = setup([{status: 400, body: {error: 'Title too long'}}, {status: 500, body: 'oops'}]);

        expect(await api.saveTeam(preset)).toEqual({ok: false, error: 'preset.err_backend_title_too_long'});
        expect(await api.saveTeam(preset)).toEqual({ok: false, error: 'preset.err_save'});
    });
});

describe("likes and deletion", () => {
    test("go to the endpoint of the preset's kind", async () => {
        const {api, requests} = setup([
            {status: 200, body: {liked: true, likes: 4}},
            {status: 200, body: {liked: false, likes: 8}},
            {status: 200, body: {message: 'Deleted'}},
            {status: 200, body: {message: 'Deleted'}},
        ]);

        expect(await api.like(TEAM, 5)).toEqual({ok: true, liked: true, likes: 4});
        expect(await api.like(CHARACTER, 5)).toEqual({ok: true, liked: false, likes: 8});
        expect(await api.delete(TEAM, 5)).toEqual({ok: true});
        expect(await api.delete(CHARACTER, 5)).toEqual({ok: true});

        expect(requests.map((request) => request.method + ' ' + request.url)).toEqual([
            'POST /api/presets/v2/5/like',
            'POST /api/presets/5/like',
            'DELETE /api/presets/v2/5',
            'DELETE /api/presets/5',
        ]);
    });

    test("a preset that is gone is said to be", async () => {
        const {api} = setup([{status: 404, body: {error: 'Preset not found'}}]);

        expect(await api.like(TEAM, 5)).toEqual({ok: false, error: 'preset.err_backend_preset_not_found'});
    });
});

describe("the session", () => {
    test("an expired token is renewed and the request sent again", async () => {
        const {api, requests, store} = setup([
            {status: 401, body: {error: 'Token expired or invalid'}},
            {status: 200, body: {accessToken: 'token-2'}},
            {status: 200, body: {presets: [{id: 1}], total: 1, hasMore: false}},
        ]);

        expect((await api.list(TEAM)).presets).toEqual([{id: 1}]);
        expect(requests.map((request) => request.url)).toEqual(['/api/presets/v2?offset=0', '/api/auth/refresh', '/api/presets/v2?offset=0']);
        expect(requests[2].headers.Authorization).toBe('Bearer token-2');
        expect(store.preset_auth_token).toBe('token-2');
    });

    test("a session that cannot be renewed ends, and the caller is told so", async () => {
        const {api, store} = setup([
            {status: 401, body: {error: 'Token expired or invalid'}},
            {status: 403, body: {error: 'Invalid refresh token'}},
            {status: 200, body: {message: 'Logged out'}},
        ]);

        // The view logs the user out on this error by its key.
        expect((await api.list(TEAM)).error).toBe('preset.err_session_expired');
        expect(store.preset_auth_token).toBeUndefined();
        expect(store.preset_auth_username).toBeUndefined();
    });
});
