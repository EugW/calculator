import React from "react";
import "../../../css/Components/SuggestResult.css"

import { ArtifactList } from "./Artifact";
import { ArtifactSetIcon } from "./Icons";
import { ControlsBar, ControlsBarDivider } from "./ControlsBar";
import { formatNumber } from "../../Utils";
import { Lang } from "../Lang";
import { ResultTableButton, RoundButton } from "./Inputs/Buttons";
import { Dropdown } from "./Inputs/Dropdown";
import { Stats } from "../../classes/Stats";
import { FullHeight, FullHeightScrollable, FullHeightStatic } from "./FullHeight";
import { TabDisclaimer } from "./Tab";
import { FeatureTableValues } from "./FeatureTable";
import { FeatureName } from "./FeatureName";
import { getFeatureTitleInfo } from "../FeatureTitle";

// Each row is a frozen build. Only resolve the columns the user requested:
// calculating every feature would compile the entire team rotation per row.
const rowFeatures = new WeakMap();

function featureOf(item, name) {
    let features = rowFeatures.get(item);
    if (!features) {
        features = new Map();
        if (item.suggesterRotationResult) {
            features.set(item.suggesterWorkerFeature, item.suggesterRotationResult);
        }
        rowFeatures.set(item, features);
    }
    if (!features.has(name)) features.set(name, item.getFeatureResultByName(name));
    return features.get(name);
}

export function SuggestResult(props) {
    let lang = new Lang();
    const staleNotice = props.stale && <p className="suggest-result-stale" role="status">{lang.get('artifact_profile.stale')}</p>;

    if (props.result.items.length == 0) {
        return (
            <>{staleNotice}<TabDisclaimer>{lang.get('artifacts_ui.nothing_found')}</TabDisclaimer></>
        );
    }

    let lines = [];
    let index = 0;
    let maxItem = props.result.items[0];
    let maxFeature = featureOf(maxItem, props.result.feature);

    for (let item of props.result.items) {
        index++;
        lines.push(
            <SuggestResultItem
                key={'set'+ (index)}
                mainFeature={props.result.feature}
                otherFeatures={props.otherFeatures}
                item={item}
                maxFeature={maxFeature}
                even={index % 2 == 0}
                onApply={props.onApply}
                stale={props.stale}
                onCompare={props.onCompare}
                displayMode={props.displayMode}
                showWorkerValues={props.showWorkerValues}
                savedHashes={props.savedHashes}
                onLock={props.onLock}
            />
        );
    }

    return (
        <FullHeight>
            <FullHeightStatic>
                {staleNotice}
                <ControlsBar>
                    <RoundButton
                        icon="icon-settings"
                        onClick={props.onFeatureSelect}
                    />
                    <ControlsBarDivider/>
                    <Dropdown
                        barClass="feature-type"
                        items={[
                            {value: 'percent', text: lang.get('suggester.display_percent')},
                            {value: 'absolute', text: lang.get('suggester.display_absolute')},
                        ]}
                        selected={props.displayMode}
                        onChange={(item) => props.onDisplayModeChange(item.value)}
                    />
                </ControlsBar>
            </FullHeightStatic>
            <FullHeightScrollable noPadding={true}>
                {lines}
            </FullHeightScrollable>
        </FullHeight>
    );
}

export class SuggestResultItem extends React.Component {
    constructor(props) {
        super(props);

        this.lang = new Lang();
        this.state = {
            showArtifacts: false,
        };
    }

    handleToggleVisibility() {
        this.setState({showArtifacts: !this.state.showArtifacts});
    }

    render() {
        let icons = getArtifactsIcons(this.props.item);
        let artifacts = [];
        let artObj = this.props.item.getArtifacts();

        for (let slot of Object.keys(artObj)) {
            let art = artObj[slot];
            if (art) {
                artifacts.push(art);
            }
        }

        return (
            <div className={'suggest-result-item' + (this.props.even ? ' even' : '')}>
                <div className="main line">
                    <div className="icons">
                        {icons[0] ? <SuggestSetIcon name={icons[0].name} count={icons[0].count} /> : ''}
                        {icons[1] ? <SuggestSetIcon name={icons[1].name} count={icons[1].count} /> : ''}
                        <div className="show-arts" onClick={() => this.handleToggleVisibility()}>
                            {this.state.showArtifacts ? this.lang.get('pool_view.hide_artifacts') : this.lang.get('pool_view.show_artifacts')}
                        </div>
                    </div>
                    <div className="button">
                        {!this.props.stale && <ResultTableButton
                            icon="icon-load"
                            onClick={() => this.props.onApply(this.props.item.clone())}
                        />}
                    </div>
                    <div className="button">
                        <ResultTableButton
                            icon="icon-compare"
                            onClick={() => this.props.onCompare(this.props.item.clone())}
                        />
                    </div>
                    <SuggesterFeatures
                        item={this.props.item}
                        maxFeature={this.props.maxFeature}
                        mainFeature={this.props.mainFeature}
                        otherFeatures={this.props.otherFeatures}
                        displayMode={this.props.displayMode}
                        showWorkerValues={this.props.showWorkerValues}
                    />
                </div>
                <div className={'line' + (this.props.even ? ' even' : '')} style={this.state.showArtifacts ? {} : {display: 'none'}}>
                    <div className="artifacts">
                        <ArtifactList
                            items={artifacts}
                            onLock={this.props.onLock}
                            savedHashes={this.props.savedHashes}
                        />
                    </div>
                </div>
            </div>
        );
    }
}

function SuggestSetIcon(props) {
    return (
        <div className="icon">
            <ArtifactSetIcon set={props.name} size={60}/>
            <div className="number">x{props.count}</div>
        </div>
    );
}

function SuggesterFeatures(props) {
    let lang = new Lang();
    let mainFeature = featureOf(props.item, props.mainFeature);
    let workerValues = {};

    if (props.showWorkerValues &&
        props.item.suggesterWorkerFeature == props.mainFeature &&
        props.item.suggesterWorkerValue !== undefined
    ) {
        workerValues[props.item.suggesterWorkerFeatureType] = props.item.suggesterWorkerValue;
    }

    let items = [];
    for (let feat of props.otherFeatures) {
        if (feat == props.mainFeature) continue;
        const feature = featureOf(props.item, feat);
        if (!feature) continue;
        let subTitleInfo = getFeatureTitleInfo(feat, feature, lang);
        items.push(
            <div className="value-line sub" key={feat}>
                <div className="value-name">
                    <FeatureName text={subTitleInfo.text} isRawText={subTitleInfo.isRaw} result={feature} />
                </div>
                <SuggesterFeaturesValues
                    item={feature}
                />
            </div>
        );
    }

    let mainTitleInfo = getFeatureTitleInfo(props.mainFeature, mainFeature, lang);

    return (
        <div className="values">
            <div className="value-line">
                <div className="value-name">
                    <FeatureName text={mainTitleInfo.text} isRawText={mainTitleInfo.isRaw} result={mainFeature} />
                </div>
                <SuggesterFeaturesValues
                    item={mainFeature}
                    base={props.maxFeature}
                    displayMode={props.displayMode}
                    workerValues={workerValues}
                />
            </div>
            {items}
        </div>
    );
}

function SuggesterFeaturesValues(props) {
    let format = props.item.format;
    let values = {};
    let percents = {};
    let workerValues = {};

    for (const field of ['normal', 'crit', 'average']) {
        let value   = props.item[field];
        let percent = 0;
        let workerValue = props.workerValues ? props.workerValues[field] : undefined;

        if (props.base && props.base[field]) {
            percent = formatFeatureDiff(value, props.base[field], {displayMode: props.displayMode});
        }

        values[field] = formatFeatureValue(value, props.item);
        percents[field] = percent;

        if (workerValue !== undefined) {
            workerValues[field] = formatFeatureValue(workerValue, props.item);
        }
    }

    return (
        <>
            <SuggesterFeatureValue value={values.normal} percent={props.base ? percents.normal : undefined} workerValue={workerValues.normal} />
            <SuggesterFeatureValue value={values.crit} percent={props.base ? percents.crit : undefined} workerValue={workerValues.crit} />
            <SuggesterFeatureValue value={values.average} percent={props.base ? percents.average : undefined} workerValue={workerValues.average} />
        </>
    );
}

function SuggesterFeatureValue(props) {
    let lang = new Lang();

    return (
        <div className="value">
            {props.value}
            {props.percent !== undefined ? <div>{props.percent}</div> : ''}
            {props.workerValue !== undefined ? <div className="worker-value" title={lang.get('suggester.worker_value')}>{props.workerValue}</div> : ''}
        </div>
    );
}

function formatFeatureValue(value, item) {
    if (item.format == 'percent') {
        return formatNumber(value, {percent: true, digits: item.digits});
    } else if (item.format == 'decimal') {
        return formatNumber(value, {digits: item.digits});
    }

    return formatNumber(Math.round(value));
}

function getArtifactsIcons(set) {
    let artSetsCount = {};
    let artSets = [];
    let arts = set.getArtifacts();
    let totalCount = 0;
    let totalArts = 0;

    for (const slot of Object.keys(arts)) {
        let art = arts[slot];
        if (!art) continue;

        ++totalArts;

        let setName = art.getSetName();
        if (!artSetsCount[setName]) {
            artSetsCount[setName] = 1;
        } else {
            ++artSetsCount[setName];
        }
    }

    for (const setName of Object.keys(artSetsCount)) {
        let setData = DB.Artifacts.Sets.get(setName);

        if (setData) {
            let count = artSetsCount[setName];
            if (count < 2) {
                continue;
            }

            let conds = setData.getConditions(count);

            if (conds.length) {
                totalCount += count;
                artSets.push({
                    name: setName,
                    count: count,
                });
            }
        }
    }

    if (artSets.length < 2 && totalArts - totalCount > 0) {
        artSets.push({
            name: '',
            count: totalArts - totalCount,
        });
    }

    return artSets;
}

function formatFeatureDiff(current, max, opts) {
    let result;

    if (opts.displayMode == 'absolute') {
        let rawDiff = Math.round(current - max, 5);
        let diff = Stats.format('', rawDiff, {signed: true, minimize: true}) || '-';
        let diffClass = rawDiff > 0 ? 'positive' : (rawDiff < 0 ? 'negative' : '');
        result = <span className={'remark '+ diffClass}>{diff}</span>;
    } else {
        let percent = Stats.format('text_percent', current / max * 100, {decimal_digits: 1, no_decimal_zero: 1});
        result = <span className="remark">{percent}</span>;
    }

    return result;
}
