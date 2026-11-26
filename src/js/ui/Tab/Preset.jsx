import React from 'react';
import "../../../css/Components/Tab/Preset.css";
import { Serializer } from '../../classes/Serializer';
import { PresetFeed } from '../../classes/Preset/Feed';
import { PRESET_KINDS, presetParty, readPreset, teamPresetRecord } from '../../classes/Preset/Record';
import { isLegacySource } from '../../classes/Team/Legacy';
import { LoadToSlot } from '../Components/Character/LoadToSlot';
import { ControlsBar, ControlsBarDivider } from '../Components/ControlsBar';
import { DialogContainer } from '../Components/Dialog/Container';
import { FullHeight, FullHeightScrollable, FullHeightStatic } from '../Components/FullHeight';
import { TitledButton } from '../Components/Inputs/Buttons';
import { Checkbox, TextInputWithButton } from '../Components/Inputs/Input';
import { sourceName } from '../Components/SourceName';
import { ReactTab } from '../Components/Tab';
import { CharIcon, WeaponIcon } from '../Components/Icons';
import { Lang } from '../Lang';
import { Tab } from "../Tab";
import { PresetApi } from '../../classes/API/Preset';

let lang = new Lang();
let presetApi = new PresetApi();

// ─── Tab shell ────────────────────────────────────────────────────────────────

export class PresetTab extends Tab {
    constructor(params) {
        super(params);
        this.id = 'preset';
        this.rightRab = false;
        this.title = 'preset.tab_title';
    }

    refresh() {
        if (!this.component) return;
        // Every tab is refreshed once when the page starts (Tab.init), shown
        // or not. The list is asked for when the tab is shown: a page that
        // never opens it makes no request, and reports no unreachable server.
        if (!this.isShown()) return;
        this.component.activate();
        // The slot buttons of a preset show the team as it is now.
        this.component.setState(prev => ({ version: prev.version + 1 }));
    }

    /**
     * @returns {boolean} whether the tab is the one shown on its side
     */
    isShown() {
        return !!this.root && this.root.is(':visible');
    }

    createContent() {
        return (
            <PresetView
                ref={element => { this.component = element; }}
                app={this.app}
                title={this.title}
            />
        );
    }
}

// ─── Main view ────────────────────────────────────────────────────────────────

/**
 * The published presets, in one list: the team presets, which this version
 * publishes, then the character presets of the released calculator
 * (PresetFeed). Every preset is shown and loaded as a team (readPreset): a
 * character preset is its character with its party rows as virtual
 * characters, as its link loads. A click loads a preset in place of the
 * team; a preset of one member also has the buttons that load its character
 * alone into a slot (LoadToSlot).
 */
export class PresetView extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            /** @type {Array.<Object>} the presets listed so far, as readPreset gives them */
            presets: [],
            loading: false,
            hasMore: true,
            version: 0,
            currentUser: localStorage.getItem('preset_auth_username') || null,
            filters: {
                search: '',
                char_id: null,
                weapon_id: null,
                liked: false,
            },
            // Resolved objects for display labels
            filterChar: null,
            filterWeapon: null,
            searchTimer: null,
        };
        this.hasLoaded = false;
        /** @type {PresetFeed|null} the list being paged through: a new one for every reload */
        this._feed = null;
        this._sentinel = React.createRef();
        this._observer = null;
        this._initialPageLoaded = false;
        this._isReloading = false;
        this._isLoadingMore = false;
        this._reloadToken = 0;
    }

    componentDidMount() {
        // Don't load here — wait for first tab activation via activate().
        // This avoids a network request on every page load.
        this._setupObserver();
    }

    componentWillUnmount() {
        if (this._observer) this._observer.disconnect();
    }

    // Called by PresetTab.refresh() when the tab becomes active.
    // Only triggers the initial data load once; subsequent activations are no-ops.
    activate() {
        if (this.hasLoaded) return;
        this.hasLoaded = true;
        this.reload();
    }

    // ── Infinite scroll ───────────────────────────────────────────

    _setupObserver() {
        this._observer = new IntersectionObserver(entries => {
            let entry = entries[0];
            if (!entry?.isIntersecting) return;
            if (!this._initialPageLoaded || this._isReloading || this._isLoadingMore) return;
            if (this.state.hasMore && !this.state.loading) {
                this._loadMore();
            }
        }, { threshold: 0.1 });
        if (this._sentinel.current) this._observer.observe(this._sentinel.current);
    }

    /**
     * Ask the observer where the end of the list is now. It reports changes
     * only: after a page that does not reach the bottom of the tab (a short
     * one, or one of presets that are not shown) the end stays in view, and
     * the next page would wait for a scroll that cannot happen.
     */
    _watchEnd() {
        let sentinel = this._sentinel.current;
        if (!this._observer || !sentinel) return;

        this._observer.unobserve(sentinel);
        this._observer.observe(sentinel);
    }

    async _loadMore() {
        if (!this._initialPageLoaded || this._isReloading || this._isLoadingMore || this.state.loading || !this.state.hasMore) return;

        this._isLoadingMore = true;
        let reloadToken = this._reloadToken;
        this.setState({ loading: true });

        try {
            let result = await this._feed.more();
            if (reloadToken !== this._reloadToken) return;

            // A page that failed part of the way still lists what it got.
            this.setState(prev => ({
                presets: [...prev.presets, ...readPresets(result.presets)],
                hasMore: result.hasMore,
                loading: false,
            }), () => { if (result.ok) this._watchEnd(); });
            if (!result.ok) this._showError(result.error);
        } finally {
            this._isLoadingMore = false;
        }
    }

    // ── Data ──────────────────────────────────────────────────────

    _activeFilters() {
        let { search, char_id, weapon_id, liked } = this.state.filters;
        let f = {};
        if (search)             f.search    = search;
        if (char_id)            f.char_id   = char_id;
        if (weapon_id)          f.weapon_id = weapon_id;
        if (liked)              f.liked     = true;
        return f;
    }

    _activeFilterCount() {
        let { search, char_id, weapon_id, liked } = this.state.filters;
        return (search ? 1 : 0) + (char_id ? 1 : 0) + (weapon_id ? 1 : 0) + (liked ? 1 : 0);
    }

    async reload() {
        let reloadToken = ++this._reloadToken;
        this._initialPageLoaded = false;
        this._isReloading = true;
        this._isLoadingMore = false;

        let feed = new PresetFeed(presetApi, this._activeFilters());
        this._feed = feed;
        this.setState({ loading: true, hasMore: true });

        try {
            let result = await feed.more();
            if (reloadToken !== this._reloadToken) return;

            if (result.ok) {
                this._initialPageLoaded = true;
                this.setState({ presets: readPresets(result.presets), hasMore: result.hasMore, loading: false }, () => this._watchEnd());
            } else {
                this.setState({ loading: false });
                this._showError(result.error);
            }
        } finally {
            if (reloadToken === this._reloadToken) {
                this._isReloading = false;
            }
        }
    }

    /**
     * @param {string} [error] the lang key of a failed request's error
     */
    _showError(error) {
        if (error) alert(lang.get(error));
        if (error === 'preset.err_session_expired') this.setState({ currentUser: null });
    }

    /**
     * @returns {Array.<Object>} the presets to show: without the ones with
     *     beta content while that is hidden, as their links are not loaded
     */
    _shownPresets() {
        let showBeta = this.props.app.showBetaContent();
        return this.state.presets.filter(item => showBeta || !item.beta);
    }

    // ── Filters ───────────────────────────────────────────────────

    _setFilter(update, extra = {}) {
        this.setState(prev => ({
            filters: { ...prev.filters, ...update },
            ...extra,
        }), () => this.reload());
    }

    handleSearchChange(value) {
        clearTimeout(this.state.searchTimer);
        let timer = setTimeout(() => this._setFilter({ search: value || '' }), 350);
        this.setState({ searchTimer: timer, filters: { ...this.state.filters, search: value } });
    }

    handleCharFilter() {
        UI.CharSelectReact.show({
            showEmpty: true,
            callback: (char) => this._setFilter(
                { char_id: char ? char.getId() : null },
                { filterChar: char || null }
            ),
        });
    }

    handleWeaponFilter() {
        UI.WeaponSelectReact.show({
            changeWeaponType: true,
            selectedId: this.state.filters.weapon_id || 0,
            callback: (weapon) => this._setFilter(
                { weapon_id: weapon ? weapon.getId() : null },
                { filterWeapon: weapon || null }
            ),
        });
    }

    handleClearFilters() {
        this.setState({
            filters: { search: '', char_id: null, weapon_id: null, liked: false },
            filterChar: null, filterWeapon: null,
        }, () => this.reload());
    }

    // ── Auth ──────────────────────────────────────────────────────

    handleLoginClick() {
        if (this.state.currentUser) {
            presetApi.logout().then(() => this.setState({ currentUser: null }));
        } else {
            this.loginModal.show((username) => this.setState({ currentUser: username }));
        }
    }

    // ── Preset actions ────────────────────────────────────────────

    handleSaveClick() {
        let app = this.props.app;
        this.saveModal.show({
            // A member can be published without its teammates.
            only: app.getTeam().getMembers().length > 1 ? lang.get(app.currentSet().char.object.getName()) : '',
        }, (data) => this.handleSaveConfirm(data));
    }

    /**
     * Publish the team as it is, as a team preset; it is shown by the viewed
     * member. This version publishes no character presets: their endpoint
     * holds builds of the released layout, which is not written.
     *
     * @param {{name: string, description: string, only: boolean}} data the
     *     form; `only` publishes the viewed member without its teammates
     */
    async handleSaveConfirm(data) {
        let app = this.props.app;
        let record = teamPresetRecord(app.getTeam(), app.currentSet(), { only: data.only });
        if (!record) {
            alert(lang.get('preset.err_save'));
            return;
        }

        let result = await presetApi.saveTeam({ title: data.name, description: data.description, ...record });

        if (!result.ok) {
            alert(lang.get('preset.err_save') + ': ' + lang.get(result.error || 'preset.err_unknown'));
            if (result.error === 'preset.err_session_expired') this.setState({ currentUser: null });
            return;
        }
        this.reload();
    }

    /**
     * Load a preset in place of the team, as its link would load: a team
     * preset is that team; a character preset is its character with its
     * enemy, and its party and buff rows as additional buffs. The member the
     * preset is shown by is viewed.
     */
    handleLoadPreset(item) {
        UI.ConfirmWindow.show('modal.confirm', 'preset.confirm_load', () => {
            this.props.app.loadSerialized(Serializer.unpack(item.record.data_blob), item.record.char_id);
        });
    }

    async handleDeletePreset(item) {
        UI.ConfirmWindow.show('modal.confirm', 'preset.confirm_delete', async () => {
            let result = await presetApi.delete(item.kind, item.record.id);
            if (result.ok) {
                this.setState(prev => ({ presets: prev.presets.filter(p => p.key !== item.key) }));
            } else {
                this._showError(result.error);
            }
        });
    }

    handleLike(key, liked, likes) {
        this.setState(prev => ({
            presets: prev.presets.map(p =>
                p.key === key ? { ...p, record: { ...p.record, liked_by_user: liked, likes } } : p
            ),
        }));
    }

    // ── Render ────────────────────────────────────────────────────

    render() {
        let { loading, hasMore, currentUser, filters, filterChar, filterWeapon } = this.state;
        let presets     = this._shownPresets();
        let isLoggedIn  = !!currentUser;
        let activeCount = this._activeFilterCount();

        return (
            <ReactTab title={lang.get(this.props.title)}>
                <FullHeight addClass="preset-view">
                    <FullHeightStatic>
                        {/* Top action bar */}
                        <ControlsBar>
                            {isLoggedIn ? (
                                <TitledButton icon="icon-ok" title={lang.get('preset.btn_save')} onClick={() => this.handleSaveClick()} />
                            ) : null}
                            <ControlsBarDivider />
                            <TitledButton
                                icon={isLoggedIn ? "icon-cancel" : "icon-user"}
                                title={isLoggedIn ? `${lang.get('preset.btn_logout')} (${currentUser})` : lang.get('preset.btn_login')}
                                onClick={() => this.handleLoginClick()}
                            />
                        </ControlsBar>

                        {/* Flat filter panel — no accordion */}
                        <div style={{ padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: '6px', borderBottom: '1px solid #D3BC8E22' }}>
                            {/* Row 1: search */}
                            <TextInputWithButton
                                barClass="resizable"
                                placeholder={lang.get('preset.search_placeholder')}
                                value={filters.search}
                                onChange={(v) => this.handleSearchChange(v)}
                                buttonVisible={false}
                            />

                            {/* Row 2: character, weapon and liked filters */}
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
                                <FilterButton
                                    label={lang.get('preset.filter_char')}
                                    active={!!filters.char_id}
                                    activeLabel={filterChar ? UI.Lang.get(filterChar.getName()) : null}
                                    onClick={() => this.handleCharFilter()}
                                    onRemove={filters.char_id ? () => this._setFilter({ char_id: null }, { filterChar: null }) : null}
                                />
                                <FilterButton
                                    label={lang.get('preset.filter_weapon')}
                                    active={!!filters.weapon_id}
                                    activeLabel={filterWeapon ? UI.Lang.get(filterWeapon.getName()) : null}
                                    onClick={() => this.handleWeaponFilter()}
                                    onRemove={filters.weapon_id ? () => this._setFilter({ weapon_id: null }, { filterWeapon: null }) : null}
                                />

                                {isLoggedIn && (
                                    <FilterButton
                                        label={lang.get('preset.filter_liked')}
                                        active={filters.liked}
                                        onClick={() => this._setFilter({ liked: !filters.liked })}
                                    />
                                )}
                                {activeCount > 0 && (
                                    <FilterButton label={lang.get('preset.filter_clear')} onClick={() => this.handleClearFilters()} />
                                )}
                            </div>
                        </div>
                    </FullHeightStatic>

                    <FullHeightScrollable noPadding={true}>
                        <div className="char-list">
                            {presets.map(item => (
                                <div key={item.key} className="item">
                                    <PresetCard
                                        app={this.props.app}
                                        item={item}
                                        currentUser={currentUser}
                                        onLoad={() => this.handleLoadPreset(item)}
                                        onDelete={() => this.handleDeletePreset(item)}
                                        onLike={(liked, likes) => this.handleLike(item.key, liked, likes)}
                                    />
                                </div>
                            ))}
                            <div ref={this._sentinel} style={{ height: 1 }} />
                            {!loading && !hasMore && presets.length === 0 && (
                                <div style={{ textAlign: 'center', padding: '40px', color: '#D3BC8E', opacity: 0.5 }}>{lang.get('preset.no_presets')}</div>
                            )}
                        </div>
                    </FullHeightScrollable>
                </FullHeight>

                <PresetSaveModal ref={obj => this.saveModal = obj} />
                <LoginModal ref={obj => this.loginModal = obj} />
            </ReactTab>
        );
    }
}

/**
 * @param {Array.<{kind: string, record: Object}>} presets as PresetFeed lists them
 * @returns {Array.<Object>} the ones this version can read, as readPreset gives them
 */
function readPresets(presets) {
    return presets.map(({ kind, record }) => readPreset(kind, record)).filter(item => !!item);
}

// ─── Filter button ────────────────────────────────────────────────────────────
// Fixed size. active=true tints the border. onRemove shows an × close affordance.

function FilterButton({ label, active, activeLabel, onClick, onRemove }) {
    return (
        <div
            style={{
                display: 'flex', alignItems: 'center', gap: '4px',
                padding: '2px 8px',
                cursor: onClick ? 'pointer' : 'default',
                border: `1px solid ${active ? '#D3BC8E' : '#D3BC8E55'}`,
                background: active ? '#D3BC8E1A' : 'transparent',
                color: active ? '#D3BC8E' : '#D3BC8E99',
                fontSize: '12px',
                borderRadius: '3px',
                userSelect: 'none',
                whiteSpace: 'nowrap',
            }}
            onClick={onClick}
        >
            {active && activeLabel ? `${label}: ${activeLabel}` : label}
            {onRemove && (
                <span
                    onClick={(e) => { e.stopPropagation(); onRemove(); }}
                    style={{ marginLeft: '3px', opacity: 0.7, cursor: 'pointer', lineHeight: 1 }}
                >
                    ×
                </span>
            )}
        </div>
    );
}

// ─── Preset card ──────────────────────────────────────────────────────────────

/**
 * A preset, shown as its team (readPreset): the member it is shown by with
 * its weapon, then the rest of the party (the other members and the virtual
 * characters that fill the free slots) and how many more additional buffs
 * the team has. A team preset has a border of its own.
 *
 * @param {Object} props app; item (readPreset); currentUser; onLoad, onDelete,
 *     onLike(liked, likes)
 */
class PresetCard extends React.Component {
    constructor(props) {
        super(props);
        this.state = { showDesc: false };
    }

    async handleLikeClick(e) {
        e.stopPropagation();
        let item = this.props.item;
        let result = await presetApi.like(item.kind, item.record.id);
        if (result.ok) {
            this.props.onLike(result.liked, result.likes);
        } else {
            alert(lang.get(result.error));
        }
    }

    render() {
        let item   = this.props.item;
        let preset = item.record;
        let team   = item.team;

        let char   = item.main.char.object;
        let weapon = item.main.weapon.object;
        let party  = presetParty(team, item.main);
        // The additional buffs that are not shown as a part of the party.
        let extra  = team.legacy.getEntries().length - party.filter(isLegacySource).length;
        // A preset of one member is a character: it also loads into a slot.
        let single = team.getMembers().length == 1;

        let isOwn      = this.props.currentUser && preset.submitter === this.props.currentUser;
        let liked      = !!preset.liked_by_user;
        let isLoggedIn = !!this.props.currentUser;

        return (
            <div className={'char-info preset-card' + (item.kind == PRESET_KINDS.TEAM ? ' team' : '')}>
                {/* Clickable area: loads the preset */}
                <div className="line" onClick={this.props.onLoad} style={{ cursor: 'pointer', alignItems: 'center' }}>
                    <div style={{ flexShrink: 0 }}>
                        <CharIcon char={char} size={80} />
                    </div>
                    <div className="data" style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '12px', justifyContent: 'center' }}>
                        {/* Title + submitter */}
                        <div className="name" style={{ height: 'auto', lineHeight: 'normal', padding: '0' }}>
                            <div className="name-title" style={{ alignItems: 'baseline' }}>
                                <div className="title">{preset.title}</div>
                                <div className="level" style={{ marginLeft: 'auto', flexShrink: 0 }}>{preset.submitter}</div>
                            </div>
                        </div>

                        {/* Weapon + party + action buttons */}
                        <div className="items">
                            {weapon && <WeaponIcon key='weapon' weapon={weapon} size="40" addClass="char-info-item-icon" />}
                            {party.length > 0 && (
                                <div className="preset-card-party">
                                    {party.map(source => (
                                        <div
                                            key={source.getSourceId()}
                                            className={'preset-card-member' + (isLegacySource(source) ? ' virtual' : '')}
                                            data-tooltip={sourceName(source)}
                                        >
                                            <CharIcon char={source.char.object} size={40} />
                                        </div>
                                    ))}
                                </div>
                            )}
                            {extra > 0 && (
                                <div className="preset-card-extra" data-tooltip={lang.get('legacy.title') + ': ' + extra}>+{extra}</div>
                            )}

                            {/* ── Action buttons ── all uniform 32px round, stop click propagation */}
                            <div
                                className="preset-card-actions"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* Like */}
                                <div
                                    className={'line-button' + (liked ? ' liked' : '')}
                                    title={isLoggedIn ? (liked ? lang.get('preset.btn_unlike') : lang.get('preset.btn_like')) : lang.get('preset.login_to_like')}
                                    style={{ cursor: isLoggedIn ? 'pointer' : 'default', opacity: isLoggedIn ? 1 : 0.45 }}
                                    onClick={isLoggedIn ? (e) => { e.stopPropagation(); this.handleLikeClick(e); } : undefined}
                                >
                                    {liked ? '♥' : '♡'}
                                </div>
                                <span className="preset-card-like-count">{preset.likes ?? 0}</span>

                                {/* Info / description */}
                                <div
                                    className="line-button"
                                    title={lang.get('preset.desc_title')}
                                    style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontWeight: 'bold' }}
                                    onClick={(e) => { e.stopPropagation(); this.setState({ showDesc: true }); }}
                                >
                                    i
                                </div>

                                {/* Delete — only for own presets */}
                                {isOwn && (
                                    <div
                                        className="line-button icon-delete"
                                        title={lang.get('preset.confirm_delete')}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            this.props.onDelete();
                                        }}
                                    />
                                )}
                            </div>
                        </div>
                    </div>

                    {/* The character alone, into a slot of the team */}
                    {single && (
                        <div className="preset-card-slots" onClick={(e) => e.stopPropagation()}>
                            <LoadToSlot app={this.props.app} build={item.main} />
                        </div>
                    )}
                </div>

                <DialogContainer
                    width={400}
                    isVisible={this.state.showDesc}
                    title={lang.get('preset.desc_title')}
                    closeCallback={() => this.setState({ showDesc: false })}
                >
                    <div style={{ padding: '10px 15px 20px 15px', fontSize: '14px', color: '#FFF7E9', whiteSpace: 'pre-wrap', lineHeight: '1.4', wordBreak: 'break-word', overflowWrap: 'break-word', width: '100%', boxSizing: 'border-box' }}>
                        <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#D3BC8E', marginBottom: '8px' }}>
                            {preset.title}
                        </div>
                        <div>
                            {preset.description || lang.get('preset.desc_empty')}
                        </div>
                    </div>
                </DialogContainer>
            </div>
        );
    }
}

// ─── Save modal ───────────────────────────────────────────────────────────────

class PresetSaveModal extends React.Component {
    constructor(props) {
        super(props);
        this.state = { isVisible: false, formName: '', formDescription: '', only: false, onlyName: '' };
    }

    /**
     * @param {{only: string}} options `only`: the name of the member that can
     *     be published without its teammates, empty when it has none
     * @param {function} saveCallback
     */
    show(options, saveCallback) {
        this.saveCallback = saveCallback;
        this.setState({ isVisible: true, formName: '', formDescription: '', only: false, onlyName: options.only || '' });
    }

    handleSave() {
        if (this.saveCallback) {
            this.saveCallback({
                name: this.state.formName || lang.get('preset.unnamed'),
                description: this.state.formDescription || '',
                only: !!this.state.onlyName && this.state.only,
            });
        }
        this.setState({ isVisible: false });
    }

    handleClose() { this.setState({ isVisible: false }); }

    render() {
        return (
            <DialogContainer addClass="preset-save-modal" width={500} isVisible={this.state.isVisible} title={lang.get('preset.save_modal_title')} closeCallback={() => this.handleClose()}>
                <div style={{ padding: '10px 15px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div>
                        <div style={{ marginBottom: '5px', color: '#D3BC8E' }}>{lang.get('preset.save_name')}</div>
                        <TextInputWithButton barClass="resizable" value={this.state.formName} onChange={(v) => this.setState({ formName: v })} buttonVisible={false} />
                    </div>
                    <div>
                        <div style={{ marginBottom: '5px', color: '#D3BC8E' }}>{lang.get('preset.save_desc')}</div>
                        <textarea className="inputs-text" style={{ width: '100%', minHeight: '80px', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'Genshin, sans-serif' }} value={this.state.formDescription} onChange={(e) => this.setState({ formDescription: e.target.value })} />
                    </div>
                    {/* The whole team is published, unless its viewed member is chosen alone */}
                    {this.state.onlyName ? (
                        <Checkbox
                            title={lang.get('preset.save_only') + ': ' + this.state.onlyName}
                            checked={this.state.only}
                            onChange={(value) => this.setState({ only: value })}
                        />
                    ) : null}
                </div>
                <ControlsBar>
                    <ControlsBarDivider />
                    <TitledButton icon="icon-ok" title={lang.get('modal_buttons.confirm')} onClick={() => this.handleSave()} />
                    <TitledButton icon="icon-cancel" title={lang.get('modal_buttons.cancel')} onClick={() => this.handleClose()} />
                </ControlsBar>
            </DialogContainer>
        );
    }
}

// ─── Login modal ──────────────────────────────────────────────────────────────

class LoginModal extends React.Component {
    constructor(props) {
        super(props);
        this.state = { isVisible: false, loading: false, error: '', formKey: 0 };
    }

    show(successCallback) {
        this.successCallback = successCallback;
        this.setState(prev => ({ isVisible: true, error: '', loading: false, formKey: prev.formKey + 1 }));
        this.pendingAction = 'login';
    }

    handleClose() { this.setState({ isVisible: false }); }

    submitAction(action) {
        this.pendingAction = action;
        if (this.submitBtn) this.submitBtn.click();
    }

    async handleAction(e) {
        e.preventDefault();
        this.setState({ loading: true, error: '' });

        let action = this.pendingAction || 'login';
        let username = e.target.username.value;
        let password = e.target.password.value;

        try {
            let result;
            if (action === 'login') {
                result = await presetApi.login(username, password);
                if (!result.ok) { this.setState({ loading: false, error: lang.get(result.error) }); return; }
                if (this.successCallback) this.successCallback(result.username);
                this.setState({ isVisible: false, loading: false });
            } else {
                result = await presetApi.register(username, password);
                if (!result.ok) { this.setState({ loading: false, error: lang.get(result.error) }); return; }
                this.setState({ error: lang.get('preset.msg_registered'), loading: false });
            }
        } catch (err) {
            this.setState({ loading: false, error: lang.get('preset.err_unknown') });
        }
    }

    render() {
        return (
            <DialogContainer width={400} isVisible={this.state.isVisible} title={lang.get('preset.login_modal_title')} closeCallback={() => this.handleClose()}>
                <form key={this.state.formKey} onSubmit={(e) => this.handleAction(e)} style={{ margin: 0 }}>
                    <div style={{ padding: '10px 15px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                        <div>
                            <div style={{ marginBottom: '5px', color: '#D3BC8E' }}>{lang.get('preset.username')}</div>
                            <input type="text" name="username" autoComplete="username" className="inputs-text" style={{ width: '100%', boxSizing: 'border-box', height: '30px', padding: '0 10px' }} defaultValue="" />
                        </div>
                        <div>
                            <div style={{ marginBottom: '5px', color: '#D3BC8E' }}>{lang.get('preset.password')}</div>
                            <input type="password" name="password" autoComplete="current-password" className="inputs-text" style={{ width: '100%', boxSizing: 'border-box', height: '30px', padding: '0 10px' }} defaultValue="" />
                        </div>
                        {this.state.error
                            ? <div style={{ color: '#ff5d4e', textAlign: 'center', fontSize: '14px', height: '14px' }}>{this.state.error}</div>
                            : <div style={{ height: '24px' }} />}
                    </div>
                    <button ref={b => this.submitBtn = b} type="submit" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" />
                    <ControlsBar>
                        <ControlsBarDivider />
                        <TitledButton icon="icon-ok"   title={lang.get('preset.btn_login')}    onClick={() => this.submitAction('login')} />
                        <TitledButton icon="icon-edit" title={lang.get('preset.btn_register')} onClick={() => this.submitAction('register')} />
                    </ControlsBar>
                </form>
            </DialogContainer>
        );
    }
}
