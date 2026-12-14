export const CUSTOM_HIT_MAX_TITLE_LENGTH = 48;
export const CUSTOM_HIT_MAX_MULTIPLIERS = 8;
export const CUSTOM_HIT_FEATURE_PREFIX = 'custom.hit_';

const CUSTOM_HIT_SERIALIZE_VERSION = 1;

export const FORMULA_TYPES = [
    { key: 'damage', id: 1 },
    { key: 'lunar_charged', id: 2 },
    { key: 'lunar_bloom', id: 3 },
    { key: 'lunar_crystallize', id: 4 },
    { key: 'stellar_conduct', id: 5 },
    { key: 'stellar_swirl', id: 6 },
];

export const DAMAGE_TYPES = [
    { key: 'normal', id: 1 },
    { key: 'charged', id: 2 },
    { key: 'plunge', id: 3 },
    { key: 'skill', id: 4 },
    { key: 'burst', id: 5 },
    { key: 'none', id: 6 },
];

export const ELEMENTS = [
    { key: 'char', id: 0 },
    { key: 'phys', id: 1 },
    { key: 'pyro', id: 2 },
    { key: 'hydro', id: 3 },
    { key: 'cryo', id: 4 },
    { key: 'electro', id: 5 },
    { key: 'anemo', id: 6 },
    { key: 'geo', id: 7 },
    { key: 'dendro', id: 8 },
];

export const REACTION_MODES = [
    { key: 'context', id: 0 },
    { key: 'none', id: 1 },
    { key: 'vaporize', id: 2 },
    { key: 'melt', id: 3 },
    { key: 'quicken', id: 4 },
];

export const SCALING_STATS = [
    // Primary / Flat
    { key: 'atk*', id: 1, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'hp*', id: 2, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'def*', id: 3, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'mastery*', id: 4, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'atk_base', id: 5, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'hp_base', id: 6, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'def_base', id: 7, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'atk_bonus', id: 8, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'hp_bonus', id: 9, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'def_bonus', id: 10, group: 'primary', isPercent: false, allowSecondary: true },
    { key: 'flat', id: 11, group: 'primary', isPercent: false, allowSecondary: false },

    // Secondary %
    { key: 'recharge*', id: 12, group: 'secondary', isPercent: true, allowSecondary: true },
    { key: 'crit_rate*', id: 13, group: 'secondary', isPercent: true, allowSecondary: true },
    { key: 'crit_dmg*', id: 14, group: 'secondary', isPercent: true, allowSecondary: true },
    { key: 'healing*', id: 15, group: 'secondary', isPercent: true, allowSecondary: true },
    { key: 'healing_recv*', id: 16, group: 'secondary', isPercent: true, allowSecondary: true },
    { key: 'shield*', id: 17, group: 'secondary', isPercent: true, allowSecondary: true },
    { key: 'bond_of_life', id: 18, group: 'secondary', isPercent: true, allowSecondary: true },

    // DMG Bonus %
    { key: 'dmg_all', id: 19, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_normal', id: 20, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_charged', id: 21, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_plunge', id: 22, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_skill', id: 23, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_burst', id: 24, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_pyro*', id: 25, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_hydro*', id: 26, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_cryo*', id: 27, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_electro*', id: 28, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_anemo*', id: 29, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_geo*', id: 30, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_dendro*', id: 31, group: 'damage', isPercent: true, allowSecondary: true },
    { key: 'dmg_phys*', id: 32, group: 'damage', isPercent: true, allowSecondary: true },
];

const FORMULA_BY_KEY = indexBy(FORMULA_TYPES, 'key');
const FORMULA_BY_ID = indexBy(FORMULA_TYPES, 'id');
const DAMAGE_TYPE_BY_KEY = indexBy(DAMAGE_TYPES, 'key');
const DAMAGE_TYPE_BY_ID = indexBy(DAMAGE_TYPES, 'id');
const ELEMENT_BY_KEY = indexBy(ELEMENTS, 'key');
const ELEMENT_BY_ID = indexBy(ELEMENTS, 'id');
const REACTION_MODE_BY_KEY = indexBy(REACTION_MODES, 'key');
const REACTION_MODE_BY_ID = indexBy(REACTION_MODES, 'id');
const SCALING_BY_KEY = indexBy(SCALING_STATS, 'key');
const SCALING_BY_ID = indexBy(SCALING_STATS, 'id');

const FLAG_CAN_CRIT = 1 << 0;
const FLAG_ALWAYS_CRIT = 1 << 1;
const FLAG_ALLOW_INFUSION = 1 << 2;
const FLAG_PLUNGE_SHOCKWAVE = 1 << 3;
const FLAG_WEAK_SPOT_SHOT = 1 << 4;
const FLAG_INCLUDE_EXTERNAL_BUFFS = 1 << 5;
const FLAG_IGNORE_DEF = 1 << 6;
const FLAG_IGNORE_RES = 1 << 7;

const TERM_FLAG_MULTIPLY_STAT = 1 << 0;
const TERM_FLAG_EXCEED_STAT = 1 << 1;
const TERM_FLAG_CAP_VALUE = 1 << 2;

const BONUS_FIELDS = [
    { key: 'bonusDmg', bit: 1 << 0, min: -10000, max: 10000 },
    { key: 'bonusCritRate', bit: 1 << 1, min: -1000, max: 1000 },
    { key: 'bonusCritDmg', bit: 1 << 2, min: -1000, max: 10000 },
    { key: 'bonusDefIgnore', bit: 1 << 3, min: 0, max: 100 },
    { key: 'bonusResShred', bit: 1 << 4, min: -1000, max: 1000 },
    { key: 'bonusElevation', bit: 1 << 5, min: -1000, max: 10000 },
];

function indexBy(list, prop) {
    let map = {};
    for (let item of list) {
        map[item[prop]] = item;
    }
    return map;
}

export function getScalingStatMeta(key) {
    return SCALING_BY_KEY[key] || null;
}

export function getScalingStatById(id) {
    return SCALING_BY_ID[id] || null;
}

export function isLunarFormulaType(formulaType) {
    return formulaType === 'lunar_charged'
        || formulaType === 'lunar_bloom'
        || formulaType === 'lunar_crystallize';
}

export function isStellarFormulaType(formulaType) {
    return formulaType === 'stellar_conduct' || formulaType === 'stellar_swirl';
}

export function getDefaultElementForFormula(formulaType) {
    if (formulaType === 'lunar_charged') return 'electro';
    if (formulaType === 'lunar_bloom') return 'dendro';
    if (formulaType === 'lunar_crystallize') return 'geo';
    if (formulaType === 'stellar_conduct') return 'cryo';
    if (formulaType === 'stellar_swirl') return 'anemo';
    return 'char';
}

export function isCustomHitFeatureName(name) {
    return typeof name === 'string' && /^custom\.hit_(\d+)$/.test(name);
}

export function parseCustomHitFeatureName(name) {
    if (typeof name !== 'string') return 0;
    let match = /^custom\.hit_(\d+)$/.exec(name);
    if (!match) return 0;
    let id = parseInt(match[1], 10);
    return Number.isInteger(id) && id > 0 ? id : 0;
}

export function createDefaultMultiplier(overrides) {
    return normalizeMultiplier(Object.assign({
        scaling: 'atk*',
        value: 100,
        multiplyStat: '',
        exceedStatValue: 0,
        capValue: 0,
    }, overrides));
}

export function normalizeMultiplier(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};

    let scaling = SCALING_BY_KEY[raw.scaling] ? raw.scaling : 'atk*';
    let value = clampNumber(raw.value, 0, 1000000, 0);
    let multiplyStat = '';
    if (raw.multiplyStat && SCALING_BY_KEY[raw.multiplyStat] && SCALING_BY_KEY[raw.multiplyStat].allowSecondary) {
        multiplyStat = raw.multiplyStat;
    }

    let exceedStatValue = scaling === 'flat' ? 0 : clampNumber(raw.exceedStatValue, 0, 1000000, 0);
    let capValue = clampNumber(raw.capValue, 0, 10000000, 0);

    return {
        scaling,
        value: round2(value),
        multiplyStat,
        exceedStatValue: round2(exceedStatValue),
        capValue: round2(capValue),
    };
}

export class CustomHit {
    constructor(data) {
        data = data && typeof data === 'object' ? data : {};

        this.id = Number.isInteger(data.id) && data.id > 0 ? data.id : 1;
        this.title = sanitizeTitle(data.title);

        this.formulaType = FORMULA_BY_KEY[data.formulaType] ? data.formulaType : 'damage';
        this.damageType = DAMAGE_TYPE_BY_KEY[data.damageType] ? data.damageType : 'skill';
        this.element = ELEMENT_BY_KEY[data.element]
            ? data.element
            : getDefaultElementForFormula(this.formulaType);

        let rawMultipliers = Array.isArray(data.multipliers) && data.multipliers.length > 0
            ? data.multipliers.slice(0, CUSTOM_HIT_MAX_MULTIPLIERS)
            : [createDefaultMultiplier()];
        this.multipliers = rawMultipliers.map((item) => normalizeMultiplier(item));

        this.baseMultiplier = round2(clampNumber(data.baseMultiplier, 0, 100000, 100));

        this.reactionMode = REACTION_MODE_BY_KEY[data.reactionMode] ? data.reactionMode : 'context';
        this.canCrit = data.canCrit !== undefined ? !!data.canCrit : true;
        this.alwaysCrit = !!data.alwaysCrit;
        this.allowInfusion = data.allowInfusion !== undefined
            ? !!data.allowInfusion
            : ['normal', 'charged', 'plunge'].includes(this.damageType);
        this.plungeShockwave = data.plungeShockwave !== undefined ? !!data.plungeShockwave : true;
        this.weakSpotShot = !!data.weakSpotShot;
        this.includeExternalBuffs = data.includeExternalBuffs !== undefined ? !!data.includeExternalBuffs : true;
        this.ignoreDef = !!data.ignoreDef;
        this.ignoreRes = !!data.ignoreRes;

        for (let bonus of BONUS_FIELDS) {
            this[bonus.key] = round2(clampNumber(data[bonus.key], bonus.min, bonus.max, 0));
        }
    }

    getFeatureName() {
        return CUSTOM_HIT_FEATURE_PREFIX + this.id;
    }

    getDisplayTitle(lang) {
        let trimmed = this.title ? this.title.trim() : '';
        if (trimmed) {
            return trimmed;
        }
        let base = lang ? lang.get('custom_hit.default_name') : 'Custom Hit';
        if (!base || base === 'custom_hit.default_name') {
            base = 'Custom Hit';
        }
        return `${base} #${this.id}`;
    }

    clone() {
        return new CustomHit({
            id: this.id,
            title: this.title,
            formulaType: this.formulaType,
            damageType: this.damageType,
            element: this.element,
            multipliers: this.multipliers.map((m) => Object.assign({}, m)),
            baseMultiplier: this.baseMultiplier,
            reactionMode: this.reactionMode,
            canCrit: this.canCrit,
            alwaysCrit: this.alwaysCrit,
            allowInfusion: this.allowInfusion,
            plungeShockwave: this.plungeShockwave,
            weakSpotShot: this.weakSpotShot,
            includeExternalBuffs: this.includeExternalBuffs,
            ignoreDef: this.ignoreDef,
            ignoreRes: this.ignoreRes,
            bonusDmg: this.bonusDmg,
            bonusCritRate: this.bonusCritRate,
            bonusCritDmg: this.bonusCritDmg,
            bonusDefIgnore: this.bonusDefIgnore,
            bonusResShred: this.bonusResShred,
            bonusElevation: this.bonusElevation,
        });
    }

    serialize() {
        let result = [CUSTOM_HIT_SERIALIZE_VERSION, this.id];

        let titleBytes = encodeUtf8(this.title);
        result.push(titleBytes.length);
        for (let b of titleBytes) {
            result.push(b);
        }

        result.push(FORMULA_BY_KEY[this.formulaType].id);
        result.push(DAMAGE_TYPE_BY_KEY[this.damageType].id);
        result.push(ELEMENT_BY_KEY[this.element].id);
        result.push(REACTION_MODE_BY_KEY[this.reactionMode].id);

        let flags = 0;
        if (this.canCrit) flags |= FLAG_CAN_CRIT;
        if (this.alwaysCrit) flags |= FLAG_ALWAYS_CRIT;
        if (this.allowInfusion) flags |= FLAG_ALLOW_INFUSION;
        if (this.plungeShockwave) flags |= FLAG_PLUNGE_SHOCKWAVE;
        if (this.weakSpotShot) flags |= FLAG_WEAK_SPOT_SHOT;
        if (this.includeExternalBuffs) flags |= FLAG_INCLUDE_EXTERNAL_BUFFS;
        if (this.ignoreDef) flags |= FLAG_IGNORE_DEF;
        if (this.ignoreRes) flags |= FLAG_IGNORE_RES;
        result.push(flags);

        result.push(Math.round(this.baseMultiplier * 100));

        result.push(this.multipliers.length);
        for (let term of this.multipliers) {
            let statMeta = SCALING_BY_KEY[term.scaling] || SCALING_BY_KEY['atk*'];
            result.push(statMeta.id);
            result.push(Math.round(term.value * 100));

            let termFlags = 0;
            if (term.multiplyStat && SCALING_BY_KEY[term.multiplyStat]) {
                termFlags |= TERM_FLAG_MULTIPLY_STAT;
            }
            if (term.exceedStatValue > 0) {
                termFlags |= TERM_FLAG_EXCEED_STAT;
            }
            if (term.capValue > 0) {
                termFlags |= TERM_FLAG_CAP_VALUE;
            }
            result.push(termFlags);

            if (termFlags & TERM_FLAG_MULTIPLY_STAT) {
                result.push(SCALING_BY_KEY[term.multiplyStat].id);
            }
            if (termFlags & TERM_FLAG_EXCEED_STAT) {
                result.push(Math.round(term.exceedStatValue * 100));
            }
            if (termFlags & TERM_FLAG_CAP_VALUE) {
                result.push(Math.round(term.capValue * 100));
            }
        }

        let bonusMask = 0;
        let bonusValues = [];
        for (let bonus of BONUS_FIELDS) {
            let val = this[bonus.key];
            if (val) {
                bonusMask |= bonus.bit;
                bonusValues.push(encodeZigZag(Math.round(val * 100)));
            }
        }
        result.push(bonusMask);
        for (let encoded of bonusValues) {
            result.push(encoded);
        }

        return result;
    }

    static deserialize(input) {
        if (!Array.isArray(input) || input.length < 10) {
            return null;
        }

        let version = input.shift();
        if (version !== CUSTOM_HIT_SERIALIZE_VERSION) {
            return null;
        }

        let id = input.shift();
        if (!Number.isInteger(id) || id < 1) {
            return null;
        }

        let titleLen = input.shift();
        if (!Number.isInteger(titleLen) || titleLen < 0 || titleLen > CUSTOM_HIT_MAX_TITLE_LENGTH * 4 || input.length < titleLen) {
            return null;
        }
        let titleBytes = [];
        for (let i = 0; i < titleLen; ++i) {
            let b = input.shift();
            if (!Number.isInteger(b) || b < 0 || b > 255) return null;
            titleBytes.push(b);
        }
        let title = decodeUtf8(titleBytes);

        let formulaMeta = FORMULA_BY_ID[input.shift()];
        let damageTypeMeta = DAMAGE_TYPE_BY_ID[input.shift()];
        let elementMeta = ELEMENT_BY_ID[input.shift()];
        let reactionModeMeta = REACTION_MODE_BY_ID[input.shift()];
        if (!formulaMeta || !damageTypeMeta || !elementMeta || !reactionModeMeta) {
            return null;
        }

        let flags = input.shift();
        let baseMultiInt = input.shift();
        if (!Number.isInteger(flags) || !Number.isInteger(baseMultiInt) || baseMultiInt < 0) {
            return null;
        }

        let multCount = input.shift();
        if (!Number.isInteger(multCount) || multCount < 1 || multCount > CUSTOM_HIT_MAX_MULTIPLIERS) {
            return null;
        }

        let multipliers = [];
        for (let i = 0; i < multCount; ++i) {
            if (input.length < 3) return null;
            let statMeta = SCALING_BY_ID[input.shift()];
            let valInt = input.shift();
            let termFlags = input.shift();
            if (!statMeta || !Number.isInteger(valInt) || valInt < 0 || !Number.isInteger(termFlags)) {
                return null;
            }

            let multiplyStat = '';
            let exceedStatValue = 0;
            let capValue = 0;

            if (termFlags & TERM_FLAG_MULTIPLY_STAT) {
                if (input.length < 1) return null;
                let secMeta = SCALING_BY_ID[input.shift()];
                if (!secMeta || !secMeta.allowSecondary) return null;
                multiplyStat = secMeta.key;
            }
            if (termFlags & TERM_FLAG_EXCEED_STAT) {
                if (input.length < 1) return null;
                let exceedInt = input.shift();
                if (!Number.isInteger(exceedInt) || exceedInt < 0) return null;
                exceedStatValue = exceedInt / 100;
            }
            if (termFlags & TERM_FLAG_CAP_VALUE) {
                if (input.length < 1) return null;
                let capInt = input.shift();
                if (!Number.isInteger(capInt) || capInt < 0) return null;
                capValue = capInt / 100;
            }

            multipliers.push({
                scaling: statMeta.key,
                value: valInt / 100,
                multiplyStat,
                exceedStatValue,
                capValue,
            });
        }

        if (input.length < 1) return null;
        let bonusMask = input.shift();
        if (!Number.isInteger(bonusMask) || bonusMask < 0) return null;

        let bonuses = {};
        for (let bonus of BONUS_FIELDS) {
            if (bonusMask & bonus.bit) {
                if (input.length < 1) return null;
                let rawEncoded = input.shift();
                if (!Number.isInteger(rawEncoded) || rawEncoded < 0) return null;
                bonuses[bonus.key] = decodeZigZag(rawEncoded) / 100;
            }
        }

        return new CustomHit(Object.assign({
            id,
            title,
            formulaType: formulaMeta.key,
            damageType: damageTypeMeta.key,
            element: elementMeta.key,
            reactionMode: reactionModeMeta.key,
            canCrit: !!(flags & FLAG_CAN_CRIT),
            alwaysCrit: !!(flags & FLAG_ALWAYS_CRIT),
            allowInfusion: !!(flags & FLAG_ALLOW_INFUSION),
            plungeShockwave: !!(flags & FLAG_PLUNGE_SHOCKWAVE),
            weakSpotShot: !!(flags & FLAG_WEAK_SPOT_SHOT),
            includeExternalBuffs: !!(flags & FLAG_INCLUDE_EXTERNAL_BUFFS),
            ignoreDef: !!(flags & FLAG_IGNORE_DEF),
            ignoreRes: !!(flags & FLAG_IGNORE_RES),
            baseMultiplier: baseMultiInt / 100,
            multipliers,
        }, bonuses));
    }
}

function sanitizeTitle(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\r\n\t]/g, ' ').slice(0, CUSTOM_HIT_MAX_TITLE_LENGTH);
}

function clampNumber(value, min, max, fallback) {
    let parsed = Number(value);
    if (!Number.isFinite(parsed)) {
        return fallback;
    }
    return Math.min(max, Math.max(min, parsed));
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

export function encodeZigZag(n) {
    return n >= 0 ? n * 2 : (-n) * 2 - 1;
}

export function decodeZigZag(u) {
    return u % 2 === 0 ? u / 2 : -((u + 1) / 2);
}

export function encodeUtf8(str) {
    let bytes = [];
    for (let i = 0; i < str.length; ++i) {
        let code = str.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < str.length) {
            let low = str.charCodeAt(i + 1);
            if (low >= 0xDC00 && low <= 0xDFFF) {
                code = ((code - 0xD800) << 10) + (low - 0xDC00) + 0x10000;
                ++i;
            }
        }
        if (code <= 0x7F) {
            bytes.push(code);
        } else if (code <= 0x7FF) {
            bytes.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
        } else if (code <= 0xFFFF) {
            bytes.push(
                0xE0 | (code >> 12),
                0x80 | ((code >> 6) & 0x3F),
                0x80 | (code & 0x3F),
            );
        } else {
            bytes.push(
                0xF0 | (code >> 18),
                0x80 | ((code >> 12) & 0x3F),
                0x80 | ((code >> 6) & 0x3F),
                0x80 | (code & 0x3F),
            );
        }
    }
    return bytes;
}

export function decodeUtf8(bytes) {
    let chars = [];
    let i = 0;
    while (i < bytes.length) {
        let b0 = bytes[i++];
        let code;
        if (b0 < 0x80) {
            code = b0;
        } else if ((b0 & 0xE0) === 0xC0 && i < bytes.length) {
            code = ((b0 & 0x1F) << 6) | (bytes[i++] & 0x3F);
        } else if ((b0 & 0xF0) === 0xE0 && i + 1 < bytes.length) {
            code = ((b0 & 0x0F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
        } else if ((b0 & 0xF8) === 0xF0 && i + 2 < bytes.length) {
            code = ((b0 & 0x07) << 18)
                | ((bytes[i++] & 0x3F) << 12)
                | ((bytes[i++] & 0x3F) << 6)
                | (bytes[i++] & 0x3F);
        } else {
            continue;
        }

        if (code <= 0xFFFF) {
            chars.push(String.fromCharCode(code));
        } else {
            code -= 0x10000;
            chars.push(String.fromCharCode(0xD800 + (code >> 10), 0xDC00 + (code & 0x3FF)));
        }
    }
    return chars.join('');
}
