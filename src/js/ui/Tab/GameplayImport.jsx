import React from 'react';
import '../../../css/Components/Tab/GameplayImport.css';

import { GAMEPLAY_CODES, ImporterGameplay } from '../../classes/Importer/Gameplay';
import { loadHitTable } from '../../classes/Importer/Capture/HitTable';
import { loadCaptureAdapters } from '../../classes/Importer/Capture/Adapters';
import { ControlsBar } from '../Components/ControlsBar';
import { FullHeight, FullHeightScrollable, FullHeightStatic } from '../Components/FullHeight';
import { CharIcon, WeaponIcon } from '../Components/Icons';
import { TitledButton } from '../Components/Inputs/Buttons';
import { GroupBox } from '../Components/Inputs/GroupBox';
import { Checkbox } from '../Components/Inputs/Input';
import { ReactTab } from '../Components/Tab';
import { Lang } from '../Lang';
import { Tab } from '../Tab';

const lang = new Lang();

export class GameplayImportTab extends Tab {
    constructor(params) {
        super(params);
        this.id = 'gameplay-import';
        this.rightRab = true;
        this.title = 'tab_header.gameplay_import';
    }

    refresh() {
        this.component?.setState({});
    }

    createContent() {
        return <GameplayImportView ref={element => { this.component = element; }} app={this.app} title={this.title} />;
    }
}

export class GameplayImportView extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            text: '',
            fileName: '',
            reading: false,
            readError: false,
            imported: false,
            combine: false,
            importConditions: true,
            table: null,
            adapters: null,
            tableError: false,
        };
        this._cache = null;
    }

    componentDidUpdate() {
        this.ensureTable();
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.cancelFileRead();
    }

    cancelFileRead() {
        if (this.reader && this.reader.readyState === FileReader.LOADING) this.reader.abort();
        this.reader = null;
    }

    ensureTable() {
        let result = this.getResult();
        if (!result || result.code !== GAMEPLAY_CODES.ERROR_NO_TABLE) return;
        if (this.tableLoading || this.tableFailedFor === this.state.text) return;

        let text = this.state.text;
        this.tableLoading = true;
        loadHitTable().then((table) => {
            this.tableLoading = false;
            if (!this.unmounted) this.setState({table: table, tableError: false});
        }, () => {
            this.tableLoading = false;
            this.tableFailedFor = text;
            if (!this.unmounted) this.setState({tableError: true});
        });

        if (!this.state.adapters && !this.adaptersLoading) {
            this.adaptersLoading = true;
            loadCaptureAdapters().then((adapters) => {
                this.adaptersLoading = false;
                if (!this.unmounted) this.setState({adapters: adapters});
            }, () => {
                this.adaptersLoading = false;
            });
        }
    }

    handleSelectFile(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;
        input.value = '';
        this.cancelFileRead();
        this.setState({text: '', fileName: file.name, reading: true, readError: false, imported: false});

        const reader = new FileReader();
        this.reader = reader;
        reader.onload = () => {
            if (this.reader !== reader) return;
            this.reader = null;
            this.setState({text: reader.result, reading: false, imported: false});
        };
        reader.onerror = () => {
            if (this.reader !== reader) return;
            this.reader = null;
            this.setState({reading: false, readError: true});
        };
        reader.readAsText(file);
    }

    handleChangeText(text) {
        this.cancelFileRead();
        this.setState({text: text, fileName: '', reading: false, readError: false, imported: false});
    }

    getResult() {
        if (!this.state.text.trim()) return null;
        let app = this.props.app;
        let showBeta = !!(app && app.showBetaContent && app.showBetaContent());
        let currentEnemy = app && app.getTeam ? app.getTeam().enemy : null;
        let enemyKey = currentEnemy ? currentEnemy.serialize({}).join(',') : '';

        if (this._cache
            && this._cache.text === this.state.text
            && this._cache.table === this.state.table
            && this._cache.adapters === this.state.adapters
            && this._cache.combine === this.state.combine
            && this._cache.importConditions === this.state.importConditions
            && this._cache.showBeta === showBeta
            && this._cache.enemyKey === enemyKey
        ) {
            return this._cache.result;
        }

        let result = new ImporterGameplay().process(this.state.text, {
            table: this.state.table,
            adapters: this.state.adapters,
            combine: this.state.combine,
            importConditions: this.state.importConditions,
            showBeta: showBeta,
            currentEnemy: currentEnemy,
        });
        this._cache = {
            text: this.state.text,
            table: this.state.table,
            adapters: this.state.adapters,
            combine: this.state.combine,
            importConditions: this.state.importConditions,
            showBeta: showBeta,
            enemyKey: enemyKey,
            result: result,
        };
        return result;
    }

    handleImport() {
        let result = this.getResult();
        if (!result || result.code !== GAMEPLAY_CODES.OK || this.state.reading) return;

        let apply = () => {
            let fresh = this.getResult();
            if (!fresh || fresh.code !== GAMEPLAY_CODES.OK) return;
            this.props.app.setTeam(fresh.team.clone());
            this.setState({imported: true});
        };

        UI.ConfirmWindow.show('modal.confirm', 'gameplay_import.confirm_replace', apply);
    }

    charName(charId) {
        let char = DB.Chars.getList(true).find((item) => item.getId() == charId);
        return char ? lang.get(char.getName()) : '';
    }

    renderStatus(result) {
        if (this.state.reading) return lang.get('gameplay_import.reading');
        if (this.state.readError) return lang.get('gameplay_import.error_1');
        if (!result) return lang.get('gameplay_import.source_empty');
        if (result.code === GAMEPLAY_CODES.ERROR_NO_TABLE && !(this.state.tableError && this.tableFailedFor === this.state.text)) {
            return lang.get('gameplay_import.loading_data');
        }
        if (result.code !== GAMEPLAY_CODES.OK) {
            return lang.get('gameplay_import.error_' + result.code);
        }
        return lang.get(this.state.imported ? 'gameplay_import.import_applied' : 'gameplay_import.ready');
    }

    renderParty(result) {
        if (!result || result.code !== GAMEPLAY_CODES.OK) {
            return <div className="gameplay-note">{lang.get('gameplay_import.preview_empty')}</div>;
        }

        let lvShort = lang.get('gameplay_import.level_short');
        let cShort = lang.get('gameplay_import.constellation_short');
        let rShort = lang.get('gameplay_import.refine_short');

        return (
            <>
                {!result.hasBuilds ? (
                    <div className="gameplay-warning" role="alert">
                        {lang.get('gameplay_import.legacy_no_builds')}
                    </div>
                ) : null}
                <div className="gameplay-party-list">
                    {result.party.map((member) => (
                        <div key={member.char.getId()} className="gameplay-party-row">
                            <div className="gameplay-party-icons">
                                <CharIcon char={member.char} size={40} />
                                {member.weapon ? <WeaponIcon weapon={member.weapon} size={40} /> : null}
                            </div>
                            <div className="gameplay-party-info">
                                <div className="gameplay-party-header">
                                    <span className="gameplay-party-name-group">
                                        <span className="gameplay-party-name">{lang.get(member.char.getName())}</span>
                                        {member.imaginariumTheatre ? (
                                            <span className="gameplay-party-badge">
                                                {lang.get('talent_name.imaginarium_theatre')}
                                            </span>
                                        ) : null}
                                    </span>
                                    <span className="gameplay-party-meta">
                                        {lvShort}{member.level} · {cShort}{member.constellation} · {member.skills.attack}/{member.skills.elemental}/{member.skills.burst}
                                    </span>
                                </div>
                                <div className="gameplay-party-sub">
                                    <span className="gameplay-party-weapon">
                                        {member.weapon ? `${lang.get(member.weapon.getName())} (${lvShort}${member.weaponLevels.level} ${rShort}${member.weaponLevels.refine})` : ''}
                                    </span>
                                    <span className="gameplay-party-artifacts">
                                        {lang.get('gameplay_import.artifacts_count')}: {member.artifactCount}/5
                                        {member.artifactSkipped ? ` (${lang.get('gameplay_import.artifacts_skipped')}: ${member.artifactSkipped})` : ''}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
                <div className="gameplay-enemy-row">
                    <span>{lang.get('gameplay_import.enemy_label')}</span>
                    <span>
                        <strong>{lvShort}{result.enemy.level}</strong>{' '}
                        <span className="gameplay-enemy-source">
                            ({lang.get(result.enemy.fromCapture ? 'gameplay_import.enemy_from_capture' : 'gameplay_import.enemy_kept')})
                        </span>
                    </span>
                </div>
                {result.unknownParty.length ? (
                    <div className="gameplay-note">
                        {lang.get('gameplay_import.unknown_party')}: {result.unknownParty.map((u) => u.avatar).join(', ')}
                    </div>
                ) : null}
                {result.missingWeapons.length ? (
                    <div className="gameplay-note">
                        {lang.get('gameplay_import.missing_weapons')}: {result.missingWeapons.map((w) => this.charName(w.charId)).join(', ')}
                    </div>
                ) : null}
            </>
        );
    }

    renderDamageLost(rotation) {
        if (!rotation || !(rotation.damage.total > 0)) return null;
        let lost = 100 * (1 - rotation.damage.imported / rotation.damage.total);
        if (lost < 0.05) return null;
        return (
            <div className="gameplay-warning" role="alert">
                {lang.get('gameplay_import.damage_lost')}: {lost.toFixed(lost < 10 ? 1 : 0)}%
            </div>
        );
    }

    renderRotation(result) {
        if (!result || result.code !== GAMEPLAY_CODES.OK) {
            return <div className="gameplay-note">{lang.get('gameplay_import.preview_empty')}</div>;
        }

        let rotation = result.rotation;
        let counts = rotation.counts;
        let parts = [
            [lang.get('gameplay_import.count_hits'), counts.hits],
            [lang.get('gameplay_import.count_imported'), counts.imported],
        ];
        if (rotation.telemetry && rotation.telemetry.conditions > 0) {
            parts.push([lang.get('gameplay_import.count_conditions'), rotation.telemetry.conditions]);
        }
        if (counts.noMember > 0) {
            parts.push([lang.get('gameplay_import.count_no_member'), counts.noMember]);
        }
        if (counts.unmatched > 0) {
            parts.push([lang.get('gameplay_import.count_unmatched'), counts.unmatched]);
        }

        return (
            <>
                <div className="gameplay-metrics">
                    {parts.map(([title, value]) => title + ': ' + value).join(' · ')}
                </div>
                {this.renderDamageLost(rotation)}
                {rotation.missing.length ? (
                    <div className="gameplay-skipped">
                        <div className="gameplay-note">{lang.get('gameplay_import.missing_title')}</div>
                        {rotation.missing.map((item) => (
                            <div key={item.avatar} className="gameplay-skipped-row">
                                <span>{this.charName(item.charId) || lang.get('gameplay_import.unknown_char') + ' ' + item.avatar}</span>
                                <strong>{item.count}</strong>
                            </div>
                        ))}
                    </div>
                ) : null}
                {rotation.unmatched.length ? (
                    <div className="gameplay-skipped">
                        <div className="gameplay-note">{lang.get('gameplay_import.unmatched_title')}</div>
                        {rotation.unmatched.map((item) => (
                            <div key={item.charId + ' ' + item.label} className="gameplay-skipped-row">
                                <span>{this.charName(item.charId)}: {item.label}</span>
                                <strong>{item.count}</strong>
                            </div>
                        ))}
                    </div>
                ) : null}
                <div className="gameplay-options">
                    {rotation.telemetry && rotation.telemetry.hasEvents && !this.state.combine ? (
                        <Checkbox
                            title={lang.get('gameplay_import.conditions_opt')}
                            checked={this.state.importConditions}
                            onChange={checked => this.setState({importConditions: checked, imported: false})}
                        />
                    ) : null}
                    <Checkbox
                        title={lang.get('gameplay_import.combine_opt')}
                        checked={this.state.combine}
                        onChange={checked => this.setState({combine: checked, imported: false})}
                    />
                </div>
            </>
        );
    }

    render() {
        let result = this.getResult();
        let canImport = !!result && result.code === GAMEPLAY_CODES.OK && !this.state.reading;

        return (
            <ReactTab title={lang.get(this.props.title)}>
                <FullHeight addClass="gameplay-import-view">
                    <FullHeightStatic>
                        <ControlsBar>
                            <TitledButton
                                type="button"
                                icon="icon-ok"
                                title={lang.get('gameplay_import.import_team')}
                                disabled={!canImport}
                                onClick={() => this.handleImport()}
                            />
                        </ControlsBar>
                    </FullHeightStatic>
                    <FullHeightScrollable>
                        <GroupBox addClass="gameplay-section gameplay-source" title={lang.get('gameplay_import.load_source')}>
                            <div className="gameplay-note">{lang.get('gameplay_import.descr')}</div>
                            <input
                                type="file"
                                accept=".json,application/json"
                                hidden
                                ref={element => { this.fileInput = element; }}
                                onChange={event => this.handleSelectFile(event)}
                            />
                            <div className="gameplay-file-picker">
                                <TitledButton
                                    type="button"
                                    icon="icon-copy"
                                    title={lang.get('gameplay_import.choose_file')}
                                    onClick={() => this.fileInput.click()}
                                />
                                <div className="gameplay-file-name" title={this.state.fileName}>
                                    {this.state.fileName || lang.get('gameplay_import.no_file_loaded')}
                                </div>
                            </div>
                            <textarea
                                className="inputs-text gameplay-json"
                                value={this.state.text}
                                aria-label={lang.get('gameplay_import.paste_text')}
                                placeholder={lang.get('gameplay_import.paste_text')}
                                onChange={event => this.handleChangeText(event.target.value)}
                                spellCheck={false}
                            />
                            <div className="gameplay-status" role="status">{this.renderStatus(result)}</div>
                        </GroupBox>
                        <GroupBox addClass="gameplay-section gameplay-team" title={lang.get('gameplay_import.preview_team')}>
                            {this.renderParty(result)}
                        </GroupBox>
                        <GroupBox addClass="gameplay-section gameplay-rotation" title={lang.get('gameplay_import.preview_rotation')}>
                            {this.renderRotation(result)}
                        </GroupBox>
                    </FullHeightScrollable>
                </FullHeight>
            </ReactTab>
        );
    }
}
