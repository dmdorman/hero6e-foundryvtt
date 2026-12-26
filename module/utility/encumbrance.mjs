import { FrozenSet, freezeDeep } from "./freeze-helpers.mjs";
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
 * movement halving, a load above capacity, the zero equipment weight percentage, and the edition gate on
 * Penalty Skill Levels.
 */

/**
 * One penalised quantity in one band: the operation the derived effect writes, and the figure it writes.
 *
 * @typedef {object} EncumbrancePenalty
 * @property {"add"|"override"} type Operation, in the ActiveEffect change-row vocabulary. "add" reduces the
 *                          stored figure; "override" sets it.
 * @property {number} value Figure in the quantity's own unit.
 */

/**
 * One band of the encumbrance rule.
 *
 * @typedef {object} EncumbrancePenaltyBand
 * @property {number} minPercent Lowest percent of capacity this band answers.
 * @property {EncumbrancePenalty} dcv Effect on DCV max.
 * @property {EncumbrancePenalty} dexRoll Effect on the DEX roll accumulator.
 * @property {EncumbrancePenalty} movement Effect on strength based movement, in metres.
 * @property {number} endCostPerTurn END the actor spends on each of its turns.
 * @property {string|null} statusId Status this band sets on the actor. Null for the band that costs nothing.
 */

/**
 * The encumbrance penalty bands, in ascending order of percent they trigger at.
 *
 * @type {EncumbrancePenaltyBand[]}
 */
const ENCUMBRANCE_PENALTIES = freezeDeep([
    {
        minPercent: 0,
        dcv: { type: "add", value: 0 },
        dexRoll: { type: "add", value: 0 },
        movement: { type: "add", value: 0 },
        endCostPerTurn: 0,
        statusId: null,
    },
    {
        minPercent: 10,
        dcv: { type: "add", value: -1 },
        dexRoll: { type: "add", value: -1 },
        movement: { type: "add", value: 0 },
        endCostPerTurn: 0,
        statusId: "lightlyEncumbered",
    },
    {
        minPercent: 25,
        dcv: { type: "add", value: -2 },
        dexRoll: { type: "add", value: -2 },
        movement: { type: "add", value: -2 },
        endCostPerTurn: 1,
        statusId: "moderatelyEncumbered",
    },
    {
        minPercent: 50,
        dcv: { type: "add", value: -3 },
        dexRoll: { type: "add", value: -3 },
        movement: { type: "add", value: -4 },
        endCostPerTurn: 2,
        statusId: "heavilyEncumbered",
    },
    {
        minPercent: 75,
        dcv: { type: "add", value: -4 },
        dexRoll: { type: "add", value: -4 },
        movement: { type: "add", value: -8 },
        endCostPerTurn: 3,
        statusId: "severelyEncumbered",
    },
    {
        minPercent: 90,
        dcv: { type: "add", value: -5 },
        dexRoll: { type: "add", value: -5 },
        movement: { type: "add", value: -16 },
        endCostPerTurn: 4,
        statusId: "nearlyOverloaded",
    },
    // The book's table stops at 100 percent. This is PH's call: Above it DCV and strength based movement are
    // set to 0, so this band overrides those two. The DEX roll penalty and the END cost carry over from the
    // 90 percent band.
    {
        minPercent: 100.00000000000001,
        dcv: { type: "override", value: 0 },
        dexRoll: { type: "add", value: -5 },
        movement: { type: "override", value: 0 },
        endCostPerTurn: 4,
        statusId: "overloaded",
    },
]);

/**
 * Every status id the carried-weight rule can set. "Is this status an encumbrance status?" by checking membership.
 */
export const ENCUMBERED_STATUS_IDS = new FrozenSet(
    ENCUMBRANCE_PENALTIES.map((band) => band.statusId).filter((statusId) => statusId !== null),
);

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
    // NOTE: An interpretation, not a calculation. No load against no capacity is the indeterminate form 0/0, and the
    //       published rule states no figure for it. The reading: at zero capacity you cannot carry anything more which
    //       is the definition of 100%.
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
 * Build the derived encumbrance values.
 *
 * @param {object} encumbranceInputs
 * @param {{ mass: number, weight: number }} encumbranceInputs.carriedHeft Mass in kilograms and weight in
 *                                          pounds, from `HeroSystem6eActor#carriedHeft`. Items author WEIGHT in
 *                                          pounds, so the weight is a summed figure rather than a conversion.
 * @param {number} encumbranceInputs.liftKg Capacity in kilograms, from the strength block.
 * @param {boolean} encumbranceInputs.actorIsStrengthBased True when the actor has STR. Base, computer, and AI
 *                                          actors answer false.
 * @param {boolean} encumbranceInputs.is5e True when the actor stores movement in 5e inches.
 *
 * @returns {object} The eight derived fields, keyed as the encumbrance block holds them.
 */
export function encumbranceDerivedState({ carriedHeft, liftKg, actorIsStrengthBased, is5e }) {
    let percentCarried = 0;

    if (actorIsStrengthBased) {
        percentCarried = encumbrancePercentCarried({ carriedMassKg: carriedHeft.mass, liftKg });
    }

    const band = encumbrancePenaltyBandForPercent(percentCarried);

    return {
        actorIsStrengthBased,
        carriedMassKg: carriedHeft.mass,
        carriedWeightLbs: carriedHeft.weight,
        percent: percentCarried,
        dcvPenalty: band.dcv.value,
        dexRollPenalty: band.dexRoll.value,
        endCostPerTurn: band.endCostPerTurn,
        // Zero needs no conversion, and it is the common case. The conversion warns when it cannot
        // settle the edition, so an unloaded actor never reaches it.
        movementPenaltyInSystemUnits:
            band.movement.value === 0 ? 0 : convertMetersToSystemUnits(band.movement.value, is5e),
    };
}

/**
 * Build one ActiveEffect change row for a band penalty, with the mode and priority its operation needs.
 *
 * The change schema reads `type`. A `mode` key is dropped and type defaults to add, so an override written
 * as mode answers an addition of nothing.
 *
 * @param {string} key Change key to write.
 * @param {EncumbrancePenalty} penalty The band's descriptor for the quantity.
 * @param {number} value Figure to write. A caller that converts units passes the converted figure here.
 *
 * @returns {{key: string, value: number, type: string, priority: number}} One change row.
 */
export function encumbranceChangeRow(key, penalty, value) {
    const operation = penalty.type.toUpperCase();

    return {
        key,
        value,
        type: CONFIG.HERO.ACTIVE_EFFECT_MODES[operation],
        priority: CONFIG.HERO.ACTIVE_EFFECT_PRIORITY[operation],
    };
}

/**
 * Answer the penalty band one percent of lift capacity costs.
 *
 * The band holds the rule's own figures, before any offset. Penalty Skill Levels offset an addition, and the
 * caller applies that; an override sets a figure no offset can lift. The movement penalty and the END cost
 * never take an offset, so they come from this call alone.
 *
 * Both editions share the band. The movement figure stays in metres, the unit the rule states it in, and
 * each caller converts it to the units its actor stores.
 *
 * @param {number} percentCarried Percent of lift capacity, 0 or above.
 *
 * @returns {EncumbrancePenaltyBand} The band that percent selects.
 */
export function encumbrancePenaltyBandForPercent(percentCarried) {
    let selected = ENCUMBRANCE_PENALTIES[0];

    for (const band of ENCUMBRANCE_PENALTIES) {
        if (percentCarried >= band.minPercent) {
            selected = band;
        }
    }

    return selected;
}
