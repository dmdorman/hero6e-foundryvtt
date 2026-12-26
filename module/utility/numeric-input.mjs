/**
 * Number input validation for sheets.
 *
 * The markup declares each field with standard HTML attributes alone. `step` sets the number of
 * decimal places, and `min`, `max`, and `data-min-exclusive` bound the value. Five declarations cover
 * the basic numeric types. The markup is what this module reads; the Name column only states what
 * each one means.
 *
 * | Name                      | Markup                                        | Example values  |
 * | ------------------------- | --------------------------------------------- | --------------- |
 * | integers                  | `step="1"`                                    | -5, 0, 42       |
 * | whole numbers             | `step="1" min="0"`                            | 0, 1, 42        |
 * | real numbers              | `step="0.1"` or `step="0.01"`                 | -1.5, 0, 2.75   |
 * | non-negative real numbers | `step="0.1" min="0"` or `step="0.01" min="0"` | 0, 0.25, 2.75   |
 * | positive real numbers     | `step="0.01" data-min-exclusive="0"`          | 0.01, 2.75      |
 *
 * `step` picks the precision. `1` allows no decimal point, `0.1` allows one place, and `0.01` allows
 * two. `min` picks the sign. An absent `min`, or one below zero, admits a minus; `min="0"` or above
 * does not. A range that reaches far into the negatives needs no declaration, because no `min` means
 * no floor. `min="-5" max="-3"` takes `-5`, `-4`, and `-3`, and refuses `-2` and `0`.
 *
 * `data-min-exclusive` states a bound the value must exceed. `data-min-exclusive="0"` refuses `0`
 * and every minus, and admits `0.01`. The browser cannot enforce an exclusive bound while typing, so
 * this module is the enforcement, not the backstop. Markup declares one lower bound: `min` or
 * `data-min-exclusive`.
 *
 * Add `max` to cap the top of a range.
 *
 * A typed `-0` becomes `0` here, before any comparison runs, so no field can store negative zero. The
 * same normalising drops leading zeros, so `010` reads as `10` and `-010` reads as `-10`.
 *
 * The browser enforces what it can during typing. This module is the backstop, because a cleared
 * `input type="number"` still reports an empty string and a browser still accepts an exponent such as
 * `1e5`.
 */

/** Allowed `step` values, mapped to the decimal places they permit. */
export const NUMBER_STEPS = Object.freeze({ 1: 0, 0.1: 1, 0.01: 2 });

/**
 * Sign part of the value pattern.
 *
 * A leading minus is legal text in every shape. The `min` bound decides whether the value survives.
 */
const SIGN_PATTERN = "[+-]?";

/** Thrown when markup does not declare a usable number contract. */
export class InputElementNumberSchemaError extends Error {
    /**
     * Build the error.
     *
     * @param {string} reason Why the declaration is unusable.
     * @param {HTMLInputElement} input The input with the bad declaration.
     */
    constructor(reason, input) {
        super(`${reason}. ${describeElement(input)}`);

        this.name = "InputElementNumberSchemaError";
        this.reason = reason;
        this.element = describeElement(input);
    }
}

/**
 * Dump the markup of one input, for error messages.
 *
 * An `input` has no inner HTML, so the dump is the element itself.
 *
 * @param {HTMLInputElement} input The input to describe.
 *
 * @returns {string} The outer HTML, cut to 400 characters.
 */
export function describeElement(input) {
    if (!input || typeof input !== "object") {
        return `element: ${String(input)}`;
    }

    const tag = input.tagName?.toLowerCase?.() ?? "element";

    if (typeof input.outerHTML !== "string" || input.outerHTML === "") {
        return `element: <${tag}>`;
    }

    return `element: ${input.outerHTML.slice(0, 400)}`;
}

/**
 * Resolve the contract one input declares.
 *
 * `step` gives the decimal places and `min` gives the sign rule. `min`, `minExclusive`, and `max`
 * become bounds, so the caller checks the value against the same numbers the markup declares.
 * `minExclusive` comes from `data-min-exclusive`, because core markup helpers drop unknown top-level
 * hash keys and forward only `dataset`.
 *
 * @param {HTMLInputElement} input The input to read.
 *
 * @returns {{decimals: number, min: number|null, minExclusive: number|null, max: number|null}} The resolved contract.
 *
 * @throws {InputElementNumberSchemaError} When `step` is missing or unknown, a bound is not a number, or the bounds invert.
 */
export function readNumericSchema(input) {
    const step = input?.getAttribute?.("step") ?? input?.dataset?.step;

    if (!Object.hasOwn(NUMBER_STEPS, step ?? "")) {
        throw new InputElementNumberSchemaError(
            `Number input needs step of 1, 0.1, or 0.01 but reads step="${String(step)}"`,
            input,
        );
    }

    const decimals = NUMBER_STEPS[step];
    const minimum = boundAttribute(input, "min");
    const exclusiveMinimum = boundAttribute(input, "data-min-exclusive");
    const maximum = boundAttribute(input, "max");

    if (minimum !== null && maximum !== null && maximum < minimum) {
        throw new InputElementNumberSchemaError(`Number input declares min="${minimum}" above max="${maximum}"`, input);
    }

    if (exclusiveMinimum !== null && maximum !== null && maximum <= exclusiveMinimum) {
        throw new InputElementNumberSchemaError(
            `Number input declares max="${maximum}" at or below data-min-exclusive="${exclusiveMinimum}"`,
            input,
        );
    }

    return { decimals, min: minimum, minExclusive: exclusiveMinimum, max: maximum };
}

/**
 * Parse a plain number against a resolved contract.
 *
 * This function checks the shape of the text: plain digits, the declared decimal places, no exponent.
 * It does not check the range, because `withinDeclaredBounds` does that against the same `min`,
 * `minExclusive`, and `max` the markup declares.
 *
 * @param {string} value Raw `input.value`.
 * @param {{decimals: number, min: number|null, minExclusive: number|null, max: number|null}} contract The resolved contract.
 *
 * @returns {number|null} The number, or null when the text breaks the contract.
 */
export function parseNumericInput(value, contract) {
    if (!contract || typeof value !== "string") {
        return null;
    }

    const text = value.trim();
    const digits = digitsPatternFor(contract.decimals);

    if (!new RegExp(`^${SIGN_PATTERN}${digits}$`).test(text)) {
        return null;
    }

    const parsed = Number(text);

    if (!Number.isFinite(parsed)) {
        return null;
    }

    if (parsed === 0) {
        return 0;
    }

    return parsed;
}

/**
 * Rewrite accepted text in its shortest form, so a field cannot keep leading zeros.
 *
 * `010` becomes `10`, `-010` becomes `-10`, `+010` becomes `10`, and any zero becomes `0`. A zero that
 * carries a decimal place keeps the digit before the point, so `0.5` stays `0.5`.
 *
 * @param {string} value Raw `input.value`.
 * @param {{decimals: number, min: number|null, minExclusive: number|null, max: number|null}} contract The resolved contract.
 *
 * @returns {string|null} The canonical text, or null when the text breaks the contract.
 */
export function canonicalNumericText(value, contract) {
    if (parseNumericInput(value, contract) === null) {
        return null;
    }

    const text = value.trim();
    const negative = text.startsWith("-");
    const [whole, fraction] = text.replace(/^[+-]/, "").split(".");
    const trimmed = whole.replace(/^0+(?=\d)/, "");

    if (Number(trimmed) === 0 && (fraction === undefined || Number(fraction) === 0)) {
        return "0";
    }

    const sign = negative ? "-" : "";

    if (fraction === undefined) {
        return `${sign}${trimmed}`;
    }

    return `${sign}${trimmed}.${fraction}`;
}

/**
 * Build the digit pattern for one decimal ceiling.
 *
 * @param {number} decimals Decimal places the field allows.
 *
 * @returns {string} Regular expression source that matches plain digits, with no exponent.
 */
function digitsPatternFor(decimals) {
    if (decimals === 0) {
        return "\\d+";
    }

    return `\\d+(?:\\.\\d{1,${decimals}})?`;
}

/**
 * Check a parsed number against the bounds the contract carries.
 *
 * @param {number} value The parsed number.
 * @param {{min: number|null, minExclusive: number|null, max: number|null}} contract The resolved contract.
 *
 * @returns {boolean} True when the value sits inside the declared bounds.
 */
export function withinDeclaredBounds(value, contract) {
    if (contract.min !== null && value < contract.min) {
        return false;
    }

    if (contract.minExclusive !== null && value <= contract.minExclusive) {
        return false;
    }

    if (contract.max !== null && value > contract.max) {
        return false;
    }

    return true;
}

/**
 * Read one bound attribute as a number, keeping "absent" distinct from zero.
 *
 * @param {HTMLInputElement} input The input to read.
 * @param {string} name Attribute name.
 *
 * @returns {number|null} The number, or null when the attribute is absent.
 *
 * @throws {InputElementNumberSchemaError} When the attribute holds something other than a number.
 */
function boundAttribute(input, name) {
    const raw = input?.getAttribute?.(name);

    if (raw === null || raw === "") {
        return null;
    }

    const parsed = Number(raw);

    if (!Number.isFinite(parsed)) {
        throw new InputElementNumberSchemaError(`Number input declares ${name}="${raw}" which is not a number`, input);
    }

    return parsed;
}

/**
 * State whether one input carries a number contract the sheet must enforce.
 *
 * Markup opts a field in with `type="number"` or `data-dtype="Number"`. Only an `<input>` carries such a
 * contract. A `<select data-dtype="Number">` exists so Foundry casts the chosen option, and its text comes
 * from the option list rather than from a player's keyboard, so no rule applies to it. Text, checkbox, and
 * textarea keep their raw value for the same reason.
 *
 * @param {HTMLInputElement} input The input to read.
 *
 * @returns {boolean} True when the value must parse as a number.
 */
export function declaresNumberContract(input) {
    return input.tagName === "INPUT" && (input.type === "number" || input.dataset.dtype === "Number");
}

/**
 * Check one input's text against the contract its own markup declares.
 *
 * This function reads and decides. It writes nothing: no document, and not even the input.
 *
 * A `step` the module does not know, a bound that is not a number, or inverted bounds are a markup bug, not
 * a player error, so they report `reason: "schema"` and carry the thrown `InputElementNumberSchemaError`.
 * Text the contract cannot describe reports `reason: "shape"`. A number outside the bounds reports
 * `reason: "range"`.
 *
 * @param {HTMLInputElement} input The input to check.
 *
 * @returns {{ok: true, value: number, contract: {decimals: number, min: number|null, minExclusive: number|null, max: number|null}, text: string}
 *     | {ok: false, reason: "schema" | "shape" | "range", contract: {decimals: number, min: number|null, minExclusive: number|null, max: number|null}|null, error?: InputElementNumberSchemaError}}
 *     The parsed number and canonical text, or the reason the text was rejected.
 *
 * @throws {Error} Anything other than `InputElementNumberSchemaError` from the contract read.
 */
export function validateNumericInput(input) {
    let contract;

    try {
        contract = readNumericSchema(input);
    } catch (error) {
        if (!(error instanceof InputElementNumberSchemaError)) {
            throw error;
        }

        return { ok: false, reason: "schema", contract: null, error };
    }

    const parsed = parseNumericInput(input.value, contract);

    if (parsed === null) {
        return { ok: false, reason: "shape", contract };
    }

    if (!withinDeclaredBounds(parsed, contract)) {
        return { ok: false, reason: "range", contract };
    }

    const text = canonicalNumericText(input.value, contract);

    // `canonicalNumericText` answers null only for text `parseNumericInput` already refused.
    return { ok: true, value: parsed, contract, text: text ?? input.value };
}

/**
 * Validate one number input, then hand the parsed value to a writer.
 *
 * A rejected change writes nothing and returns the rejection, so the caller decides what the player sees.
 * `commitNumericField` in the sheet layer reports that rejection: put the drawn text back, then say what the
 * field accepts.
 *
 * Non-numeric inputs keep their raw value, so a sheet may route every change through this function.
 *
 * @param {HTMLInputElement} input The input that changed.
 * @param {(value: number|string) => Promise<unknown>} write Writes the parsed number, or the raw text of a
 *     non-numeric input.
 *
 * @returns {Promise<{ok: true, value: number|string}
 *     | {ok: false, reason: "schema" | "shape" | "range", contract: {decimals: number, min: number|null, minExclusive: number|null, max: number|null}|null, error?: InputElementNumberSchemaError}>}
 *     The value a writer received, or the rejection that stopped the write.
 */
export async function commitNumericInput(input, write) {
    if (!declaresNumberContract(input)) {
        await write(input.value);
        return { ok: true, value: input.value };
    }

    const result = validateNumericInput(input);

    if (!result.ok) {
        return result;
    }

    if (result.text !== input.value) {
        input.value = result.text;
    }

    await write(result.value);

    return { ok: true, value: result.value };
}
