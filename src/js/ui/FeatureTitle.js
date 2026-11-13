import { Feature2 } from "../classes/Feature2";
import { parseCustomHitFeatureName } from "../classes/CustomHit";

/**
 * Builds the dropdown items list for the feature picker.
 * @param {MemberView|CalcSet} build
 * @param {Object} [opts] Pass features to list preselected hits for a rotation,
 *     or checkCallback to filter the build's features.
 */
export function buildDropdown(build, opts) {
    opts = Object.assign({}, opts);

    let result = [];
    let buildData = build.getBuildData();
    let features = opts.features || build.getFeaturesHash(buildData, opts);
    let tree = Feature2.getTree(features);

    for (let section of Object.keys(tree)) {
        result.push({
            isCaption: true,
            value: 'section_' + section,
            text: UI.Lang.get('feature_section.'+ section),
        });

        for (let feature of Object.keys(tree[section])) {
            let featureData = tree[section][feature];

            if (featureData.hidden) {
                continue;
            }

            let value = section +'.'+ feature;
            let titleInfo = getFeatureTitleInfo(value, featureData, UI.Lang);
            let title = titleInfo.text;
            if (featureData.isChild) {
                title = '• '+ title;
            }

            result.push({
                value: value,
                text: title,
                isRawText: titleInfo.isRaw,
                nameStyle: featureData.getNameStyle(buildData),
                isFeature: true,
                isSubitem: true,
                isChild: !!featureData.isChild,
            });
        }
    }

    return result;
}

export function getFeatureTitleInfo(featureName, featureOrResult, lang) {
    if (featureOrResult && typeof featureOrResult.getDisplayTitle === 'function') {
        return {
            text: featureOrResult.getDisplayTitle(lang),
            isRaw: !!(featureOrResult.isRawTitle && featureOrResult.isRawTitle()),
        };
    }

    if (featureOrResult && featureOrResult.isRawTitle) {
        if (featureOrResult.customTitle) {
            return {
                text: featureOrResult.customTitle,
                isRaw: true,
            };
        }
        let id = featureOrResult.customHitId || parseCustomHitFeatureName(featureName);
        if (id) {
            return {
                text: formatDefaultCustomHitTitle(id, lang),
                isRaw: true,
            };
        }
    }

    let customId = parseCustomHitFeatureName(featureName);
    if (customId) {
        return {
            text: formatDefaultCustomHitTitle(customId, lang),
            isRaw: true,
        };
    }

    let key = (featureOrResult && featureOrResult.title) || ('feature_' + featureName);
    return {
        text: lang ? lang.get(key) : key,
        isRaw: false,
    };
}

export function getFeatureDisplayTitle(featureName, featureOrResult, lang) {
    return getFeatureTitleInfo(featureName, featureOrResult, lang).text;
}

function formatDefaultCustomHitTitle(id, lang) {
    let base = lang ? lang.get('custom_hit.default_name') : 'Custom Hit';
    if (!base || base === 'custom_hit.default_name') {
        base = 'Custom Hit';
    }
    return `${base} #${id}`;
}
