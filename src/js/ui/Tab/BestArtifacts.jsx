import React from 'react';
import parse from 'html-react-parser';

import "../../../css/ui/Tab/BestArtifact.css"

import { Accordion, AccordionItem } from '../Components/Accordion';
import { AccordionArtifactGroups } from '../Components/Accordion/ArtifactGroups';
import { AccordionArtifactSlots } from '../Components/Accordion/ArtifactSlots';
import { AccordionRequredSets } from '../Components/Accordion/RequredSets';
import { AccordionSetBonuses } from '../Components/Accordion/SetBonuses';
import { AccordionStatFilter } from '../Components/Accordion/StatFilter';
import { AccordionSuggesterStats } from '../Components/Accordion/SuggesterStats';
import { ControlsBar } from '../Components/ControlsBar';
import { Dropdown } from '../Components/Inputs/Dropdown';
import { Feature2 } from '../../classes/Feature2';
import { formatNumber } from '../../Utils';
import { FullHeight, FullHeightStatic, FullHeightScrollable } from '../Components/FullHeight';
import { GroupBox } from '../Components/Inputs/GroupBox';
import { Lang } from '../Lang';
import { Checkbox, NumberInput } from '../Components/Inputs/Input';
import { ReactTab } from '../Components/Tab';
import { SuggestProgressModal } from '../Components/Dialog/SuggestProgressModal';
import { SuggestResult } from '../Components/SuggestResult';
import { Tab } from "../Tab";
import { TitledButton } from '../Components/Inputs/Buttons';
import { WorkerFactorySuggestArtifacts } from '../../classes/WorkerFactory/SuggestArtifacts';
import { loadArtifactSuggestPreferences, restoreArtifactSuggestPreferences, saveArtifactSuggestPreferences } from '../../classes/ArtifactSuggestPreferences';
import { inventoryArtifactHash, teamArtifactOwnership } from '../../classes/ArtifactTeamInventory';
import { captureArtifactSuggestRun, artifactSuggestRunKey, artifactSuggestResultBuild, equipArtifactPieces } from '../../classes/ArtifactSuggestRun';
import { deserializeWorkerMember } from '../../classes/Team';
import { Artifact } from '../../classes/Artifact';
import { ArtifactSetProfileModal } from '../Modal/ArtifactSetProfile';

const MIN_THREADS = 1;
const MAX_THREADS = 16;

export class BestArtifactTab extends Tab {
    constructor(params) {
        super(params);
        this.id = 'bestart';
        this.rightRab = true;
        this.title = 'tab_header.artifact_pool_suggest';
    }

    refresh() {
        if (!this.component) {
            return;
        }

        this.component.setState({
            feature: this.app.getFeature(),
            displayMode: this.app.getDisplayMode(),
        });
    }

    getSuggestData() {
        // Tabs are mounted eagerly, but React may not have committed this
        // component during the brief window immediately after Layout.init().
        // Callers outside this tab must be able to fall back safely instead of
        // reaching through an unset ref.
        if (!this.component) {
            return null;
        }

        // The cached filtered list is normally refreshed by render(). A caller
        // on another tab can observe settings/storage changes before that
        // render, so derive the list synchronously at the hand-off boundary.
        this.component.filterArtifacts();

        const useGPU = this.component.state.gpuAvailable && this.component.state.useGPU;
        return {
            artifacts: this.component.getFilteredArtifacts().slice(),
            // WorkerFactorySuggestArtifacts adds normalized constraint fields
            // to its input. Keep the live React state authoritative and give
            // every consumer an isolated plain-data snapshot.
            settings: cloneSuggestSettings(this.component.getSettings()),
            featureType: this.component.state.featureType,
            maxThreads: useGPU ? 1 : this.component.state.maxThreads,
            useGPU: useGPU,
            gpuBatchSize: this.app.getSetting('artifact_suggest_gpu_batch_size') || 'auto',
        };
    }

    createContent() {
        return (
            <BestArtifact
                ref={BestArtifact => { this.component = BestArtifact; }}
                app={this.app}
                feature={this.app.getFeature()}
                displayMode={this.app.getDisplayMode()}
                onFeatureChanged={(feature) => this.app.setFeature(feature)}
            />
        );
    }
}

function cloneSuggestSettings(settings) {
    return JSON.parse(JSON.stringify(settings || {}));
}

export class BestArtifact extends React.Component {
    constructor(props) {
        super(props);
        this.lang = new Lang();

        this.storage = this.props.app.storage.artifacts;
        this.factory = new WorkerFactorySuggestArtifacts({
            callback: (data) => this.suggestCompleteCallback(data),
            startCallback: (data) => this.suggestStartCallback(data),
            terminateCallback: (data) => this.suggestTerminateCallback(data),
            progressCallback: (data) => this.suggestProgressCallback(data),
            errorCallback: (data) => this.suggestErrorCallback(data),
        });

        this.state = {
            view: '',
            result: {
                feature: '',
                items: [],
            },
            feature: props.feature,
            featureType: 'average',
            displayMode: props.displayMode,
            otherFeatures: [],
            settings: {
                stats: {},
                groups: {},
                slots: {},
                sets: {},
                filter: {
                    min_level: 0,
                    max_level: 20,
                    main_stats: {},
                },
                required_sets: {},
            },
            maxThreads: Math.max(MIN_THREADS, Math.min(MAX_THREADS, getBrowserNavigator().hardwareConcurrency || 4)),
            artifactFilter: false,
            gpuAvailable: false,
            useGPU: false,
        };

        this.setInitialSettings();
        const saved = loadArtifactSuggestPreferences();
        // Keep the preference separate from detected availability. A CPU-only
        // visit must not erase the user's GPU choice, nor enable an absent GPU.
        this.preferredGPU = saved?.useGPU;
        Object.assign(this.state, restoreArtifactSuggestPreferences(this.state, saved), {useGPU: false});
        this.savedPreferences = JSON.stringify(this.getPreferences());

        this.strings = {
            title: this.lang.get('tab_header.artifact_pool_suggest'),
            item_stats: this.lang.get('artifacts_ui.accordion_stats'),
            item_groups: this.lang.get('artifacts_ui.accordion_groups'),
            item_slots: this.lang.get('artifacts_ui.accordion_slots'),
            item_required_sets: this.lang.get('artifacts_ui.accordion_required_sets'),
            item_sets: this.lang.get('artifacts_ui.accordion_sets'),
            item_filter: this.lang.get('artifacts_ui.accordion_filter'),
            no_artifacts: this.lang.getTalent('artifacts_ui.no_artifacts'),
            total_arts: this.lang.get('artifacts_ui.total_arts'),
            total_combinations: this.lang.get('artifacts_ui.total_combinations'),
            total_locked: this.lang.get('artifacts_ui.total_locked'),
            total_filtered: this.lang.get('artifacts_ui.total_filtered'),
            total_used: this.lang.get('artifacts_ui.total_used'),
            start: this.lang.get('artifacts_ui.start'),
            show_results: this.lang.get('artifacts_ui.show_results'),
            lock_window: this.lang.get('artifacts_ui.lock_window'),
        };

        this.featureTypeValues = [
            { value: 'normal', text: this.lang.get('pool_view.type_normal') },
            { value: 'crit', text: this.lang.get('pool_view.type_crit') },
            { value: 'average', text: this.lang.get('pool_view.type_average') },
        ];
    }

    componentDidMount() {
        this.isMountedForGPUCheck = true;
        checkWebGPUAvailability().then((available) => {
            if (this.isMountedForGPUCheck) {
                this.setState({ gpuAvailable: available, useGPU: available && this.preferredGPU !== false });
            }
        });
    }

    componentDidUpdate() {
        const preferences = this.getPreferences();
        const serialized = JSON.stringify(preferences);
        if (serialized !== this.savedPreferences && saveArtifactSuggestPreferences(preferences)) {
            this.savedPreferences = serialized;
        }
    }

    getPreferences() {
        return {settings: this.state.settings, featureType: this.state.featureType,
            maxThreads: this.state.maxThreads, useGPU: this.preferredGPU};
    }

    componentWillUnmount() {
        this.isMountedForGPUCheck = false;
        this.factory.terminate();
    }

    setInitialSettings() {
        for (let item of this.dataArtifactGroups()) {
            this.state.settings.groups[item.value] = true;
        }

        for (let slot of this.dataArtifactSlots()) {
            this.state.settings.slots[slot] = true;
        }

        let setData = this.listSets();
        for (let setName of Object.keys(setData)) {
            for (let piece of setData[setName].pieces) {
                this.state.settings.sets[setName + '-' + piece] = true;
            }
        }

        for (let slot of DB.Artifacts.Slots.getKeys()) {
            let data = DB.Artifacts.Slots.get(slot);
            if (data.mainStats.length <= 1) {
                continue;
            }

            let settings = {};
            for (let stat of data.mainStats) {
                settings[stat] = true;
            }

            this.state.settings.filter.main_stats[slot] = settings;
        }
    }

    filterArtifacts() {
        this.artifacts = this.dataArtifactsList();
        this.filteredArtifacts = [];
        this.counts = {
            total: this.artifacts.length,
            filtered: 0,
            locked: 0,
            teammates: 0,
            used: 0,
        };

        let groups = [];
        for (let groupName of Object.keys(this.state.settings.groups)) {
            if (this.state.settings.groups[groupName]) {
                groups.push(groupName);
            }
        }

        let slots = this.state.settings.slots;
        let mainStats = this.state.settings.filter.main_stats;
        let minLevel = this.state.settings.filter.min_level;
        let maxLevel = this.state.settings.filter.max_level;
        let hasSlots = {};
        const build = this.props.app.currentSet();
        const teammateArtifacts = teamArtifactOwnership(build, this.storage).teammates;

        for (let art of this.artifacts) {
            if (teammateArtifacts.has(art.getHash())) {
                this.counts.teammates++;
                continue;
            }

            if (art.isLocked()) {
                this.counts.locked++;
                continue;
            }

            if (!art.inGroups(groups)) {
                this.counts.filtered++;
                continue;
            }

            let slot = art.getSlot();
            if (!slots[slot]) {
                this.counts.filtered++;
                continue;
            }

            let level = art.getLevel();
            if (level < minLevel || level > maxLevel) {
                this.counts.filtered++;
                continue;
            }

            if (mainStats[slot]) {
                if (!mainStats[slot][art.getMainStat()]) {
                    this.counts.filtered++;
                    continue;
                }
            }

            hasSlots[slot] = 1;
            this.filteredArtifacts.push(art);
        }

        let artifacts = build.getArtifacts();
        for (let slot of DB.Artifacts.Slots.getKeys()) {
            if (hasSlots[slot]) continue;

            let art = artifacts[slot];
            if (art && !teammateArtifacts.has(inventoryArtifactHash(art, this.storage))) {
                this.filteredArtifacts.push(art);
            }
        }

        this.counts.used = this.filteredArtifacts.length;
        this.counts.combinations = calcCombinations(this.filteredArtifacts);
    }

    modifySettings(key, data) {
        let settings = this.state.settings;
        settings[key] = data;
        this.setState({ settings: settings });
    }

    dataFeaturesItems() {
        return Feature2.buildDropdown(this.props.app.view());
    }

    dataArtifactGroups() {
        return this.storage.listGroups();
    }

    dataArtifactSlots() {
        return DB.Artifacts.Slots.getKeys();
    }

    dataArtifactsList() {
        return this.storage.listArtifacts();
    }

    savedHashes() {
        return this.props.app.storage.char.savedHashes(this.props.app.storage.artifacts);
    }

    handleFeature(selectedItem) {
        let feature = selectedItem.value;
        this.setState({ feature: feature });
        this.props.app.setFeature(feature);
    }

    handleFeatureType(selectedItem) {
        this.setState({ featureType: selectedItem.value });
    }

    handleStatSetting(stat, value) {
        let statSettings = this.state.settings.stats;
        statSettings[stat] = validateStatValue(value);
        this.modifySettings('stats', statSettings);
    }

    handleGroupSetting(group, selected, keys) {
        let groupSettings = this.state.settings.groups;
        if (keys.ctrl) {
            for (let g of Object.keys(groupSettings)) {
                groupSettings[g] = false;
            }
            groupSettings[group] = true;
        } else {
            groupSettings[group] = selected;
        }
        this.modifySettings('groups', groupSettings);
    }

    handleSlotSetting(slot, selected, keys) {
        let slotSettings = this.state.settings.slots;
        if (keys.ctrl) {
            for (let s of Object.keys(slotSettings)) {
                slotSettings[s] = false;
            }
            slotSettings[slot] = true;
        } else {
            slotSettings[slot] = selected;
        }
        this.modifySettings('slots', slotSettings);
    }

    handleRequiredSets(slot, name) {
        let reqSettings = this.state.settings.required_sets;
        reqSettings[slot] = name;
        this.modifySettings('required_sets', reqSettings);
    }

    handleRequiredSetsReset() {
        this.modifySettings('required_sets', {});
    }

    handleSetBonuses(name, value) {
        let setsSettings = this.state.settings.sets;
        setsSettings[name] = value;
        this.modifySettings('sets', setsSettings);
    }

    handleSetBonusesEnable() {
        let setsSettings = this.state.settings.sets;
        for (let key of Object.keys(setsSettings)) {
            setsSettings[key] = true;
        }
        this.modifySettings('sets', setsSettings);
    }

    handleSetBonusesDisable() {
        let setsSettings = this.state.settings.sets;
        for (let key of Object.keys(setsSettings)) {
            setsSettings[key] = false;
        }
        this.modifySettings('sets', setsSettings);
    }

    handleFilterLevel(min, max) {
        let filterSettings = this.state.settings.filter;
        filterSettings.min_level = min;
        filterSettings.max_level = max;
        this.modifySettings('filter', filterSettings);
    }

    handleStatFilter(slot, stat, checked, keys) {
        let filterSettings = this.state.settings.filter;

        if (keys.ctrl) {
            for (let s of Object.keys(filterSettings.main_stats[slot])) {
                filterSettings.main_stats[slot][s] = false;
            }
            filterSettings.main_stats[slot][stat] = true;
        } else {
            filterSettings.main_stats[slot][stat] = checked;
        }

        this.modifySettings('filter', filterSettings);
    }

    handleApplyResult(set) {
        if (this.resultsAreStale()) {
            this.setState({view: 'result'});
            return;
        }
        const member = this.props.app.currentSet();
        equipArtifactPieces(member, Object.values(set.getArtifacts()));
        this.props.app.refresh();
    }

    handleCompareResult(set) {
        UI.CompareTab.addItem(set);
    }

    handleFeaturesSelect() {
        UI.WindowSelectFeatureList.show((items) => {
            this.setState({ otherFeatures: items });
        }, this.state.otherFeatures, this.state.result.items[0]?.view());
    }

    handleDisplayMode(mode) {
        this.setState({ displayMode: mode });
        this.props.app.setDisplayMode(mode);
    }

    handleArtifactLock(art, value) {
        let hash = art.getHash();
        let canonicalHash = art.getCanonicalHash();
        let item = this.storage.getByHash(hash);

        if (item) {
            this.storage.setLocked([hash], value);
            this.props.app.queueUpdate();

            for (let result of this.state.result.items) {
                let arts = result.getArtifacts();
                for (let slot of Object.keys(arts)) {
                    let buildArt = arts[slot];
                    if (!buildArt) {
                        continue;
                    }

                    if (hash == buildArt.getHash() || canonicalHash == buildArt.getCanonicalHash()) {
                        art.setLocked(value);
                    }
                }
            }

            this.setState({ view: this.state.view });
        }
    }

    handleMaxThreads(value) {
        this.setState({ maxThreads: Math.max(MIN_THREADS, Math.min(MAX_THREADS, value)) });
    }

    handleUseGPU(checked) {
        this.preferredGPU = checked;
        this.setState({ useGPU: this.state.gpuAvailable && checked });
    }

    handleLockWindowOpen() {
        UI.LockArtifacts.show({
            closeCallback: () => {
                setTimeout(() => {
                    this.props.app.refresh({
                        objects: ['storage.artifacts'],
                    });
                }, 1);
            },
        });
    }

    listSets() {
        let slotData = {};
        let result = {};

        for (const art of this.storage.listArtifacts()) {
            let set = art.getSetName();
            let slot = art.getSlot();

            if (!slotData[set]) {
                slotData[set] = {};
            }

            slotData[set][slot] = 1;
        }

        for (const setName of Object.keys(slotData)) {
            let pieces = Object.keys(slotData[setName]).length;
            let conds = DB.Artifacts.Sets.get(setName).getConditionsByPieces(pieces);

            let valueble = [];

            for (let i in conds) {
                if (i <= pieces && conds[i].length) {
                    valueble.push(i);

                    let settingName = setName + '-' + i;
                    if (this.state.settings.sets[settingName] === undefined) {
                        this.state.settings.sets[settingName] = true;
                    }
                }
            }

            if (valueble.length) {
                result[setName] = {
                    pieces: valueble,
                };
            }
        }

        return result;
    }

    suggestCompleteCallback(data) {
        UI.Layout.unlockClosing();
        this.progressModal.hide();
        const snapshot = this.pendingRun;
        if (!snapshot) return;
        const results = data.map(item => artifactSuggestResultBuild(snapshot, item));

        this.setState({
            view: 'result',
            result: {
                feature: snapshot.feature,
                runKey: artifactSuggestRunKey(snapshot),
                items: results,
            },
        });
    }

    suggestProgressCallback(data) {
        this.progressModal.updateProgress(data);
    }

    suggestTerminateCallback() {
        this.pendingRun = null;
        UI.Layout.unlockClosing();
    }

    suggestErrorCallback(data) {
        UI.Layout.unlockClosing();
        if (!this.progressModal.state.isVisible) {
            this.progressModal.show({
                threads: 0,
                closeCallback: () => {
                    this.progressModal.hide();
                    this.factory.terminate();
                },
            });
        }
        this.progressModal.showError && this.progressModal.showError(data.error);
        console.error('Artifact optimization error:', data.error);
    }

    suggestStartCallback(data) {
        UI.Layout.lockClosing();

        this.progressModal.show({
            threads: data.workers,
            useGPU: this.state.gpuAvailable && this.state.useGPU,
            closeCallback: () => {
                this.progressModal.hide();
                this.factory.terminate();
            },
        });
    }

    getFilteredArtifacts() {
        return this.filteredArtifacts;
    }

    getSettings() {
        return this.state.settings;
    }

    captureRun() {
        this.filterArtifacts();
        return captureArtifactSuggestRun({member: this.props.app.currentSet(), artifacts: this.filteredArtifacts,
            settings: this.state.settings, feature: this.state.feature, featureType: this.state.featureType,
            showBeta: this.props.app.showBetaContent(), fastFilter: this.state.artifactFilter});
    }

    resultsAreStale() {
        const runKey = this.state.result.runKey;
        return !runKey || runKey !== artifactSuggestRunKey(this.captureRun());
    }

    startSuggest() {
        const useGPU = this.state.gpuAvailable && this.state.useGPU;
        const snapshot = this.captureRun();
        this.pendingRun = snapshot;
        this.factory.run({
            artifacts: snapshot.inventory.map(data => Artifact.deserialize(data.slice())),
            settings: cloneSuggestSettings(snapshot.settings),
            feature: snapshot.feature,
            featureType: snapshot.featureType,
            calcset: deserializeWorkerMember(snapshot.build),
            maxThreads: useGPU ? 1 : this.state.maxThreads,
            fastFilter: snapshot.fastFilter,
            useGPU: useGPU,
            gpuBatchSize: this.props.app.getSetting('artifact_suggest_gpu_batch_size') || 'auto',
            showBeta: snapshot.showBeta,
        });
    }

    showDefault() {
        this.setState({ view: '' });
    }

    showResults() {
        this.setState({ view: 'result' });
    }

    render() {
        return (
            <ReactTab
                title={this.strings.title}
                backButton={this.state.view}
                backButtonCallback={() => this.showDefault()}
            >
                {this.tabContent()}
                <ArtifactSetProfileModal ref={obj => { this.profileModal = obj; }} app={this.props.app}/>
                <SuggestProgressModal
                    ref={obj => this.progressModal = obj}
                />
            </ReactTab>
        );
    }

    tabContent() {
        if (this.state.view == 'result') {
            return (
                <SuggestResult
                    result={this.state.result}
                    stale={this.resultsAreStale()}
                    savedHashes={this.savedHashes()}
                    onApply={(set) => this.handleApplyResult(set)}
                    onCompare={(set) => this.handleCompareResult(set)}
                    onFeatureSelect={() => this.handleFeaturesSelect()}
                    otherFeatures={this.state.otherFeatures}
                    displayMode={this.state.displayMode}
                    showWorkerValues={!!parseInt(this.props.app.getSetting('artifact_suggest_worker_value_output') || 0)}
                    onDisplayModeChange={(mode) => this.handleDisplayMode(mode)}
                    onLock={(art, locked) => this.handleArtifactLock(art, locked)}
                />
            );
        }

        this.filterArtifacts();

        if (this.artifacts.length == 0) {
            return (
                <div className="tab-message">{parse(this.strings.no_artifacts)}</div>
            );
        }

        return (
            <FullHeight>
                <FullHeightStatic>
                    <ControlsBar>
                        <Dropdown
                            barClass="resizable"
                            items={this.dataFeaturesItems()}
                            selected={this.state.feature}
                            onChange={(value) => this.handleFeature(value)}
                        />
                        <Dropdown
                            barClass="feature-type"
                            items={this.featureTypeValues}
                            selected={this.state.featureType}
                            onChange={(value) => this.handleFeatureType(value)}
                        />
                    </ControlsBar>
                    <GroupBox addClass="artifact-stats">
                        <div className="line">
                            <div className="value">{this.counts.total}</div>
                            <div className="title">{this.strings.total_arts}</div>
                        </div>
                        <div className="line">
                            <div className="value">{this.counts.locked}</div>
                            <div className="title">{this.strings.total_locked}</div>
                        </div>
                        <div className="line" title={this.lang.get('team_artifacts.optimizer_hint')}>
                            <div className="value">{this.counts.teammates}</div>
                            <div className="title">{this.lang.get('team_artifacts.equipped_teammates')}</div>
                        </div>
                        <div className="line">
                            <div className="value">{this.counts.filtered}</div>
                            <div className="title">{this.strings.total_filtered}</div>
                        </div>
                        <div className="line">
                            <div className="value">{this.counts.used}</div>
                            <div className="title">{this.strings.total_used}</div>
                        </div>
                        <div className="line">
                            <div className="value">{this.counts.combinations}</div>
                            <div className="title">{this.strings.total_combinations}</div>
                        </div>
                        {!this.state.useGPU ? (
                            <div className="line">
                                <div className="value">{this.lang.get('artifacts_ui.max_threads')}</div>
                                <div className="title">
                                    <NumberInput
                                        addClass="inputs-2digit"
                                        value={this.state.maxThreads}
                                        onChange={(value) => this.handleMaxThreads(value)}
                                        minValue={MIN_THREADS}
                                        maxValue={MAX_THREADS}
                                        showButtons={true}
                                    />
                                </div>
                            </div>
                        ) : null}
                        {this.state.gpuAvailable ? <div className="line">
                            <div className="value right">
                                <Checkbox
                                    checked={this.state.useGPU}
                                    onChange={(checked) => this.handleUseGPU(checked)}
                                />
                            </div>
                            <div className="title">GPU</div>
                        </div> : null}
                        {/* <div className="line">
                            <div className="value right">
                                <Checkbox
                                    checked={this.state.artifactFilter}
                                    onChange={(checked) => this.setState({artifactFilter: checked})}
                                />
                            </div>
                            <div className="title">{this.lang.get('artifacts_ui.suggest_filter_artifacts')}</div>
                        </div> */}
                        <TitledButton
                            icon="icon-ok"
                            title={this.strings.start}
                            onClick={() => this.startSuggest()}
                            disabled={this.counts.used == 0}
                        />
                        {
                            this.state.result.items.length ?
                                <TitledButton
                                    icon="icon-ok"
                                    title={this.strings.show_results}
                                    onClick={() => this.showResults()}
                                /> : ''
                        }
                        <TitledButton
                            icon="icon-lock"
                            title={this.strings.lock_window}
                            onClick={() => this.handleLockWindowOpen()}
                        />
                    </GroupBox>
                </FullHeightStatic>
                <FullHeightScrollable>
                    <Accordion>
                        <AccordionItem id="stats" title={this.strings.item_stats}>
                            <AccordionSuggesterStats
                                values={this.state.settings.stats}
                                onChange={(stat, value) => this.handleStatSetting(stat, value)}
                            />
                        </AccordionItem>
                        <AccordionItem id="groups" title={this.strings.item_groups}>
                            <AccordionArtifactGroups
                                items={this.dataArtifactGroups()}
                                values={this.state.settings.groups}
                                onChange={(name, value, keys) => this.handleGroupSetting(name, value, keys)}
                            />
                        </AccordionItem>
                        <AccordionItem id="slots" title={this.strings.item_slots}>
                            <AccordionArtifactSlots
                                items={this.dataArtifactSlots()}
                                values={this.state.settings.slots}
                                onChange={(name, value, keys) => this.handleSlotSetting(name, value, keys)}
                            />
                        </AccordionItem>
                        <AccordionItem id="required_sets" title={this.strings.item_required_sets}>
                            <AccordionRequredSets
                                set1={this.state.settings.required_sets.set1}
                                set2={this.state.settings.required_sets.set2}
                                onChange={(slot, name) => this.handleRequiredSets(slot, name)}
                                onReset={() => this.handleRequiredSetsReset()}
                            />
                        </AccordionItem>
                        <AccordionItem id="sets" title={this.strings.item_sets}>
                            <AccordionSetBonuses
                                sets={this.listSets()}
                                settings={this.state.settings.sets}
                                showBeta={this.props.app.showBetaContent()}
                                onChange={(param, value) => this.handleSetBonuses(param, value)}
                                onOpenProfile={setId => this.profileModal.show(this.props.app.currentSet(), setId)}
                                enableAction={() => this.handleSetBonusesEnable()}
                                disableAction={() => this.handleSetBonusesDisable()}
                            />
                        </AccordionItem>
                        <AccordionItem id="filter" title={this.strings.item_filter}>
                            <AccordionStatFilter
                                settings={this.state.settings.filter}
                                onLevelChange={(min, max) => this.handleFilterLevel(min, max)}
                                onStatChange={(slot, stat, checked, keys) => this.handleStatFilter(slot, stat, checked, keys)}
                            />
                        </AccordionItem>
                    </Accordion>
                </FullHeightScrollable>
            </FullHeight>
        );
    }
}

function validateStatValue(value) {
    value = '' + value;
    value = value.replace(',', '.');
    value = value.replace(/[^\d\.]/, '');
    value = value.replace(/^(\d+(?:\.\d*)?).*$/, '$1');
    if (value.length > 9) {
        value = value.substring(0, 9);
    }
    return value || '';
}

function getBrowserNavigator() {
    return typeof navigator === 'undefined' ? {} : navigator;
}

async function checkWebGPUAvailability() {
    const gpu = getBrowserNavigator().gpu;
    if (!gpu || typeof gpu.requestAdapter !== 'function') {
        return false;
    }

    try {
        return !!(await gpu.requestAdapter());
    } catch (error) {
        return false;
    }
}

function calcCombinations(items) {
    let countBySlot = {
        flower: 0,
        plume: 0,
        sands: 0,
        goblet: 0,
        circlet: 0,
    };

    if (items.length == 0) {
        return 0;
    }

    for (let art of items) {
        countBySlot[art.getSlot()]++;
    }

    let result = 1;
    for (let slot of Object.keys(countBySlot)) {
        result *= countBySlot[slot] || 1;
    }
    return formatNumber(result);
}
