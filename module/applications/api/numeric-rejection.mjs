/**
 * Tell a player that a field refused what they typed.
 *
 * `module/utility/numeric-input.mjs` reads a field's markup and answers yes or no. This module turns a "no"
 * into the two things a window can do: put the text the sheet drew back in the cell, and name what the cell
 * accepts. It is the only place field validation reaches `ui.notifications`, so a caller with no window can
 * validate without raising one.
 *
 * Three UIs report through here: the actor sheet, the item sheet, and the adder and modifier editor. The
 * editor persists on form submit, so it calls `validateNumericInput` and `rejectNumericInput` itself instead
 * of `commitNumericField`.
 */

import { commitNumericInput } from "../../utility/numeric-input.mjs";

/**
 * State what a contract accepts, for the player-facing message.
 *
 * max and min are inclusive values. minExclusive is exclusive.
 *
 * @param {{decimals: number, min: number|null, minExclusive: number|null, max: number|null}} contract The resolved contract.
 *
 * @returns {string} One short phrase.
 */
export function describeNumericSchema(contract) {
    const places = decimalPhraseFor(contract.decimals);
    const bounds = describeBounds(contract);
    const core = `digits with ${places}, no exponent`;

    if (bounds === "") {
        return core;
    }

    return `${core}, ${bounds}`;
}

/**
 * State the decimal places, for the player-facing message.
 *
 * @param {number} decimals Decimal places the field allows.
 *
 * @returns {string} One short phrase.
 */
function decimalPhraseFor(decimals) {
    if (decimals === 1) {
        return "one decimal place";
    }

    if (decimals === 2) {
        return "up to two decimal places";
    }

    return "no decimal point";
}

/**
 * State the declared bounds, for the player-facing message.
 *
 * max and min are inclusive values. minExclusive is exclusive.
 *
 * @param {{min: number|null, minExclusive: number|null, max: number|null}} contract The bounds of a resolved contract.
 *
 * @returns {string} The bound phrase, or an empty string when the range is open.
 */
function describeBounds({ min, minExclusive, max }) {
    if (minExclusive !== null && max !== null) {
        return `greater than ${minExclusive} and at most ${max}`;
    }

    if (minExclusive !== null) {
        return `greater than ${minExclusive}`;
    }

    if (min !== null && max !== null) {
        return `between ${min} and ${max}`;
    }

    if (min !== null) {
        return `at least ${min}`;
    }

    if (max !== null) {
        return `at most ${max}`;
    }

    return "";
}

/**
 * Find the words a player uses for one input.
 *
 * Markup wins in this order: a `data-field-label`, a `<label for>` pointing at the input's `id`, the first
 * label in the enclosing `.form-group`, then the first legend of the enclosing `fieldset`. The property path
 * answers last, because a player cannot read a path.
 *
 * @param {HTMLInputElement} input The input to name.
 *
 * @returns {string} The visible label, or the input's `name`.
 */
function labelForNumericInput(input) {
    if (input.dataset.fieldLabel) {
        return input.dataset.fieldLabel;
    }

    if (input.id) {
        const bound = input.ownerDocument.querySelector(`label[for="${input.id}"]`);

        if (bound?.textContent?.trim()) {
            return bound.textContent.trim();
        }
    }

    const group = input.closest(".form-group");
    const groupLabel = group?.querySelector("label")?.textContent?.trim();

    if (groupLabel) {
        return groupLabel;
    }

    const legend = input.closest("fieldset")?.querySelector("legend")?.textContent?.trim();

    if (legend) {
        return legend;
    }

    return input.name;
}

/**
 * Put the text the sheet last drew back into a rejected input, and tell the player what the field accepts.
 *
 * @param {HTMLInputElement} input The input whose change was rejected.
 * @param {{reason: "schema" | "shape" | "range", contract: {decimals: number, min: number|null, minExclusive: number|null, max: number|null}|null, error?: import("../../utility/numeric-input.mjs").InputElementNumberSchemaError}} result
 *     The rejection from `validateNumericInput`.
 * @param {string} [label] Name shown to the player. Omit it to let `labelForNumericInput` answer.
 *
 * @returns {void}
 */
export function rejectNumericInput(input, result, label) {
    if (result.reason === "schema") {
        console.error(result.error);
        ui.notifications.error(result.error.message);
        return;
    }

    input.value = input.defaultValue;

    const name = label ?? labelForNumericInput(input);

    ui.notifications.error(`${name} needs ${describeNumericSchema(result.contract)}.`);
}

/**
 * Validate one number input, write it through the sheet's writer, and report a rejection.
 *
 * This is the entry point a sheet's `change` handler calls. `commitNumericInput` decides and writes; this
 * function adds the report, because only a sheet has a window to report in.
 *
 * @param {HTMLInputElement} input The input that changed.
 * @param {(value: number|string) => Promise<unknown>} write Writes the parsed number, or the raw text of a
 *     non-numeric input.
 * @param {string} [label] Name shown to the player when the value is rejected. Omit it to let the markup
 *     answer.
 *
 * @returns {Promise<{ok: true, value: number|string}
 *     | {ok: false, reason: "schema" | "shape" | "range", contract: {decimals: number, min: number|null, minExclusive: number|null, max: number|null}|null, error?: import("../../utility/numeric-input.mjs").InputElementNumberSchemaError}>}
 *     The value the writer received, or the rejection that stopped the write.
 */
export async function commitNumericField(input, write, label) {
    const result = await commitNumericInput(input, write);

    if (!result.ok) {
        rejectNumericInput(input, result, label);
    }

    return result;
}
