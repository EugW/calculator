import { Condition } from "../../../Condition";
import { abilityHash } from "../Resolver";
import { buildRuleAdapter } from "./Rules";

function instantiateAdapter(entry, ctx, setCount) {
    if (typeof entry === 'function') {
        return entry(ctx, setCount);
    }
    if (entry && typeof entry === 'object') {
        return buildRuleAdapter(entry, ctx, setCount);
    }
    return null;
}

/**
 * Find a condition by name on a character, weapon, or artifact set DbObject.
 *
 * @param {Object} dbObj
 * @param {string} condName
 * @param {number} [setCount]
 * @returns {Condition|null}
 */
function findCondition(dbObj, condName, setCount) {
    if (!dbObj) return null;
    let list = setCount ? dbObj.getConditions(setCount) : dbObj.getConditions();
    if (dbObj.constellation && dbObj.constellation.getConditions) {
        list = list.concat(dbObj.constellation.getConditions(6));
    }
    return Condition.unwrap(list).find((cond) => cond.getName && cond.getName() === condName) || null;
}

function findTeamCondition(condName) {
    for (const buff of DB.Buffs.getList()) {
        let found = Condition.unwrap(buff.getConditions()).find((cond) => cond.getName && cond.getName() === condName);
        if (found) return found;
    }
    return null;
}

/**
 * Normalize an adapter condition value into the numeric form Rotation and
 * RotationCompiler expect (e.g., dropdown option name -> serializeId).
 *
 * @param {Condition} cond
 * @param {*} value
 * @returns {number}
 */
function normalizeConditionValue(cond, value) {
    let type = cond.getType ? cond.getType() : '';
    if (type === 'dropdown_multiple') {
        if (!value) return 0;
        if (typeof value === 'number') return value;
        let str = Array.isArray(value) ? value.join(';') : String(value);
        return cond.getSelectedId ? cond.getSelectedId({[cond.getName()]: str}) : 0;
    }
    if (type === 'dropdown') {
        if (!value) return 0;
        if (typeof value === 'number') return value;
        let values = (cond.params && cond.params.values) || [];
        let found = values.find((item) => item.value === value);
        return found ? found.serializeId : 0;
    }
    if (type === 'checkbox') {
        return value ? 1 : 0;
    }
    let num = Number(value);
    return Number.isFinite(num) ? num : 0;
}

/**
 * Per-adapter context exposed to each character, weapon, or artifact adapter.
 */
export class AdapterContext {
    /**
     * @param {AdapterRunner} runner
     * @param {Object} info {member, charId, avatarIds, object, dbObj, itemId, setCount?}
     */
    constructor(runner, info) {
        this.runner = runner;
        this.member = info.member;
        this.charId = info.charId;
        this.avatarIds = info.avatarIds;
        this.object = info.object;
        this.dbObj = info.dbObj;
        this.itemId = info.itemId;
        this.setCount = info.setCount || 0;
        this.condCache = new Map();
    }

    get constellation() {
        return (this.member && this.member.char.levels && this.member.char.levels.constellation) || 0;
    }

    get weaponRefine() {
        return (this.member && this.member.weapon.levels && this.member.weapon.levels.refine) || 1;
    }

    get teamMembers() {
        return this.runner.members;
    }

    /**
     * @param {number} avatarGameId
     * @returns {Object|null} {member, charId, avatarIds, key}
     */
    memberForAvatar(avatarGameId) {
        return this.runner.memberByAvatar.get(avatarGameId) || null;
    }

    /**
     * @param {number|string} target resolved target (avatar gameId, 'team', 'monster', or 0)
     * @returns {boolean}
     */
    isSelf(target) {
        return typeof target === 'number' && this.avatarIds.includes(target);
    }

    /**
     * @param {number|string} target
     * @returns {boolean}
     */
    isTeam(target) {
        return target === 'team';
    }

    /**
     * @param {number|string} target
     * @returns {boolean}
     */
    isTeammate(target) {
        return typeof target === 'number' && !this.avatarIds.includes(target) && this.runner.memberByAvatar.has(target);
    }

    /**
     * @param {string} condName
     * @returns {Condition|null}
     */
    getCondition(condName) {
        if (!this.condCache.has(condName)) {
            this.condCache.set(condName, findCondition(this.dbObj, condName, this.setCount));
        }
        return this.condCache.get(condName);
    }

    /**
     * Emit a condition step for this adapter's character, weapon, or artifact set.
     *
     * @param {string} condName
     * @param {*} value
     * @param {Object} [opts] {receiverId?: number}
     */
    setCondition(condName, value, opts = {}) {
        let cond = this.getCondition(condName);
        if (!cond) return;
        let normalized = normalizeConditionValue(cond, value);
        let step = {
            type: 'condition',
            subtype: 'member',
            charId: this.charId,
            object: this.object,
            itemId: this.itemId,
            conditionId: cond.getId(),
            value: normalized,
        };
        if (opts.receiverId) {
            step.receiverId = opts.receiverId;
        }
        this.runner.emitCondition(step);
    }

    /**
     * Emit a receiver-scoped condition value for every member of the team
     * (used for per-character hit quotas such as Nicole C4).
     *
     * @param {string} condName
     * @param {*} value
     */
    setConditionForAll(condName, value) {
        this.setCondition(condName, value);
        for (const info of this.runner.members) {
            this.setCondition(condName, value, {receiverId: info.charId});
        }
    }

    /**
     * Emit a team/party buff condition step (subtype: 'buffs'), such as
     * `polestar_field` or `stellarswirl_vortex_triggers`.
     *
     * @param {string} condName
     * @param {*} value
     */
    setTeamCondition(condName, value) {
        this.runner.setTeamCondition(condName, value);
    }

    /**
     * Snapshot the current team condition state for a stat-converting
     * PostEffect on this adapter's character, weapon, or artifact set.
     *
     * @param {string} [effectKey=''] optional PostEffect `snapshotKey`
     */
    captureEffectSnapshot(effectKey = '') {
        this.runner.captureEffectSnapshot(this.charId, this.object, this.itemId, effectKey);
    }

    /**
     * Clear an active PostEffect snapshot binding when the buff expires.
     *
     * @param {string} [effectKey='']
     */
    clearEffectSnapshot(effectKey = '') {
        this.runner.clearEffectSnapshot(this.charId, this.object, this.itemId, effectKey);
    }

    /**
     * Snapshot the current team condition state as the cast-time `FightProp`
     * snapshot for a snapshotting ability on this adapter's character.
     *
     * @param {string} featureName rotation feature name (e.g. 'skill.fischl_oz_dmg')
     */
    captureAbilitySnapshot(featureName) {
        this.runner.captureAbilitySnapshot(this.charId, featureName);
    }

    /**
     * Clear an active ability cast snapshot binding.
     *
     * @param {string} featureName
     */
    clearAbilitySnapshot(featureName) {
        this.runner.clearAbilitySnapshot(this.charId, featureName);
    }
}

/**
 * Compile an adapter's declarative `modifiers` and `globalValues` maps into
 * hash-indexed dispatch tables.
 *
 * `modifiers` accepts either modifier string names (matched against
 * `ev.modName` when `HitTable.modifiers` is present) OR numeric fallback local
 * IDs (e.g. `15` or `'UNIQUE_Name#15'` syntax so adapters work seamlessly both
 * with and without regenerated `HitTable.modifiers`!).
 *
 * @param {Object} instance
 * @returns {Object}
 */
function compileAdapter(instance, ctx) {
    let modByAbility = new Map();
    if (instance.modifiers && typeof instance.modifiers === 'object') {
        for (const [abilityName, handlers] of Object.entries(instance.modifiers)) {
            let hash = /^\d+$/.test(abilityName) ? Number(abilityName) : abilityHash(abilityName);
            let entry = modByAbility.get(hash) || {byName: new Map(), byLocal: new Map()};
            for (const [spec, fn] of Object.entries(handlers || {})) {
                if (typeof fn !== 'function') continue;
                let hashIdx = spec.lastIndexOf('#');
                if (hashIdx > 0 && /^\d+$/.test(spec.slice(hashIdx + 1))) {
                    let modName = spec.slice(0, hashIdx);
                    let localId = Number(spec.slice(hashIdx + 1));
                    entry.byName.set(modName, fn);
                    entry.byLocal.set(localId, fn);
                } else if (/^\d+$/.test(spec)) {
                    entry.byLocal.set(Number(spec), fn);
                } else {
                    entry.byName.set(spec, fn);
                }
            }
            modByAbility.set(hash, entry);
        }
    }

    let gfvByAbility = new Map();
    if (instance.globalValues && typeof instance.globalValues === 'object') {
        for (const [abilityName, handlers] of Object.entries(instance.globalValues)) {
            let hash = abilityName === '*' ? '*'
                : (/^\d+$/.test(abilityName) ? Number(abilityName) : abilityHash(abilityName));
            let keyMap = gfvByAbility.get(hash) || new Map();
            for (const [keySpec, fn] of Object.entries(handlers || {})) {
                if (typeof fn !== 'function') continue;
                let keyHash = /^\d+$/.test(keySpec) ? Number(keySpec) : abilityHash(keySpec);
                keyMap.set(keyHash, fn);
            }
            gfvByAbility.set(hash, keyMap);
        }
    }

    return {instance, ctx, modByAbility, gfvByAbility};
}

function dbKeyFor(collection, obj) {
    if (!obj) return null;
    for (const key of collection.getKeys(true)) {
        if (collection.get(key) === obj) return key;
    }
    return null;
}

function weaponKeyFor(weaponObj) {
    if (!weaponObj) return null;
    let type = weaponObj.getType ? weaponObj.getType() : weaponObj.weapon;
    if (!type) return null;
    let group = DB.Weapons.get(type);
    return group ? dbKeyFor(group, weaponObj) : null;
}

/**
 * Orchestrates all active per-object adapters for a team during a capture
 * import: replays `initial` + timeline events, emits deduplicated condition
 * and switch steps, and allows adapters to override/disambiguate hit features.
 */
export class AdapterRunner {
    /**
     * @param {Team} team
     * @param {Object} registry {chars, weapons, artifacts}
     * @param {Object} [opts] {emitSteps: boolean}
     */
    constructor(team, registry, opts = {}) {
        this.team = team;
        this.emitSteps = opts.emitSteps !== false;
        this.members = [];
        this.memberByAvatar = new Map();
        this.memberByCharId = new Map();
        this.adapters = [];

        // Current live state tracked by adapters (used to attach per-hit
        // `overrides` and to capture snapshot pool entries).
        this.currentCond = new Map();
        this.currentSwitch = null;
        this.teamCondCache = new Map();

        // Last emitted values before a hit (for telemetry counts).
        this.lastEmittedCond = new Map();
        this.lastEmittedSwitch = null;

        // Deduplicated snapshot pool and active snapshot bindings.
        this.snapshots = [];
        this.snapshotKeyToId = new Map();
        this.nextSnapshotId = 1;
        this.activeEffectSnapshots = new Map();
        this.activeAbilitySnapshots = new Map();

        // Final sequence of hit items (with per-hit overrides & snapshots).
        this.items = [];
        this.conditionCount = 0;
        this.switchCount = 0;
        this.snapshotCount = 0;

        let chars = (registry && registry.chars) || {};
        let weapons = (registry && registry.weapons) || {};
        let artifacts = (registry && registry.artifacts) || {};
        let teamAdapters = (registry && registry.team) || [];

        for (const member of team.getMembers()) {
            let charObj = member.char.get();
            if (!charObj) continue;
            let charId = charObj.getId();
            let key = dbKeyFor(DB.Chars, charObj);
            let avatarIds = [].concat(charObj.getGameId ? charObj.getGameId() : []).filter(Boolean);
            let info = {member, charId, avatarIds, key};
            this.members.push(info);
            this.memberByCharId.set(charId, info);
            for (const aid of avatarIds) {
                this.memberByAvatar.set(aid, info);
            }

            // 1. Character adapter
            if (key && chars[key]) {
                let ctx = new AdapterContext(this, {
                    member, charId, avatarIds,
                    object: 'char', dbObj: charObj, itemId: charId,
                });
                let instance = instantiateAdapter(chars[key], ctx);
                if (instance) this.adapters.push(compileAdapter(instance, ctx));
            }

            // 2. Weapon adapter
            let weaponObj = member.weapon.get();
            let wKey = weaponKeyFor(weaponObj);
            if (wKey && weapons[wKey]) {
                let ctx = new AdapterContext(this, {
                    member, charId, avatarIds,
                    object: 'weapon', dbObj: weaponObj, itemId: weaponObj.getId(),
                });
                let instance = instantiateAdapter(weapons[wKey], ctx);
                if (instance) this.adapters.push(compileAdapter(instance, ctx));
            }

            // 3. Artifact set adapters (handles both equipped artifacts and set profiles)
            let setCounts = member.artifacts && member.artifacts.activeSets
                ? member.artifacts.activeSets()
                : {};
            for (const [setKey, count] of Object.entries(setCounts)) {
                if (count < 2 || !artifacts[setKey]) continue;
                let setObj = DB.Artifacts.Sets.get(setKey);
                if (!setObj) continue;
                let ctx = new AdapterContext(this, {
                    member, charId, avatarIds,
                    object: 'artifacts', dbObj: setObj, itemId: setObj.getId(), setCount: count,
                });
                let instance = instantiateAdapter(artifacts[setKey], ctx, count);
                if (instance) this.adapters.push(compileAdapter(instance, ctx));
            }
        }

        // 4. Global team-level adapters (resonances, Moonsign Ascendant Gleam, etc.)
        for (const entry of Array.isArray(teamAdapters) ? teamAdapters : [teamAdapters]) {
            if (!entry) continue;
            let ctx = new AdapterContext(this, {
                member: null, charId: 0, avatarIds: [],
                object: 'buffs', dbObj: null, itemId: 0,
            });
            let instance = instantiateAdapter(entry, ctx);
            if (instance) this.adapters.push(compileAdapter(instance, ctx));
        }
    }

    init(initial) {
        for (const entry of this.adapters) {
            if (typeof entry.instance.init === 'function') {
                entry.instance.init();
            }
        }
        if (initial && typeof initial === 'object') {
            if (initial.active) {
                this.onSwitch({type: 'switch', t: 0, avatar: initial.active});
            }
            for (const ev of initial.mods || []) {
                this.onModifier(ev);
            }
            for (const ev of initial.gfvs || []) {
                this.onGlobalValue(ev);
            }
        }
    }

    setTeamCondition(condName, value) {
        if (!this.emitSteps) return;
        if (!this.teamCondCache.has(condName)) {
            this.teamCondCache.set(condName, findTeamCondition(condName));
        }
        let cond = this.teamCondCache.get(condName);
        if (!cond) return;
        let normalized = normalizeConditionValue(cond, value);
        this.emitCondition({
            type: 'condition',
            subtype: 'buffs',
            itemId: 0,
            conditionId: cond.getId(),
            value: normalized,
        });
    }

    emitCondition(step) {
        if (!this.emitSteps) return;
        let key = step.subtype === 'buffs'
            ? `buffs|${step.conditionId}`
            : `${step.charId}|${step.object}|${step.itemId}|${step.conditionId}|${step.receiverId || 0}`;
        let prev = this.currentCond.get(key);
        if (prev && prev.value === step.value) return;
        this.currentCond.set(key, Object.assign({}, step));
    }

    onSwitch(ev) {
        let info = this.memberByAvatar.get(ev.avatar);
        if (info && this.emitSteps && this.currentSwitch !== info.charId) {
            this.currentSwitch = info.charId;
        }
        for (const entry of this.adapters) {
            if (typeof entry.instance.onSwitch === 'function') {
                entry.instance.onSwitch(ev, info);
            }
        }
    }

    buildCurrentOverrides() {
        let overrides = [];
        if (this.currentSwitch) {
            overrides.push({type: 'action', action: 'switch', charId: this.currentSwitch});
        }
        let keys = [...this.currentCond.keys()].sort();
        for (const key of keys) {
            overrides.push(Object.assign({}, this.currentCond.get(key)));
        }
        return overrides;
    }

    buildActiveEffectSnapshots(excludeKey = null) {
        let refs = [];
        let keys = [...this.activeEffectSnapshots.keys()].sort();
        for (const key of keys) {
            if (key === excludeKey) continue;
            refs.push(Object.assign({}, this.activeEffectSnapshots.get(key)));
        }
        return refs;
    }

    snapshotCurrentState(excludeEffKey = null) {
        let overrides = this.buildCurrentOverrides();
        let effectSnapshots = this.buildActiveEffectSnapshots(excludeEffKey);
        let key = canonicalSnapshotKey(overrides, effectSnapshots);
        let existing = this.snapshotKeyToId.get(key);
        if (existing) return existing;

        let id = this.nextSnapshotId++;
        let snap = {id: id};
        if (overrides.length) snap.overrides = overrides;
        if (effectSnapshots.length) snap.effectSnapshots = effectSnapshots;
        this.snapshots.push(snap);
        this.snapshotKeyToId.set(key, id);
        return id;
    }

    captureEffectSnapshot(charId, object, itemId, effectKey = '') {
        if (!this.emitSteps) return;
        let mapKey = `${charId}|${object}|${itemId}|${effectKey}`;
        let snapshotId = this.snapshotCurrentState(mapKey);
        let ref = {charId, object, itemId, snapshotId};
        if (effectKey) ref.effectKey = effectKey;
        this.activeEffectSnapshots.set(mapKey, ref);
    }

    clearEffectSnapshot(charId, object, itemId, effectKey = '') {
        if (!this.emitSteps) return;
        let mapKey = `${charId}|${object}|${itemId}|${effectKey}`;
        this.activeEffectSnapshots.delete(mapKey);
    }

    captureAbilitySnapshot(charId, featureName) {
        if (!this.emitSteps || !featureName) return;
        let snapshotId = this.snapshotCurrentState(null);
        this.activeAbilitySnapshots.set(`${charId}|${featureName}`, snapshotId);
    }

    clearAbilitySnapshot(charId, featureName) {
        if (!this.emitSteps || !featureName) return;
        this.activeAbilitySnapshots.delete(`${charId}|${featureName}`);
    }

    onCast(ev) {
        for (const entry of this.adapters) {
            if (typeof entry.instance.onCast === 'function') {
                entry.instance.onCast(ev);
            }
        }
    }

    onModifier(ev) {
        for (const entry of this.adapters) {
            let modMap = entry.modByAbility.get(ev.ability);
            if (modMap) {
                let fn = (ev.modName && modMap.byName.get(ev.modName)) || modMap.byLocal.get(ev.mod);
                if (fn) fn(ev.act, ev);
            }
            if (typeof entry.instance.onModifier === 'function') {
                entry.instance.onModifier(ev);
            }
        }
    }

    onGlobalValue(ev) {
        for (const entry of this.adapters) {
            for (const mapKey of [ev.ability, '*']) {
                let keyMap = entry.gfvByAbility.get(mapKey);
                if (!keyMap) continue;
                let fn = keyMap.get(ev.key);
                if (fn) fn(ev.act === 'clr' ? null : ev.val, ev);
            }
            if (typeof entry.instance.onGlobalValue === 'function') {
                entry.instance.onGlobalValue(ev);
            }
        }
    }

    /**
     * Allow per-object adapters to override or disambiguate the default
     * feature produced by FeatureLookup.
     *
     * @param {Object} hit resolved hit event (with charId added)
     * @param {string|null} defaultFeature
     * @param {Object} features FeatureLookup instance
     * @param {CalcSet} member
     * @returns {string|null}
     */
    resolveHit(hit, defaultFeature, features, member) {
        let feature = defaultFeature;
        for (const entry of this.adapters) {
            if (typeof entry.instance.resolveHit !== 'function') continue;
            let next = entry.instance.resolveHit(hit, feature, features, member);
            if (next && features.has(member, next)) {
                feature = next;
            }
        }
        return feature;
    }

    // Targets can differ even on consecutive hits at the same timestamp. Keep
    // these overrides off currentCond so they never leak into a later cast.
    appendEnemyAuras(hit, overrides) {
        if (!hit.auras && typeof hit.cryoAura !== 'boolean' && typeof hit.frozenAura !== 'boolean') return;
        const enemy = this.team.enemy;
        const add = (name, value) => {
            const cond = DB.Conditions.Enemy.find(c => c.getName() === name);
            overrides.push({
                type: 'condition', subtype: 'enemy', itemId: enemy.object?.getId() || 0,
                conditionId: cond.getId(), value: normalizeConditionValue(cond, value),
            });
        };
        if (hit.auras) {
            add('common.enemy_status', hit.auras.elements);
            add('enemy_frozen', hit.auras.frozen);
            add('enemy_burning', hit.auras.burning);
            return;
        }
        if (hit.cryoAura === true || hit.frozenAura === true) {
            add('common.enemy_status', 'cryo');
        } else if (hit.cryoAura === false && hit.frozenAura === false) {
            // A negative observation says nothing about other elements.
            const status = enemy.getSettings()['common.enemy_status'];
            if (!status || status === 'cryo') add('common.enemy_status', '');
        }
        if (typeof hit.frozenAura === 'boolean') add('enemy_frozen', hit.frozenAura);
    }

    /**
     * Flush pending conditions/switches and append the imported hit item, then
     * notify adapters via `onHitAfter`.
     *
     * @param {Object} hit resolved hit event
     * @param {Object} item {type: 'feature', charId, feature, count: 1, reaction}
     */
    recordHit(hit, item) {
        let hitInfo = Object.assign({charId: item.charId}, hit);
        for (const entry of this.adapters) {
            if (typeof entry.instance.onHitBefore === 'function') {
                entry.instance.onHitBefore(hitInfo, item.feature);
            }
        }

        if (this.emitSteps) {
            // Update telemetry counts (number of condition/switch transitions observed across hits).
            if (this.currentSwitch && this.currentSwitch !== this.lastEmittedSwitch) {
                ++this.switchCount;
                this.lastEmittedSwitch = this.currentSwitch;
            }
            for (const [key, step] of this.currentCond.entries()) {
                if (this.lastEmittedCond.get(key) !== step.value) {
                    ++this.conditionCount;
                    this.lastEmittedCond.set(key, step.value);
                }
            }

            let overrides = this.buildCurrentOverrides();
            this.appendEnemyAuras(hit, overrides);
            if (overrides.length) {
                item.overrides = overrides;
            }

            let effectSnapshots = this.buildActiveEffectSnapshots();
            if (effectSnapshots.length) {
                item.effectSnapshots = effectSnapshots;
            }

            let castSnapId = this.activeAbilitySnapshots.get(`${item.charId}|${item.feature}`);
            if (castSnapId) {
                item.castSnapshotId = castSnapId;
            }

            this.items.push(item);
        }

        for (const entry of this.adapters) {
            if (typeof entry.instance.onHitAfter === 'function') {
                entry.instance.onHitAfter(hitInfo, item.feature);
            }
        }
    }

    /**
     * Return finalized hit items (with per-hit overrides & snapshot refs).
     */
    getItems() {
        return this.items;
    }

    /**
     * Return only snapshots referenced directly or transitively by recorded hits.
     */
    getSnapshots() {
        let used = new Set();
        for (const item of this.items) {
            if (item.castSnapshotId) used.add(item.castSnapshotId);
            for (const ref of item.effectSnapshots || []) {
                if (ref.snapshotId) used.add(ref.snapshotId);
            }
        }
        let grew = true;
        while (grew) {
            grew = false;
            for (const snap of this.snapshots) {
                if (!used.has(snap.id)) continue;
                for (const ref of snap.effectSnapshots || []) {
                    if (ref.snapshotId && !used.has(ref.snapshotId)) {
                        used.add(ref.snapshotId);
                        grew = true;
                    }
                }
            }
        }
        let kept = this.snapshots.filter((snap) => used.has(snap.id));
        this.snapshotCount = kept.length;
        return kept;
    }
}

function canonicalSnapshotKey(overrides, effectSnapshots) {
    let parts = [];
    for (const step of overrides || []) {
        if (step.type === 'action') {
            parts.push(`a:${step.action}:${step.charId || 0}`);
        } else if (step.type === 'condition') {
            parts.push(`c:${step.subtype}:${step.charId || 0}:${step.object || ''}:${step.itemId || 0}:${step.conditionId || 0}:${step.receiverId || 0}:${step.value}`);
        }
    }
    let eff = [];
    for (const ref of effectSnapshots || []) {
        eff.push(`e:${ref.charId || 0}:${ref.object || ''}:${ref.itemId || 0}:${ref.effectKey || ''}:${ref.snapshotId || 0}`);
    }
    return `${parts.join(';')}|${eff.join(';')}`;
}
