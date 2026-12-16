import { Artifact } from "../Artifact";
import { CalcObjectEnemy, defaultEnemy } from "../CalcObject/Enemy";
import { CalcSet, defaultBuild } from "../CalcSet";
import { Rotation } from "../Rotation";
import { TEAM_SIZE, Team } from "../Team";
import { CAPTURE_FORMAT, CAPTURE_VERSION, CODES, ImporterCapture } from "./Capture";
import {
    ROLE_COMBAT_OUTSIDER_BUFF,
    ROLE_COMBAT_OUTSIDER_BUFF_MOD,
    resolveRecording,
} from "./Capture/Resolver";

export const GAMEPLAY_CODES = Object.assign({}, CODES, {
    ERROR_NO_PARTY: 5,
    ERROR_BETA_CONTENT: 6,
});

function clampInt(value, min, max, fallback) {
    let num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(num)));
}

function minAscensionForLevel(level) {
    if (level <= 20) return 0;
    if (level <= 40) return 1;
    if (level <= 50) return 2;
    if (level <= 60) return 3;
    if (level <= 70) return 4;
    if (level <= 80) return 5;
    return 6;
}

function findCharByGameId(avatarId, depotId, showBeta) {
    let matches = [];
    for (const char of DB.Chars.getList(showBeta)) {
        if (Array.isArray(char.gameId) && char.gameId.includes(avatarId)) {
            matches.push(char);
        }
    }
    if (matches.length <= 1) return matches[0] || null;
    if (depotId) {
        let byDepot = matches.find((char) => Array.isArray(char.depotIds) && char.depotIds.includes(depotId));
        if (byDepot) return byDepot;
    }
    return matches[0];
}

function findWeaponByGameId(weaponType, itemId, showBeta) {
    let list = DB.Weapons.get(weaponType);
    if (!list) return null;
    for (const weapon of list.getList(showBeta)) {
        if (weapon.gameId == itemId) {
            return weapon;
        }
    }
    return null;
}

function parseArtifact(item) {
    if (!item || typeof item !== 'object') return null;
    try {
        let art = Artifact.fromGood(item);
        if (art) return art;
    } catch (e) {
        // Fall through to itemId lookup below.
    }
    if (item.itemId) {
        let setKey = DB.Artifacts.Sets.getKeyByItem(item.itemId);
        let setObj = setKey ? DB.Artifacts.Sets.get(setKey) : null;
        if (setObj) {
            try {
                return Artifact.fromGood(Object.assign({}, item, {setKey: setObj.getGoodId()}));
            } catch (e) {
                return null;
            }
        }
    }
    return null;
}

function cloneEnemy(enemy) {
    if (!enemy) return defaultEnemy();
    let copy = CalcObjectEnemy.deserialize(enemy.serialize({}));
    if (!copy) return defaultEnemy();
    copy.setSettings(enemy.settings);
    return copy;
}

function buildEnemy(captureEnemy, currentEnemy) {
    let level = captureEnemy && Number.isInteger(captureEnemy.level) && captureEnemy.level >= 1
        ? clampInt(captureEnemy.level, 1, 110, 100)
        : 0;
    if (level) {
        let enemy = defaultEnemy();
        enemy.setLevels({level: level});
        return {enemy: enemy, level: level, fromCapture: true};
    }
    let enemy = cloneEnemy(currentEnemy);
    return {enemy: enemy, level: enemy.levels.level, fromCapture: false};
}

/**
 * Imports a recorded fight (`gi-rotation` JSON) as a complete team preset:
 * characters (levels, ascensions, constellations, talents), equipped weapons,
 * equipped artifacts (on the loaded team only, without modifying Artifact
 * Storage), enemy level when captured, and the rotation (hits + switches +
 * condition telemetry).
 *
 * Legacy captures without an embedded `party` array still construct the team
 * from the characters observed in the recording using default builds, and
 * report `hasBuilds: false`.
 */
export class ImporterGameplay {
    /**
     * @param {string} text raw `gi-rotation` JSON
     * @param {Object} [opts]
     * @param {Object} [opts.table] hit table (required for version >= 2)
     * @param {Object} [opts.adapters] v3 capture condition adapters
     * @param {boolean} [opts.combine] group identical hits
     * @param {boolean} [opts.importConditions=true] emit v3 condition & switch steps
     * @param {boolean} [opts.showBeta=false] allow beta characters & weapons
     * @param {CalcObjectEnemy} [opts.currentEnemy] enemy to preserve when capture has no enemy level
     * @returns {Object}
     */
    process(text, opts) {
        opts = opts || {};
        let json;
        try {
            json = JSON.parse(text);
        } catch (e) {
            return {code: GAMEPLAY_CODES.ERROR_INVALID_FILE};
        }

        if (!json || typeof json !== 'object' || json.format !== CAPTURE_FORMAT || !Array.isArray(json.events)) {
            return {code: GAMEPLAY_CODES.ERROR_INVALID_FORMAT};
        }
        if (!Number.isInteger(json.version) || json.version < 1) {
            return {code: GAMEPLAY_CODES.ERROR_INVALID_FORMAT};
        }
        if (json.version > CAPTURE_VERSION) {
            return {code: GAMEPLAY_CODES.ERROR_NEWER_VERSION};
        }

        let resolved = json;
        if (json.version >= 2) {
            if (!opts.table) return {code: GAMEPLAY_CODES.ERROR_NO_TABLE};
            resolved = resolveRecording(json, opts.table);
        }

        let showBeta = !!opts.showBeta;
        let rawParty = Array.isArray(json.party) && json.party.length ? json.party : null;
        let hasBuilds = !!rawParty;
        let sourceEntries = rawParty || (Array.isArray(resolved.team) ? resolved.team : []);

        let theaterAvatars = new Set(Array.isArray(resolved.theaterAvatars) ? resolved.theaterAvatars : []);
        if (resolved.initial && Array.isArray(resolved.initial.mods)) {
            for (const mod of resolved.initial.mods) {
                if (mod
                    && (mod.ability === ROLE_COMBAT_OUTSIDER_BUFF || mod.modName === ROLE_COMBAT_OUTSIDER_BUFF_MOD)
                    && mod.act !== 'del'
                    && typeof mod.target === 'number' && mod.target) {
                    theaterAvatars.add(mod.target);
                }
            }
        }

        let party = [];
        let unknownParty = [];
        let missingWeapons = [];
        let seenCharIds = new Set();
        let betaBlocked = false;

        for (const entry of sourceEntries) {
            if (!entry || !entry.avatar) continue;
            if (party.length >= TEAM_SIZE) break;

            let char = findCharByGameId(entry.avatar, entry.depot, showBeta);
            if (!char) {
                if (!showBeta && findCharByGameId(entry.avatar, entry.depot, true)) {
                    betaBlocked = true;
                } else {
                    unknownParty.push({avatar: entry.avatar, depot: entry.depot || 0});
                }
                continue;
            }
            if (seenCharIds.has(char.getId())) continue;
            seenCharIds.add(char.getId());
            let imaginariumTheatre = theaterAvatars.has(entry.avatar);

            if (hasBuilds) {
                let set = new CalcSet();
                set.setChar(char);

                let level = clampInt(entry.level, 1, 100, 90);
                let minAsc = minAscensionForLevel(level);
                let ascension = clampInt(entry.ascension, minAsc, 6, minAsc);
                let constellation = clampInt(entry.constellation, 0, 6, 0);
                set.setCharLevels({
                    level: level,
                    ascension: ascension,
                    constellation: constellation,
                });

                let talent = entry.talent && typeof entry.talent === 'object' ? entry.talent : {};
                let skills = {
                    attack: clampInt(talent.auto, 1, 10, 1),
                    elemental: clampInt(talent.skill, 1, 10, 1),
                    burst: clampInt(talent.burst, 1, 10, 1),
                };
                set.setCharSkills(skills);

                let weaponObj = null;
                let weaponLevels = null;
                if (entry.weapon && entry.weapon.id) {
                    let weapon = findWeaponByGameId(char.weapon, entry.weapon.id, showBeta);
                    if (weapon) {
                        set.setWeapon(weapon);
                        weaponLevels = {
                            level: clampInt(entry.weapon.level, 1, weapon.getMaxLevel(), 1),
                            ascension: clampInt(entry.weapon.ascension, 0, weapon.getMaxAscension(), 0),
                            refine: clampInt(entry.weapon.refinement, 1, weapon.getMaxRefinement(), 1),
                        };
                        set.setWeaponLevels(weaponLevels);
                        weaponObj = weapon;
                    } else if (!showBeta && findWeaponByGameId(char.weapon, entry.weapon.id, true)) {
                        betaBlocked = true;
                    } else {
                        missingWeapons.push({charId: char.getId(), weaponId: entry.weapon.id});
                    }
                }

                let artifactCount = 0;
                let artifactSkipped = 0;
                for (const artData of Array.isArray(entry.artifacts) ? entry.artifacts : []) {
                    let art = parseArtifact(artData);
                    if (art) {
                        set.setArtifact(art);
                        ++artifactCount;
                    } else {
                        ++artifactSkipped;
                    }
                }

                if (imaginariumTheatre) {
                    set.setCharSettings(Object.assign({}, set.char.settings, {imaginarium_theatre: true}));
                }

                party.push({
                    char: char,
                    set: set,
                    hasBuild: true,
                    imaginariumTheatre: imaginariumTheatre,
                    level: level,
                    ascension: ascension,
                    constellation: constellation,
                    skills: skills,
                    weapon: weaponObj || set.weapon.get(),
                    weaponLevels: weaponLevels || set.weapon.getLevels(),
                    artifactCount: artifactCount,
                    artifactSkipped: artifactSkipped,
                });
            } else {
                let set = defaultBuild(char);
                if (imaginariumTheatre) {
                    set.setCharSettings(Object.assign({}, set.char.settings, {imaginarium_theatre: true}));
                }
                let levels = set.char.getLevels();
                party.push({
                    char: char,
                    set: set,
                    hasBuild: false,
                    imaginariumTheatre: imaginariumTheatre,
                    level: levels.level,
                    ascension: levels.ascension,
                    constellation: levels.constellation,
                    skills: set.char.getSkills(),
                    weapon: set.weapon.get(),
                    weaponLevels: set.weapon.getLevels(),
                    artifactCount: 0,
                    artifactSkipped: 0,
                });
            }
        }

        if (betaBlocked) {
            return {code: GAMEPLAY_CODES.ERROR_BETA_CONTENT};
        }
        if (!party.length) {
            return {code: GAMEPLAY_CODES.ERROR_NO_PARTY};
        }

        let team = new Team();
        let enemyInfo = buildEnemy(json.enemy, opts.currentEnemy);
        team.enemy = enemyInfo.enemy;
        party.forEach((member, slot) => {
            team.setMember(slot, member.set);
        });

        let captureResult = new ImporterCapture().process(resolved, team, {
            combine: !!opts.combine,
            table: opts.table,
            adapters: opts.adapters,
            importConditions: opts.importConditions !== false,
            resolved: true,
        });
        if (captureResult.code !== CODES.OK) {
            return {code: captureResult.code};
        }

        let rotation = new Rotation({
            items: captureResult.items,
            snapshots: captureResult.snapshots || [],
        });
        team.setRotation(rotation);

        return {
            code: GAMEPLAY_CODES.OK,
            team: team,
            hasBuilds: hasBuilds,
            party: party,
            unknownParty: unknownParty,
            missingWeapons: missingWeapons,
            enemy: {
                level: enemyInfo.level,
                fromCapture: enemyInfo.fromCapture,
            },
            rotation: captureResult,
        };
    }
}
