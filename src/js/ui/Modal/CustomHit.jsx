import React from "react";
import "../../../css/Components/Modal/CustomHit.css";

import {
    CUSTOM_HIT_MAX_MULTIPLIERS,
    CUSTOM_HIT_MAX_TITLE_LENGTH,
    CustomHit,
    DAMAGE_TYPES,
    ELEMENTS,
    FORMULA_TYPES,
    REACTION_MODES,
    SCALING_STATS,
    createDefaultMultiplier,
    getDefaultElementForFormula,
    getScalingStatMeta,
    isLunarFormulaType,
    isStellarFormulaType,
} from "../../classes/CustomHit";
import { Feature2 } from "../../classes/Feature2";
import { createCustomHitFeature, createCustomHitFromFeature, evaluateCustomTermPreview } from "../../classes/Feature2/CustomHit";
import { Stats } from "../../classes/Stats";
import { ControlsBar, ControlsBarDivider } from "../Components/ControlsBar";
import { DialogContainer } from "../Components/Dialog/Container";
import { FeatureName } from "../Components/FeatureName";
import { FeatureTableHeader, FeatureTableValues } from "../Components/FeatureTable";
import { FullHeight, FullHeightScrollable, FullHeightStatic } from "../Components/FullHeight";
import { TitledButton } from "../Components/Inputs/Buttons";
import { Dropdown } from "../Components/Inputs/Dropdown";
import { GroupBox } from "../Components/Inputs/GroupBox";
import { Checkbox, NumberInput, TextInput } from "../Components/Inputs/Input";
import { Lang } from "../Lang";

const lang = new Lang();

const SCALING_GROUP_ORDER = ['primary', 'secondary', 'damage'];

function getScalingStatLabel(key) {
    if (key === 'flat') return lang.get('custom_hit.stat_flat');
    if (key === 'atk_bonus') return lang.get('custom_hit.stat_atk_bonus');
    if (key === 'hp_bonus') return lang.get('custom_hit.stat_hp_bonus');
    if (key === 'def_bonus') return lang.get('custom_hit.stat_def_bonus');
    if (key === 'atk_base') return lang.get('stat.atk_base');
    if (key === 'hp_base') return lang.get('stat.hp_base');
    if (key === 'def_base') return lang.get('stat.def_base');
    if (key === 'bond_of_life') return lang.get('custom_hit.stat_bond_of_life');

    let statName = key.replace('*', '');
    return lang.get('stat.' + statName);
}

function buildScalingDropdownItems(includeFlat, includeNone) {
    let items = [];

    if (includeNone) {
        items.push({
            value: '',
            text: lang.get('custom_hit.none'),
        });
    }

    for (let group of SCALING_GROUP_ORDER) {
        let groupStats = SCALING_STATS.filter((stat) => {
            if (stat.group !== group) return false;
            if (!includeFlat && stat.key === 'flat') return false;
            if (includeNone && !stat.allowSecondary) return false;
            return true;
        });

        if (groupStats.length === 0) continue;

        items.push({
            isCaption: true,
            value: 'group_' + group,
            text: lang.get('custom_hit.scaling_group_' + group),
        });

        for (let stat of groupStats) {
            items.push({
                value: stat.key,
                text: getScalingStatLabel(stat.key),
                isSubitem: true,
            });
        }
    }

    return items;
}

function buildFormulaItems() {
    return FORMULA_TYPES.map((item) => ({
        value: item.key,
        text: lang.get('custom_hit.formula_' + item.key),
    }));
}

function buildDamageTypeItems() {
    return DAMAGE_TYPES.map((item) => ({
        value: item.key,
        text: lang.get('feature_rotation.' + item.key),
    }));
}

function buildElementItems() {
    return ELEMENTS.map((item) => ({
        value: item.key,
        text: item.key === 'char'
            ? lang.get('custom_hit.element_char')
            : lang.get('feature_rotation.' + item.key),
    }));
}

function buildReactionItems() {
    return REACTION_MODES.map((item) => ({
        value: item.key,
        text: lang.get('custom_hit.reaction_' + item.key),
    }));
}

export class CustomHitModal extends React.Component {
    constructor(props) {
        super(props);

        this.formulaItems = buildFormulaItems();
        this.damageTypeItems = buildDamageTypeItems();
        this.elementItems = buildElementItems();
        this.reactionItems = buildReactionItems();
        this.primaryScalingItems = buildScalingDropdownItems(true, false);
        this.secondaryScalingItems = buildScalingDropdownItems(false, true);
        this.copyFeatureItems = [];

        this.state = {
            isVisible: false,
            isEdit: false,
            hit: new CustomHit({ id: 1 }),
            expandedRows: {},
            showBonuses: false,
            copySelected: '',
        };
    }

    show(hitData, saveCallback) {
        let build = this.props.app.currentSet();
        let nextId = build.customHits ? build.customHits.getNextId() : 1;
        let isEdit = !!(hitData && hitData.id);
        let hit = isEdit ? new CustomHit(hitData) : new CustomHit({ id: nextId });

        this.saveCallback = saveCallback;
        this.copyFeatureItems = [
            { value: '', text: lang.get('custom_hit.copy_placeholder') },
            ...Feature2.buildDropdown(build, {
                checkCallback: (feat) => feat.isDamage() && !feat.isRotation(),
            }),
        ];

        let expandedRows = {};
        hit.multipliers.forEach((m, idx) => {
            if (m.multiplyStat || m.exceedStatValue > 0 || m.capValue > 0) {
                expandedRows[idx] = true;
            }
        });

        let hasBonuses = !!(
            hit.bonusDmg || hit.bonusCritRate || hit.bonusCritDmg
            || hit.bonusDefIgnore || hit.bonusResShred || hit.bonusElevation
        );

        this.setState({
            isVisible: true,
            isEdit,
            hit,
            expandedRows,
            showBonuses: hasBonuses,
            copySelected: '',
        });
    }

    updateHit(patch) {
        this.setState((prev) => ({
            hit: new CustomHit(Object.assign({}, prev.hit.clone(), patch)),
        }));
    }

    handleFormulaChange(formulaType) {
        let prev = this.state.hit;
        let patch = { formulaType };

        let prevSpecial = isLunarFormulaType(prev.formulaType) || isStellarFormulaType(prev.formulaType);
        let nextSpecial = isLunarFormulaType(formulaType) || isStellarFormulaType(formulaType);
        if (prevSpecial !== nextSpecial || (nextSpecial && prev.formulaType !== formulaType)) {
            patch.element = getDefaultElementForFormula(formulaType);
        }

        this.updateHit(patch);
    }

    handleDamageTypeChange(damageType) {
        let patch = { damageType };
        if (['normal', 'charged', 'plunge'].includes(damageType)) {
            patch.allowInfusion = true;
        }
        this.updateHit(patch);
    }

    handleCopyFeature(featureName) {
        if (!featureName) return;

        let build = this.props.app.currentSet();
        let buildData = build.getBuildData();
        let feat = build.getFeatureByName(featureName, buildData);
        if (!feat) return;

        let copied = createCustomHitFromFeature(feat, buildData, this.state.hit.id, lang);
        let expandedRows = {};
        copied.multipliers.forEach((m, idx) => {
            if (m.multiplyStat || m.exceedStatValue > 0 || m.capValue > 0) {
                expandedRows[idx] = true;
            }
        });

        this.setState({
            hit: copied,
            expandedRows,
            copySelected: featureName,
        });
    }

    handleMultiplierChange(index, patch) {
        this.setState((prev) => {
            let nextHit = prev.hit.clone();
            let current = nextHit.multipliers[index];
            if (!current) return null;

            let updated = Object.assign({}, current, patch);
            if (patch.scaling === 'flat') {
                updated.exceedStatValue = 0;
            }
            nextHit.multipliers[index] = updated;
            return { hit: new CustomHit(nextHit) };
        });
    }

    handleAddMultiplier() {
        this.setState((prev) => {
            if (prev.hit.multipliers.length >= CUSTOM_HIT_MAX_MULTIPLIERS) {
                return null;
            }
            let nextHit = prev.hit.clone();
            let used = nextHit.multipliers.map((m) => m.scaling);
            let defaultScaling = !used.includes('mastery*') && used.includes('atk*') ? 'mastery*' : 'atk*';
            nextHit.multipliers.push(createDefaultMultiplier({ scaling: defaultScaling, value: 100 }));
            return { hit: new CustomHit(nextHit) };
        });
    }

    handleRemoveMultiplier(index) {
        this.setState((prev) => {
            if (prev.hit.multipliers.length <= 1) {
                return null;
            }
            let nextHit = prev.hit.clone();
            nextHit.multipliers.splice(index, 1);

            let expandedRows = {};
            nextHit.multipliers.forEach((m, idx) => {
                if (m.multiplyStat || m.exceedStatValue > 0 || m.capValue > 0) {
                    expandedRows[idx] = true;
                }
            });

            return {
                hit: new CustomHit(nextHit),
                expandedRows,
            };
        });
    }

    toggleRowAdvanced(index) {
        this.setState((prev) => ({
            expandedRows: Object.assign({}, prev.expandedRows, {
                [index]: !prev.expandedRows[index],
            }),
        }));
    }

    handleReset() {
        let id = this.state.hit.id;
        this.setState({
            hit: new CustomHit({ id }),
            expandedRows: {},
            showBonuses: false,
            copySelected: '',
        });
    }

    handleSave() {
        if (this.saveCallback) {
            let saved = this.state.hit.clone();
            saved.title = saved.title.trim();
            this.saveCallback(saved);
        }
        this.setState({ isVisible: false });
    }

    handleClose() {
        this.setState({ isVisible: false });
    }

    renderPreview(buildData) {
        let hit = this.state.hit;
        let feature = createCustomHitFeature(hit);
        let localData = buildData.clone();
        if (this.props.reaction) {
            localData.settings.reaction = this.props.reaction;
        }

        let result = feature.getResult(localData)[feature.getName()];
        let title = hit.getDisplayTitle(lang);

        return (
            <div className="custom-hit-preview features-table-block">
                <FeatureTableHeader title={lang.get('custom_hit.preview')} />
                <div className="line custom-hit-preview-row">
                    <div className="title custom-hit-preview-title">
                        <FeatureName text={title} isRawText={true} result={result} />
                    </div>
                    <div className="icon">
                        <div className={'stat-' + (result ? result.icon : 'phys')} />
                    </div>
                    <FeatureTableValues result={result} />
                </div>
            </div>
        );
    }

    renderMultipliers(buildData) {
        let hit = this.state.hit;
        let rows = [];

        hit.multipliers.forEach((term, index) => {
            let meta = getScalingStatMeta(term.scaling);
            let isFlat = term.scaling === 'flat';
            let isPercentStat = !!(meta && meta.isPercent);
            let hasAdvValues = !!(term.multiplyStat || term.exceedStatValue > 0 || term.capValue > 0);
            let showAdv = !!(this.state.expandedRows[index] || hasAdvValues);
            let termPreview = evaluateCustomTermPreview(term, hit.baseMultiplier, buildData);

            rows.push(
                <div key={'mult_' + index} className="custom-hit-mult-row">
                    <div className="custom-hit-mult-main">
                        <NumberInput
                            addClass="custom-hit-mult-val"
                            value={term.value}
                            isDecimal={true}
                            decimalDigits={2}
                            minValue={0}
                            maxValue={1000000}
                            onChange={(val) => this.handleMultiplierChange(index, { value: val === '' ? 0 : val })}
                        />
                        {!isFlat ? <span className="custom-hit-unit">%</span> : <span className="custom-hit-unit">×</span>}
                        <div className="custom-hit-mult-stat">
                            <Dropdown
                                portal={true}
                                items={this.primaryScalingItems}
                                selected={term.scaling}
                                onChange={(item) => this.handleMultiplierChange(index, { scaling: item.value })}
                            />
                        </div>
                        <div className="custom-hit-mult-preview" title={lang.get('custom_hit.row_preview_tooltip')}>
                            → {Stats.format('', termPreview, { zero: true })}
                        </div>
                        <div
                            className={'custom-hit-mult-btn' + (showAdv ? ' active' : '')}
                            data-tooltip={lang.get('custom_hit.row_advanced_tooltip')}
                            onClick={() => this.toggleRowAdvanced(index)}
                        >
                            ⚙
                        </div>
                        {hit.multipliers.length > 1 ? (
                            <div
                                className="custom-hit-mult-btn remove"
                                data-tooltip={lang.get('custom_hit.remove_scaling')}
                                onClick={() => this.handleRemoveMultiplier(index)}
                            >
                                ×
                            </div>
                        ) : null}
                    </div>
                    {showAdv ? (
                        <div className="custom-hit-mult-adv">
                            <div className="custom-hit-mult-adv-item secondary-stat">
                                <span>×</span>
                                <Dropdown
                                    portal={true}
                                    items={this.secondaryScalingItems}
                                    selected={term.multiplyStat || ''}
                                    onChange={(item) => this.handleMultiplierChange(index, { multiplyStat: item.value })}
                                />
                            </div>
                            {!isFlat ? (
                                <div className="custom-hit-mult-adv-item">
                                    <span>{lang.get('custom_hit.above')}</span>
                                    <NumberInput
                                        addClass="custom-hit-mult-adv-num"
                                        value={term.exceedStatValue || ''}
                                        isDecimal={true}
                                        decimalDigits={2}
                                        minValue={0}
                                        maxValue={1000000}
                                        onChange={(val) => this.handleMultiplierChange(index, { exceedStatValue: val === '' ? 0 : val })}
                                    />
                                    {isPercentStat ? <span>%</span> : null}
                                </div>
                            ) : null}
                            <div className="custom-hit-mult-adv-item">
                                <span>{lang.get('custom_hit.cap')}</span>
                                <NumberInput
                                    addClass="custom-hit-mult-adv-num"
                                    value={term.capValue || ''}
                                    isDecimal={true}
                                    decimalDigits={2}
                                    minValue={0}
                                    maxValue={10000000}
                                    onChange={(val) => this.handleMultiplierChange(index, { capValue: val === '' ? 0 : val })}
                                />
                            </div>
                        </div>
                    ) : null}
                </div>
            );
        });

        return (
            <GroupBox title={lang.get('custom_hit.section_multipliers')}>
                {rows}
                {hit.multipliers.length < CUSTOM_HIT_MAX_MULTIPLIERS ? (
                    <div className="custom-hit-mult-actions">
                        <TitledButton
                            icon="icon-add"
                            title={lang.get('custom_hit.add_scaling')}
                            onClick={() => this.handleAddMultiplier()}
                        />
                    </div>
                ) : null}
            </GroupBox>
        );
    }

    render() {
        let title = lang.get(this.state.isEdit ? 'custom_hit.modal_title_edit' : 'custom_hit.modal_title_create');

        if (!this.state.isVisible) {
            return (
                <DialogContainer
                    addClass="custom-hit-modal"
                    width={580}
                    centered
                    isVisible={false}
                    title={title}
                    role="dialog"
                    ariaLabel={title}
                    ariaModal={true}
                    closeCallback={() => this.handleClose()}
                />
            );
        }

        let build = this.props.app.currentSet();
        let buildData = build.getBuildData();
        let hit = this.state.hit;
        let isStandard = hit.formulaType === 'damage';
        let isLunar = isLunarFormulaType(hit.formulaType);
        let isStellar = isStellarFormulaType(hit.formulaType);
        let isSpecial = isLunar || isStellar;

        let bonusDmgLabel = isLunar
            ? lang.get('custom_hit.bonus_reaction_dmg')
            : (isStellar ? lang.get('custom_hit.bonus_stellar_dmg') : lang.get('custom_hit.bonus_dmg'));

        return (
            <DialogContainer
                addClass="custom-hit-modal"
                width={580}
                centered
                isVisible={this.state.isVisible}
                title={title}
                role="dialog"
                ariaLabel={title}
                ariaModal={true}
                closeCallback={() => this.handleClose()}
            >
                <FullHeight>
                    <FullHeightStatic>
                        {this.renderPreview(buildData)}
                    </FullHeightStatic>
                    <FullHeightScrollable maxHeight="calc(100dvh - 270px)">
                        <GroupBox title={lang.get('custom_hit.section_general')}>
                            <div className="custom-hit-field">
                                <div className="custom-hit-label">{lang.get('custom_hit.field_name')}</div>
                                <div className="custom-hit-control">
                                    <TextInput
                                        value={hit.title}
                                        placeholder={lang.get('custom_hit.default_name') + ' #' + hit.id}
                                        onChange={(val) => this.updateHit({ title: String(val || '').slice(0, CUSTOM_HIT_MAX_TITLE_LENGTH) })}
                                    />
                                </div>
                            </div>
                            <div className="custom-hit-field">
                                <div className="custom-hit-label">{lang.get('custom_hit.copy_from')}</div>
                                <div className="custom-hit-control">
                                    <Dropdown
                                        portal={true}
                                        items={this.copyFeatureItems}
                                        selected={this.state.copySelected}
                                        onChange={(item) => this.handleCopyFeature(item.value)}
                                    />
                                </div>
                            </div>
                            <div className="custom-hit-field">
                                <div className="custom-hit-label">{lang.get('custom_hit.field_formula')}</div>
                                <div className="custom-hit-control">
                                    <Dropdown
                                        portal={true}
                                        items={this.formulaItems}
                                        selected={hit.formulaType}
                                        onChange={(item) => this.handleFormulaChange(item.value)}
                                    />
                                </div>
                            </div>
                            {isStandard ? (
                                <div className="custom-hit-field">
                                    <div className="custom-hit-label">{lang.get('custom_hit.field_damage_type')}</div>
                                    <div className="custom-hit-control">
                                        <Dropdown
                                            portal={true}
                                            items={this.damageTypeItems}
                                            selected={hit.damageType}
                                            onChange={(item) => this.handleDamageTypeChange(item.value)}
                                        />
                                    </div>
                                </div>
                            ) : null}
                            <div className="custom-hit-field">
                                <div className="custom-hit-label">{lang.get('custom_hit.field_element')}</div>
                                <div className="custom-hit-control">
                                    <Dropdown
                                        portal={true}
                                        items={this.elementItems}
                                        selected={hit.element}
                                        onChange={(item) => this.updateHit({ element: item.value })}
                                    />
                                </div>
                            </div>
                            <div className="custom-hit-field">
                                <div className="custom-hit-label">{lang.get('custom_hit.field_base_multi')}</div>
                                <div className="custom-hit-control">
                                    <NumberInput
                                        addClass="custom-hit-num"
                                        value={hit.baseMultiplier}
                                        isDecimal={true}
                                        decimalDigits={2}
                                        minValue={0}
                                        maxValue={100000}
                                        onChange={(val) => this.updateHit({ baseMultiplier: val === '' ? 100 : val })}
                                    />
                                    <span className="custom-hit-unit">%</span>
                                </div>
                            </div>
                        </GroupBox>

                        {this.renderMultipliers(buildData)}

                        <GroupBox title={lang.get('custom_hit.section_mechanics')}>
                            {isStandard ? (
                                <div className="custom-hit-field">
                                    <div className="custom-hit-label">{lang.get('custom_hit.field_reaction')}</div>
                                    <div className="custom-hit-control">
                                        <Dropdown
                                            portal={true}
                                            items={this.reactionItems}
                                            selected={hit.reactionMode}
                                            onChange={(item) => this.updateHit({ reactionMode: item.value })}
                                        />
                                    </div>
                                </div>
                            ) : null}
                            <div className="custom-hit-flags">
                                <Checkbox
                                    title={lang.get('custom_hit.flag_can_crit')}
                                    checked={hit.canCrit}
                                    onChange={(val) => this.updateHit({ canCrit: val })}
                                />
                                {hit.canCrit ? (
                                    <Checkbox
                                        title={lang.get('custom_hit.flag_always_crit')}
                                        checked={hit.alwaysCrit}
                                        onChange={(val) => this.updateHit({ alwaysCrit: val })}
                                    />
                                ) : null}
                                {isStandard && hit.element === 'phys' ? (
                                    <Checkbox
                                        title={lang.get('custom_hit.flag_allow_infusion')}
                                        checked={hit.allowInfusion}
                                        onChange={(val) => this.updateHit({ allowInfusion: val })}
                                    />
                                ) : null}
                                {isStandard && hit.damageType === 'plunge' ? (
                                    <Checkbox
                                        title={lang.get('custom_hit.flag_plunge_shockwave')}
                                        checked={hit.plungeShockwave}
                                        onChange={(val) => this.updateHit({ plungeShockwave: val })}
                                    />
                                ) : null}
                                {isStandard && hit.damageType === 'charged' ? (
                                    <Checkbox
                                        title={lang.get('custom_hit.flag_weak_spot')}
                                        checked={hit.weakSpotShot}
                                        onChange={(val) => this.updateHit({ weakSpotShot: val })}
                                    />
                                ) : null}
                                <Checkbox
                                    title={lang.get('custom_hit.flag_external_buffs')}
                                    checked={hit.includeExternalBuffs}
                                    onChange={(val) => this.updateHit({ includeExternalBuffs: val })}
                                />
                                {isStandard ? (
                                    <Checkbox
                                        title={lang.get('custom_hit.flag_ignore_def')}
                                        checked={hit.ignoreDef}
                                        onChange={(val) => this.updateHit({ ignoreDef: val })}
                                    />
                                ) : null}
                                <Checkbox
                                    title={lang.get('custom_hit.flag_ignore_res')}
                                    checked={hit.ignoreRes}
                                    onChange={(val) => this.updateHit({ ignoreRes: val })}
                                />
                            </div>
                        </GroupBox>

                        <GroupBox>
                            <div
                                className="custom-hit-bonuses-toggle"
                                onClick={() => this.setState((prev) => ({ showBonuses: !prev.showBonuses }))}
                            >
                                <span>{lang.get('custom_hit.section_bonuses')}</span>
                                <span className="custom-hit-bonuses-arrow">{this.state.showBonuses ? '▲' : '▼'}</span>
                            </div>
                            {this.state.showBonuses ? (
                                <div className="custom-hit-bonuses-grid">
                                    <BonusField
                                        label={bonusDmgLabel}
                                        value={hit.bonusDmg}
                                        minValue={-10000}
                                        maxValue={10000}
                                        onChange={(val) => this.updateHit({ bonusDmg: val })}
                                    />
                                    {hit.canCrit && !hit.alwaysCrit ? (
                                        <BonusField
                                            label={lang.get('stat.crit_rate')}
                                            value={hit.bonusCritRate}
                                            minValue={-1000}
                                            maxValue={1000}
                                            onChange={(val) => this.updateHit({ bonusCritRate: val })}
                                        />
                                    ) : null}
                                    {hit.canCrit ? (
                                        <BonusField
                                            label={lang.get('stat.crit_dmg')}
                                            value={hit.bonusCritDmg}
                                            minValue={-1000}
                                            maxValue={10000}
                                            onChange={(val) => this.updateHit({ bonusCritDmg: val })}
                                        />
                                    ) : null}
                                    {isStandard && !hit.ignoreDef ? (
                                        <BonusField
                                            label={lang.get('stat.enemy_def_ignore')}
                                            value={hit.bonusDefIgnore}
                                            minValue={0}
                                            maxValue={100}
                                            onChange={(val) => this.updateHit({ bonusDefIgnore: val })}
                                        />
                                    ) : null}
                                    {!hit.ignoreRes ? (
                                        <BonusField
                                            label={lang.get('custom_hit.bonus_res_shred')}
                                            value={hit.bonusResShred}
                                            minValue={-1000}
                                            maxValue={1000}
                                            onChange={(val) => this.updateHit({ bonusResShred: val })}
                                        />
                                    ) : null}
                                    {isSpecial ? (
                                        <BonusField
                                            label={lang.get('custom_hit.bonus_elevation')}
                                            value={hit.bonusElevation}
                                            minValue={-1000}
                                            maxValue={10000}
                                            onChange={(val) => this.updateHit({ bonusElevation: val })}
                                        />
                                    ) : null}
                                </div>
                            ) : null}
                        </GroupBox>
                    </FullHeightScrollable>
                    <FullHeightStatic>
                        <div className="custom-hit-footer">
                            <ControlsBar>
                                <TitledButton
                                    icon="icon-delete"
                                    title={lang.get('modal_buttons.reset')}
                                    onClick={() => this.handleReset()}
                                />
                                <ControlsBarDivider />
                                <TitledButton
                                    icon="icon-ok"
                                    title={lang.get('modal_buttons.confirm')}
                                    onClick={() => this.handleSave()}
                                />
                                <TitledButton
                                    icon="icon-cancel"
                                    title={lang.get('modal_buttons.cancel')}
                                    onClick={() => this.handleClose()}
                                />
                            </ControlsBar>
                        </div>
                    </FullHeightStatic>
                </FullHeight>
            </DialogContainer>
        );
    }
}

function BonusField(props) {
    return (
        <div className="custom-hit-bonus-item">
            <div className="custom-hit-bonus-label">{props.label}</div>
            <NumberInput
                addClass="custom-hit-bonus-num"
                value={props.value || ''}
                isDecimal={true}
                decimalDigits={2}
                minValue={props.minValue}
                maxValue={props.maxValue}
                onChange={(val) => props.onChange(val === '' ? 0 : val)}
            />
            <span className="custom-hit-unit">%</span>
        </div>
    );
}
