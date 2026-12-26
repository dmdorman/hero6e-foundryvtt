/**
 * The measurement rule for each actor type.
 */

import { FrozenSet } from "./freeze-helpers.mjs";
import { convertInchesToCm } from "./units.mjs";

/** Actor types whose rule stores no weight. */
export const NO_WEIGHT_TYPES = new FrozenSet(["computer", "ai", "base2"]);

/** Actor types whose rule stores no height. */
export const NO_HEIGHT_TYPES = new FrozenSet(["computer", "ai"]);

/**
 * Actor types whose height answers from their BASESIZE rule at prepare, so the stored HEIGHT field
 * holds null. A vehicle is absent: the create path stores its 1 m base once as
 * DEFAULT_VEHICLE_HEIGHT_CM.
 */
export const DERIVED_HEIGHT_TYPES = new FrozenSet(["base2"]);

/** The default character mass, in kilograms. */
export const DEFAULT_CHARACTER_MASS_KG = 100;

/** The default character height, in centimeters. */
export const DEFAULT_CHARACTER_HEIGHT_CM = 200;

/** The height Hero Designer gives a size 0 vehicle, in centimeters. */
export const DEFAULT_VEHICLE_HEIGHT_CM = 100;

/** The mantissas the Hero Size charts print, at any power of ten. */
const DISPLAY_SERIES_MANTISSAS = Object.freeze([1, 1.25, 1.6, 2, 2.5, 3.2, 4, 5, 6.4, 8]);

/**
 * Snap a figure to the nearest value in the book's display series. The Size charts print the
 * doubling rule rounded to this stylistic series: 125 m³ where the rule answers 128 m³ at size 6.
 *
 * @param {number} value The figure the doubling rule answers.
 *
 * @returns {number} The nearest series figure at the value's own scale.
 */
function displaySeriesFigure(value) {
    const exponent = Math.floor(Math.log10(value));

    // Each candidate comes from decimal text: 1.6 × 0.1 in binary answers 0.16000000000000003, and Number("1.6e-1") answers 0.16.
    const candidates = DISPLAY_SERIES_MANTISSAS.flatMap((mantissa) => [
        Number(`${mantissa}e${exponent}`),
        Number(`${mantissa}e${exponent + 1}`),
    ]);

    let nearest = candidates[0];

    for (const candidate of candidates) {
        if (Math.abs(candidate - value) < Math.abs(nearest - value)) {
            nearest = candidate;
        }
    }

    return nearest;
}

/**
 * The bounding figures of a vehicle at a SIZE level: the doubling rule — axes start at 2 m long and
 * 1 m wide and tall, doubling every 3 sizes — snapped to the figures the book prints.
 *
 * @param {number} sizeLevels The vehicle's SIZE characteristic value.
 *
 * @returns {{lengthMeters: number, widthMeters: number, heightMeters: number,
 *            volumeCubicMeters: number, lengthHexes: number, widthHexes: number, areaHexes: number}}
 *          The bounds in metres, cubic metres, and hexes.
 */
export function vehicleBounds(sizeLevels) {
    const axisDoublings = sizeLevels / 3;

    const lengthMeters = displaySeriesFigure(2 * Math.pow(2, axisDoublings));
    const widthMeters = displaySeriesFigure(Math.pow(2, axisDoublings));
    const heightMeters = widthMeters;

    // The book's 5e chart is its own series in hexes: it prints 6.4 hex where the metre column answers 12.5 m.
    const lengthHexes = displaySeriesFigure(Math.pow(2, axisDoublings));
    const widthHexes = displaySeriesFigure(Math.pow(2, axisDoublings - 1));

    return {
        lengthMeters,
        widthMeters,
        heightMeters,
        volumeCubicMeters: displaySeriesFigure(lengthMeters * widthMeters * heightMeters),
        lengthHexes,
        widthHexes,
        areaHexes: displaySeriesFigure(lengthHexes * widthHexes),
    };
}

/**
 * The height of a base at a BASESIZE level: 4 m, doubling every 3 sizes, snapped to the figures the
 * book prints.
 *
 * @param {number} baseSizeLevels The base's BASESIZE characteristic value.
 *
 * @returns {number} Height in meters.
 */
export function baseSizeHeightMeters(baseSizeLevels) {
    // The book prints 6 m at size 1, where the rule and this series both answer 5 m.
    return displaySeriesFigure(4 * Math.pow(2, baseSizeLevels / 3));
}

/**
 * The height a body-affecting power multiplies, before Growth, Density Increase, Shrinking, and SIZE
 * act. A base answers its BASESIZE rule; computer and AI answer null.
 *
 * @param {string} type The actor's type.
 * @param {object} model The actor's system data model.
 *
 * @returns {number|null} Height in meters.
 */
export function baseHeightMeters(type, model) {
    if (type === "base2") {
        return baseSizeHeightMeters(model.characteristics.basesize?.value || 0);
    }

    if (NO_HEIGHT_TYPES.has(type)) {
        return null;
    }

    const storedHeightIn = model.CHARACTER.CHARACTER_INFO.HEIGHT;

    if (!storedHeightIn) {
        return null;
    }

    return convertInchesToCm(storedHeightIn) / 100;
}
