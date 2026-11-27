import React from "react";
import "../../../../css/Components/Tab/Rotation/CaptureModal.css"

import { ControlsBar, ControlsBarDivider } from "../../Components/ControlsBar";
import { DialogContainer } from "../../Components/Dialog/Container";
import { Checkbox } from "../../Components/Inputs/Input";
import { TitledButton } from "../../Components/Inputs/Buttons";
import { Lang } from "../../Lang";
import { CODES, ImporterCapture } from "../../../classes/Importer/Capture";
import { loadHitTable } from "../../../classes/Importer/Capture/HitTable";

let lang = new Lang();

/**
 * Loads a fight recorded from the game (Importer/Capture) as rotation items
 * of the team.
 */
export class RotationCaptureModal extends React.PureComponent {
    constructor(props) {
        super(props);

        this.state = {
            isVisible: false,
            text: '',
            fileName: '',
            reading: false,
            readError: false,
            combine: false,
            append: false,
            // The hit table, once a file needed it (Importer/Capture/HitTable).
            table: null,
            tableError: false,
        };
    }

    /**
     * @param {Object} data unused, as the editor's other windows take it
     * @param {Function} saveCallback (items, {append}) on import
     */
    show(data, saveCallback) {
        this.saveCallback = saveCallback;
        this.cancelFileRead();
        this.setState({isVisible: true, text: '', fileName: '', reading: false, readError: false});
    }

    componentDidUpdate() {
        this.ensureTable();
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.cancelFileRead();
    }

    /**
     * A file that says only what the game said is read with the hit table,
     * which is fetched when a file first needs it. A fetch that failed is
     * tried again for the next text.
     */
    ensureTable() {
        let result = this.getResult();
        if (!result || result.code !== CODES.ERROR_NO_TABLE) return;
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
    }

    cancelFileRead() {
        if (this.reader && this.reader.readyState === FileReader.LOADING) this.reader.abort();
        this.reader = null;
    }

    handleSelectFile(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;
        // The same file can be chosen again after it was changed.
        input.value = '';
        this.cancelFileRead();
        this.setState({text: '', fileName: file.name, reading: true, readError: false});

        const reader = new FileReader();
        this.reader = reader;
        reader.onload = () => {
            if (this.reader !== reader) return;
            this.reader = null;
            this.setState({text: reader.result, reading: false});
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
        this.setState({text: text, fileName: '', reading: false, readError: false});
    }

    handleSave() {
        let result = this.getResult();
        if (this.saveCallback && result && result.code === CODES.OK && result.items.length) {
            this.saveCallback(result.items, {append: this.state.append});
        }

        this.setState({isVisible: false});
    }

    handleClose() {
        this.cancelFileRead();
        this.setState({isVisible: false});
    }

    /**
     * @returns {Object|null} what the loaded text is for the team as it is
     *     now (ImporterCapture.process), null when nothing is loaded
     */
    getResult() {
        if (!this.state.isVisible || !this.state.text.trim()) return null;
        return new ImporterCapture().process(this.state.text, this.props.build.team, {
            combine: this.state.combine,
            table: this.state.table,
        });
    }

    charName(charId) {
        let char = DB.Chars.getList(true).find((item) => item.getId() == charId);
        return char ? lang.get(char.getName()) : '';
    }

    renderStatus(result) {
        if (this.state.reading) return lang.get('rotation_view.capture_reading');
        if (this.state.readError) return lang.get('rotation_view.capture_error_1');
        if (!result) return lang.get('rotation_view.capture_empty');
        if (result.code === CODES.ERROR_NO_TABLE && !(this.state.tableError && this.tableFailedFor === this.state.text)) {
            return lang.get('rotation_view.capture_loading_data');
        }
        if (result.code !== CODES.OK) return lang.get('rotation_view.capture_error_' + result.code);

        let counts = result.counts;
        return [
            [lang.get('rotation_view.capture_count_hits'), counts.hits],
            [lang.get('rotation_view.capture_count_imported'), counts.imported],
            [lang.get('rotation_view.capture_count_no_member'), counts.noMember],
            [lang.get('rotation_view.capture_count_unmatched'), counts.unmatched],
        ].map(([title, value]) => title + ': ' + value).join(' · ');
    }

    /**
     * How much of the recorded damage is in hits that are left out: a few
     * hits can be most of a fight, and a rotation without them misleads.
     */
    renderDamageLost(result) {
        if (!result || result.code !== CODES.OK || !(result.damage.total > 0)) return null;

        let lost = 100 * (1 - result.damage.imported / result.damage.total);
        if (lost < 0.05) return null;

        return (
            <div className="capture-warning" role="alert">
                {lang.get('rotation_view.capture_damage_lost')}: {lost.toFixed(lost < 10 ? 1 : 0)}%
            </div>
        );
    }

    renderSkipped(result) {
        if (!result || result.code !== CODES.OK) return null;

        return (
            <>
                {result.missing.length ? <div className="capture-skipped">
                    <div className="capture-note">{lang.get('rotation_view.capture_missing_title')}</div>
                    {result.missing.map((item) => (
                        <div key={item.avatar} className="capture-skipped-row">
                            <span>{this.charName(item.charId) || lang.get('rotation_view.capture_unknown_char') + ' ' + item.avatar}</span>
                            <strong>{item.count}</strong>
                        </div>
                    ))}
                </div> : null}
                {result.unmatched.length ? <div className="capture-skipped">
                    <div className="capture-note">{lang.get('rotation_view.capture_unmatched_title')}</div>
                    {result.unmatched.map((item) => (
                        <div key={item.charId + ' ' + item.label} className="capture-skipped-row">
                            <span>{this.charName(item.charId)}: {item.label}</span>
                            <strong>{item.count}</strong>
                        </div>
                    ))}
                </div> : null}
            </>
        );
    }

    render() {
        let result = this.getResult();
        let canImport = !!result && result.code === CODES.OK && result.items.length > 0 && !this.state.reading;

        return (
            <DialogContainer
                addClass="rotation-capture-modal"
                width={500}
                isVisible={this.state.isVisible}
                title={lang.get('modal_window.rotation_capture')}
                closeCallback={() => this.handleClose()}
            >
                <div className="capture-note">{lang.get('rotation_view.capture_descr')}</div>
                <input type="file" accept=".json,application/json" hidden
                    ref={(element) => { this.fileInput = element; }}
                    onChange={(event) => this.handleSelectFile(event)} />
                <div className="capture-file-picker">
                    <TitledButton type="button" icon="icon-copy" title={lang.get('rotation_view.capture_choose_file')}
                        onClick={() => this.fileInput.click()} />
                    <div className="capture-file-name" title={this.state.fileName}>
                        {this.state.fileName || lang.get('rotation_view.capture_no_file')}
                    </div>
                </div>
                <textarea className="inputs-text capture-json" value={this.state.text}
                    aria-label={lang.get('rotation_view.capture_paste')} placeholder={lang.get('rotation_view.capture_paste')}
                    onChange={(event) => this.handleChangeText(event.target.value)} spellCheck={false} />
                <div className="capture-status" role="status">{this.renderStatus(result)}</div>
                {this.renderDamageLost(result)}
                {this.renderSkipped(result)}
                <div className="line">
                    <Checkbox
                        title={lang.get('rotation_view.capture_combine')}
                        checked={this.state.combine}
                        onChange={(checked) => this.setState({combine: checked})}
                    />
                </div>
                <div className="line">
                    <Checkbox
                        title={lang.get('rotation_view.capture_append')}
                        checked={this.state.append}
                        onChange={(checked) => this.setState({append: checked})}
                    />
                </div>
                <ControlsBar>
                    <ControlsBarDivider />
                    <TitledButton
                        icon="icon-ok"
                        title={lang.get('modal_buttons.confirm')}
                        disabled={!canImport}
                        onClick={() => this.handleSave()}
                    />
                    <TitledButton
                        icon="icon-cancel"
                        title={lang.get('modal_buttons.cancel')}
                        onClick={() => this.handleClose()}
                    />
                </ControlsBar>
            </DialogContainer>
        );
    }
}
