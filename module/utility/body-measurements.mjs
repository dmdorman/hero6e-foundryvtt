/**
 * The body-measurement rule for each actor type.
 */

import { FrozenSet } from "./freeze-helpers.mjs";
import { convertInchesToCm } from "./units.mjs";

/** Actor types whose rule stores no weight. */
export const NO_WEIGHT_TYPES = new FrozenSet(["computer", "ai", "base2"]);

/** Actor types whose rule stores no height. */
export const NO_HEIGHT_TYPES = new FrozenSet(["computer", "ai"]);

/**
 * Actor types whose height answers from a size table at prepare, so the stored HEIGHT field holds null.
 * A vehicle is absent: its base is the constant 1 m below, which the create path stores once.
 */
export const DERIVED_HEIGHT_TYPES = new FrozenSet(["base2"]);

/** The default character mass, in kilograms. */
export const DEFAULT_CHARACTER_MASS_KG = 100;

/** The default character height, in centimeters. */
export const DEFAULT_CHARACTER_HEIGHT_CM = 200;

/** The height Hero Designer gives a size 0 vehicle, in centimeters. */
export const DEFAULT_VEHICLE_HEIGHT_CM = 100;

/**
 * One bounding dimension of a vehicle from the Vehicle Size table.
 *
 * @param {number} sizeLevels The vehicle's SIZE characteristic value.
 *
 * @returns {number} Dimension in meters.
 */
export function vehicleDimensionMeters(sizeLevels) {
    return Math.pow(2, sizeLevels);
}

/** Base height in meters, indexed by BASESIZE, from the Base Size table. */
const BASE_SIZE_HEIGHT_METERS = Object.freeze([
    4, 6, 6.4, 8, 10, 12.5, 16, 20, 25, 32, 40, 50, 64, 80, 100, 125, 160, 200, 250,
]);

/**
 * The height of a base from the Base Size table.
 *
 * @param {number} baseSizeLevels The base's BASESIZE characteristic value.
 *
 * @returns {number} Height in meters. Sizes above 18 answer the last row.
 */
export function baseSizeHeightMeters(baseSizeLevels) {
    const index = Math.min(Math.max(0, Math.trunc(baseSizeLevels)), BASE_SIZE_HEIGHT_METERS.length - 1);

    return BASE_SIZE_HEIGHT_METERS[index];
}

/**
 * The height a body-affecting power multiplies: the figure the actor's own size comes from, before
 * Growth, Density Increase, Shrinking, and SIZE act.
 *
 * @param {string} type The actor's type.
 * @param {object} model The actor's system data model.
 *
 * @returns {number|null} Height in meters. A base answers its Base Size row. Computer and AI answer
 *                        null; they store no height.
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
