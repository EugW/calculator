import { CalcObject } from "../CalcObject";
import { CustomHit } from "../CustomHit";
import { createCustomHitFeature } from "../Feature2/CustomHit";
import { Stats } from "../Stats";

const CUSTOM_HITS_FORMAT_VERSION = 1;
const MAX_CUSTOM_HITS = 50;

export class CalcObjectCustomHits extends CalcObject {
    constructor() {
        super();
        this.items = [];
        this.nextId = 1;
        this._featuresCache = null;
    }

    hasItems() {
        return this.items.length > 0;
    }

    getList() {
        return this.items.map((item) => item.clone());
    }

    getById(id) {
        let found = this.items.find((item) => item.id === id);
        return found ? found.clone() : null;
    }

    getNextId() {
        return this.nextId;
    }

    invalidateCache() {
        this._featuresCache = null;
    }

    add(data) {
        if (this.items.length >= MAX_CUSTOM_HITS) {
            return null;
        }
        let hit = new CustomHit(Object.assign({}, data, { id: this.nextId }));
        this.nextId += 1;
        this.items.push(hit);
        this.invalidateCache();
        return hit.clone();
    }

    update(id, data) {
        let index = this.items.findIndex((item) => item.id === id);
        if (index < 0) {
            return null;
        }
        let updated = new CustomHit(Object.assign({}, data, { id }));
        this.items[index] = updated;
        this.invalidateCache();
        return updated.clone();
    }

    remove(id) {
        let index = this.items.findIndex((item) => item.id === id);
        if (index < 0) {
            return false;
        }
        this.items.splice(index, 1);
        this.invalidateCache();
        return true;
    }

    duplicate(id) {
        let source = this.items.find((item) => item.id === id);
        if (!source || this.items.length >= MAX_CUSTOM_HITS) {
            return null;
        }
        let copyData = source.clone();
        copyData.id = this.nextId;
        this.nextId += 1;
        let hit = new CustomHit(copyData);
        this.items.push(hit);
        this.invalidateCache();
        return hit.clone();
    }

    clear() {
        this.items = [];
        this.nextId = 1;
        this.invalidateCache();
    }

    isBeta() {
        return false;
    }

    getConditions() {
        return [];
    }

    getPostEffects() {
        return [];
    }

    getMultipliers() {
        return [];
    }

    getSettings() {
        return {};
    }

    getStats() {
        return {
            stats: new Stats(),
            settings: {},
        };
    }

    getFeatures() {
        if (!this._featuresCache) {
            this._featuresCache = this.items.map((item) => createCustomHitFeature(item));
        }
        return this._featuresCache;
    }

    serialize() {
        let result = [CUSTOM_HITS_FORMAT_VERSION, this.nextId, this.items.length];
        for (let item of this.items) {
            result = result.concat(item.serialize());
        }
        return result;
    }

    static deserialize(input) {
        if (!Array.isArray(input) || input.length < 3) {
            return null;
        }

        let version = input.shift();
        if (version !== CUSTOM_HITS_FORMAT_VERSION) {
            return null;
        }

        let nextId = input.shift();
        let count = input.shift();
        if (
            !Number.isInteger(nextId) || nextId < 1
            || !Number.isInteger(count) || count < 0 || count > MAX_CUSTOM_HITS
        ) {
            return null;
        }

        let obj = new CalcObjectCustomHits();
        let seenIds = new Set();
        let maxId = 0;

        for (let i = 0; i < count; ++i) {
            let hit = CustomHit.deserialize(input);
            if (!hit || seenIds.has(hit.id)) {
                return null;
            }
            seenIds.add(hit.id);
            if (hit.id > maxId) {
                maxId = hit.id;
            }
            obj.items.push(hit);
        }

        obj.nextId = Math.max(nextId, maxId + 1);
        obj.invalidateCache();
        return obj;
    }
}
