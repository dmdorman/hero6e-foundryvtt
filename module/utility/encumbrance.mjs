import { roundFavorPlayerTowardsZero } from "./round.mjs";
import { convertMetersToSystemUnits } from "./units.mjs";

/**
 * The encumbrance rule: what one carried percentage costs.
 *
 * Percent carried is carried mass against lift capacity. This module answers that percent, then the penalties it
 * costs, then the whole derived block. It reads no document and holds no state: a caller passes mass, capacity,
 * edition, and its own items, so every function answers in a test built from plain objects.
 *
 * Exceptions belong to the caller that writes the ActiveEffect, because that is where they accumulate: the 5e
 * movement halving, a load above capacity, and the edition gate on Penalty Skill Levels.
 */

/**
 * One band of the encumbrance rule.
 *
 * @typedef {object} EncumbrancePenalties
 * @property {number} minPercent Lowest percent of capacity this band answers.
 * @property {number} dcvPenalty Reduction to DCV. Never above 0.
 * @property {number} dexRollPenalty Reduction to DEX rolls. Never above 0.
 * @property {number} movementPenaltyInMeters Reduction to strength based movement, in metres.
 * @property {number} endCostPerTurn END the actor spends on each of its turns.
 */

/**
 * The bands, in ascending order of percent.
 *
 * The DCV penalty and the DEX roll penalty hold the same figure at every band, because the rule states one
 * reduction that reaches both. They stay separate entries because the two reach different things: DCV is a
 * characteristic a change row edits, and a DEX roll is a roll no change row reaches yet.
 *
 * The rule states its bands up to 100 percent of capacity. A heavier load takes the top band, because the
 * gap above capacity is open work rather than a reason to answer nothing.
 *
 * @type {EncumbrancePenalties[]}
 */
const ENCUMBRANCE_PENALTIES = Object.freeze([
    Object.freeze({
        minPercent: 0,
        dcvPenalty: 0,
        dexRollPenalty: 0,
        movementPenaltyInMeters: 0,
        endCostPerTurn: 0,
    }),
    Object.freeze({
        minPercent: 10,
        dcvPenalty: -1,
        dexRollPenalty: -1,
        movementPenaltyInMeters: 0,
        endCostPerTurn: 0,
    }),
    Object.freeze({
        minPercent: 25,
        dcvPenalty: -2,
        dexRollPenalty: -2,
        movementPenaltyInMeters: -2,
        endCostPerTurn: 1,
    }),
    Object.freeze({
        minPercent: 50,
        dcvPenalty: -3,
        dexRollPenalty: -3,
        movementPenaltyInMeters: -4,
        endCostPerTurn: 2,
    }),
    Object.freeze({
        minPercent: 75,
        dcvPenalty: -4,
        dexRollPenalty: -4,
        movementPenaltyInMeters: -8,
        endCostPerTurn: 3,
    }),
    Object.freeze({
        minPercent: 90,
        dcvPenalty: -5,
        dexRollPenalty: -5,
        movementPenaltyInMeters: -16,
        endCostPerTurn: 4,
    }),
]);

/**
 * Answer the percent of lift capacity an actor carries.
 *
 * Zero capacity answers Infinity when the actor carries a load, because the ratio has no bound. Zero capacity with
 * no load answers 100.
 *
 * @param {object} options
 * @param {number} options.carriedMassKg Mass carried, in kilograms.
 * @param {number} options.liftKg Lift capacity, in kilograms. Zero means the actor can lift nothing.
 *
 * @returns {number} Percent of capacity. Infinity when a load has no capacity to measure against.
 */
export function encumbrancePercentCarried({ carriedMassKg, liftKg }) {
    // PH: An interpretation, not a calculation. No load against no capacity is the indeterminate form 0/0, and the
    //     published rule states no figure for it. The reading: at zero capacity you cannot carry anything more, and
    //     that is the definition of 100 percent of capacity. A load against zero capacity is not indeterminate, so
    //     the division below answers Infinity on its own.
    if (liftKg === 0 && carriedMassKg === 0) {
        return 100;
    }

    return roundFavorPlayerTowardsZero((100 * carriedMassKg) / liftKg);
}

/**
 * Sum the Penalty Skill Levels bought against the encumbrance penalty.
 *
 * One purchase offsets one penalty. This is the encumbrance purchase, and it offsets the DCV penalty. WI-11 holds
 * the edition rule and the separate 6e purchase that offsets a DEX roll.
 *
 * @param {object[]} items Items the actor owns. Only the penalty type, the active state, and the level count are read.
 *
 * @returns {number} Levels bought against encumbrance.
 */
export function encumbranceOffsetLevels(items) {
    const encumbrancePsls = items.filter(
        (item) => item.pslPenaltyType === CONFIG.HERO.PENALTY_SKILL_LEVELS_TYPES.encumbrance && item.isActive,
    );

    let levels = 0;

    for (const item of encumbrancePsls) {
        levels += Number(item.system.LEVELS);
    }

    return levels;
}

/**
 * Build the derived encumbrance block from figures the caller read off its actor.
 *
 * The block holds the rule's own figures, before any exception. `percentCarried` comes from
 * `encumbrancePercentCarried`, and the caller settles the uncomputable case before it calls this.
 *
 * @param {object} options
 * @param {number} options.carriedMassKg Mass carried, in kilograms.
 * @param {number} options.percentCarried Percent of capacity. Never NaN.
 * @param {boolean} options.is5e True when the actor stores movement in 5e inches.
 *
 * @returns {object} The six derived fields, keyed as the encumbrance block holds them.
 */
export function encumbranceDerivedState({ carriedMassKg, percentCarried, is5e }) {
    const penalties = encumbrancePenaltiesForPercent(percentCarried);

    return {
        carriedMassKg,
        percent: percentCarried,
        dcvPenalty: penalties.dcvPenalty,
        dexRollPenalty: penalties.dexRollPenalty,
        endCostPerTurn: penalties.endCostPerTurn,
        // Zero needs no conversion, and it is the common case. The conversion warns when it cannot
        // settle the edition, so an unloaded actor never reaches it.
        movementPenaltyInSystemUnits:
            penalties.movementPenaltyInMeters === 0
                ? 0
                : convertMetersToSystemUnits(penalties.movementPenaltyInMeters, is5e),
    };
}

/**
 * Answer the penalties one percent of lift capacity costs.
 *
 * The figures are the rule's own, before any offset. Penalty Skill Levels offset the DCV penalty and the
 * DEX roll penalty, and the caller applies that. The movement penalty and the END cost never take an
 * offset, so they come from this call alone.
 *
 * @param {number} percentCarried Percent of lift capacity, 0 or above.
 *
 * @returns {EncumbrancePenalties} The band that percent selects.
 */
export function encumbrancePenaltiesForPercent(percentCarried) {
    let selected = ENCUMBRANCE_PENALTIES[0];

    for (const band of ENCUMBRANCE_PENALTIES) {
        if (percentCarried >= band.minPercent) {
            selected = band;
        }
    }

    return selected;
}
