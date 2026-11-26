/**
 * The kinds of published presets. Each has its own endpoints (API/Preset).
 *
 * - A team preset is a team as this version packs it (Team.TEAM_FORMAT): up
 *   to four members with their builds, the enemy, the rotation, the
 *   additional buffs. This version publishes only these.
 * - A character preset is a build of the released calculator (format 1): one
 *   character with its enemy and its party and buff rows. That calculator
 *   still reads and publishes them, so they stay as they are; this version
 *   reads them as it reads that calculator's links (Team.fromMember).
 */
export const PRESET_KINDS = {
    TEAM: 'team',
    CHARACTER: 'character',
};
