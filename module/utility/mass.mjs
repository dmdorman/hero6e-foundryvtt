/**
 * Density Increase, Growth, and Shrinking move an actor's mass. This module answers the mass exponent,
 * the body mass, the strength threshold, and the size figures. `bodyAffectingLevels` reads the actor's
 * items; every other function takes plain figures, so a test needs no documents.
 */

/**
 * Collect the body-affecting levels the actor's items buy.
 *
 * @param {HeroSystem6eItem[]} items Items the actor owns. Only the active state, the XMLID, the level
 *                                   counts, and the Growth OPTIONID are read.
 *
 * @returns {{densityLevels: number, shrinkingLevels: number, growthLevels: number, growthCategory: string}}
 *          The summed levels and the Growth category name. An absent Growth item answers level 0 and the
 *          empty category.
 */
export function bodyAffectingLevels(items) {
    let densityLevels = 0;
    let shrinkingLevels = 0;
    let growthLevels = 0;
    let growthCategory = "";

    for (const item of items) {
        if (!item.isActive) {
            continue;
        }

        const xmlid = item.system?.XMLID;

        if (xmlid === "DENSITYINCREASE") {
            densityLevels += item.system.LEVELS || 0;
        } else if (xmlid === "SHRINKING") {
            shrinkingLevels += item.system.LEVELS || 0;
        } else if (xmlid === "GROWTH") {
            growthLevels += item.system.LEVELS || 0;
            growthCategory = item.system.OPTIONID ?? "";
        }
    }

    return { densityLevels, shrinkingLevels, growthLevels, growthCategory };
}

/**
 * Answer the mass exponent: how many doublings of the base mass the body-affecting levels buy.
 *
 * 5e multiplies mass by two per Growth level and by one eighth per Shrinking level. 6e takes the cube
 * of the Growth category for mass and one eighth per Shrinking level. Density Increase doubles in both
 * editions. SIZE doubles mass per level; only a vehicle has SIZE, so every other caller passes 0.
 *
 * @param {object} bodyAffecting
 * @param {boolean} bodyAffecting.is5e True when Growth answers levels, false when it answers a category.
 * @param {number} bodyAffecting.densityLevels Active Density Increase levels.
 * @param {number} bodyAffecting.shrinkingLevels Active Shrinking levels.
 * @param {number} bodyAffecting.growthLevels Active 5e Growth levels. Ignored in 6e.
 * @param {string} bodyAffecting.growthCategory The 6e Growth OPTIONID. Ignored in 5e. An unknown name
 *                                              buys nothing, matching the parse-time warning in the
 *                                              config.
 * @param {number} bodyAffecting.sizeLevels The actor's SIZE characteristic value.
 *
 * @returns {number} Doublings of the base mass. Negative when Shrinking outweighs the rest.
 */
export function massExponent({ is5e, densityLevels, shrinkingLevels, growthLevels, growthCategory, sizeLevels }) {
    const growthDoublings = is5e ? growthLevels : 3 * (CONFIG.HERO.GROWTH_6E_CATEGORIES[growthCategory]?.steps ?? 0);

    return growthDoublings + densityLevels - 3 * shrinkingLevels + sizeLevels;
}

/**
 * Answer the body mass in kilograms.
 *
 * @param {object} options
 * @param {number} options.baseMassKg The actor's mass before body-affecting changes, in kilograms.
 * @param {number} options.exponent The mass exponent.
 *
 * @returns {number} Body mass in kilograms.
 */
export function bodyMassKg({ baseMassKg, exponent }) {
    return baseMassKg * Math.pow(2, exponent);
}

/**
 * Answer the strength threshold the mass needs.
 *
 * The rule states the STR 0 effects occur 5 STR sooner for every doubling of mass above the 100 kg
 * standard, and 5 STR later for every halving.
 *
 * @param {object} options
 * @param {number} options.exponent The mass exponent.
 *
 * @returns {number} The strength figure at and below which the STR 0 effects occur.
 */
export function strengthMassThreshold({ exponent }) {
    return 5 * exponent;
}

/**
 * Answer whether the strength is below what the mass needs.
 *
 * The penalty lands at the threshold itself: the code has always charged at STR 0 with no shaping, and
 * the rule moves that figure, never the comparison.
 *
 * @param {object} options
 * @param {number} options.strengthValue The actor's effective strength.
 * @param {number} options.exponent The mass exponent.
 *
 * @returns {boolean} True when the STR 0 effects apply.
 */
export function strengthTooLowForMass({ strengthValue, exponent }) {
    return strengthValue <= strengthMassThreshold({ exponent });
}

/**
 * Answer the height multiplier the body-affecting levels buy.
 *
 * Growth doubles height per 5e level and per 6e category. Shrinking halves it per level in both
 * editions. SIZE doubles height per level; only a vehicle has SIZE, so every other caller passes 0.
 *
 * @param {object} bodyAffecting The same inputs as `massExponent`.
 *
 * @returns {number} Height multiplied by this figure. One when the levels net to nothing.
 */
export function heightMultiplier({ is5e, growthLevels, shrinkingLevels, growthCategory, sizeLevels }) {
    const growthHeightSteps = is5e ? growthLevels : (CONFIG.HERO.GROWTH_6E_CATEGORIES[growthCategory]?.steps ?? 0);

    return Math.pow(2, growthHeightSteps - shrinkingLevels + sizeLevels);
}

/**
 * Answer the width in metres, against the 1 metre base.
 *
 * 5e Growth doubles width every 3 levels. 6e Growth doubles it per category. Shrinking halves it per
 * level in both editions, an assumption decided 2026-12-19 because neither book states a rule. SIZE
 * doubles width per level; only a vehicle has SIZE, so every other caller passes 0.
 *
 * @param {object} bodyAffecting The same inputs as `massExponent`.
 *
 * @returns {number} Width in metres.
 */
export function widthMetres({ is5e, growthLevels, shrinkingLevels, growthCategory, sizeLevels }) {
    const growthWidthSteps = is5e
        ? Math.floor(growthLevels / 3)
        : (CONFIG.HERO.GROWTH_6E_CATEGORIES[growthCategory]?.steps ?? 0);

    return Math.pow(2, growthWidthSteps - shrinkingLevels + sizeLevels);
}

/**
 * Answer the reach in system units: 5e inches, 6e metres.
 *
 * 5e reach is 0 below 3 Growth levels, 1 inch at 3 levels, and doubles every further 3 levels. 6e reach
 * is the book chart's figure: 1, 3, 7, 15, 31, and 63 metres, which is two to the category steps minus
 * one. Shrinking leaves reach at 0, decided 2026-12-19.
 *
 * @param {object} bodyAffecting
 * @param {boolean} bodyAffecting.is5e True when reach answers 5e inches.
 * @param {number} bodyAffecting.growthLevels Active 5e Growth levels. Ignored in 6e.
 * @param {string} bodyAffecting.growthCategory The 6e Growth OPTIONID. Ignored in 5e.
 *
 * @returns {number} Reach in system units. Zero without Growth.
 */
export function reachSystemUnits({ is5e, growthLevels, growthCategory }) {
    if (is5e) {
        const growthWidthSteps = Math.floor(growthLevels / 3);

        if (growthWidthSteps === 0) {
            return 0;
        }

        return Math.pow(2, growthWidthSteps - 1);
    }

    const categorySteps = CONFIG.HERO.GROWTH_6E_CATEGORIES[growthCategory]?.steps ?? 0;

    return Math.pow(2, categorySteps) - 1;
}
