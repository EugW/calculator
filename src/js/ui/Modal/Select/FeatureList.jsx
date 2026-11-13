import React from "react";

import "../../../../css/Components/Modal/Select/FeatureList.css"

import { Checkbox } from "../../Components/Inputs/Input";
import { ControlsBar, ControlsBarDivider } from "../../Components/ControlsBar";
import { DialogContainer } from "../../Components/Dialog/Container";
import { Feature2 } from "../../../classes/Feature2";
import { FullHeight, FullHeightScrollable, FullHeightStatic } from "../../Components/FullHeight";
import { FeatureName } from "../../Components/FeatureName";
import { getFeatureTitleInfo } from "../../FeatureTitle";
import { Lang } from "../../Lang";
import { Modal } from "../../Modal";
import { TitledButton } from "../../Components/Inputs/Buttons";

let lang = new Lang();

export class SelectFeatureListModal extends Modal {
    createContent() {
        return (
            <FeatureListComponent
                ref={(obj) => this.modal = obj}
                app={this.app}
                addClass="feature-list-modal"
            />
        );
    }
}

class FeatureListComponent extends React.Component {
    constructor(props) {
        super(props);

        this.state = {
            isVisible: false,
            selectedNames: [],
        };
    }

    show(callback, selectedNames, view) {
        this.callback = callback;
        this.view = view;

        this.setState({
            selectedNames: selectedNames,
            isVisible: true,
        });
    }

    handleConfirm() {
        if (this.callback) {
            this.callback([].concat(this.state.selectedNames));
        }
        this.handleClose();
    }

    handleReset() {
        if (this.callback) {
            this.callback([]);
        }
        this.handleClose();
    }

    handleClose() {
        this.setState({isVisible: false});
    }

    handleSelectName(name) {
        let names = this.state.selectedNames;

        if (names.includes(name)) {
            const index = names.indexOf(name);
            if (index !== -1) {
                names.splice(index, 1);
            }
        } else {
            names.push(name);
        }

        this.setState({selectedNames: names});
    }

    render() {
        return (
            <DialogContainer
                addClass={this.props.addClass}
                width={510}
                isVisible={this.state.isVisible}
                title={lang.get('modal_window.select_feature_list')}
                closeCallback={() => this.handleClose()}
            >
                <FullHeight>
                    <FullHeightScrollable>
                        <FeatureList
                            app={this.props.app}
                            view={this.view}
                            selectedNames={this.state.selectedNames}
                            onChange={(name) => this.handleSelectName(name)}
                        />
                    </FullHeightScrollable>
                    <FullHeightStatic>
                        <div className="gi-hr" />
                        <ControlsBar>
                            <TitledButton
                                icon="button-icon-delete"
                                title={lang.get('modal_buttons.reset')}
                                onClick={() => this.handleReset()}
                            />
                            <ControlsBarDivider />
                            <TitledButton
                                icon="button-icon-ok"
                                title={lang.get('modal_buttons.confirm')}
                                onClick={() => this.handleConfirm()}
                            />
                            <TitledButton
                                icon="button-icon-cancel"
                                title={lang.get('modal_buttons.cancel')}
                                onClick={() => this.handleClose()}
                            />
                        </ControlsBar>
                    </FullHeightStatic>
                </FullHeight>
            </DialogContainer>
        );
    }
}

function FeatureList(props) {
    const source = props.view || props.app;
    let stats    = source.getStats();
    let features = source.getFeatures(stats, 1);
    let tree     = Feature2.getTree(features);

    let selected = {};
    let rendered = {};

    for (let item of props.selectedNames) {
        let section = item.split('.')[0];
        if (!selected[section]) {
            selected[section] = [];
        }

        selected[section].push(item);
    }

    let sections = [];
    for (let section of Object.keys(tree)) {
        let items = [];

        for (let name of Object.keys(tree[section])) {
            let featName = section +'.'+ name;
            let feature = tree[section][name];
            if (feature.hidden) {
                continue;
            }

            let titleInfo = getFeatureTitleInfo(featName, feature, lang);

            items.push(
                <Checkbox
                    key={featName}
                    title={<FeatureName text={titleInfo.text} isRawText={titleInfo.isRaw} result={feature} />}
                    checked={props.selectedNames.includes(featName)}
                    onChange={() => props.onChange(featName)}
                />
            );
            rendered[featName] = 1;
        }

        if (selected[section]) {
            for (let featName of selected[section]) {
                if (!rendered[featName]) {
                    let missingInfo = getFeatureTitleInfo(featName, null, lang);
                    items.push(
                        <Checkbox
                            key={featName}
                            title={<FeatureName text={missingInfo.text} isRawText={missingInfo.isRaw} />}
                            checked={props.selectedNames.includes(featName)}
                            onChange={() => props.onChange(featName)}
                        />
                    );
                }
            }
        }

        sections.push(
            <div key={section} className="feature-select-section">
                <div className="feature-select-caption">{lang.get('feature_section.'+ section)}</div>
                <div className="feature-select-items">{items}</div>
            </div>
        );
    }

    return sections;
}
