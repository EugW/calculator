/**
 * Odette capture adapter.
 *
 * Tracks:
 * - Solo Dance: Double (`Avatar_Odette_ElementalArt` `Odette_E1_SelectTarget#21`)
 *   and Coda (`Odette_CallBack_RushMove#15`)
 * - Own Marvelous Splendor stacks (`Avatar_Odette_PermanentSkill_1`
 *   `Talent1_HuaCai_OnSelf_1..6#3..8` and `UNIQUE_Odette_Talent1_TransferOwner#21`)
 * - Transferred teammate Marvelous Splendor stacks
 *   (`UNIQUE_Odette_Talent1_TeamLayer_Extra_1..6#15..20`)
 * - C2 Radiance RES shred (`Avatar_Odette_Constellation_2`
 *   `UNIQUE_C2_Debuff_Wind#6` / `UNIQUE_C2_Debuff_Elec#4` / `C2_GadgetDebuff_StarSwirl#2` /
 *   `C2_GadgetDebuff_StarSuperconduct#1`)
 */
export default function createOdetteAdapter(ctx) {
    let maxSplendor = ctx.constellation >= 1 ? 6 : 4;

    function onOwnSplendor(stacks) {
        return function(act, ev) {
            if (!ctx.isSelf(ev.target)) return;
            if (act === 'add') {
                ctx.setCondition('odette_marvelous_splendor', Math.min(maxSplendor, stacks));
            }
        };
    }

    function onTeammateSplendor(stacks) {
        return function(act, ev) {
            if (!ctx.isTeammate(ev.target)) return;
            if (act === 'add') {
                ctx.setCondition('odette_marvelous_splendor_others', Math.min(maxSplendor, stacks));
            } else if (act === 'del' && stacks === maxSplendor) {
                ctx.setCondition('odette_marvelous_splendor_others', 0);
            }
        };
    }

    return {
        init() {
            ctx.setCondition('odette_solo_dance_double', 0);
            ctx.setCondition('odette_coda_at_dawns_tolling', 0);
            ctx.setCondition('odette_marvelous_splendor', 0);
            ctx.setCondition('odette_marvelous_splendor_others', 0);
            ctx.setCondition('odette_all_party_marvelous_splendor', 0);
            ctx.setCondition('odette_radiance_stellarconduct', 0);
            ctx.setCondition('odette_radiance_stellarswirl', 0);
        },

        modifiers: {
            'Avatar_Odette_ElementalArt': {
                'Odette_E1_SelectTarget#21'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('odette_solo_dance_double', 1);
                    }
                },
                'Odette_CallBack_RushMove#15'(act, ev) {
                    if (ctx.isSelf(ev.target) && act === 'add') {
                        ctx.setCondition('odette_coda_at_dawns_tolling', 1);
                    }
                },
            },
            'Avatar_Odette_PermanentSkill_1': {
                'Talent1_HuaCai_OnSelf_1#3': onOwnSplendor(1),
                'Talent1_HuaCai_OnSelf_2#4': onOwnSplendor(2),
                'Talent1_HuaCai_OnSelf_3#5': onOwnSplendor(3),
                'Talent1_HuaCai_OnSelf_4#6': onOwnSplendor(4),
                'Talent1_HuaCai_OnSelf_5#7': onOwnSplendor(5),
                'Talent1_HuaCai_OnSelf_6#8': onOwnSplendor(6),
                'UNIQUE_Odette_Talent1_TransferOwner#21'(act, ev) {
                    if (!ctx.isSelf(ev.target)) return;
                    ctx.setCondition('odette_marvelous_splendor', act === 'add' ? maxSplendor : 0);
                },
                'UNIQUE_Odette_Talent1_TeamLayer_Extra_1#15': onTeammateSplendor(1),
                'UNIQUE_Odette_Talent1_TeamLayer_Extra_2#16': onTeammateSplendor(2),
                'UNIQUE_Odette_Talent1_TeamLayer_Extra_3#17': onTeammateSplendor(3),
                'UNIQUE_Odette_Talent1_TeamLayer_Extra_4#18': onTeammateSplendor(4),
                'UNIQUE_Odette_Talent1_TeamLayer_Extra_5#19': onTeammateSplendor(5),
                'UNIQUE_Odette_Talent1_TeamLayer_Extra_6#20': onTeammateSplendor(6),
            },
            'Avatar_Odette_Constellation_2': {
                'C2_GadgetDebuff_StarSwirl#2'(act) {
                    ctx.setCondition('odette_radiance_stellarswirl', act === 'add' ? 1 : 0);
                },
                'UNIQUE_C2_Debuff_Wind#6'(act) {
                    ctx.setCondition('odette_radiance_stellarswirl', act === 'add' ? 1 : 0);
                },
                'C2_GadgetDebuff_StarSuperconduct#1'(act) {
                    ctx.setCondition('odette_radiance_stellarconduct', act === 'add' ? 1 : 0);
                },
                'UNIQUE_C2_Debuff_Elec#4'(act) {
                    ctx.setCondition('odette_radiance_stellarconduct', act === 'add' ? 1 : 0);
                },
            },
        },
    };
}
