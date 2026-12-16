import Alhaitham from './Char/Alhaitham';
import Columbina from './Char/Columbina';
import Furina from './Char/Furina';
import Linnea from './Char/Linnea';
import Nicole from './Char/Nicole';
import Odette from './Char/Odette';
import Sandrone from './Char/Sandrone';
import Vesna from './Char/Vesna';
import Vodyanitsa from './Char/Vodyanitsa';
import Zibai from './Char/Zibai';

import AngelosHeptades from './Weapon/AngelosHeptades';
import HymnofTheMaelstrom from './Weapon/HymnofTheMaelstrom';

import { ARTIFACT_RULES } from './Rules/Artifacts';
import { CHAR_RULES } from './Rules/Chars';
import { WEAPON_RULES } from './Rules/Weapons';
import TeamAdapter from './Team';

export const CAPTURE_ADAPTERS = {
    chars: {
        ...CHAR_RULES,
        Alhaitham,
        Columbina,
        Furina,
        Linnea,
        Nicole,
        Odette,
        Sandrone,
        Vesna,
        Vodyanitsa,
        Zibai,
    },
    weapons: {
        ...WEAPON_RULES,
        AngelosHeptades,
        HymnofTheMaelstrom,
    },
    artifacts: {
        ...ARTIFACT_RULES,
    },
    team: [
        TeamAdapter,
    ],
};
