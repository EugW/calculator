let loading = null;

/**
 * Per-object capture adapters (chars, weapons, artifact sets).
 *
 * Loaded lazily in its own webpack chunk alongside HitTable.json so the main
 * calculator bundle and web workers never carry capture adapter code.
 *
 * @returns {Promise.<Object>}
 */
export function loadCaptureAdapters() {
    loading ||= import(/* webpackChunkName: "capture-adapters" */ './Registry')
        .then((module) => module.CAPTURE_ADAPTERS || module.default)
        .catch((error) => {
            loading = null;
            throw error;
        });
    return loading;
}
