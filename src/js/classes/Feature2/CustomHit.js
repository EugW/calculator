import {
    CUSTOM_HIT_MAX_MULTIPLIERS,
    CustomHit,
    DAMAGE_TYPES,
    ELEMENTS,
    createDefaultMultiplier,
    getDefaultElementForFormula,
    getScalingStatMeta,
    normalizeMultiplier,
} from "../CustomHit";
import { FeatureResult } from "../FeatureResult";
import { makeStatItem, makeStatTotalItem } from "./Compile/Helpers";
import {
    CBaseDamage,
    CDivide,
    CFlatDamage,
    CMax,
    CMin,
    CMulti,
    CMultiplierBonus,
    CMultiplierDefence,
    CMultiplierResistance,
    CReactionBase,
    CReactionBaseBonus,
    CResistanceValue,
    CSubtract,
    CSum,
    CSumPlusOne,
    CValueCap,
} from "./Compile/Types/Block";
import { CCritDmg, CCritRate, CDamage } from "./Compile/Types/Damage";
import { CConst } from "./Compile/Types/Item";
import { FeatureCompiler } from "./Compiler";
import { FeatureDamage } from "./Damage";
import { FeatureDamageChargedAimed } from "./Damage/Charged/Aimed";
import { FeatureDamageMultihit } from "./Damage/Multihit";
import { FeatureDamageStellarConduct } from "./Damage/StellarConduct";
import { FeatureDamageStellarSwirl } from "./Damage/StellarSwirl";
import { FeatureMultiplier } from "./Multiplier";
import { FeatureMultiplierStatic } from "./Multiplier/Static";
import { FeatureReactionLunarBloomLike } from "./Reaction/Transformative/Lunar/BloomLike";
import { FeatureReactionLunarChargedLike } from "./Reaction/Transformative/Lunar/ChargedLike";
import { FeatureReactionLunarCrystallizeLike } from "./Reaction/Transformative/Lunar/CrystallizeLike";
import { enemyStatName } from "../Team/EnemyStats";
import { enemyScope } from "../Team/Scope";

const BONUS_STAT_BASES = {
    atk_bonus: 'atk',
    hp_bonus: 'hp',
    def_bonus: 'def',
};

export function buildCustomScalingExpr(statKey, stats, normalized) {
    let meta = getScalingStatMeta(statKey);
    if (!meta || statKey === 'flat') {
        return new CConst({ value: 0 });
    }

    let expr;
    if (BONUS_STAT_BASES[statKey]) {
        let baseKey = BONUS_STAT_BASES[statKey];
        expr = new CSum([
            new CMulti([
                makeStatItem(baseKey + '_base', stats),
                makeStatItem(baseKey + '_percent', stats),
            ]),
            makeStatItem(baseKey, stats),
        ], { comment: statKey });
    } else if (statKey.indexOf('*') >= 0) {
        expr = makeStatTotalItem(statKey.replace('*', ''), stats);
    } else {
        expr = makeStatItem(statKey, stats);
    }

    if (normalized && meta.isPercent) {
        return new CMulti([
            expr,
            new CConst({ value: 100 }),
        ], { comment: statKey.replace('*', '') });
    }

    return expr;
}

export class FeatureMultiplierCustom extends FeatureMultiplier {
    constructor(params) {
        super({
            scaling: params.term.scaling === 'flat' ? 'atk*' : params.term.scaling,
            source: 'custom',
        });

        this.term = params.term;
        this.baseMultiplier = params.baseMultiplier !== undefined ? params.baseMultiplier : 100;
        this.lunarScalingStat = params.lunarScalingStat || '';
    }

    getTree(data) {
        let term = this.term;
        let core;

        if (term.scaling === 'flat') {
            core = new CConst({ value: term.value, comment: 'custom_flat' });
            if (term.multiplyStat) {
                core = new CMulti([
                    core,
                    buildCustomScalingExpr(term.multiplyStat, data.stats, false),
                ]);
            }
        } else {
            let primary = buildCustomScalingExpr(term.scaling, data.stats, true);

            if (term.exceedStatValue > 0) {
                primary = new CMax([
                    new CSubtract([
                        primary,
                        new CConst({ value: term.exceedStatValue, comment: 'custom_threshold' }),
                    ]),
                    new CConst({ value: 0 }),
                ]);
            }

            let items = [
                new CConst({
                    value: term.value / 100,
                    percent: true,
                    comment: 'custom',
                }),
                primary,
            ];

            if (term.multiplyStat) {
                items.push(buildCustomScalingExpr(term.multiplyStat, data.stats, false));
            }

            core = new CMulti(items);
        }

        if (term.capValue > 0) {
            core = new CValueCap([core], {
                value: new CConst({ value: term.capValue, comment: 'custom_cap' }),
            });
        }

        let extraFactors = [];
        if (this.baseMultiplier !== 100) {
            extraFactors.push(new CConst({
                value: this.baseMultiplier / 100,
                percent: true,
                comment: 'custom_base_multi',
            }));
        }

        if (this.lunarScalingStat) {
            extraFactors.push(new CSumPlusOne([
                makeStatItem(this.lunarScalingStat, data.stats),
            ], {
                percent: true,
                comment: this.lunarScalingStat,
            }));
        }

        if (extraFactors.length > 0) {
            return new CMulti([core, ...extraFactors]);
        }

        return core;
    }
}

export function evaluateCustomTermPreview(term, baseMultiplier, buildData) {
    if (!term || !buildData) return 0;

    let localData = buildData.clone();
    localData.applyPostEffects();

    let mult = new FeatureMultiplierCustom({
        term,
        baseMultiplier: baseMultiplier !== undefined ? baseMultiplier : 100,
    });
    let tree = mult.getTree(localData);
    let compiler = new FeatureCompiler(new CDamage([tree], {
        critRate: new CCritRate([new CConst({ value: 0 })]),
        critDmg: new CCritDmg([new CConst({ value: 0 })]),
    }));
    localData.stats.ensure(compiler.usedStats);
    compiler.prepare(localData, { dontProcessTree: 1 });
    compiler.compile({ dontProcessTree: 1 });
    let [normal] = compiler.execute(localData);
    return Number.isFinite(normal) ? normal : 0;
}

function buildCustomMultipliers(config, lunarScalingStat) {
    return config.multipliers.map((term) => new FeatureMultiplierCustom({
        term,
        baseMultiplier: config.baseMultiplier,
        lunarScalingStat,
    }));
}

function isReactionFlatMultiplier(item) {
    return !!(item.target && Array.isArray(item.target.options) && item.target.options.includes('reaction_flat'));
}

function withCustomHitCommon(BaseClass) {
    return class extends BaseClass {
        isCustomHit() {
            return true;
        }

        getCustomHitId() {
            return this.customConfig.id;
        }

        getCustomTitle() {
            return this.customConfig.title;
        }

        isRawTitle() {
            return true;
        }

        getDisplayTitle(lang) {
            return this.customConfig.getDisplayTitle(lang);
        }

        getCustomResShred() {
            return this.customConfig.bonusResShred || 0;
        }

        getDefaultStatsCritRate(data) {
            let element = this.getElement(data);
            let result = ['crit_rate_base', 'crit_rate', 'crit_rate_enemy', 'crit_rate_' + element];
            let damageType = this.getDamageType(data);

            if (damageType && damageType !== 'none') {
                result.push('crit_rate_' + damageType);
                result.push('crit_rate_' + element + '_' + damageType);
            }

            if (this.critRateBonuses.length) {
                result = result.concat(this.critRateBonuses);
            }

            return result;
        }

        getDefaultStatsCritDamage(data) {
            let element = this.getElement(data);
            let result = ['crit_dmg_base', 'crit_dmg', 'crit_dmg_' + element];
            let damageType = this.getDamageType(data);

            if (damageType && damageType !== 'none') {
                result.push('crit_dmg_' + damageType);
                result.push('crit_dmg_' + element + '_' + damageType);
            }

            if (this.critDamageBonuses.length) {
                result = result.concat(this.critDamageBonuses);
            }

            return result;
        }

        getCritRateBlock(data) {
            let config = this.customConfig;
            if (!config.canCrit) {
                return new CCritRate([new CConst({ value: 0 })]);
            }

            if (
                config.alwaysCrit
                || (config.formulaType === 'damage' && config.damageType === 'charged' && config.weakSpotShot && enemyScope(data.settings).enemy_weak_shot)
            ) {
                return new CCritRate([new CConst({ value: 1 })]);
            }

            let items = this.getStatsCritRate(data).map((stat) => makeStatItem(stat, data.stats));
            if (config.bonusCritRate) {
                items.push(new CConst({
                    value: config.bonusCritRate / 100,
                    percent: true,
                    comment: 'custom_bonus',
                }));
            }
            if (items.length === 0) {
                items = [new CConst({ value: 0 })];
            }
            return new CCritRate(items);
        }

        getCritDmgBlock(data) {
            let config = this.customConfig;
            if (!config.canCrit) {
                return new CCritDmg([new CConst({ value: 0 })]);
            }

            let items = this.getStatsCritDamage(data).map((stat) => makeStatItem(stat, data.stats));
            if (config.bonusCritDmg) {
                items.push(new CConst({
                    value: config.bonusCritDmg / 100,
                    percent: true,
                    comment: 'custom_bonus',
                }));
            }
            if (items.length === 0) {
                items = [new CConst({ value: 0 })];
            }
            return new CCritDmg(items);
        }

        getResistanceMultiplier(data) {
            let items = [
                makeStatItem(enemyStatName('enemy_res_' + this.getElement(data)), data.stats),
            ];

            if (this.customConfig.bonusResShred) {
                items.push(new CConst({
                    value: -this.customConfig.bonusResShred / 100,
                    comment: 'custom_res_shred',
                    percent: true,
                }));
            }

            return new CResistanceValue(items, { percent: true });
        }

        getResult(data, compiler) {
            if (!this.checkConditions(data)) {
                return {};
            }

            compiler ||= this.getCompiled(data);
            let [normal, crit, average] = compiler.execute(data);

            return {
                [this.getName()]: new FeatureResult({
                    icon: this.icon || this.getElement(data),
                    element: this.getElement(data),
                    isDamage: this.isDamage(),
                    nameStyle: this.getNameStyle(data),
                    normal: normal,
                    crit: crit,
                    average: average,
                    isReacted: compiler.isReacted,
                    format: this.format,
                    digits: this.digits,
                    damageType: this.damageType,
                    noCritValues: !this.customConfig.canCrit,
                    customTitle: this.customConfig.title,
                    customHitId: this.customConfig.id,
                    isRawTitle: true,
                }),
            };
        }
    };
}

class FeatureCustomDamage extends withCustomHitCommon(FeatureDamage) {
    constructor(config) {
        let tags = [];
        if (config.damageType === 'plunge' && config.plungeShockwave) {
            tags.push('plunge_shockwave');
        }

        super({
            category: 'custom',
            name: 'hit_' + config.id,
            damageType: config.damageType || 'none',
            element: config.element === 'char' ? 'phys' : config.element,
            elementSetting: config.element === 'char' ? 'char_element' : '',
            allowInfusion: config.element === 'phys' && !!config.allowInfusion,
            cannotReact: config.reactionMode === 'none',
            tags,
            multipliers: buildCustomMultipliers(config, ''),
        });

        this.customConfig = config;
        this.noCritValues = !config.canCrit;
    }

    getEffectiveData(data) {
        let mode = this.customConfig.reactionMode;
        if (mode === 'none') {
            if (data.settings.reaction) {
                let cloned = data.clone();
                cloned.settings.reaction = '';
                return cloned;
            }
            return data;
        }

        if (['vaporize', 'melt', 'quicken'].includes(mode) && !data.settings.reaction) {
            let cloned = data.clone();
            cloned.settings.reaction = mode;
            return cloned;
        }

        return data;
    }

    getStatsDmgBonus(data) {
        let element = this.getElement(data);
        let damageType = this.getDamageType(data);
        let result = ['dmg_all', 'dmg_' + element + '*'];

        if (damageType && damageType !== 'none') {
            result.push('dmg_' + damageType);
            result.push('dmg_' + damageType + '_' + element);
        }

        if (damageType === 'charged') {
            result.push('dmg_charged_enemy');
        }

        if (damageType === 'plunge' && this.customConfig.plungeShockwave) {
            result.push('dmg_plunge_shockwave');
        }

        if (this.damageBonuses.length) {
            result = result.concat(this.damageBonuses);
        }

        return result;
    }

    getDmgBonusMultiplier(data) {
        let items = this.getStatsDmgBonus(data).map((stat) => makeStatItem(stat, data.stats));
        if (this.customConfig.bonusDmg) {
            items.push(new CConst({
                value: this.customConfig.bonusDmg / 100,
                percent: true,
                comment: 'custom_bonus',
            }));
        }
        return new CMultiplierBonus(items);
    }

    getDefenceLevelMultiplier(data) {
        let source = new CSum([
            new CConst({ value: 100 }),
            new CConst({ value: data.settings.char_level, comment: 'char_level' }),
        ]);
        let target = new CSum([
            new CConst({ value: 100 }),
            new CConst({ value: enemyScope(data.settings).enemy_level, comment: 'enemy_level' }),
        ]);

        let defIgnoreItems = this.getStatsDefIgnore(data).map((stat) => makeStatItem(stat, data.stats));
        if (this.customConfig.bonusDefIgnore) {
            defIgnoreItems.push(new CConst({
                value: this.customConfig.bonusDefIgnore / 100,
                percent: true,
                comment: 'custom_def_ignore',
            }));
        }

        return new CDivide([
            source,
            new CSum([
                new CMulti([
                    target,
                    new CSubtract([
                        new CConst({ value: 1 }),
                        new CMin([
                            makeStatItem(enemyStatName('enemy_def_reduce'), data.stats),
                            new CConst({ value: 0.9, comment: 'def_reduce_cap' }),
                        ]),
                    ]),
                    new CSubtract([
                        new CConst({ value: 1 }),
                        new CMin([
                            new CSum(defIgnoreItems),
                            new CConst({ value: 1, comment: 'def_ignore_cap' }),
                        ]),
                    ]),
                ]),
                source,
            ]),
        ], { percent: true });
    }

    getMultipliers(data) {
        let multipliers = [];
        for (let item of this.multipliers) {
            if (!item.isActive(data)) continue;
            multipliers.push(item);
        }

        let includeExternal = this.customConfig.includeExternalBuffs;
        for (let item of data.multipliers) {
            let isReactionFlat = isReactionFlatMultiplier(item);
            if (isReactionFlat && this.cannotReact) continue;
            if (!includeExternal && !isReactionFlat) continue;
            if (!item.isActive(data)) continue;
            if (!item.isMatchFeature(this, data)) continue;
            multipliers.push(item);
        }

        return multipliers;
    }

    getCompiled(data, opts) {
        if (this.compiled) {
            return this.compiled;
        }

        let effectiveData = this.getEffectiveData(data);
        opts = Object.assign({ dontProcessTree: 1 }, opts);
        let tree = this.getTree(effectiveData);
        let postItems = this.getActivePostEffectsTree(effectiveData);

        let compiler = new FeatureCompiler(tree, postItems);
        if (effectiveData.settings.reaction) {
            compiler.checkForReaction();
        }

        data.stats.ensure(compiler.usedStats);
        data.stats.ensure(compiler.assignedStats);
        if (effectiveData !== data) {
            effectiveData.stats.ensure(compiler.usedStats);
            effectiveData.stats.ensure(compiler.assignedStats);
        }
        compiler.prepare(effectiveData, opts);
        compiler.compile(opts);

        return compiler;
    }

    getTree(data) {
        let effectiveData = this.getEffectiveData(data);
        let multipliers = this.getMultipliers(effectiveData);

        let items = [
            new CBaseDamage(
                multipliers.map((i) => i.getTree(effectiveData))
            ),
            this.getDmgBonusMultiplier(effectiveData),
        ];

        if (!this.customConfig.ignoreRes) {
            items.push(new CMultiplierResistance([this.getResistanceMultiplier(effectiveData)]));
        }

        if (!this.customConfig.ignoreDef) {
            items.push(new CMultiplierDefence([this.getDefenceLevelMultiplier(effectiveData)], {
                percent: true,
            }));
        }

        let reactionItems = this.getReactionMultipliers(effectiveData);
        if (reactionItems.length) {
            for (let item of reactionItems) {
                items.push(item);
            }
        }

        let dmgOpts = {
            critRate: this.getCritRateBlock(effectiveData),
            critDmg: this.getCritDmgBlock(effectiveData),
        };

        if (effectiveData.settings.weapon_royal_avg_crit_rate && this.customConfig.canCrit && !this.customConfig.alwaysCrit) {
            dmgOpts.royalCrit = makeStatItem('royal_crit_rate', effectiveData.stats);
        }

        return new CDamage(items, dmgOpts);
    }
}

function makeCustomLunarClass(BaseClass, lunarMultiStat, specialStat, specialComment, includeDmgBonusBlock) {
    return class extends withCustomHitCommon(BaseClass) {
        constructor(config) {
            super({
                category: 'custom',
                name: 'hit_' + config.id,
                element: config.element === 'char' ? 'phys' : config.element,
                elementSetting: config.element === 'char' ? 'char_element' : '',
                multipliers: buildCustomMultipliers(config, lunarMultiStat),
            });

            this.customConfig = config;
            this.noCritValues = !config.canCrit;
        }

        getReactionBonuses(data) {
            let items = this.getStatsReactionBonus().map((stat) => makeStatItem(stat, data.stats));
            if (this.customConfig.bonusDmg) {
                items.push(new CConst({
                    value: this.customConfig.bonusDmg / 100,
                    percent: true,
                    comment: 'custom_bonus',
                }));
            }
            return new CSum(items);
        }

        getTree(data) {
            let multipliers = this.getReactionBaseMultipliers(data);

            if (this.customConfig.includeExternalBuffs) {
                for (let item of data.multipliers) {
                    if (item.isMatchOption('reaction_flat')) continue;
                    if (!item.isActive(data)) continue;
                    if (!item.isMatchFeature(this, data)) continue;
                    multipliers.push(item);
                }
            }

            let baseItems = [
                new CBaseDamage(
                    multipliers.map((i) => i.getTree(data))
                ),
            ];

            if (includeDmgBonusBlock) {
                baseItems.push(
                    new CMultiplierBonus(
                        this.getStatsDmgBonus(data).map((stat) => makeStatItem(stat, data.stats))
                    )
                );
            }

            baseItems.push(...this.getMultiplierReaction(data));

            let base = new CReactionBase(baseItems, { group: true });

            if (this.customConfig.includeExternalBuffs) {
                let bonusMulti = this.getReactionBonusMultipliers(data);
                if (bonusMulti.length) {
                    base = new CReactionBaseBonus([
                        base,
                        new CFlatDamage(
                            bonusMulti.map((i) => i.getTree(data))
                        ),
                    ], { group: true });
                }
            }

            let elevationItems = [
                makeStatItem('dmg_lunar_special', data.stats),
                makeStatItem(specialStat, data.stats),
            ];
            if (this.customConfig.bonusElevation) {
                elevationItems.push(new CConst({
                    value: this.customConfig.bonusElevation / 100,
                    percent: true,
                    comment: 'custom_elevation',
                }));
            }

            base = new CMulti([
                base,
                new CSumPlusOne(elevationItems, { percent: true, comment: specialComment }),
            ], { group: true });

            let items = [base];
            if (!this.customConfig.ignoreRes) {
                items.push(new CMultiplierResistance([this.getResistanceMultiplier(data)]));
            }

            let reactionItems = this.getReactionMultipliers(data);
            if (reactionItems.length) {
                for (let item of reactionItems) {
                    items.push(item);
                }
            }

            return new CDamage(items, {
                critRate: this.getCritRateBlock(data),
                critDmg: this.getCritDmgBlock(data),
            });
        }
    };
}

const FeatureCustomLunarCharged = makeCustomLunarClass(
    FeatureReactionLunarChargedLike,
    'lunarcharged_multi',
    'dmg_lunarcharged_special',
    'lunarcharged_special',
    false,
);

const FeatureCustomLunarBloom = makeCustomLunarClass(
    FeatureReactionLunarBloomLike,
    'lunarbloom_multi',
    'dmg_lunarbloom_special',
    'lunarbloom_special',
    true,
);

const FeatureCustomLunarCrystallize = makeCustomLunarClass(
    FeatureReactionLunarCrystallizeLike,
    'lunarcrystallize_multi',
    'dmg_lunarcrystallize_special',
    'lunarcrystallize_special',
    false,
);

function makeCustomStellarClass(BaseClass) {
    return class extends withCustomHitCommon(BaseClass) {
        constructor(config) {
            super({
                category: 'custom',
                name: 'hit_' + config.id,
                element: config.element === 'char' ? 'phys' : config.element,
                elementSetting: config.element === 'char' ? 'char_element' : '',
                multipliers: buildCustomMultipliers(config, ''),
            });

            this.customConfig = config;
            this.noCritValues = !config.canCrit;
        }

        getTree(data) {
            let Multiplier = this.getStellarMultiplierClass();
            let multipliers = this.getBaseMultipliers(data);

            if (this.customConfig.includeExternalBuffs) {
                for (let item of data.multipliers) {
                    if (this.isFlatDamageMultiplier(item)) continue;
                    if (!item.isActive(data)) continue;
                    if (!item.isMatchFeature(this, data)) continue;
                    multipliers.push(item);
                }
            }

            let dmgBonus = Multiplier.damageBonusMultiplier(data, this.damageBonuses);
            if (this.customConfig.bonusDmg) {
                dmgBonus.items.push(new CConst({
                    value: this.customConfig.bonusDmg / 100,
                    percent: true,
                    comment: 'custom_bonus',
                }));
            }

            let base = new CMulti([
                Multiplier.baseMultiplier(data),
                new CBaseDamage(
                    multipliers.map((item) => item.getTree(data))
                ),
                Multiplier.baseBonusMultiplier(data),
                dmgBonus,
            ], { group: true });

            if (this.customConfig.includeExternalBuffs) {
                let flatMultipliers = this.getFlatDamageMultipliers(data);
                if (flatMultipliers.length) {
                    base = new CSum([
                        base,
                        new CFlatDamage(
                            flatMultipliers.map((item) => item.getTree(data))
                        ),
                    ], { group: true });
                }
            }

            let elevation = Multiplier.elevationMultiplier(data);
            if (this.customConfig.bonusElevation) {
                elevation.items.push(new CConst({
                    value: this.customConfig.bonusElevation / 100,
                    percent: true,
                    comment: 'custom_elevation',
                }));
            }

            let postFlatItems = [base];
            if (!this.customConfig.ignoreRes) {
                postFlatItems.push(new CMultiplierResistance([this.getResistanceMultiplier(data)]));
            }
            postFlatItems.push(elevation);

            base = new CMulti(postFlatItems, { group: true });

            return new CDamage([base], {
                critRate: this.getCritRateBlock(data),
                critDmg: this.getCritDmgBlock(data),
            });
        }
    };
}

const FeatureCustomStellarConduct = makeCustomStellarClass(FeatureDamageStellarConduct);
const FeatureCustomStellarSwirl = makeCustomStellarClass(FeatureDamageStellarSwirl);

export function createCustomHitFeature(config) {
    if (config.formulaType === 'lunar_charged') {
        return new FeatureCustomLunarCharged(config);
    }
    if (config.formulaType === 'lunar_bloom') {
        return new FeatureCustomLunarBloom(config);
    }
    if (config.formulaType === 'lunar_crystallize') {
        return new FeatureCustomLunarCrystallize(config);
    }
    if (config.formulaType === 'stellar_conduct') {
        return new FeatureCustomStellarConduct(config);
    }
    if (config.formulaType === 'stellar_swirl') {
        return new FeatureCustomStellarSwirl(config);
    }
    return new FeatureCustomDamage(config);
}

const VALID_DAMAGE_TYPES = new Set(DAMAGE_TYPES.map((item) => item.key));
const VALID_ELEMENTS = new Set(ELEMENTS.map((item) => item.key));

export function createCustomHitFromFeature(feature, buildData, id, lang) {
    if (!feature || !buildData) {
        return new CustomHit({ id });
    }

    let tags = feature.getTags ? feature.getTags() : [];
    let rawDamageType = feature.getDamageType ? feature.getDamageType(buildData) : '';
    let formulaType = 'damage';

    if (rawDamageType === 'lunardirect') {
        if (tags.includes('lunarcharged_reaction')) {
            formulaType = 'lunar_charged';
        } else if (tags.includes('lunarbloom_reaction')) {
            formulaType = 'lunar_bloom';
        } else if (tags.includes('lunarcrystallize_reaction')) {
            formulaType = 'lunar_crystallize';
        }
    } else if (rawDamageType === 'stellarconduct') {
        formulaType = 'stellar_conduct';
    } else if (rawDamageType === 'stellarswirl') {
        formulaType = 'stellar_swirl';
    }

    let damageType = VALID_DAMAGE_TYPES.has(rawDamageType) ? rawDamageType : 'none';
    let rawElement = feature.getElement ? feature.getElement(buildData) : '';
    let element = VALID_ELEMENTS.has(rawElement) ? rawElement : getDefaultElementForFormula(formulaType);

    let sourceMultipliers = [];
    if (feature instanceof FeatureDamageMultihit && Array.isArray(feature.items) && feature.items.length > 0) {
        sourceMultipliers = feature.items[0].multipliers || [];
    } else if (Array.isArray(feature.multipliers)) {
        sourceMultipliers = feature.multipliers;
    }

    let multipliers = [];
    for (let item of sourceMultipliers) {
        if (item.isActive && !item.isActive(buildData)) continue;
        if (multipliers.length >= CUSTOM_HIT_MAX_MULTIPLIERS) break;

        if (item instanceof FeatureMultiplierStatic) {
            multipliers.push(normalizeMultiplier({
                scaling: 'flat',
                value: item.getValue(buildData) * 100,
            }));
            continue;
        }

        let statKey = getScalingStatMeta(item.scaling) ? item.scaling : 'atk*';
        let val = item.getValue ? item.getValue(buildData) * 100 : 100;
        let capValue = item.capValue ? item.capValue.getValue(item.getLevel(buildData)) : 0;

        multipliers.push(normalizeMultiplier({
            scaling: statKey,
            value: val,
            exceedStatValue: item.exceedStatValue || 0,
            capValue: capValue || 0,
        }));
    }

    if (multipliers.length === 0) {
        multipliers.push(createDefaultMultiplier());
    }

    let title = '';
    if (feature.isCustomHit && feature.isCustomHit() && feature.customConfig) {
        title = feature.customConfig.title || '';
    } else if (lang) {
        let key = feature.title || ('feature_' + feature.getName());
        let translated = lang.get(key);
        if (translated && translated !== key) {
            title = String(translated).replace(/<[^>]*>/g, '').trim();
        }
    }

    return new CustomHit({
        id,
        title,
        formulaType,
        damageType,
        element,
        multipliers,
        baseMultiplier: 100,
        reactionMode: feature.cannotReact ? 'none' : 'context',
        canCrit: !feature.noCritValues,
        alwaysCrit: false,
        allowInfusion: !!feature.allowInfusion,
        plungeShockwave: tags.includes('plunge_shockwave'),
        weakSpotShot: feature instanceof FeatureDamageChargedAimed,
        includeExternalBuffs: true,
        ignoreDef: false,
        ignoreRes: false,
    });
}
