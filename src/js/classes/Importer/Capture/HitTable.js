let loading = null;

/**
 * The hit table (bin/import/hit_table.py, written to HitTable.json here):
 * what the hits of a recording are. It is large and only an import of a
 * recording needs it, so it is fetched when first asked for. That is also why
 * it is not with the other generated data: everything under db/ is one chunk
 * the page and its workers load at the start (webpack.config.js).
 *
 * @returns {Promise.<Object>}
 */
export function loadHitTable() {
    loading ||= import(/* webpackChunkName: "hit-table" */ './HitTable.json')
        .then((module) => module.default || module)
        .catch((error) => {
            // The next import tries again.
            loading = null;
            throw error;
        });
    return loading;
}
