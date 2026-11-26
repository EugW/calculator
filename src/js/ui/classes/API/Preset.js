import { PRESET_KINDS } from "../../../classes/Preset/Kinds";

// ── Auth endpoints ──────────────────────────────────────────────
const API_AUTH_LOGIN    = '/api/auth/login';
const API_AUTH_REGISTER = '/api/auth/register';
const API_AUTH_LOGOUT   = '/api/auth/logout';
const API_AUTH_REFRESH  = '/api/auth/refresh';

// ── Preset endpoints ─────────────────────────────────────────────
// Each kind of preset (Preset/Kinds.js) has its own endpoints with the same
// calls. The character presets are the released calculator's: it reads and
// writes them there, as builds of its own layout, so this version only reads
// them. The team presets are this version's.
const API_PRESETS = {
    [PRESET_KINDS.CHARACTER]: '/api/presets',
    [PRESET_KINDS.TEAM]:      '/api/presets/v2',
};

export class PresetApi {
    // ── helpers ──────────────────────────────────────────────────

    _getToken() {
        return localStorage.getItem('preset_auth_token');
    }

    async _fetchWithRetry(url, options, withAuth = false) {
        options.headers = options.headers || {};
        if (withAuth) {
            let token = this._getToken();
            if (token) options.headers['Authorization'] = `Bearer ${token}`;
        }
        
        let res;
        try {
            res = await fetch(url, options);
        } catch (e) {
            return { ok: false, data: { error: 'preset.err_fetch' } };
        }

        if (withAuth && (res.status === 401 || res.status === 403) && url !== API_AUTH_REFRESH) {
            let refreshOk = await this.refresh();
            if (refreshOk) {
                let token = this._getToken();
                if (token) options.headers['Authorization'] = `Bearer ${token}`;
                try {
                    res = await fetch(url, options);
                } catch (e) {
                    return { ok: false, data: { error: 'preset.err_fetch' } };
                }
            } else {
                await this.logout();
                return { ok: false, data: { error: 'preset.err_session_expired' } };
            }
        }

        let data; try { data = await res.json(); } catch (_) { data = null; }
        return { ok: res.ok, status: res.status, data };
    }

    async _post(url, body, withAuth = false) {
        return this._fetchWithRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, withAuth);
    }

    async _get(url, withAuth = false) {
        return this._fetchWithRetry(url, { method: 'GET' }, withAuth);
    }

    async _delete(url) {
        return this._fetchWithRetry(url, { method: 'DELETE' }, true);
    }

    // ── Auth ─────────────────────────────────────────────────────

    async login(username, password) {
        let { ok, data } = await this._post(API_AUTH_LOGIN, { username, password });
        if (!ok) return { ok: false, error: backendError(data, 'preset.err_login') };
        localStorage.setItem('preset_auth_username', data.username);
        localStorage.setItem('preset_auth_token', data.accessToken);
        return { ok: true, username: data.username };
    }

    async register(username, password) {
        let { ok, data } = await this._post(API_AUTH_REGISTER, { username, password });
        if (!ok) return { ok: false, error: backendError(data, 'preset.err_register') };
        return { ok: true };
    }

    async logout() {
        await fetch(API_AUTH_LOGOUT, { method: 'POST' }).catch(() => {});
        localStorage.removeItem('preset_auth_username');
        localStorage.removeItem('preset_auth_token');
    }

    async refresh() {
        let { ok, data } = await this._post(API_AUTH_REFRESH, {});
        if (ok && data?.accessToken) {
            localStorage.setItem('preset_auth_token', data.accessToken);
            return true;
        }
        return false;
    }

    // ── Presets ───────────────────────────────────────────────────

    /**
     * Fetch a page of presets of one kind.
     *
     * A character and a weapon select a team preset by any of its members,
     * and a character preset by its own character and weapon.
     *
     * @param {string} kind one of PRESET_KINDS
     * @param {{ search?: string, char_id?: string|number, weapon_id?: string|number, liked?: boolean }} filters
     * @param {number} offset  Pagination offset (default 0).
     */
    async list(kind, filters = {}, offset = 0) {
        let params = new URLSearchParams();
        if (filters.search)    params.set('search',    String(filters.search));
        if (filters.char_id)   params.set('char_id',   String(filters.char_id));
        if (filters.weapon_id) params.set('weapon_id', String(filters.weapon_id));
        if (filters.liked)     params.set('liked',     'true');
        params.set('offset', String(offset));

        let url = API_PRESETS[kind] + '?' + params.toString();
        let { ok, data } = await this._get(url, /* withAuth */ true);

        if (!ok || !data) return { ok: false, presets: [], total: 0, hasMore: false, error: backendError(data, 'preset.err_fetch') };
        return { ok: true, presets: data.presets ?? [], total: data.total ?? 0, hasMore: data.hasMore ?? false };
    }

    /**
     * Publish a team preset for the currently logged-in user. There is no
     * call that publishes a character preset: its endpoint holds builds of
     * the released layout, which this version does not write.
     *
     * @param {{ title: string, description?: string, char_id: number, char_ids: number[], weapon_ids: number[], data_blob: string }} preset
     *     the title and the description with Preset/Record.teamPresetRecord
     */
    async saveTeam(preset) {
        let { ok, data } = await this._post(API_PRESETS[PRESET_KINDS.TEAM], preset, /* withAuth */ true);
        if (!ok || !data) return { ok: false, error: backendError(data, 'preset.err_save') };
        return { ok: true, preset_id: data.preset_id };
    }

    /**
     * Toggle like on a preset. Returns updated liked state and count.
     * @param {string} kind one of PRESET_KINDS
     * @param {number} presetId
     */
    async like(kind, presetId) {
        let url = API_PRESETS[kind] + '/' + presetId + '/like';
        let { ok, data } = await this._post(url, {}, /* withAuth */ true);
        if (!ok || !data) return { ok: false, error: backendError(data, 'preset.err_unknown') };
        return { ok: true, liked: data.liked, likes: data.likes };
    }

    /**
     * Delete your own preset.
     * @param {string} kind one of PRESET_KINDS
     * @param {number} presetId
     */
    async delete(kind, presetId) {
        let url = API_PRESETS[kind] + '/' + presetId;
        let { ok, data } = await this._delete(url);
        if (!ok) return { ok: false, error: backendError(data, 'preset.err_unknown') };
        return { ok: true };
    }
}

/**
 * @param {Object|null} data a failed request's body
 * @param {string} fallback the message of a failure that names no error
 * @returns {string} the lang key of the error
 */
function backendError(data, fallback) {
    if (!data?.error) return fallback;
    // A failure of the request itself is a lang key already.
    if (/^preset\./.test(data.error)) return data.error;
    return `preset.err_backend_${data.error.toLowerCase().replace(/\s+/g, '_')}`;
}
