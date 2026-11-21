import { Lauma } from "../src/js/db/Char/Lauma";
import { Mitya } from "../src/js/db/Char/Mitya";
import { Nefer } from "../src/js/db/Char/Nefer";

// Flat base EM comes from AvatarExcelConfigData.elementMastery via the importer.
// Summed the same way CalcObject.getStats aggregates statTable entries.
function baseMastery(char, level, ascension) {
    return char.statTable
        .filter((stat) => stat.getName() === 'mastery_base')
        .reduce((sum, stat) => sum + stat.getValue(level, ascension), 0);
}

test.each([
    ['Lauma', Lauma, 200, 200 + 115.2],
    ['Nefer', Nefer, 100, 100],
    ['Mitya', Mitya, 100, 100],
])('%s has flat base Elemental Mastery', (name, char, atLevel1, atLevel90) => {
    expect(baseMastery(char, 1, 0)).toBeCloseTo(atLevel1);
    expect(baseMastery(char, 90, 6)).toBeCloseTo(atLevel90);
});
