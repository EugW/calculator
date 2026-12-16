import React from "react";
import parse from 'html-react-parser';
import { ReactSortable } from "react-sortablejs";

import "../../../../css/Components/Tab/Rotation/List.css"

import { GroupBox } from "../Inputs/GroupBox";
import { FeatureName } from "../FeatureName";
import { getFeatureTitleInfo } from "../../FeatureTitle";
import { Lang } from "../../Lang";
import { MAX_DEPTH, Rotation } from "../../../classes/Rotation";
import { RotationCompiler } from "../../../classes/RotationCompiler";
import { Stats } from "../../../classes/Stats";
import { BlockRemark } from "../TextBlocks";

let lang = new Lang();

const reactionNames = {
    1: 'melt',
    2: 'vaporize',
    3: 'quicken',
};

export class RotationList extends React.Component {
    handleSort(items) {
        this.buffer = items;
        this.checkForTriggerUpdate();
    }

    handleInnerSort(base, items, key) {
        key ||= 'items';
        base[key] = items.map((i) => {return i.item;});
        this.checkForTriggerUpdate();
    }

    checkForTriggerUpdate() {
        let mapped = this.buffer.map((i) => {return i.item;});
        let number = this.getNumberTotal(mapped);

        // if (number < 0) {
        //     this.props.onSortItems(); // refresh
        //     return;
        // }

        if (number != this.itemsTotal) {
            return;
        }

        if (getMaxDepth(mapped, 0) > MAX_DEPTH) {
            this.props.onSortItems();
            return;
        }

        let result = new Rotation({name: '', items: mapped});
        this.props.onSortItems(result);
    }

    getNumberTotal(items) {
        let cnt = 0;

        if (!Array.isArray(items)) {
            return 0;
        }

        for (let item of items) {
            ++cnt;

            for (let key of ['items', 'conditions', 'features']) {
                if (item.hasOwnProperty(key)) {
                    cnt += this.getNumberTotal(item[key]);
                }
            }
        }

        return cnt;
    }

    buildList(items, parentIsDisabled) {
        let count = 0;
        let list = [];

        for (let item of items) {
            let listItem = {
                id: item.id,
                item: item,
                build: this.props.build,
                warning: this.stepWarnings[item.id],
            };

            let isDisabled = parentIsDisabled || item.disabled;

            if (item.type == 'feature') {
                if (!isDisabled) {
                    listItem.feature = this.featuresCache.shift();
                }
            } else if (item.type == 'repeat') {
                let [blockList, blockCount] = this.buildList(item.items, isDisabled);

                listItem.list = blockList;
                count += blockCount;
            } else if (item.type == 'uptime') {
                let [conditionsList, conditionsCount] = this.buildList(item.conditions, isDisabled);
                let [featuresList, featuresCount] = this.buildList(item.features, isDisabled);

                listItem.conditions = conditionsList;
                listItem.features = featuresList;
                count += conditionsCount + featuresCount;
            }

            ++count;
            list.push(listItem);
        }

        return [list, count];
    }

    render() {
        const compiler = new RotationCompiler(this.props.build.team);
        // Diagnose the editor's exact items: cloning a rotation assigns IDs.
        compiler.rotation = new Rotation({items: this.props.items});
        this.stepWarnings = compiler.diagnoseSteps();
        this.featuresCache = [].concat(this.props.featureItems);
        [this.buffer, this.itemsTotal] = this.buildList(this.props.items);

        return (
            <ReactSortable
                group="rotation"
                list={this.buffer}
                setList={(v) => this.handleSort(v)}
                className="rotation-items-list"
                handle=".handler"
                swapThreshold={0.5}
            >
                <SortableItems
                    items={this.buffer}
                    settings={this.props.settings}
                    showRecordedDamage={this.props.showRecordedDamage}
                    onCopy={this.props.onCopy}
                    onEnable={this.props.onEnable}
                    onEdit={this.props.onEdit}
                    onDelete={this.props.onDelete}
                    onSort={(item, sortItems, key) => this.handleInnerSort(item, sortItems, key)}
                    onToggle={this.props.onToggle}
                />
            </ReactSortable>
        );
    }
}

function SortableItems(props) {
    let items = [];

    for (let item of props.items) {
        items.push(
            <RotationListItem
                key={item.id}
                {...item}
                settings={props.settings}
                showRecordedDamage={props.showRecordedDamage}
                onCopy={props.onCopy}
                onEnable={props.onEnable}
                onEdit={props.onEdit}
                onDelete={props.onDelete}
                onSort={props.onSort}
                onToggle={props.onToggle}
            />
        );
    }

    return (
        <>{items}</>
    );
}

class RotationListItem extends React.Component {
    render() {
        let item;
        let showButtons = true;

        if (this.props.item.type == 'feature') {
            if (this.props.feature && this.props.feature.result) {
                item = <RotationListFeature {...this.props} />;
            } else {
                item = <RotationListFeatureInvalid {...this.props} />;
            }
        } else if (this.props.item.type == 'condition') {
            item = <RotationListCondition {...this.props} />;
        } else if (this.props.item.type == 'repeat') {
            showButtons = false;
            item = <RotationRepeat {...this.props} />;
        } else if (this.props.item.type == 'uptime') {
            showButtons = false;
            item = <RotationBuffUptime {...this.props} />;
        } else if (this.props.item.type == 'action') {
            showButtons = true;
            item = <RotationAction {...this.props} />;
        }

        return (
            <div className={'item' + (this.props.item.disabled ? ' disabled' : '')}>
                {item}
                {showButtons ? <>
                    <div
                        className="item-enable control"
                        onClick={() => this.props.onEnable(this.props.item.id)}
                    />
                    {(this.props.item.type !== 'action' || this.props.item.action == 'switch') && <div
                        className="item-edit control"
                        onClick={() => this.props.onEdit(this.props.item.id)}
                    />}
                    <div
                        className="item-delete control"
                        onClick={() => this.props.onDelete(this.props.item.id)}
                    />
                </> : ''}
            </div>
        );
    }
}

/**
 * The member a hit or a step belongs to: a team's rotation holds every
 * member's.
 */
function MemberIcon(props) {
    let char = DB.Chars.getById(props.charId);
    if (!char) {
        return null;
    }

    return <div className={'icon sprite sprite-24 sprite-char ' + char.getIcon()} />;
}

function RotationListFeature(props) {
    let parts = props.item.feature.split('.');
    let titleInfo = getFeatureTitleInfo(props.item.feature, props.feature.result, lang);

    return (
        <div className="rotation-block feature handler">
            <div className="line">
                <MemberIcon charId={props.item.charId} />
                <div className="count">x{props.item.count || 1}</div>
                <div className={'icon gi-stat-element-icon stat-' + props.feature.result.icon}></div>
                <RotationLineReaction
                    item={props.item}
                    feature={props.feature}
                />
                <div className="feature-line">
                    <span className="feature-name">
                        <FeatureName text={titleInfo.text} isRawText={titleInfo.isRaw} result={props.feature.result} />
                    </span>
                    <span className="feature-category">{lang.get('feature_rotation.' + parts[0])}</span>
                </div>
            </div>
            <RotationLineValues
                count={props.feature.count}
                result={props.feature.result}
            />
            {props.showRecordedDamage ? (
                <RotationRecordedLine
                    item={props.item}
                    feature={props.feature}
                />
            ) : null}
            <RotationFeatureSubLine
                data={props.feature.subLine}
            />
            <RotationOverridesLine
                item={props.item}
                build={props.build}
            />
        </div>
    );
}

function RotationOverridesLine(props) {
    let item = props.item || {};
    let overrides = Array.isArray(item.overrides) ? item.overrides : [];
    let effectSnapshots = Array.isArray(item.effectSnapshots) ? item.effectSnapshots : [];
    let castSnapshotId = item.castSnapshotId || 0;
    if (!overrides.length && !effectSnapshots.length && !castSnapshotId) {
        return null;
    }

    let team = props.build && props.build.team;
    let chips = [];

    // On-field character chip (when switched in per-hit overrides)
    let switchStep = overrides.find((s) => s && !s.disabled && s.type === 'action' && s.action === 'switch' && s.charId);
    if (switchStep) {
        let swChar = DB.Chars.getById(switchStep.charId);
        if (swChar) {
            chips.push(
                <span key="sw" className="override-chip">
                    <span className={'chip-icon sprite sprite-24 sprite-char ' + swChar.getIcon()} />
                    <span>{lang.get('rotation_view.on_field_short')}</span>
                </span>
            );
        }
    }

    // Active (non-zero) condition override chips; hide explicit-0 resets to keep rows clean.
    // Collapse receiver-specific overrides that merely echo or mute a condition for another member.
    let seenCond = new Set();
    for (let i = 0; i < overrides.length; ++i) {
        let step = overrides[i];
        if (!step || step.disabled || step.type !== 'condition') continue;
        if (!step.value || Number(step.value) === 0) continue;
        if (step.receiverId && step.receiverId != item.charId) continue;

        let condData = Rotation.getConditionData(step, team);
        if (!condData || !condData.cond || condData.invalid) continue;
        let dedupKey = `${step.subtype}|${step.charId || 0}|${step.object || ''}|${step.itemId || 0}|${step.conditionId}`;
        if (seenCond.has(dedupKey)) continue;
        seenCond.add(dedupKey);

        let cond = condData.cond;
        let title = cond.getTitle() || cond.getName();
        let valText = '';
        let type = cond.getType();
        if (type === 'dropdown_multiple') {
            let selected = cond.getValueById ? String(cond.getValueById(step.value) || '').split(';').filter(Boolean) : [];
            let labels = selected.map((v) => {
                let opt = (cond.params && cond.params.values || []).find((o) => String(o.value) === v);
                if (opt && opt.title_str) return lang.get(opt.title_str);
                return lang.get('elements.' + v) || v;
            });
            valText = labels.join('/');
        } else if (type === 'dropdown') {
            let opt = (cond.params && cond.params.values || []).find((v) => v.serializeId == step.value);
            if (opt && opt.title_str) valText = lang.get(opt.title_str);
        } else if (type !== 'checkbox') {
            valText = String(step.value);
        }

        chips.push(
            <span key={'c_' + i} className="override-chip">
                {condData.icon ? <span className={'chip-icon sprite sprite-24 ' + condData.icon} /> : null}
                <span>{title}</span>
                {valText ? <span className="chip-val">{valText}</span> : null}
            </span>
        );
    }

    if (castSnapshotId) {
        chips.push(
            <span key="cast_snap" className="override-chip snapshot">
                {lang.get('rotation_view.cast_snapshot').replace('{x}', castSnapshotId)}
            </span>
        );
    }

    for (let i = 0; i < effectSnapshots.length; ++i) {
        let ref = effectSnapshots[i];
        if (!ref || !ref.snapshotId) continue;
        let label = '';
        if (ref.object === 'weapon') {
            let w = DB.Weapons.getById(ref.itemId);
            if (w) label = lang.get(w.getName());
        } else if (ref.object === 'char') {
            let c = DB.Chars.getById(ref.itemId);
            if (c) label = lang.get(c.getName());
        } else if (ref.object === 'artifacts') {
            let a = DB.Artifacts.Sets.getById(ref.itemId);
            if (a) label = lang.get(a.getName());
        }
        chips.push(
            <span key={'es_' + i} className="override-chip snapshot">
                <span>{label}{ref.effectKey ? ` (${ref.effectKey})` : ''}</span>
                <span className="chip-val">{lang.get('rotation_view.effect_snapshot').replace('{x}', ref.snapshotId)}</span>
            </span>
        );
    }

    if (!chips.length) {
        return null;
    }

    return <div className="overrides-line">{chips}</div>;
}

function RotationFeatureSubLine(props) {
    if (!props.data) {
        return null;
    }

    let values = new Stats({
        count: props.data.value,
        count_percent: props.data.value,
        count100_percent: props.data.value * 100,
    });

    let text = lang.getTalent(props.data.descr, values) || '';

    return (
        <div className="sub-line">
            {parse(text)}
        </div>
    );
}

/**
 * A hit's reaction as the rotation names it: in the color of the hit's
 * element when the hit reacts (Quicken is then Aggravate or Spread),
 * otherwise marked invalid.
 *
 * @param {number} reaction the hit's reaction ID
 * @param {FeatureResult} [result] the hit's result
 * @returns {{text: string, className: string}|null} null without a reaction
 */
export function reactionLabel(reaction, result) {
    if (!reaction) {
        return null;
    }

    let reactionName = reactionNames[reaction];
    let reactionClass = 'invalid';

    if (result && result.isReacted) {
        reactionClass = 'text-'+ result.icon;
        if (reaction == 3) {
            if (result.icon == 'electro') {
                reactionName = 'aggravate';
            } else if (result.icon == 'dendro') {
                reactionName = 'spread';
            }
        }
    }

    return {text: lang.get('feature_reaction.'+ reactionName), className: reactionClass};
}

function RotationLineReaction(props) {
    let label = reactionLabel(props.item.reaction, props.feature && props.feature.result);
    if (!label) {
        return null;
    }

    return (
        <div className={'reaction ' + label.className}>{label.text}</div>
    );
}

function RotationLineValues(props) {
    let items = [];

    for (let type of ['normal', 'crit', 'average']) {
        if (props.result[type]) {
            items.push(
                <React.Fragment key={type}>
                    <div className="name">{lang.get('stat_view.' + type)}</div>
                    <div className="value">{Stats.format('', props.count * props.result[type])}</div>
                </React.Fragment>
            );
        }
    }

    return (
        <div className="line">
            <div className="flex-spacer"></div>
            {items}
        </div>
    );
}

/**
 * Compares a hit's recorded in-game damage against its calculated value.
 *
 * @param {Object} item rotation feature item
 * @param {Object} [feature] compiled editor feature entry ({count, result})
 * @returns {{recorded: number, calc: number, diffPct: number|null, critLabel: string|null}|null}
 */
export function recordedComparison(item, feature) {
    if (!item || !(item.recordedDamage > 0)) {
        return null;
    }

    let res = feature && feature.result;
    let count = feature && feature.count !== undefined ? feature.count : (item.count || 1);
    let calc = 0;
    let critLabel = null;

    if (res) {
        if (!res.crit) {
            calc = count * (res.normal || res.average || 0);
        } else if (item.recordedCrit === 1) {
            calc = count * res.crit;
            critLabel = 'crit';
        } else if (item.recordedCrit === 0) {
            calc = count * res.normal;
            critLabel = 'normal';
        } else {
            calc = count * (res.average || res.normal || 0);
        }
    }

    let diffPct = calc > 0 ? ((calc - item.recordedDamage) / item.recordedDamage) * 100 : null;
    return {
        recorded: item.recordedDamage,
        calc: calc,
        diffPct: diffPct,
        critLabel: critLabel,
    };
}

/**
 * Sums recorded damage and matched calculated damage across enabled hits in a rotation.
 *
 * @param {Array.<Object>} items rotation items
 * @param {Array.<Object>} featureItems results from `FeatureRotation.getResultForEditor()`
 * @returns {{count: number, recorded: number, calc: number, diffPct: number|null}|null}
 */
export function summarizeRecordedDamage(items, featureItems) {
    let queue = [].concat(featureItems || []);
    let count = 0;
    let recorded = 0;
    let calc = 0;

    let walk = (list, disabled, mult) => {
        if (!Array.isArray(list)) return;
        for (const item of list) {
            if (!item) continue;
            let isDisabled = disabled || !!item.disabled;
            if (item.type == 'feature') {
                if (!isDisabled) {
                    let feat = queue.shift();
                    let cmp = recordedComparison(item, feat);
                    if (cmp) {
                        ++count;
                        recorded += cmp.recorded * mult;
                        calc += cmp.calc * mult;
                    }
                }
            } else if (item.type == 'repeat') {
                walk(item.items, isDisabled, mult * Math.max(1, item.count || 1));
            } else if (item.type == 'uptime') {
                walk(item.features, isDisabled, mult);
            }
        }
    };

    walk(items, false, 1);
    if (!count) return null;

    return {
        count: count,
        recorded: recorded,
        calc: calc,
        diffPct: calc > 0 && recorded > 0 ? ((calc - recorded) / recorded) * 100 : null,
    };
}

export function formatRecordedDiff(diffPct) {
    if (diffPct === null || !Number.isFinite(diffPct)) return '';
    let abs = Math.abs(diffPct);
    let sign = diffPct >= 0 ? '+' : '';
    return sign + diffPct.toFixed(abs < 10 ? 2 : 1) + '%';
}

export function recordedDiffClass(diffPct) {
    if (diffPct === null || !Number.isFinite(diffPct)) return '';
    let abs = Math.abs(diffPct);
    if (abs <= 0.5) return 'close';
    if (abs <= 2.0) return 'warn';
    return 'far';
}

function RotationRecordedLine(props) {
    let cmp = recordedComparison(props.item, props.feature);
    if (!cmp) {
        return null;
    }

    return (
        <div className="line recorded-line">
            <div className="flex-spacer"></div>
            <div className="name">{lang.get('rotation_view.recorded_damage')}</div>
            <div className="value recorded-value">{Stats.format('', cmp.recorded)}</div>
            {cmp.critLabel ? (
                <div className="recorded-tag">{lang.get('stat_view.' + cmp.critLabel)}</div>
            ) : null}
            {cmp.diffPct !== null ? (
                <div className={'recorded-diff ' + recordedDiffClass(cmp.diffPct)}>
                    {formatRecordedDiff(cmp.diffPct)}
                </div>
            ) : null}
        </div>
    );
}

function RotationListFeatureInvalid(props) {
    let parts = props.item.feature.split('.');
    let titleInfo = getFeatureTitleInfo(props.item.feature, null, lang);

    return (
        <div className="rotation-block feature handler invalid">
            <div className="line">
                <MemberIcon charId={props.item.charId} />
                <div className="count">x{props.item.count || 1}</div>
                <RotationLineReaction
                    item={props.item}
                    feature={props.feature}
                />
                <div className="feature-line">
                    <span className="feature-name"><FeatureName text={titleInfo.text} isRawText={titleInfo.isRaw} /></span>
                    <span className="feature-category">{lang.get('feature_rotation.' + parts[0])}</span>
                </div>
            </div>
        </div>
    );
}

function RotationListCondition(props) {
    let itemData = Rotation.getConditionData(props.item, props.build.team);
    if (!itemData.cond) {
        return (
            <div className="condition handle invalid">???</div>
        );
    }

    let type = itemData.cond.getType();
    let valueHtml;
    let mainIcon = itemData.icon;
    let items = [];

    if (itemData.object == 'party') {
        items.push(<div key="team" className="icon icon-team"/>);
    } else if (props.item.subtype == 'member' && itemData.object != 'char') {
        // A weapon or a set can be any member's.
        items.push(<MemberIcon key="member" charId={props.item.charId} />);
    }

    if (type == 'checkbox') {
        if (props.item.value) {
            items.push(<div key="disabled" className="condition-flag enabled"></div>);
        } else {
            items.push(<div key="disabled" className="condition-flag"></div>);
        }
    } else if (type == 'stacks' || type == 'number') {
        if (props.item.value) {
            items.push(<div key="text_value" className="condition-value">{props.item.value}</div>);
        } else {
            items.push(<div key="disabled" className="condition-flag"></div>);
        }
    } else if (type == 'dropdown' || type == 'dropdown_multiple') {
        let values = [];
        let settings = {};
        settings[itemData.cond.getName()] = itemData.cond.getValueById(props.item.value);
        let selectedVals = itemData.cond.getSelectedValues(settings);

        for (let i of itemData.cond.getDropdownItems(props.settings || {})) {
            if (!selectedVals.includes(''+ i.value)) {
                continue;
            }

            let value = '';
            if (i.icon) {
                items.push(<div key={'value' + i.value} className={'icon gi-dropdown-icon icon-' + i.icon}/>);
            } else if (i.title) {
                value = i.title;
            }
            values.push(value);
        }

        if (values.length) {
            valueHtml = values.join('') +' '+ itemData.cond.getTitle();
        } else {
            items.push(<div key="disabled" className="condition-flag"></div>);
        }
    }

    valueHtml ||= itemData.cond.getTitle();
    if (props.item.receiverId) {
        const receiver = DB.Chars.getById(props.item.receiverId);
        if (receiver) valueHtml += ' → ' + lang.get(receiver.getName());
    }

    let rotationNumber = itemData.cond.params.rotationNumber;
    if (rotationNumber) {
        valueHtml += ' ('+ rotationNumber +')';
    }

    let classes = ['rotation-block', 'handler', 'condition'];
    if (itemData.invalid) {
        classes.push('invalid');
    }

    return (
        <div className={classes.join(' ')}>
            {mainIcon ? <div className={'icon sprite sprite-24 '+ mainIcon}></div> : null}
            {items}
            <div className="condition-text">
                {valueHtml}
                {props.warning && <RotationStepWarning warning={props.warning}/>}
            </div>
        </div>
    );
}

export function RotationStepWarning({warning}) {
    return <div className="rotation-step-warning" role="note">
        {lang.get('rotation_warning.same_state')}
        {warning.branches && ' (' + warning.branches.map(branch => lang.get('rotation_warning.branch_' + branch)).join(', ') + ')'}
    </div>;
}

function RotationRepeat(props) {
    let title = lang.get('rotation_view.repeat_text');
    title = title.replace('{x}', props.item.count);

    return (
        <div className="rotation-block handler compose repeat">
            <div className="line">
                <div className="inner-title">{title}</div>
                <div
                    className="item-eye control"
                    onClick={() => props.onToggle(props.item.id)}
                />
                <div
                    className="item-enable control"
                    onClick={() => props.onEnable(props.item.id)}
                />
                <div
                    className="item-edit control"
                    onClick={() => props.onEdit(props.item.id)}
                />
                <div
                    className="item-delete control"
                    onClick={() => props.onDelete(props.item.id)}
                />
            </div>
            {props.item.collapsed
                ? <BlockRemark>
                    {parse(lang.getTalent('rotation_view.items_collapsed', new Stats({number: props.list.length})))}
                </BlockRemark>
                :
                <GroupBox>

                    <ReactSortable
                        group="rotation"
                        list={props.list}
                        setList={(v) => {props.onSort(props.item, v);}}
                        className="rotation-items-list inner"
                        handle=".rotation-block"
                        swapThreshold={0.5}
                    >
                        <SortableItems
                            items={props.list}
                            settings={props.settings}
                            showRecordedDamage={props.showRecordedDamage}
                            onCopy={props.onCopy}
                            onEnable={props.onEnable}
                            onEdit={props.onEdit}
                            onDelete={props.onDelete}
                            onSort={props.onSort}
                            onToggle={props.onToggle}
                        />
                    </ReactSortable>
                </GroupBox>
            }
        </div>
    );
}

function RotationBuffUptime(props) {
    let title = lang.get('rotation_view.uptime_text');
    title = title.replace('{x}', props.item.percent);
    title += '%';

    return (
        <div className="rotation-block handler compose uptime">
            <div className="line compose-title">
                <div className="inner-title">{title}</div>
                <div
                    className="item-eye control"
                    onClick={() => props.onToggle(props.item.id)}
                />
                <div
                    className="item-enable control"
                    onClick={() => props.onEnable(props.item.id)}
                />
                <div
                    className="item-edit control"
                    onClick={() => props.onEdit(props.item.id)}
                />
                <div
                    className="item-delete control"
                    onClick={() => props.onDelete(props.item.id)}
                />
            </div>
            {props.item.collapsed
                ? <BlockRemark>{
                    parse(lang.getTalent('rotation_view.items_collapsed', new Stats({number: props.conditions.length + props.features.length})))}
                </BlockRemark>
                : <>
                    <GroupBox>
                    <ReactSortable
                        group="rotation"
                        list={props.conditions}
                        setList={(v) => {props.onSort(props.item, v, 'conditions');}}
                        className="rotation-items-list inner"
                        handle=".rotation-block"
                        swapThreshold={0.5}
                    >
                        <SortableItems
                            items={props.conditions}
                            settings={props.settings}
                            onCopy={props.onCopy}
                            onEnable={props.onEnable}
                            onEdit={props.onEdit}
                            onDelete={props.onDelete}
                            onSort={props.onSort}
                            onToggle={props.onToggle}
                        />
                    </ReactSortable>
                </GroupBox>
                <GroupBox>
                    <ReactSortable
                        group="rotation"
                        list={props.features}
                        setList={(v) => {props.onSort(props.item, v, 'features');}}
                        className="rotation-items-list inner"
                        handle=".handler"
                    >
                        <SortableItems
                            items={props.features}
                            settings={props.settings}
                            showRecordedDamage={props.showRecordedDamage}
                            onCopy={props.onCopy}
                            onEnable={props.onEnable}
                            onEdit={props.onEdit}
                            onDelete={props.onDelete}
                            onSort={props.onSort}
                            onToggle={props.onToggle}
                        />
                    </ReactSortable>
                </GroupBox>
            </>}
        </div>
    );
}

function getMaxDepth(items) {
    let result = 0;

    for (let item of items) {
        for (let key of ['items', 'conditions', 'features']) {
            if (item.hasOwnProperty(key)) {
                result = Math.max(result, 1 + getMaxDepth(item[key], result));
            }
        }
    }

    return result;
}

function RotationAction(props) {
    let title = 'Unknown action';
    if (props.item.action === 'switch') {
        let char = DB.Chars.getById(props.item.charId);
        title = lang.get('rotation_view.switch_text').replace('{x}', char ? lang.get(char.getName()) : '');
    }

    return (
        <div className="rotation-block handler compose action">
            <div className="line">
                {props.item.action === 'switch' ? <MemberIcon charId={props.item.charId} /> : ''}
                <div className="inner-title">{title}</div>
            </div>
        </div>
    );
}
