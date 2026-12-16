import Alhaitham from './Char/Alhaitham';
import Anastasya from './Char/Anastasya';
import Columbina from './Char/Columbina';
import Danica from './Char/Danica';
import Furina from './Char/Furina';
import Linnea from './Char/Linnea';
import Mitya from './Char/Mitya';
import Nicole from './Char/Nicole';
import Odette from './Char/Odette';
import Sandrone from './Char/Sandrone';
import Vesna from './Char/Vesna';
import Vodyanitsa from './Char/Vodyanitsa';
import YaeMiko from './Char/YaeMiko';
import Zibai from './Char/Zibai';

import SongOfDaysPast from './Artifact/SongOfDaysPast';

import AngelosHeptades from './Weapon/AngelosHeptades';
import HymnofTheMaelstrom from './Weapon/HymnofTheMaelstrom';
import StarsealedEdict from './Weapon/StarsealedEdict';

import { ARTIFACT_RULES } from './Rules/Artifacts';
import { CHAR_RULES } from './Rules/Chars';
import { WEAPON_RULES } from './Rules/Weapons';
import TeamAdapter from './Team';

export const CAPTURE_ADAPTERS = {
    chars: {
        ...CHAR_RULES,
        Alhaitham,
        Anastasya,
        Columbina,
        Danica,
        Furina,
        Linnea,
        Mitya,
        Nicole,
        Odette,
        Sandrone,
        Vesna,
        Vodyanitsa,
        YaeMiko,
        Zibai,
    },
    weapons: {
        ...WEAPON_RULES,
        AngelosHeptades,
        HymnofTheMaelstrom,
        StarsealedEdict,
    },
    artifacts: {
        ...ARTIFACT_RULES,
        SongOfDaysPast,
    },
    team: [
        TeamAdapter,
    ],
};
