import { PRESET_KINDS } from "./Kinds";

/** The presets a page should have at least, so that a list is filled. */
const PAGE_FILL = 10;

/**
 * The published presets as one list: every team preset, then every character
 * preset, each kind in the order its endpoint lists it (most liked first).
 * The kinds are separate lists on the server, so they are paged through one
 * after the other: the next kind begins where the one before it ends.
 */
export class PresetFeed {
    /**
     * @param {PresetApi} api
     * @param {Object} [filters] as PresetApi.list takes them
     * @param {Array.<string>} [kinds] the kinds, in the order they are listed
     */
    constructor(api, filters = {}, kinds = [PRESET_KINDS.TEAM, PRESET_KINDS.CHARACTER]) {
        this.api = api;
        this.filters = filters;
        this.kinds = kinds;
        /** The kind being paged through, as an index of kinds. */
        this.index = 0;
        /** The presets of that kind already listed. */
        this.offset = 0;
    }

    /**
     * @returns {boolean} whether there may be presets not listed yet
     */
    hasMore() {
        return this.index < this.kinds.length;
    }

    /**
     * The next presets. A kind that ends on a short page is followed by the
     * first page of the next one, so a page is short only at the end of the
     * list.
     *
     * A failed request leaves the feed where it was: the next call asks for
     * the same page again.
     *
     * @returns {Promise.<{ok: boolean, presets: Array.<{kind: string, record: Object}>, hasMore: boolean, error: (string|undefined)}>}
     *     the presets listed by this call, also when a later request of the
     *     same call failed
     */
    async more() {
        let presets = [];

        while (this.hasMore() && presets.length < PAGE_FILL) {
            const kind = this.kinds[this.index];
            const result = await this.api.list(kind, this.filters, this.offset);
            if (!result.ok) {
                return {ok: false, presets, hasMore: this.hasMore(), error: result.error};
            }

            for (const record of result.presets) {
                presets.push({kind, record});
            }

            // A page with nothing on it ends its kind, whatever it says.
            if (result.hasMore && result.presets.length) {
                this.offset += result.presets.length;
            } else {
                ++this.index;
                this.offset = 0;
            }
        }

        return {ok: true, presets, hasMore: this.hasMore()};
    }
}
