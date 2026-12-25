import { HeroDialogV2 } from "../applications/api/hero-app-mixin.mjs";

const { renderTemplate } = foundry.applications.handlebars;

export const DICE_SO_NICE_CUSTOM_SETS = Object.freeze({
    HIT_LOC: {
        colorset: "Hit Location - Body Part",
        foreground: "black",
        background: "red",
        edge: "red",
        material: "wood",
        fontScale: {
            d6: 1.1,
        },
        visibility: "visible",
    },
    HIT_LOC_SIDE: {
        colorset: "Hit Location - Body Side",
        foreground: "black",
        background: "green",
        edge: "green",
        material: "wood",
        fontScale: {
            d6: 1.1,
        },
        visibility: "visible",
    },
    KNOCKBACK: {
        colorset: "Knockback",
        foreground: "black",
        background: "orange",
        edge: "orange",
        material: "wood",
        fontScale: {
            d6: 1.1,
        },
        visibility: "visible",
    },
    STUNx: {
        colorset: "Stun Multiplier",
        foreground: "white",
        background: "blue",
        edge: "blue",
        material: "wood",
        fontScale: {
            d6: 1.1,
        },
        visibility: "visible",
    },
    STUN_FOR_END: {
        colorset: "STUN for END",
        foreground: "white",
        background: "brown",
        edge: "brown",
        material: "wood",
        fontScale: {
            d6: 1.1,
        },
        visibility: "visible",
    },
});

// v12 classes and namespace
const Die = foundry.dice.terms.Die;
const NumericTerm = foundry.dice.terms.NumericTerm;
const OperatorTerm = foundry.dice.terms.OperatorTerm;
const RollTermClass = foundry.dice.terms.RollTerm;

/**
 * Add our custom colour sets into Dice So Nice! This allows users to see what the colour set is for each function.
 * Players can then choose to use that theme for maximum confusion as to which are their rolls and which
 * are the extras for hit location, stun multiplier, etc.
 */
Hooks.once("diceSoNiceReady", (diceSoNice) => {
    Object.keys(DICE_SO_NICE_CUSTOM_SETS).forEach((key) => {
        const customSet = DICE_SO_NICE_CUSTOM_SETS[key];

        diceSoNice.addColorset(
            {
                name: customSet.colorset,
                description: `${customSet.colorset} Dice`,
                category: game.system.title,
                ...customSet,
            },
            "default",
        );
    });
});

/**
 * We override aspects of the FoundryVTT Roll class.
 */
export class HeroRoll extends foundry.dice.Roll {
    static DieClass = Die;

    static initialize() {
        // Override the default chat template so that we can have HTML in our flavour text.
        HeroRoll.CHAT_TEMPLATE = `systems/${game.system.id}/templates/chat/roll.hbs`;

        CONFIG.Dice.rolls.push(this);
    }
}

/**
 * @typedef {Object} TermMetadataEntry
 * @param {string} term
 * @param {number} originalTermIndex
 * @param {number} termIndex
 * @param {HeroRoller.QUALIFIER} qualifier
 * @param {number} originalTermCardinality
 * @param {number} termCardinality
 * @param {number} signMultiplier
 * @param {number} min
 * @param {number} max
 * @param {string} classDecorators
 */

/**
 * @typedef {Object} TermClusterEntry
 * @param {Object} base
 * @param {TermMetadataEntry} baseMetadata
 * @param {Object} calculated
 * @param {TermMetadataEntry} calculatedMetadata
 */

/**
 * @typedef {Object} HitLocationInfo
 * @property {string} name
 * @property {"Left" | "Right" | ""} side
 * @property {string} fullName
 * @property {number} stunMultiplier
 * @property {number} bodyMultiplier
 */
export class HeroRoller {
    static STANDARD_EFFECT_DIE_ROLL = 3;
    static STANDARD_EFFECT_HALF_DIE_ROLL = 1;

    static ROLL_TYPE = {
        BASIC: "basic",
        SUCCESS: "success",
        NORMAL: "normal",
        KILLING: "killing",
        ADJUSTMENT: "adjustment",
        ENTANGLE: "entangle",
        FLASH: "flash",
        EFFECT: "effect",
        LUCK: "luck",
        UNLUCK: "unluck",
    };

    static QUALIFIER = {
        FULL_DIE: "full dice",
        HALF_DIE: "half dice",
        FULL_DIE_LESS_ONE: "full dice less 1",
        FULL_DIE_LESS_ONE_MIN_ONE: "full dice less 1 min 1",

        NUMBER: "number",
    };

    static #qualifierToKillingDC = {
        [HeroRoller.QUALIFIER.FULL_DIE]: 3,
        [HeroRoller.QUALIFIER.HALF_DIE]: 2,
        [HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE]: 2,
        [HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE_MIN_ONE]: 2,
        [HeroRoller.QUALIFIER.NUMBER]: 1,
    };

    static #sum(term) {
        return term.reduce((subTotal, result) => {
            return subTotal + result;
        }, 0);
    }

    static #extractPropertyFromTermsCluster(termsCluster, property) {
        return termsCluster.map((termCluster) => termCluster[property]);
    }

    /**
     * Add Dice So Nice dice skinning to rolls.
     */
    static #addDiceSoNiceSkinning(roll) {
        if (roll?.options?.appearance && roll.dice.length > 0) {
            roll.dice[0].options.appearance = roll.options.appearance;
        }

        return roll;
    }

    /**
     * The underlying parser makes some assumptions about flavor text assuming their syntax. We don't allow
     * that with this dice roller. As a simple fix, just replace square brackets with a parenthesis.
     */
    static #sanitizeFlavorText(flavorText) {
        const sanitizedText = flavorText?.replace("[", "(").replace("]", ")");

        if (sanitizedText !== flavorText) {
            console.warn(`Sanitized invalid flavor text: '${flavorText}'`);
        }

        return sanitizedText;
    }

    /**
     * @type {TermClusterEntry[]}
     */
    _termsCluster;

    constructor(options, rollClass = HeroRoll) {
        this._buildRollClass = rollClass;

        this._options = options;
        this._rollObj = undefined;

        this._formulaTerms = [];

        this._type = HeroRoller.ROLL_TYPE.BASIC;
        this._typeTag = undefined;
        this._is5eRoll = false;

        this._termsCluster = [];

        this._killingStunMultiplierHeroRoller = undefined;
        this._killingBaseStunMultiplier = 0;
        this._killingAdditionalStunMultiplier = 0;
        this._killingBaseStunMultiplierDiceParts = {
            d6Count: 0,
            halfDieCount: 0,
            d6Less1DieCount: 0,
            constant: 0,
        };

        this._standardEffect = false;

        this._hitLocation = {
            name: "body",
            num: 0, // Body isn't really a valid HitLocation but we need a placeholder
            side: "",
            fullName: "body",
            stunMultiplier: 1,
            bodyMultiplier: 1,
        };

        this._hitLocationRoller = undefined;
        this._useHitLocation = false;
        this._alreadyHitLocation = "none";
        this._doNotPromptUserForPlacedShotSelection = false;
        this._placedShotHitLocationOverride = 0;

        this._hitSideRoller = undefined;
        this._useHitLocationSide = false;
        this._alreadyHitLocationSide = "none";

        this._successValue = undefined;
        this._successRolledValue = undefined;
        this._successTags = [];

        // STUN only?
        this._noBody = false;
    }

    getType() {
        return this._type;
    }

    is5eRoll() {
        return this._is5eRoll;
    }

    makeBasicRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.BASIC;
        }
        return this;
    }

    makeSuccessRoll(apply = true, successValue, description, tooltip) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.SUCCESS;
            this._successValue = successValue;

            this._typeTag = description
                ? {
                      name: description,
                      value: successValue,
                      title: tooltip,
                  }
                : null;
        }
        return this;
    }

    makeNormalRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.NORMAL;
        }
        return this;
    }

    makeKillingRoll(apply = true, stunMultiplierDiceParts) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.KILLING;
            if (!stunMultiplierDiceParts) {
                this._killingBaseStunMultiplierDiceParts = this._is5eRoll
                    ? { d6Count: 0, d6Less1DieCount: 1, halfDieCount: 0, constant: 0 }
                    : { d6Count: 0, d6Less1DieCount: 0, halfDieCount: 1, constant: 0 };
            } else {
                this._killingBaseStunMultiplierDiceParts = stunMultiplierDiceParts;
            }
        }
        return this;
    }

    makeAdjustmentRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.ADJUSTMENT;
        }
        return this;
    }

    makeEntangleRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.ENTANGLE;
        }
        return this;
    }

    makeFlashRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.FLASH;
        }
        return this;
    }

    makeLuckRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.LUCK;
        }
        return this;
    }

    makeUnluckRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.UNLUCK;
        }
        return this;
    }

    makeEffectRoll(apply = true) {
        if (apply) {
            this._type = HeroRoller.ROLL_TYPE.EFFECT;
        }
        return this;
    }

    modifyToStandardEffect(apply = true) {
        if (apply) {
            if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
                throw new Error(`Doesn't make sense to modifyToStandardEffect for ${this._type} roll`);
            }

            this._standardEffect = true;
        }
        return this;
    }

    modifyTo5e(apply = false) {
        if (apply) {
            this._is5eRoll = true;
            this.makeKillingRoll(this._type === HeroRoller.ROLL_TYPE.KILLING, this._killingBaseStunMultiplierDiceParts);
        }
        return this;
    }

    modifyToDoNoBody(apply = true) {
        if (apply) {
            if (this._type === HeroRoller.ROLL_TYPE.NORMAL) {
                this._noBody = true;
            } else {
                throw new Error(`Doesn't make sense to make non normal attack STUN only`, this);
            }
        }
        return this;
    }

    modifyToDoBody(apply = true) {
        if (apply) {
            if (this._type === HeroRoller.ROLL_TYPE.NORMAL) {
                this._noBody = false;
            } else {
                throw new Error(`Doesn't make sense to make non normal attack BODY/STUN`, this);
            }
        }
        return this;
    }

    /**
     *
     * @param {Boolean} useHitLocation
     * @param {String} alreadyHitLocation
     * @param {Boolean} useHitLocationSide
     * @param {String} alreadyHitLocationSide
     * @param {Boolean} [doNotPromptUserForPlacedShotSelection] - used for testing and shouldn't be required otherwise
     * @param {Number} [placedShotHitLocationOverride] - used for testing and shouldn't be required otherwise
     *
     * @returns
     */
    addToHitLocation(
        useHitLocation = true,
        alreadyHitLocation = "none",
        useHitLocationSide = false,
        alreadyHitLocationSide = "none",
        doNotPromptUserForPlacedShotSelection = game.settings.get(game.system.id, "hit locations") !==
            "hitLocationsWithSectional",
        placedShotHitLocationOverride = 0, // An invalid value
    ) {
        if (useHitLocation) {
            if (
                this._type === HeroRoller.ROLL_TYPE.BASIC ||
                this._type === HeroRoller.ROLL_TYPE.SUCCESS ||
                this._type === HeroRoller.ROLL_TYPE.LUCK ||
                this._type === HeroRoller.ROLL_TYPE.UNLUCK
            ) {
                throw new Error(`Doesn't make sense to addToHitLocation for ${this._type} roll`);
            }

            this._useHitLocation = useHitLocation;
            this._alreadyHitLocation = alreadyHitLocation;

            this._useHitLocationSide = useHitLocationSide;
            if (useHitLocationSide) {
                this._alreadyHitLocationSide = alreadyHitLocationSide;
            }

            this._doNotPromptUserForPlacedShotSelection = doNotPromptUserForPlacedShotSelection;
            if (doNotPromptUserForPlacedShotSelection) {
                this._placedShotHitLocationOverride = placedShotHitLocationOverride;
            }
        }
        return this;
    }

    /**
     *
     * @param {DICE_SO_NICE_CUSTOM_SETS} purpose
     *
     * @returns {HeroRoller}
     */
    setPurpose(purpose) {
        if (purpose && game.settings.get(game.system.id, "DiceSkinning")) {
            if (!this._options) this._options = {};
            this._options.appearance = foundry.utils.deepClone(purpose);
        }

        return this;
    }

    /**
     * NOTE: V12, on the other hand, cannot handle starting with an operatorTerm and cannot handle negative dice terms.
     * Potentially add an extra term to help.
     *
     * @returns {Number} numDice
     */
    static WORK_AROUND_STRING = "v12+ work around";
    #prefixFormula(numDice) {
        if (this._formulaTerms.length === 0) {
            if (numDice < 0) {
                this._formulaTerms.push(
                    new NumericTerm({
                        number: 0,
                        options: {
                            _hrQualifier: HeroRoller.QUALIFIER.NUMBER,
                            _hrTag: {
                                name: HeroRoller.WORK_AROUND_STRING,
                                value: 0,
                                title: null,
                            },
                        },
                    }),
                );
                this._formulaTerms.push(new OperatorTerm({ operator: "-" }));
            }
        } else {
            this.#addOperatorTerm(numDice >= 0 ? "+" : "-");
        }

        return Math.abs(numDice);
    }

    #addOperatorTerm(operator) {
        this._formulaTerms.push(new OperatorTerm({ operator: operator }));
    }

    addDice(numDice, description, tooltip) {
        if (!numDice) {
            return this;
        }

        numDice = this.#prefixFormula(numDice);

        this._formulaTerms.push(
            new this._buildRollClass.DieClass({
                faces: 6,
                number: numDice,
                options: {
                    _hrQualifier: HeroRoller.QUALIFIER.FULL_DIE,
                    flavor: HeroRoller.#sanitizeFlavorText(description),
                    _hrTag: !description
                        ? undefined
                        : {
                              name: description,
                              value: numDice,
                              title: tooltip,
                          },
                },
            }),
        );

        return this;
    }

    addHalfDice(numHalfDice, description, tooltip) {
        if (!numHalfDice) {
            return this;
        }

        if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
            throw new Error(`Doesn't make sense to addHalfDice for ${this._type} roll`);
        }

        numHalfDice = this.#prefixFormula(numHalfDice);

        this._formulaTerms.push(
            new this._buildRollClass.DieClass({
                faces: 6,
                number: numHalfDice,
                options: {
                    _hrQualifier: HeroRoller.QUALIFIER.HALF_DIE,
                    flavor: HeroRoller.#sanitizeFlavorText(description),
                    _hrTag: !description
                        ? undefined
                        : {
                              name: description,
                              value: numHalfDice,
                              title: tooltip,
                          },
                },
            }),
        );

        return this;
    }

    addDiceMinus1(numDiceMinusOne, description, tooltip) {
        if (!numDiceMinusOne) {
            return this;
        }

        if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
            throw new Error(`Doesn't make sense to addDiceMinus1 for ${this._type} roll`);
        }

        numDiceMinusOne = this.#prefixFormula(numDiceMinusOne);

        this._formulaTerms.push(
            new this._buildRollClass.DieClass({
                faces: 6,
                number: numDiceMinusOne,
                options: {
                    _hrQualifier: HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE,
                    flavor: HeroRoller.#sanitizeFlavorText(description),
                    _hrTag: !description
                        ? undefined
                        : {
                              name: description,
                              value: numDiceMinusOne,
                              title: tooltip,
                          },
                },
            }),
        );

        return this;
    }

    addDieMinus1Min1(numDice, description, tooltip) {
        if (!numDice) {
            return this;
        }

        if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
            throw new Error(`Doesn't make sense to addDieMinus1Min1 for ${this._type} roll`);
        }

        numDice = this.#prefixFormula(numDice);

        this._formulaTerms.push(
            new this._buildRollClass.DieClass({
                faces: 6,
                number: numDice,
                options: {
                    _hrQualifier: HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE_MIN_ONE,
                    flavor: HeroRoller.#sanitizeFlavorText(description),
                    _hrTag: !description
                        ? undefined
                        : {
                              name: description,
                              value: numDice,
                              title: tooltip,
                          },
                },
            }),
        );

        return this;
    }

    addNumber(value, description, tooltip, options = {}) {
        if (value === 0 ? !options.showZero : !value) {
            return this;
        }

        if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
            throw new Error(`Doesn't make sense to addNumber for ${this._type} roll`);
        }

        if (this._formulaTerms.length > 0) {
            this.#addOperatorTerm(value >= 0 ? "+" : "-");
        }

        // For numeric terms, since they can be negative, we need to compensate for
        // the operator term that prefixes them. The _hrTag value stays the same since
        // we just use that directly for display without getting the preceeding OperatorTerm.
        const termValue = this._formulaTerms.length > 0 ? Math.abs(value) : value;
        this._formulaTerms.push(
            new NumericTerm({
                number: termValue,
                options: {
                    _hrQualifier: HeroRoller.QUALIFIER.NUMBER,
                    flavor: HeroRoller.#sanitizeFlavorText(description),
                    _hrTag: !description
                        ? undefined
                        : {
                              name: description,
                              value: value,
                              title: tooltip,
                          },
                },
            }),
        );

        return this;
    }

    /**
     * Add/subtract value to the success target but not the dice roll.
     *
     * @param {number} value Contribution to the target, e.g. -3 for an encumbrance penalty. Skipped when falsy.
     * @param {string} description Tag name shown on the card.
     * @param {string} [tooltip] Tag tooltip. Omit for no tooltip.
     *
     * @returns {HeroRoller} This roller, for chaining.
     */
    addSuccessNumber(value, description, tooltip) {
        if (value) {
            if (this._type !== HeroRoller.ROLL_TYPE.SUCCESS) {
                throw new Error(`Doesn't make sense to addSuccessNumber for ${this._type} roll`);
            }

            this._successValue += value;

            if (this._typeTag) {
                this._typeTag.value = this._successValue;
            }

            this._successTags.push({ value: value, name: description, title: tooltip });
        }

        return this;
    }

    /** Standard to-hit prologue: base 11 plus the attacking CV, kept visible even at 0 */
    addToHitBase(hitCharacteristic, attacksWith) {
        return this.addNumber(11, "Base to hit").addNumber(hitCharacteristic, attacksWith, undefined, {
            showZero: true,
        });
    }

    addStunMultiplier(levels) {
        if (levels) {
            if (
                this._type === HeroRoller.ROLL_TYPE.BASIC ||
                this._type === HeroRoller.ROLL_TYPE.SUCCESS ||
                this._type === HeroRoller.ROLL_TYPE.LUCK ||
                this._type === HeroRoller.ROLL_TYPE.UNLUCK
            ) {
                throw new Error(`Doesn't make sense to addStunMultiplier for ${this._type} roll`);
            }

            this._killingAdditionalStunMultiplier += levels;
        }
        return this;
    }

    async roll(options) {
        // Build the Foundry pseudo random roller. If no terms are provided, then provide one that equals 0 to
        // ensure that everything else works.
        this._rollObj = this._buildRollClass.fromTerms(
            this._formulaTerms.length > 0
                ? this._formulaTerms
                : [
                      new NumericTerm({
                          number: 0,
                          options: {
                              flavor: "No roller terms provided",
                          },
                      }),
                  ],
            this._options,
        );

        await this._rollObj.evaluate(options);

        await this.#calculateResults();

        return this;
    }

    async #calculateResults() {
        await this.#calculateStunMultiplierIfAppropriate();

        await this.#calculateHitLocationIfAppropriate();

        this.#calculate();

        this.#calculateAutoSuccessOrFailureIfAppropriate();
    }

    /**
     * Return raw roll objects. Should only be used for message system integration.
     */
    rawRolls() {
        return [
            HeroRoller.#addDiceSoNiceSkinning(this._rollObj),
            HeroRoller.#addDiceSoNiceSkinning(this._killingStunMultiplierHeroRoller?.rawRolls()),
            HeroRoller.#addDiceSoNiceSkinning(this._hitLocationRoller?.rawRolls()),
            HeroRoller.#addDiceSoNiceSkinning(this._hitSideRoller?.rawRolls()),
        ]
            .flat()
            .filter(Boolean);
    }

    async render(flavor, isPrivate = false) {
        // PH: FIXME: isPrivate should be provided everywhere explicitly
        const template = this._buildRollClass.CHAT_TEMPLATE;
        const chatData = isPrivate
            ? { formula: "???", flavor: "???", user: game.user.id, tooltip: "", total: "???" }
            : {
                  formula: this.#buildFormula(),
                  flavor: flavor,
                  user: game.user.id,
                  tooltip: this.#buildTooltip(),
                  total: this.getTotalSummary(),
              };

        return renderTemplate(template, chatData);
    }

    tags() {
        const tags = [
            this._typeTag,
            ...this._successTags,
            ...this._formulaTerms.map((term) => {
                return term.options._hrTag;
            }),
        ].filter(Boolean);

        return tags;
    }

    /**
     * Report the numbers added to the success target through addSuccessNumber.
     *
     * @returns {object[]} One tag per value, in the order added.
     */
    successTags() {
        return this._successTags;
    }

    getFormula() {
        return this.#buildFormula();
    }

    getBasicTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.BASIC) {
            return this.getBaseTerms();
        }

        throw new Error(`asking for basic from type ${this._type} doesn't make sense`);
    }
    getBasicTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.BASIC) {
            return this.getBaseTotal();
        }

        throw new Error(`asking for basic from type ${this._type} doesn't make sense`);
    }

    getSuccessValue() {
        if (this._type === HeroRoller.ROLL_TYPE.SUCCESS) {
            return this._successValue;
        }

        throw new Error(`asking for success from type ${this._type} doesn't make sense`);
    }
    getSuccessTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.SUCCESS) {
            return this.getBaseTerms();
        }

        throw new Error(`asking for success from type ${this._type} doesn't make sense`);
    }
    getSuccessTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.SUCCESS) {
            return this.getBaseTotal();
        }

        throw new Error(`asking for success from type ${this._type} doesn't make sense`);
    }
    getSuccess() {
        if (this._type === HeroRoller.ROLL_TYPE.SUCCESS && this._successValue !== undefined) {
            const autoSuccess = this.getAutoSuccess();

            if (autoSuccess !== undefined) {
                return autoSuccess;
            } else {
                return this.getSuccessTotal() <= this._successValue;
            }
        }

        throw new Error(`asking for success from type ${this._type}/${this._successValue} doesn't make sense`);
    }
    getAutoSuccess() {
        if (this._type === HeroRoller.ROLL_TYPE.SUCCESS) {
            if (this._successRolledValue === 3) {
                return true;
            } else if (this._successRolledValue === 18) {
                return false;
            }

            return undefined;
        }

        throw new Error(`asking for auto success from type ${this._type} doesn't make sense`);
    }

    getStunTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.NORMAL) {
            return this.getBaseTerms();
        } else if (this._type === HeroRoller.ROLL_TYPE.KILLING) {
            return this.getCalculatedTerms();
        }

        throw new Error(`asking for stun from type ${this._type} doesn't make sense`);
    }
    getStunTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.NORMAL) {
            return this.getBaseTotal();
        } else if (this._type === HeroRoller.ROLL_TYPE.KILLING) {
            return this.getCalculatedTotal();
        }

        throw new Error(`asking for stun from type ${this._type} doesn't make sense`);
    }
    getStunMultiplier() {
        if (this._type === HeroRoller.ROLL_TYPE.KILLING && !this._useHitLocation) {
            return this.getBaseMultiplier();
        }

        throw new Error(
            `asking for stun multiplier from type ${this._type}/${this._useHitLocation} doesn't make sense`,
        );
    }
    getStunMultiplierDiceParts() {
        if (this._type === HeroRoller.ROLL_TYPE.KILLING && !this._useHitLocation) {
            return this._killingBaseStunMultiplierDiceParts;
        }

        throw new Error(
            `asking for stun multiplier from type ${this._type}/${this._useHitLocation} doesn't make sense`,
        );
    }

    getBodyTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.NORMAL) {
            return this.getCalculatedTerms();
        } else if (this._type === HeroRoller.ROLL_TYPE.KILLING) {
            return this.getBaseTerms();
        }

        throw new Error(`asking for body from type ${this._type} doesn't make sense`);
    }
    getBodyTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.NORMAL) {
            return this.getCalculatedTotal();
        } else if (this._type === HeroRoller.ROLL_TYPE.KILLING) {
            return this.getBaseTotal();
        }

        throw new Error(`asking for body from type ${this._type} doesn't make sense`);
    }

    getAnnotatedTermsSummary() {
        return this.#getRawSummary().annotatedTerms;
    }

    getTermsSummary() {
        return this.#getRawSummary().terms;
    }

    getTotalSummary() {
        return this.#getRawSummary().total;
    }

    /**
     *
     * @param {number} ranksToRemove
     *
     * @returns {HeroRoller}
     */
    removeNHighestRankTerms(ranksToRemove) {
        if (ranksToRemove && ranksToRemove > 0) {
            this.#removeNHighestRankTerms(ranksToRemove);
        }

        return this;
    }

    /**
     *
     * @param {number} ranksToRemove
     *
     * @returns {HeroRoller}
     */
    removeFirstNTerms(ranksToRemove) {
        if (ranksToRemove && ranksToRemove > 0) {
            this.#removeFirstNTerms(ranksToRemove);
        }

        return this;
    }

    /**
     *
     * @param {number} dcToRemove
     *
     * @returns {HeroRoller}
     */
    removeNDC(dcToRemove) {
        if (dcToRemove && dcToRemove > 0) {
            this.#removeNDcFromTerms(dcToRemove);
        }

        return this;
    }

    getEntangleTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.ENTANGLE) {
            return this.getCalculatedTerms();
        }

        throw new Error(`asking for entangle from type ${this._type} doesn't make sense`);
    }
    getEntangleTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.ENTANGLE) {
            return this.getCalculatedTotal();
        }

        throw new Error(`asking for entangle from type ${this._type} doesn't make sense`);
    }

    getAdjustmentTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.ADJUSTMENT) {
            return this.getBaseTerms();
        }

        throw new Error(`asking for adjustment from type ${this._type} doesn't make sense`);
    }
    getAdjustmentTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.ADJUSTMENT) {
            return this.getBaseTotal();
        }

        throw new Error(`asking for adjustment from type ${this._type} doesn't make sense`);
    }

    getFlashTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.FLASH) {
            return this.getCalculatedTerms();
        }

        throw new Error(`asking for flash from type ${this._type} doesn't make sense`);
    }
    getFlashTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.FLASH) {
            return this.getCalculatedTotal();
        }

        throw new Error(`asking for flash from type ${this._type} doesn't make sense`);
    }
    getLuckTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
            return this.getCalculatedTerms();
        }

        throw new Error(`asking for luck from type ${this._type} doesn't make sense`);
    }
    getLuckTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.LUCK || this._type === HeroRoller.ROLL_TYPE.UNLUCK) {
            return this.getCalculatedTotal();
        }

        throw new Error(`asking for luck from type ${this._type} doesn't make sense`);
    }
    getEffectTerms() {
        if (this._type === HeroRoller.ROLL_TYPE.EFFECT) {
            return this.getBaseTerms();
        }

        throw new Error(`asking for effect from type ${this._type} doesn't make sense`);
    }
    getEffectTotal() {
        if (this._type === HeroRoller.ROLL_TYPE.EFFECT) {
            return this.getBaseTotal();
        }

        throw new Error(`asking for effect from type ${this._type} doesn't make sense`);
    }

    getBaseTerms() {
        if (
            this._type === HeroRoller.ROLL_TYPE.FLASH ||
            this._type === HeroRoller.ROLL_TYPE.ENTANGLE ||
            this._type === HeroRoller.ROLL_TYPE.LUCK ||
            this._type === HeroRoller.ROLL_TYPE.UNLUCK
        ) {
            console.error(`attempting to get baseTerms for roll type ${this._type}`);
        }

        return HeroRoller.#extractPropertyFromTermsCluster(this._termsCluster, "base");
    }
    getBaseTotal() {
        return HeroRoller.#sum(this.getBaseTerms());
    }

    // TODO: Is there a better way of doing this?
    getFullBaseTerms() {
        return {
            base: HeroRoller.#extractPropertyFromTermsCluster(this._termsCluster, "base"),
            baseMetadata: HeroRoller.#extractPropertyFromTermsCluster(this._termsCluster, "baseMetadata"),
        };
    }

    getBaseMultiplier() {
        return Math.max(this._killingBaseStunMultiplier + this._killingAdditionalStunMultiplier, 1);
    }

    getCalculatedTerms() {
        if (
            this._type === HeroRoller.ROLL_TYPE.BASIC ||
            this._type === HeroRoller.ROLL_TYPE.SUCCESS ||
            this._type === HeroRoller.ROLL_TYPE.EFFECT
        ) {
            console.error(`attempting to get calculatedTerms for roll type ${this._type}`);
        }

        return HeroRoller.#extractPropertyFromTermsCluster(this._termsCluster, "calculated");
    }

    getCalculatedTotal() {
        return HeroRoller.#sum(this.getCalculatedTerms());
    }

    /**
     *
     * @returns {HitLocationInfo}
     */
    getHitLocation() {
        return this._hitLocation;
    }

    /**
     *
     * @returns {boolean}
     */
    hitLocationValid() {
        return this._useHitLocation;
    }

    /**
     * Make a copy of this existing roller that can be modified without affecting the original.
     *
     * @returns HeroRoller
     */
    clone() {
        return HeroRoller.fromJSON(this.toJSON());
    }

    /**
     * Make a copy of this existing roller that can be modified without affecting the original however
     * change the type of roll to the newType (e.g. normal, killing, etc)
     *
     * @param {HeroRoller.ROLL_TYPE} newType
     *
     * @returns {HeroRoller}
     */
    async cloneWhileModifyingType(newType) {
        const data = this.toData();
        data._type = newType;

        const newRoller = HeroRoller.fromJSON(JSON.stringify(data));
        if (newRoller._rollObj) {
            await newRoller.#calculateResults();
        }

        return newRoller;
    }

    /**
     * Converts the HeroRoller instance into a plain, validation-safe JavaScript object.
     * This conforms to standard Foundry VTT API practices for document and flag serialization.
     * @returns {Object} A plain data state object.
     */
    toObject() {
        // Simply route to your existing data serialization logic
        return this.toData();
    }

    toData() {
        return {
            _buildRollClass: this._buildRollClass.name,
            _options: this._options,
            _rollObj: this._rollObj ? this._rollObj.toJSON() : undefined,

            _formulaTerms: this._formulaTerms.map((term) => term.toJSON()),

            _type: this._type,
            _is5eRoll: this._is5eRoll,

            _termsCluster: this._termsCluster,

            _killingStunMultiplierHeroRoller: this._killingStunMultiplierHeroRoller?.toData(),
            _killingBaseStunMultiplier: this._killingBaseStunMultiplier,
            _killingAdditionalStunMultiplier: this._killingAdditionalStunMultiplier,
            _killingBaseStunMultiplierDiceParts: this._killingBaseStunMultiplierDiceParts,

            _standardEffect: this._standardEffect,

            _hitLocation: this._hitLocation,

            _hitLocationRoller: this._hitLocationRoller?.toData(),
            _useHitLocation: this._useHitLocation,
            _alreadyHitLocation: this._alreadyHitLocation,

            _hitSideRoller: this._hitSideRoller?.toData(),
            _useHitLocationSide: this._useHitLocationSide,
            _alreadyHitLocationSide: this._alreadyHitLocationSide,

            _successValue: this._successValue,
            _successRolledValue: this._successRolledValue,
            _successTags: this._successTags,

            _noBody: this._noBody,
        };
    }

    toJSON() {
        return JSON.stringify(this.toData());
    }

    static fromJSON(json) {
        return HeroRoller.fromData(JSON.parse(json));
    }

    static fromData(dataObj) {
        const rollClass = CONFIG.Dice.rolls.find((klass) => klass.name === dataObj._buildRollClass);
        const heroRoller = new HeroRoller(dataObj._options, rollClass);
        heroRoller._rollObj = dataObj._rollObj ? HeroRoll.fromData(dataObj._rollObj) : undefined;

        heroRoller._formulaTerms = dataObj._formulaTerms.map((_term, index) =>
            RollTermClass.fromData(dataObj._formulaTerms[index]),
        );

        heroRoller._type = dataObj._type;
        heroRoller._is5eRoll = dataObj._is5eRoll;

        heroRoller._termsCluster = dataObj._termsCluster;

        heroRoller._killingStunMultiplierHeroRoller = dataObj._killingStunMultiplierHeroRoller
            ? HeroRoller.fromData(dataObj._killingStunMultiplierHeroRoller)
            : undefined;
        heroRoller._killingBaseStunMultiplier = dataObj._killingBaseStunMultiplier;
        heroRoller._killingAdditionalStunMultiplier = dataObj._killingAdditionalStunMultiplier;

        // Since this structure only exists in version 2 of the object we may need to reconstruct if the field
        // doesn't exist (i.e. our dataObj is version 1)
        if (typeof dataObj._killingBaseStunMultiplierDiceParts === "object") {
            heroRoller._killingBaseStunMultiplierDiceParts = dataObj._killingBaseStunMultiplierDiceParts;
        } else if (typeof dataObj._killingAdditionalStunMultiplier === "string") {
            heroRoller._killingBaseStunMultiplierDiceParts =
                dataObj._killingAdditionalStunMultiplier === "1d6-1"
                    ? { d6Count: 0, d6Less1DieCount: 1, halfDieCount: 0, constant: 0 }
                    : { d6Count: 0, d6Less1DieCount: 0, halfDieCount: 1, constant: 0 };
        } else {
            heroRoller._killingBaseStunMultiplierDiceParts = dataObj._is5eRoll
                ? { d6Count: 0, d6Less1DieCount: 1, halfDieCount: 0, constant: 0 }
                : { d6Count: 0, d6Less1DieCount: 0, halfDieCount: 1, constant: 0 };
        }

        heroRoller._standardEffect = dataObj._standardEffect;

        heroRoller._hitLocation = dataObj._hitLocation;

        heroRoller._hitLocationRoller = dataObj._hitLocationRoller
            ? HeroRoller.fromData(dataObj._hitLocationRoller)
            : undefined;
        heroRoller._useHitLocation = dataObj._useHitLocation;
        heroRoller._alreadyHitLocation = dataObj._alreadyHitLocation;

        heroRoller._hitSideRoller = dataObj._hitSideRoller ? HeroRoller.fromData(dataObj._hitSideRoller) : undefined;
        heroRoller._useHitLocationSide = dataObj._useHitLocationSide;
        heroRoller._alreadyHitLocationSide = dataObj._alreadyHitLocationSide;

        heroRoller._successValue = dataObj._successValue;
        heroRoller._successRolledValue = dataObj._successRolledValue;
        heroRoller._successTags = dataObj._successTags ?? [];

        heroRoller._noBody = dataObj._noBody;

        return heroRoller;
    }

    // Was the roll an auto success or not?
    #calculateAutoSuccessOrFailureIfAppropriate() {
        if (this._type === HeroRoller.ROLL_TYPE.SUCCESS) {
            // Pull out the result of the 3d6 roll somewhere in the terms and use that total
            this._successRolledValue = HeroRoller.#extractPropertyFromTermsCluster(
                this._termsCluster,
                "baseMetadata",
            ).reduce((total, termMetadata) => {
                if (termMetadata.qualifier === HeroRoller.QUALIFIER.FULL_DIE && termMetadata.termCardinality === 3) {
                    return total + termMetadata.originalValue;
                }
                return total;
            }, 0);
        }
    }

    async #calculateStunMultiplierIfAppropriate() {
        if (this._type === HeroRoller.ROLL_TYPE.KILLING && !this._useHitLocation) {
            // NOTE: It appears there is no standard effect for the STUNx per APG p 53
            //       although there don't appear to be any mention of this in other books.
            // NOTE: There are 2 standard STUNx formula 1d6-1 (5e) and 1/2d6 (6e) but the 6e
            //       rules have a bunch of suggestions on vol 2 pg. 98. We just open it up to whatever
            //       people want.
            this._killingStunMultiplierHeroRoller = new HeroRoller({}, this._buildRollClass)
                .setPurpose(DICE_SO_NICE_CUSTOM_SETS.STUNx)
                .makeBasicRoll()
                .addDice(this._killingBaseStunMultiplierDiceParts.d6Count)
                .addDieMinus1Min1(this._killingBaseStunMultiplierDiceParts.d6Less1DieCount)
                .addHalfDice(this._killingBaseStunMultiplierDiceParts.halfDieCount)
                .addNumber(this._killingBaseStunMultiplierDiceParts.constant);

            await this._killingStunMultiplierHeroRoller.roll({});

            this._killingBaseStunMultiplier = this._killingStunMultiplierHeroRoller.getBasicTotal();
        }
    }

    /**
     * @returns {HitLocationInfo}
     */
    /**
     * Hit locations only apply to rolls that deal STUN/BODY. Callers still request them for
     * other types (grab maneuvers roll as entangle), so every reader of the location sub-roller
     * must gate on this rather than on _useHitLocation alone.
     */
    #rollsHitLocation() {
        return (
            this._useHitLocation &&
            (this._type === HeroRoller.ROLL_TYPE.NORMAL || this._type === HeroRoller.ROLL_TYPE.KILLING)
        );
    }

    async #calculateHitLocationIfAppropriate() {
        if (this.#rollsHitLocation()) {
            let locationName;
            let locationRollTotal;

            if (this._alreadyHitLocation === "none") {
                // Not a placed shot or special hit location
                this._hitLocationRoller = new HeroRoller({}, this._buildRollClass)
                    .setPurpose(DICE_SO_NICE_CUSTOM_SETS.HIT_LOC)
                    .makeBasicRoll()
                    .addDice(3);

                await this._hitLocationRoller.roll();

                locationRollTotal = this._hitLocationRoller.getBasicTotal();
                locationName = CONFIG.HERO.hitLocationsToHit[locationRollTotal];
            } else if (CONFIG.HERO.isSpecialHitLocation(this._alreadyHitLocation)) {
                // Special hit location
                this._hitLocationRoller = new HeroRoller({}, this._buildRollClass)
                    .setPurpose(DICE_SO_NICE_CUSTOM_SETS.HIT_LOC)
                    .makeBasicRoll()
                    .addDice(CONFIG.HERO.hitLocations[this._alreadyHitLocation].dice)
                    .addNumber(CONFIG.HERO.hitLocations[this._alreadyHitLocation].constant);

                await this._hitLocationRoller.roll();

                locationRollTotal = this._hitLocationRoller.getBasicTotal();
                locationName = CONFIG.HERO.hitLocationsToHit[locationRollTotal];
            } else {
                // Placed shot. Is this a range of numbers? If so the user can select which
                // number in the location they've hit. This is useful for bypassing sectional defenses.
                const hitNumbersAssociatedWithHitLocation = CONFIG.HERO.hitLocationRanges[this._alreadyHitLocation];
                if (hitNumbersAssociatedWithHitLocation.length > 1) {
                    const radios = hitNumbersAssociatedWithHitLocation
                        .map(
                            (hitLocationNumber, i) => `
                                <label style="display:flex; align-items:center; gap:0.5em; margin-bottom:4px;">
                                    <input type="radio" name="hitNumber" value="${hitLocationNumber}" ${i === 0 ? "checked" : ""}>
                                    hit location #${hitLocationNumber}
                                </label>
                            `,
                        )
                        .join("");

                    // Prompt the user for hit location unless we explicitly don't want to.
                    const hitLocation = this._doNotPromptUserForPlacedShotSelection
                        ? this._placedShotHitLocationOverride
                        : await HeroDialogV2.wait({
                              window: { title: `Select Specific ${this._alreadyHitLocation} Location To Hit` },
                              content: `<fieldset><legend>Skills</legend>${radios}</fieldset>`,
                              buttons: [
                                  {
                                      action: "choose",
                                      label: "Confirm",
                                      default: true,
                                      callback: (event, button) => button.form.elements.hitNumber.value,
                                  },
                              ],
                              rejectClose: false, // returns null instead of throwing if the user closes the dialog
                          });

                    if (!hitLocation) {
                        // They have aborted selection. Default to the first hit location number.
                        locationRollTotal = hitNumbersAssociatedWithHitLocation[0];

                        ui.notifications.warn(
                            `Precise ${this._alreadyHitLocation} Hit Location not chosen. Defaulting to ${locationRollTotal}.`,
                        );
                    } else {
                        locationRollTotal = parseInt(hitLocation);
                    }
                } else {
                    locationRollTotal = hitNumbersAssociatedWithHitLocation[0];
                }

                locationName = this._alreadyHitLocation;
            }

            let locationSide;
            if (
                this._useHitLocationSide &&
                CONFIG.HERO.sidedLocations.has(locationName) &&
                this._alreadyHitLocationSide === "none"
            ) {
                this._hitSideRoller = new HeroRoller({}, this._buildRollClass)
                    .setPurpose(DICE_SO_NICE_CUSTOM_SETS.HIT_LOC_SIDE)
                    .makeBasicRoll()
                    .addDice(1);
                await this._hitSideRoller.roll();

                const locationSideRollTotal = this._hitSideRoller.getBasicTotal();

                locationSide = locationSideRollTotal >= 4 ? "Right" : "Left";
            } else {
                locationSide = this._alreadyHitLocationSide;
            }

            this._hitLocation = {
                name: locationName,
                num: locationRollTotal,
                side: locationSide,
                fullName:
                    CONFIG.HERO.sidedLocations.has(locationName) && this._useHitLocationSide
                        ? `${locationSide} ${locationName}`
                        : locationName,
                stunMultiplier: Math.max(
                    1,
                    (this._type === HeroRoller.ROLL_TYPE.KILLING
                        ? CONFIG.HERO.hitLocations[locationName].stunX
                        : CONFIG.HERO.hitLocations[locationName].nStunX) + this._killingAdditionalStunMultiplier,
                ),
                bodyMultiplier: CONFIG.HERO.hitLocations[locationName].bodyX,
            };
        }
    }

    #calculateValue(originalResult, adjustedResult, termQualifier) {
        const adjustedResultSign = adjustedResult < 0 ? -1 : 1;

        switch (this._type) {
            case HeroRoller.ROLL_TYPE.BASIC:
            case HeroRoller.ROLL_TYPE.SUCCESS:
            case HeroRoller.ROLL_TYPE.ADJUSTMENT:
            case HeroRoller.ROLL_TYPE.EFFECT:
                // Do nothing as there are no calculated values
                break;

            case HeroRoller.ROLL_TYPE.UNLUCK:
                // Unluck only allows full dice terms
                if (originalResult > 1) {
                    return 0;
                }
                return 1;

            case HeroRoller.ROLL_TYPE.LUCK:
                // Luck only allows full dice terms
                if (originalResult <= 5) {
                    return 0;
                }
                return 1;

            case HeroRoller.ROLL_TYPE.ENTANGLE:
            case HeroRoller.ROLL_TYPE.FLASH:
            case HeroRoller.ROLL_TYPE.NORMAL:
                if (this._noBody) {
                    return 0;
                }

                // Constants for entangle are straight body
                if (this._type === HeroRoller.ROLL_TYPE.ENTANGLE && termQualifier === HeroRoller.QUALIFIER.NUMBER) {
                    return originalResult;
                }

                // Calculate BODY
                if (termQualifier === HeroRoller.QUALIFIER.HALF_DIE) {
                    if (this._standardEffect) {
                        return 0;
                    } else {
                        if (originalResult >= 4) {
                            // 5e pg. 176 rule that doesn't exist in 6e
                            if (this._type === HeroRoller.ROLL_TYPE.FLASH && this._is5eRoll) {
                                if (originalResult === 6) {
                                    return 1;
                                } else {
                                    return 0;
                                }
                            } else {
                                return 1;
                            }
                        } else {
                            return 0;
                        }
                    }
                } else {
                    if (Math.abs(adjustedResult) <= 1) {
                        return 0;
                    } else if (Math.abs(adjustedResult) === 6) {
                        return 2 * adjustedResultSign;
                    }

                    return 1 * adjustedResultSign;
                }

            case HeroRoller.ROLL_TYPE.KILLING:
                if (this._useHitLocation) {
                    // Use the hit location STUNx
                    return adjustedResult * this._hitLocation.stunMultiplier;
                }

                return adjustedResult * this.getBaseMultiplier();

            default:
                console.error(`Unhandled calculation for type ${this._type}`);
        }
    }

    #buildMetadataForDiceTerm(hrExtra, result, lastOperatorMultiplier) {
        let adjustedValue;

        if (hrExtra.qualifier === HeroRoller.QUALIFIER.HALF_DIE) {
            if (this._standardEffect) {
                adjustedValue = lastOperatorMultiplier * HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL;
            } else {
                adjustedValue = lastOperatorMultiplier * Math.ceil(result / 2);
            }

            hrExtra.min = 1;
            hrExtra.max = 3;
        } else if (hrExtra.qualifier === HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE) {
            if (this._standardEffect) {
                adjustedValue = lastOperatorMultiplier * HeroRoller.STANDARD_EFFECT_DIE_ROLL;
            } else {
                adjustedValue = lastOperatorMultiplier * (result - 1);
            }

            hrExtra.min = 0;
            hrExtra.max = 5;
        } else if (hrExtra.qualifier === HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE_MIN_ONE) {
            if (this._standardEffect) {
                adjustedValue = lastOperatorMultiplier * HeroRoller.STANDARD_EFFECT_DIE_ROLL;
            } else {
                adjustedValue = lastOperatorMultiplier * Math.max(1, result - 1);
            }

            hrExtra.min = 1;
            hrExtra.max = 5;
        } else {
            if (this._standardEffect) {
                adjustedValue = lastOperatorMultiplier * HeroRoller.STANDARD_EFFECT_DIE_ROLL;
            } else {
                adjustedValue = lastOperatorMultiplier * result;
            }

            hrExtra.min = 1;
            hrExtra.max = 6;
        }

        hrExtra.originalValue = result;
        hrExtra.classDecorators = HeroRoller.#buildMinMaxClassForValue(hrExtra, adjustedValue);

        return adjustedValue;
    }

    #calculate() {
        const _calculatedTermsMetadata = [];
        const _calculatedTerms = [];

        let lastOperatorMultiplier = 1; // Start with +

        const _baseTermsMetadata = [];
        const _baseTerms = this._rollObj.terms
            .map((term, index) => {
                if (term instanceof NumericTerm) {
                    // Filter out the work around start 0 NumericTerm we need to add at the beginning of all terms to handle a
                    // negative dice term. It is only needed to make the roll's evaluation work correctly.
                    if (term.options._hrTag?.name === HeroRoller.WORK_AROUND_STRING) {
                        return undefined;
                    }

                    const number = lastOperatorMultiplier * term.number;
                    const hrExtra = {
                        term: "Numeric",
                        originalTermIndex: index,
                        termIndex: index,
                        qualifier: term.options._hrQualifier,
                        flavor: term.options.flavor,
                        originalTermCardinality: 1,
                        termCardinality: 1,
                        signMultiplier: lastOperatorMultiplier,
                        classDecorators: "",
                        originalValue: term.number,
                    };

                    // Create the metadata for this term
                    _baseTermsMetadata.push([hrExtra]);
                    _calculatedTermsMetadata.push([hrExtra]);

                    const newCalculatedTerm = [this.#calculateValue(number, number, term.options._hrQualifier)];
                    _calculatedTerms.push(newCalculatedTerm);

                    const newBaseTerm = [number];
                    return newBaseTerm;
                } else if (term instanceof OperatorTerm) {
                    // NOTE: No need to handle multiplication, division, and parentheses as
                    //       this class doesn't support it.
                    lastOperatorMultiplier = term.operator === "-" ? -1 : 1;
                } else if (term instanceof Die) {
                    const thisTermBaseTermsMetadata = [];

                    const calculatedTerms = [];
                    const thisTermCalculatedTermsMetadata = [];
                    const hrExtra = {
                        term: "Dice",
                        originalTermIndex: index,
                        termIndex: index,
                        qualifier: term.options._hrQualifier,
                        flavor: term.options.flavor,
                        originalTermCardinality: term.results.length,
                        termCardinality: term.results.length,
                        signMultiplier: lastOperatorMultiplier,
                        min: -99,
                        max: -99,
                    };

                    const termResults = term.results.map((result, index) => {
                        const adjustedValue = this.#buildMetadataForDiceTerm(
                            hrExtra,
                            result.result,
                            lastOperatorMultiplier,
                        );
                        hrExtra.originalResultIndex = index;

                        thisTermBaseTermsMetadata.push(foundry.utils.deepClone(hrExtra));

                        calculatedTerms.push(
                            this.#calculateValue(result.result, adjustedValue, term.options._hrQualifier),
                        );

                        thisTermCalculatedTermsMetadata.push(foundry.utils.deepClone(hrExtra));

                        return adjustedValue;
                    });

                    _baseTermsMetadata.push(thisTermBaseTermsMetadata);
                    _calculatedTermsMetadata.push(thisTermCalculatedTermsMetadata);
                    _calculatedTerms.push(calculatedTerms);

                    return termResults;
                } else {
                    // Other term types will return undefined and be filtered out
                    // although we shouldn't ever get them.
                }
            })
            .filter(Boolean);

        const flatBaseTerms = _baseTerms.flat();
        const flatBaseTermsMetadata = _baseTermsMetadata.flat();
        const flatCalculatedTerms = _calculatedTerms.flat();
        const flatCalculatedTermsMetadata = _calculatedTermsMetadata.flat();

        // combine
        this._termsCluster = flatBaseTerms.map((_term, index) => {
            return {
                base: flatBaseTerms[index],
                baseMetadata: flatBaseTermsMetadata[index],
                calculated: flatCalculatedTerms[index],
                calculatedMetadata: flatCalculatedTermsMetadata[index],
            };
        });
    }

    #buildFormula() {
        const baseMetadata = foundry.utils.deepClone(
            HeroRoller.#extractPropertyFromTermsCluster(this._termsCluster, "baseMetadata"),
        );

        // Sort the metadata by original term - lowest index to highest
        baseMetadata.sort(function (a, b) {
            return a.termIndex - b.termIndex;
        });

        // Just look at the first term of an index we come across so that we don't have duplicate
        const seenAlready = new Set();
        const formula = baseMetadata
            .filter((metadataTerm) => {
                const found = seenAlready.has(metadataTerm.termIndex);
                if (!found) {
                    seenAlready.add(metadataTerm.termIndex);
                }
                return !found;
            })
            .reduce((formulaSoFar, metadataTerm, index) => {
                return formulaSoFar + this.#buildFormulaForTerm(metadataTerm, !!index);
            }, "");

        return formula.trim();
    }

    #buildTooltip() {
        return `
<div class="dice-tooltip">
    <div class="wrapper">
        <section class="tooltip-part">
            ${this.#buildDiceTooltip()}
        </section>
    </div>
</div>
            `;
    }

    #buildDiceTooltip() {
        let preliminaryTooltip = "";

        // Show the stun multiplier only if this is a killing attack and there is no
        // hit location.
        if (this._type === HeroRoller.ROLL_TYPE.KILLING && !this._useHitLocation) {
            const stunMultiplier = this._killingStunMultiplierHeroRoller.getBasicTotal();
            const stunMultiplierFormula = this._killingStunMultiplierHeroRoller.getFormula();
            const fullBaseTerms = this._killingStunMultiplierHeroRoller.getFullBaseTerms();

            preliminaryTooltip = `
                <div class="dice">
                    <header class="part-header flexrow">
                        <span class="part-formula">${stunMultiplierFormula} STUN Multiplier</span>
                        <span class="part-total">${stunMultiplier}</span>
                    </header>
                    <ol class="dice-rolls">
                        ${this.#buildDiceRollsTooltip(fullBaseTerms.base, fullBaseTerms.baseMetadata, true)}
                    </ol>
                </div>
            `;
        }

        // Turn the flat termsCluster array back into an unflattened original style of terms.
        const groupedCluster = [];
        this._termsCluster.forEach((termCluster) => {
            const originalTerm = termCluster.baseMetadata.termIndex;
            if (!groupedCluster[originalTerm]) {
                groupedCluster[originalTerm] = [];
            }
            groupedCluster[originalTerm].push(termCluster);
        });

        let tooltipWithDice = groupedCluster.filter(Boolean).reduce((soFar, termCluster) => {
            const baseCluster = HeroRoller.#extractPropertyFromTermsCluster(termCluster, "base");
            const baseTotal = HeroRoller.#sum(baseCluster);

            const baseMetadataCluster = HeroRoller.#extractPropertyFromTermsCluster(termCluster, "baseMetadata");
            const baseFormula = this.#buildFormulaForTerm(baseMetadataCluster[0], false);
            const baseFormulaPurpose = this.#buildFormulaBasePurpose();

            const baseTermTooltip =
                this._type === HeroRoller.ROLL_TYPE.ENTANGLE || this._type === HeroRoller.ROLL_TYPE.FLASH
                    ? ""
                    : `
                    <div class="dice">
                        <header class="part-header flexrow">
                            <span class="part-formula">${baseFormula}${
                                baseFormulaPurpose ? ` ${baseFormulaPurpose}` : ""
                            }${baseMetadataCluster[0].flavor ? ` ${baseMetadataCluster[0].flavor}` : ""}${
                                this._standardEffect ? " (Standard Effect)" : ""
                            }</span>
                            <span class="part-total">${baseTotal}</span>
                        </header>
                        <ol class="dice-rolls">
                            ${this.#buildDiceRollsTooltip(baseCluster, baseMetadataCluster, true)}
                        </ol>
                    </div>
                `;

            const calculatedCluster = HeroRoller.#extractPropertyFromTermsCluster(termCluster, "calculated");
            const calculatedTotal = HeroRoller.#sum(calculatedCluster);
            const calculatedFormulaPurpose = this.#buildFormulaCalculatedPurpose();
            const calculatedMetadataCluster = HeroRoller.#extractPropertyFromTermsCluster(
                termCluster,
                "calculatedMetadata",
            );

            const calculatedTermTooltip =
                !calculatedFormulaPurpose || (this._type === HeroRoller.ROLL_TYPE.NORMAL && this._noBody)
                    ? ""
                    : `
                        <div class="dice">
                            <header class="part-header flexrow">
                                <span class="part-formula">${calculatedFormulaPurpose} calculated from ${baseFormula} ${baseFormulaPurpose}</span>
                                <span class="part-total">${calculatedTotal}</span>
                            </header>
                            <ol class="dice-rolls">
                                ${this.#buildDiceRollsTooltip(calculatedCluster, calculatedMetadataCluster, false)}    
                            </ol>
                        </div>
                    `;

            return `${soFar}${baseTermTooltip}${calculatedTermTooltip}`;
        }, preliminaryTooltip);

        // Show hit location dice?
        if (
            this.#rollsHitLocation() &&
            (this._alreadyHitLocation === "none" || CONFIG.HERO.isSpecialHitLocation(this._alreadyHitLocation))
        ) {
            const isSpecialHitLocation = CONFIG.HERO.isSpecialHitLocation(this._alreadyHitLocation);
            if (!this._hitLocationRoller) {
                console.error(`this._hitLocationRoller is undefined`, this);
            }
            const hitLocationRollHeader = `${this._hitLocationRoller ? this._hitLocationRoller.getFormula() : "error"} ${
                isSpecialHitLocation ? "Special Hit Location" : "Random Hit Location"
            }`;

            tooltipWithDice =
                tooltipWithDice +
                `
                    <div class="dice">
                        <header class="part-header flexrow">
                            <span class="part-formula">${hitLocationRollHeader}</span>
                            <span class="part-total">${
                                this._hitLocation.name
                            } (${this._hitLocationRoller.getBaseTotal()})</span>
                        </header>
                        <ol class="dice-rolls">
                        ${this._hitLocationRoller.getBaseTerms().reduce((soFar, term) => {
                            return `${soFar}<li class="roll d6">${term}</li>`;
                        }, "")}
                        </ol>
                    </div>`;
        }

        // Show hit location side dice?
        if (
            this._useHitLocationSide &&
            CONFIG.HERO.sidedLocations.has(this._hitLocation.name) &&
            this._alreadyHitLocationSide === "none"
        ) {
            tooltipWithDice =
                tooltipWithDice +
                `
                <div class="dice">
                    <header class="part-header flexrow">
                        <span class="part-formula">${this._hitSideRoller.getFormula()} Random Hit Location Side</span>
                        <span class="part-total">${
                            this._hitLocation.side
                        } (${this._hitSideRoller.getBaseTotal()})</span>
                    </header>
                    <ol class="dice-rolls">
                        ${this._hitSideRoller.getBaseTerms().reduce((soFar, term) => {
                            return `${soFar}<li class="roll d6">${term}</li>`;
                        }, "")}
                    </ol>
                </div>`;
        }

        return tooltipWithDice;
    }

    #buildFormulaForTerm(termMetadata, showOperator) {
        // We want to show a term without sign unless we aren't showing the operator.
        const scalar = termMetadata.term === "Numeric" ? termMetadata.originalValue : termMetadata.termCardinality;
        const sign = showOperator
            ? termMetadata.signMultiplier * scalar < 0
                ? " - "
                : " + "
            : termMetadata.signMultiplier * scalar < 0
              ? " -"
              : " ";

        if (termMetadata.term === "Dice") {
            if (termMetadata.qualifier === HeroRoller.QUALIFIER.HALF_DIE) {
                return `${sign}${
                    termMetadata.termCardinality !== 1 ? `${Math.abs(termMetadata.termCardinality)}(½d6)` : "½d6"
                }`;
            } else if (termMetadata.qualifier === HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE) {
                return `${
                    termMetadata.signMultiplier < 0 || termMetadata.termCardinality !== 1
                        ? `${sign}${Math.abs(termMetadata.termCardinality)}(d6-1)`
                        : `${sign}${Math.abs(termMetadata.termCardinality)}d6-1`
                }`;
            } else if (termMetadata.qualifier === HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE_MIN_ONE) {
                return `${
                    termMetadata.signMultiplier < 0 || termMetadata.termCardinality !== 1
                        ? `${sign}${Math.abs(termMetadata.termCardinality)}(d6-1[min 1])`
                        : `${sign}${Math.abs(termMetadata.termCardinality)}d6-1[min 1]`
                }`;
            } else {
                return `${sign}${termMetadata.termCardinality}d6`;
            }
        } else if (termMetadata.term === "Numeric") {
            // NOTE: Should only be 1 value per Numeric term
            return `${sign}${Math.abs(termMetadata.originalValue)}`;
        }
    }

    #buildFormulaBasePurpose() {
        switch (this._type) {
            case HeroRoller.ROLL_TYPE.BASIC:
            case HeroRoller.ROLL_TYPE.ENTANGLE:
            case HeroRoller.ROLL_TYPE.FLASH:
            case HeroRoller.ROLL_TYPE.SUCCESS:
                return "";

            case HeroRoller.ROLL_TYPE.NORMAL:
                return "STUN";

            case HeroRoller.ROLL_TYPE.KILLING:
                return "BODY";

            case HeroRoller.ROLL_TYPE.ADJUSTMENT:
                return "Character Points";

            case HeroRoller.ROLL_TYPE.EFFECT:
                return "Effect";

            case HeroRoller.ROLL_TYPE.LUCK:
                return "of Luck";

            case HeroRoller.ROLL_TYPE.UNLUCK:
                return "of Unluck";

            default:
                console.error(`unknown base purpose type ${this._type}`);
                return "";
        }
    }

    #buildFormulaCalculatedPurpose() {
        switch (this._type) {
            case HeroRoller.ROLL_TYPE.BASIC:
            case HeroRoller.ROLL_TYPE.SUCCESS:
            case HeroRoller.ROLL_TYPE.ADJUSTMENT:
            case HeroRoller.ROLL_TYPE.EFFECT:
                // No calculated terms
                return "";

            case HeroRoller.ROLL_TYPE.KILLING:
                // Make it clear where the STUN multiple came from (hit location STUNx replaces the STUNx roll)
                if (this._useHitLocation) {
                    return `STUN (BODY x${this._hitLocation.stunMultiplier} ${this._hitLocation.name} STUNx)`;
                }
                return `STUN (BODY x${this.getBaseMultiplier()} STUNx)`;

            case HeroRoller.ROLL_TYPE.ENTANGLE:
            case HeroRoller.ROLL_TYPE.NORMAL:
                return "BODY";

            case HeroRoller.ROLL_TYPE.FLASH:
                return "Segments";

            case HeroRoller.ROLL_TYPE.LUCK:
            case HeroRoller.ROLL_TYPE.UNLUCK:
                return "Points";

            default:
                console.error(`unknown base purpose type ${this._type}`);
                return "";
        }
    }

    #buildDiceRollsTooltip(diceTerm, diceTermMetadata, showMinMax) {
        return diceTerm.reduce((soFar, result, index) => {
            const absUnadjustedNumber = Math.abs(diceTermMetadata[index].originalValue);

            // Show the unadjusted value if this is a partial dice (1d6-1 or 1/2d6)
            // and showMinMax was requested. Alternatively, if this is an ENTANGLE or FLASH
            // we don't show the original roll so always show this.
            const unadjustedTooltip =
                this._type === HeroRoller.ROLL_TYPE.ENTANGLE ||
                this._type === HeroRoller.ROLL_TYPE.FLASH ||
                this._type === HeroRoller.ROLL_TYPE.LUCK ||
                this._type === HeroRoller.ROLL_TYPE.UNLUCK ||
                (diceTermMetadata[index].qualifier !== HeroRoller.QUALIFIER.FULL_DIE &&
                    diceTermMetadata[index].qualifier !== HeroRoller.QUALIFIER.NUMBER &&
                    showMinMax)
                    ? `title="${absUnadjustedNumber}"`
                    : "";

            const absNumber = Math.abs(result);

            return `${soFar}<li class="${
                showMinMax ? `roll die d6 ${diceTermMetadata[index].classDecorators}` : "roll calculated"
            }" ${unadjustedTooltip}>${absNumber}</li>`;
        }, "");
    }

    static #buildMinMaxClassForValue(metadata, value) {
        if (metadata.term === "Dice") {
            const absValue = Math.abs(value);

            return absValue === metadata.min ? "min" : absValue === metadata.max ? "max" : "";
        }

        return "";
    }

    #removeNHighestRankTerms(ranksToRemove) {
        // sort - highest first & lowest last.
        this._termsCluster.sort(function (a, b) {
            return b.base - a.base;
        });

        this.#removeFirstNTerms(ranksToRemove);
    }

    #removeFirstNTerms(ranksToRemove) {
        // Remove the first N ranks
        const removed = this._termsCluster.splice(0, ranksToRemove);

        this.#fixUpTermMetadata(removed);
    }

    // TODO: Added has to be a proper type.
    #fixUpTermMetadata(removed) {
        // Fixup the base and calculated metadata so that it reflects what remains. The base and calculated
        // values are correct as is.
        // NOTE: This will only work for dice term.
        // 1) If all the terms of a part of the equation were removed, there is nothing to fix up
        //    as that has already been removed from the metadata.
        // 2) For parts of the formula that have had terms removed, we need to fixup the expected
        //    number of dice and their indices.

        // For removal: determine indices that have been modified ...
        const fixUp = new Map();
        removed.forEach((termCluster) => {
            const indexCount = fixUp.get(termCluster.baseMetadata.termIndex) || 0;
            fixUp.set(termCluster.baseMetadata.termIndex, indexCount + 1);
        });

        // ... and modify the metadata counts for them
        this._termsCluster.forEach((termCluster) => {
            const indexCount = fixUp.get(termCluster.baseMetadata.termIndex);
            if (indexCount != null) {
                termCluster.baseMetadata.termCardinality -= indexCount;
                termCluster.calculatedMetadata.termCardinality -= indexCount;
            }
        });
    }

    #removeNDcFromTerms(dcToRemove) {
        const baseMetadata = HeroRoller.#extractPropertyFromTermsCluster(this._termsCluster, "baseMetadata");

        // What unique terms do we have?
        const seenAlready = new Set();
        const oneTermOfEachType = baseMetadata
            .map((metadataTerm, index) => {
                const found = seenAlready.has(metadataTerm.termIndex);
                if (!found) {
                    seenAlready.add(metadataTerm.termIndex);
                    return {
                        index: metadataTerm.termIndex,
                        count: metadataTerm.termCardinality,
                        originalCount: metadataTerm.termCardinality,
                        qualifier: metadataTerm.qualifier,
                        flavor: metadataTerm.flavor,
                        changeTo: undefined,
                        metadataTerm: baseMetadata[index],
                    };
                }
                return undefined;
            })
            .filter(Boolean);

        // 1st pass, order from largest DC to smallest DC, and then start subtracting full terms
        oneTermOfEachType.sort((a, b) => {
            return HeroRoller.#qualifierToKillingDC[b.qualifier] - HeroRoller.#qualifierToKillingDC[a.qualifier];
        });

        let remainingPartialTermsToRemove;
        if (this._type === HeroRoller.ROLL_TYPE.KILLING) {
            remainingPartialTermsToRemove = dcToRemove;
        } else {
            remainingPartialTermsToRemove = 3 * dcToRemove;
        }

        // 1st pass: Remove full terms
        oneTermOfEachType.forEach((term, index) => {
            if (
                term.count > 0 &&
                remainingPartialTermsToRemove > 0 &&
                term.qualifier === HeroRoller.QUALIFIER.FULL_DIE
            ) {
                const toRemove = Math.floor(Math.min(term.count * 3, remainingPartialTermsToRemove) / 3);
                term.count = term.count - toRemove;
                remainingPartialTermsToRemove = remainingPartialTermsToRemove - toRemove * 3;

                oneTermOfEachType[index] = term;
            }
        });

        // 2nd pass: Order from smallest DC to largest DC, and then start subtracting until either
        // all terms are removed or all the removal count has hit 0.
        oneTermOfEachType.sort((a, b) => {
            return HeroRoller.#qualifierToKillingDC[a.qualifier] - HeroRoller.#qualifierToKillingDC[b.qualifier];
        });

        const modifiedOneTermOfEachType = oneTermOfEachType
            .map((term) => {
                if (
                    term.count > 0 &&
                    remainingPartialTermsToRemove > 0 &&
                    term.qualifier === HeroRoller.QUALIFIER.NUMBER
                ) {
                    term.count = term.count - 1;
                    remainingPartialTermsToRemove = remainingPartialTermsToRemove - 1;
                    return term;
                } else if (
                    term.count > 0 &&
                    remainingPartialTermsToRemove > 0 &&
                    (term.qualifier === HeroRoller.QUALIFIER.HALF_DIE ||
                        term.qualifier === HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE ||
                        term.qualifier === HeroRoller.QUALIFIER.FULL_DIE_LESS_ONE_MIN_ONE)
                ) {
                    const toRemove = Math.floor(Math.min(term.count * 2, remainingPartialTermsToRemove) / 2);
                    term.count = term.count - toRemove;
                    remainingPartialTermsToRemove = remainingPartialTermsToRemove - toRemove * 2;

                    // turn from half die into 1 pip
                    if (term.count > 0 && remainingPartialTermsToRemove === 1) {
                        term.count = term.count - 1;

                        const newTerm = {
                            index: term.index + 10000, // TODO: Probably need a better approach to identify an empty spot, but this is probably ok.
                            count: 1,
                            originalCount: 0,
                            qualifier: HeroRoller.QUALIFIER.NUMBER,
                            changeTo: term.metadataTerm.originalValue,
                            metadataTerm: foundry.utils.deepClone(term.metadataTerm),
                        };

                        return [term, newTerm];
                    }
                    return term;
                } else if (
                    term.count > 0 &&
                    remainingPartialTermsToRemove > 0 &&
                    term.qualifier === HeroRoller.QUALIFIER.FULL_DIE
                ) {
                    const toRemove = Math.floor(Math.min(term.count * 3, remainingPartialTermsToRemove) / 3);
                    term.count = term.count - toRemove;
                    remainingPartialTermsToRemove = remainingPartialTermsToRemove - toRemove * 3;

                    if (term.count > 0 && remainingPartialTermsToRemove === 2) {
                        // turn from full die to 1 pip
                        term.count = term.count - 1;

                        const newTerm = {
                            index: term.index + 10000, // TODO: Probably need a better approach to identify an empty spot, but this is probably ok.
                            count: 1,
                            originalCount: 0,
                            qualifier: HeroRoller.QUALIFIER.NUMBER,
                            changeTo: 1, // Becomes a +1 term
                            metadataTerm: foundry.utils.deepClone(term.metadataTerm),
                        };

                        return [term, newTerm];
                    } else if (term.count > 0 && remainingPartialTermsToRemove === 1) {
                        // turn from full die to 1/2 die
                        term.count = term.count - 1;

                        const newTerm = {
                            index: term.index + 10000, // TODO: Probably need a better approach to identify an empty spot, but this is probably ok.
                            count: 1,
                            originalCount: 0,
                            qualifier: HeroRoller.QUALIFIER.HALF_DIE, // TODO: Could also be 1d6-1 in some situations.
                            changeTo: term.metadataTerm.originalValue,
                            metadataTerm: foundry.utils.deepClone(term.metadataTerm),
                        };

                        return [term, newTerm];
                    }
                    return term;
                }

                return term;
            })
            .flat();

        // What should we trim?
        const added = [];
        const entriesToTrim = new Map();
        modifiedOneTermOfEachType.forEach((term) => {
            if (term.count < term.originalCount) {
                entriesToTrim.set(term.index, term);
            } else if (term.originalCount < term.count) {
                added.push(this.#buildTermClusterFromFakeTerm(term, term.changeTo));
            }
        });

        const remaining = [];
        const removed = [];
        this._termsCluster.forEach((termCluster) => {
            const termToTrim = entriesToTrim.get(termCluster.baseMetadata.termIndex);

            // Remove the appropriate number of terms matching this index.
            if (termToTrim && termToTrim.originalCount > termToTrim.count) {
                termToTrim.originalCount = termToTrim.originalCount - 1;
                removed.push(termCluster);
            } else {
                remaining.push(termCluster);
            }
        });

        this._termsCluster = remaining;

        this.#fixUpTermMetadata(removed);

        this._termsCluster.splice(this._termsCluster.length, 0, ...added);
    }

    #buildTermClusterFromFakeTerm(fakeTerm, result) {
        const baseMetadata = {
            term: fakeTerm.qualifier === HeroRoller.QUALIFIER.NUMBER ? "Numeric" : "Dice",
            originalTermIndex: fakeTerm.index,
            termIndex: fakeTerm.index,
            originalResultIndex: 0,
            qualifier: fakeTerm.qualifier,
            flavor: fakeTerm.flavor,
            originalTermCardinality: fakeTerm.count,
            termCardinality: fakeTerm.count,
            signMultiplier: 1,
            min: -99,
            max: -99,
            originalValue: fakeTerm.qualifier === HeroRoller.QUALIFIER.NUMBER ? result : undefined,
        };

        const baseResult =
            fakeTerm.qualifier === HeroRoller.QUALIFIER.NUMBER
                ? result
                : this.#buildMetadataForDiceTerm(baseMetadata, result, baseMetadata.signMultiplier);

        const calculatedMetadata = foundry.utils.deepClone(baseMetadata);

        const calculated = this.#calculateValue(result, baseResult, calculatedMetadata.qualifier);

        return {
            base: baseResult,
            baseMetadata: baseMetadata,
            calculated: calculated,
            calculatedMetadata: calculatedMetadata,
        };
    }

    /**
     * Builds the summary of this roll from its parsed terms.
     *
     * @returns {Object[]} summary
     */
    #getRawSummary() {
        switch (this._type) {
            case HeroRoller.ROLL_TYPE.BASIC:
                return {
                    annotatedTerms: `Basic breakdown: ${this.getBasicTerms()}]`,
                    terms: `${this.getBasicTerms()}`,
                    total: `${this.getBasicTotal()}`,
                };

            case HeroRoller.ROLL_TYPE.SUCCESS:
                return {
                    annotatedTerms: `Success breakdown: ${this.getSuccessTerms()}]`,
                    terms: `${this.getSuccessTerms()}`,
                    total: `${this.getSuccessTotal()}`,
                };

            case HeroRoller.ROLL_TYPE.NORMAL:
                return {
                    annotatedTerms: `${
                        this._noBody ? "" : `BODY breakdown: [${this.getBodyTerms()}], `
                    }STUN breakdown: [${this.getStunTerms()}]`,
                    terms: `${this._noBody ? "" : `${this.getBodyTerms()}; `}${this.getStunTerms()}`,
                    total: `${this._noBody ? "" : `${this.getBodyTotal()} BODY; `}${this.getStunTotal()} STUN`,
                };

            case HeroRoller.ROLL_TYPE.KILLING:
                return {
                    annotatedTerms: `BODY breakdown: [${this.getBodyTerms()}], STUN breakdown: [${this.getStunTerms()}]${
                        !this._useHitLocation
                            ? `, STUNx breakdown: [${this._killingStunMultiplierHeroRoller.getTermsSummary()}]`
                            : ""
                    }`,
                    terms: `${this.getBodyTerms()} BODY; ${this.getStunTerms()} STUN${
                        !this._useHitLocation
                            ? `; (${this._killingStunMultiplierHeroRoller.getTermsSummary()} STUNx)`
                            : ""
                    }`,
                    total: `${this.getBodyTotal()} BODY; ${this.getStunTotal()} STUN${
                        !this._useHitLocation ? ` (${this.getStunMultiplier()} STUNx)` : ""
                    }`,
                };

            case HeroRoller.ROLL_TYPE.ENTANGLE:
                return {
                    annotatedTerms: `BODY breakdown: [${this.getEntangleTerms()}]`,
                    terms: `${this.getEntangleTerms()} BODY`,
                    total: `${this.getEntangleTotal()} BODY`,
                };

            case HeroRoller.ROLL_TYPE.ADJUSTMENT:
                return {
                    annotatedTerms: `Character point breakdown: [${this.getAdjustmentTerms()}]`,
                    terms: `[${this.getAdjustmentTerms()}] Character Points`,
                    total: `${this.getAdjustmentTotal()} Character Points`,
                };

            case HeroRoller.ROLL_TYPE.FLASH:
                return {
                    annotatedTerms: `Segments breakdown: [${this.getFlashTerms()}}]`,
                    terms: `[${this.getFlashTerms()}}] Segments`,
                    total: `${this.getFlashTotal()} Segments`,
                };

            case HeroRoller.ROLL_TYPE.EFFECT:
                return {
                    annotatedTerms: `Effect breakdown: [${this.getEffectTerms()}}]`,
                    terms: `[${this.getEffectTerms()}}] Effect`,
                    total: `${this.getEffectTotal()} Effect`,
                };

            case HeroRoller.ROLL_TYPE.LUCK:
                return {
                    annotatedTerms: `Luck breakdown: [${this.getLuckTerms()}}]`,
                    terms: `[${this.getLuckTerms()}}] Luck`,
                    total: `${this.getLuckTotal()} Luck`,
                };

            case HeroRoller.ROLL_TYPE.UNLUCK:
                return {
                    annotatedTerms: `Unluck breakdown: [${this.getLuckTerms()}}]`,
                    terms: `[${this.getLuckTerms()}}] Unluck`,
                    total: `${this.getLuckTotal()} Unluck`,
                };

            default:
                console.error(`unknown type ${this._type}`);
                break;
        }
    }
}
