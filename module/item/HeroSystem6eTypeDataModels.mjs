import { HeroSystem6eActor } from "../actor/actor.mjs";
import { activeEffectChanges, multiplyFavoringPlayer } from "../utility/active-effects.mjs";
import {
    DEFAULT_CHARACTER_HEIGHT_CM,
    DEFAULT_CHARACTER_MASS_KG,
    DEFAULT_VEHICLE_HEIGHT_CM,
    NO_HEIGHT_TYPES,
    NO_WEIGHT_TYPES,
    baseHeightMeters,
} from "../utility/body-measurements.mjs";
import { HeroObjectCacheMixin } from "../utility/cache.mjs";
import {
    combatSkillLevelsForAttack,
    getFullyQualifiedEffectFormulaFromItem,
    getManeuverEffectWithPlaceholdersReplaced,
} from "../utility/damage.mjs";
import { encumbranceDerivedState } from "../utility/encumbrance.mjs";
import {
    bodyMassKg,
    bodyAffectingLevels,
    heightMultiplier,
    massExponent,
    reachSystemUnits,
    strengthTooLowForMass,
    widthMetres,
} from "../utility/mass.mjs";
import { roundFavorPlayerAwayFromZero } from "../utility/round.mjs";
import {
    calculateVelocityInSystemUnits,
    convertCmToInches,
    convertInchesToCm,
    convertKgToLbs,
    convertLbsToKg,
} from "../utility/units.mjs";
import { getPowerInfo, hdcTextNumberToNumeric, squelch } from "../utility/util.mjs";
import { HeroSystem6eItem } from "./item.mjs";
import { maneuverBlockBasis, maneuverFlashBasis } from "./maneuver.mjs";

const { StringField, ObjectField, BooleanField, ArrayField, EmbeddedDataField, NumberField, SchemaField } =
    foundry.data.fields;

// The value/max tooltip getters below are injected raw into data-tooltip attributes
// ({{{valueTitle}}}/{{{maxTitle}}}), so document names must be HTML-escaped or a quote in an
// effect name breaks the attribute.
function escapeHtmlForTooltip(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// XML parsing is expensive when done frequently during actions like loading characters.
// Use this for storing the parsed value and then clear it out after 10 seconds.
// NOTE: This is a kludge. The 10 seconds is based on the fact we don't really want to keep
//       cached versions of the result around for a long period of time as they use lots of memory.
//       A better long term solution would be to have a unique data type that had a timed cache in it.
class TimeClearedCache {
    #TIMEOUT_VALUE = 10000;
    #cacheValue = null;
    #timerId = null;

    get cacheValue() {
        return this.#cacheValue;
    }

    set cacheValue(value) {
        this.#cacheValue = value;

        // Clear out the cache sometime after it's set.
        if (!this.#timerId) {
            this.#timerId = setTimeout(() => {
                this.#cacheValue = null;
                this.#timerId = null;
            }, this.#TIMEOUT_VALUE);
        }
    }
}

const _chargeOptionIdToLevel = Object.freeze({
    ONE: -7,
    TWO: -6,
    THREE: -5,
    FOUR: -4,
    SIX: -3,
    EIGHT: -2,
    TWELVE: -1,
    SIXTEEN: 0,
    THIRTYTWO: 1,
    SIXTYFOUR: 2,
    ONETWENTYFIVE: 3,
    TWOFIFTY: 4,
    FIVEHUNDRED: 5,
    ONETHOUSAND: 6,
    TWOTHOUSAND: 7,
    FOURTHOUSAND: 8,
    EIGHTTHOUSAND: 9,
    SIXTEENTHOUSAND: 10,
});

export function getChargeOptionIdToLevel(optionId) {
    const level = _chargeOptionIdToLevel[optionId];
    if (level == null) {
        console.error(`OPTIONID ${optionId} doesn't have an entry in _chargeOptionIdToLevel`);
        return 0;
    }

    return level;
}

// Schema elements which are present when inside a MULTIPOWER framework
function multipowerFrameworkSchema() {
    return {
        ULTRA_SLOT: new StringField(),
    };
}

class HeroNumberField extends foundry.data.fields.NumberField {
    /** @override */
    _applyChangeMultiply(value, delta) {
        // Core's NumberField multiplies unconditionally; guard against a non-numeric current
        // value (e.g. null) so we don't silently coerce it into a bogus numeric override.
        if (typeof value !== "number") return value;
        return multiplyFavoringPlayer(value, delta);
    }
}

/**
 * NumberField doesn't have any exclusive range validations. If you need them add them to this and use it.
 */
class HeroConstrainedNumberField extends foundry.data.fields.NumberField {
    /**
     * Build the field.
     *
     * @param {object} options
     * @param {number} options.minExclusive A value equal to or below this number is rejected.
     */
    constructor(options) {
        super(options);

        this.minExclusive = options.minExclusive;
    }

    /** @override */
    validate(value, options) {
        super.validate(value, options);

        if (typeof value === "number" && value <= this.minExclusive) {
            throw new Error(`${this.name} must be greater than ${this.minExclusive}, received ${value}`);
        }
    }
}

class HeroItemModCommonModel extends foundry.abstract.DataModel {
    // constructor(data, context) {
    //     super(data, context);

    // }

    /** @inheritdoc */
    static defineSchema() {
        return {
            XMLID: new StringField(),
            ID: new HeroNumberField({ integer: true }),
            BASECOST: new HeroNumberField({ integer: false }),
            LEVELS: new HeroNumberField({ integer: true }),
            ALIAS: new StringField(),
            TEXT: new StringField(),
            POSITION: new HeroNumberField({ integer: true }),
            MULTIPLIER: new HeroNumberField({ integer: false }),
            GRAPHIC: new StringField(),
            COLOR: new StringField(),
            SFX: new StringField(),
            SHOW_ACTIVE_COST: new BooleanField({ initial: null, nullable: true }),
            OPTION: new StringField(),
            OPTIONID: new StringField(),
            OPTION_ALIAS: new StringField(),
            INCLUDE_NOTES_IN_PRINTOUT: new BooleanField({ initial: null, nullable: true }),
            NAME: new StringField(),
            SHOWALIAS: new BooleanField({ initial: null, nullable: true }),
            PRIVATE: new BooleanField({ initial: null, nullable: true }),
            REQUIRED: new BooleanField({ initial: null, nullable: true }),
            INCLUDEINBASE: new BooleanField({ initial: null, nullable: true }),
            DISPLAYINSTRING: new BooleanField({ initial: null, nullable: true }),
            GROUP: new BooleanField({ initial: null, nullable: true }),
            SELECTED: new BooleanField({ initial: null, nullable: true }),
            _hdcXml: new StringField(),
            xmlTag: new StringField(),
            LVLCOST: new HeroNumberField({ integer: false }),
            FORCEALLOW: new BooleanField({ initial: null, nullable: true }),
            COMMENTS: new StringField(),
            LVLVAL: new HeroNumberField({ integer: false }),
            QUANTITY: new HeroNumberField({ integer: true }),
            AFFECTS_TOTAL: new StringField(),
            PARENTID: new HeroNumberField({ integer: true }),
            INPUT: new StringField(),
            AFFECTS_PRIMARY: new BooleanField({ initial: null, nullable: true }),
            LINKED_ID: new HeroNumberField({ integer: true }),
            ROLLALIAS: new StringField(),
            ROLLALIAS2: new StringField(),
            TYPE: new StringField(),
            TYPE2: new StringField(),
            DISPLAY: new StringField(),
            CHARACTERISTIC: new StringField(),
            CHARACTERISTIC2: new StringField(),
            SCALE: new StringField(),
            CLIPS_COST: new HeroNumberField({ integer: false }),
            targetId: new StringField(), // CSL
        };
    }

    #cachedParsedXml = new TimeClearedCache();

    get hdcHTMLCollection() {
        try {
            if (this._hdcXml) {
                if (!this.#cachedParsedXml.cacheValue) {
                    this.#cachedParsedXml.cacheValue = new DOMParser().parseFromString(this._hdcXml, "text/xml");
                }
                return this.#cachedParsedXml.cacheValue;
            }
            return null;
        } catch (e) {
            console.error(e);
        }
        return null;
    }

    // Make sure all the attributes in the HDC XML are in our data model
    debugModelProps() {
        try {
            if (this._hdcXml) {
                for (const attribute of this.hdcHTMLCollection.firstChild.attributes) {
                    if (this.schema.fields[attribute.name] === undefined) {
                        const e = `${this.xmlTag} HeroItemModCommonModel is missing ${attribute.name} property.  Fix then reload ${this.actor.name}.`;
                        console.error(e);
                        return e;
                    }
                }

                for (const adder of this.ADDER || []) {
                    adder.debugModelProps();
                }
                for (const modifier of this.MODIFIER || []) {
                    modifier.debugModelProps();
                }
                for (const power of this.POWER || []) {
                    power.debugModelProps();
                }
            }
        } catch (e) {
            console.error(e);
            return e;
        }
    }

    #baseInfo = null;

    get baseInfo() {
        // cache getPowerInfo
        // Notice we are trying to infer xmlTag for legacy support (EXPLOSION on Viperia)
        this.#baseInfo ??= getPowerInfo({
            XMLID: this.XMLID,
            item: this.item,
            xmlTag:
                this.xmlTag ??
                (this.constructor.name.match(/MODIFIER/i) ? "MODIFIER" : undefined) ??
                (this.constructor.name.match(/ADDER/i) ? "ADDER" : undefined),
        });
        return this.#baseInfo;
    }

    get item() {
        if (this.parent instanceof HeroSystem6eItem) {
            return this.parent;
        }
        if (!this.parent) {
            console.error("unable to find item");
            return null;
        }
        return this.parent.item;
    }

    get actor() {
        return this.item.actor;
    }

    get cost() {
        console.error(`Unhandled cost in ${this.constructor.toString()}`);
        return 0;
    }

    get BASECOST_total() {
        return this.cost;
    }

    get adders() {
        return this.ADDER || [];
    }

    get modifiers() {
        return this.MODIFIER || [];
    }

    get powers() {
        return this.POWER || [];
    }
}

export class HeroAdderModelCommon extends HeroItemModCommonModel {
    static defineSchema() {
        return {
            ...super.defineSchema(),
            clips: new HeroNumberField({ integer: true, min: 0, initial: 0, nullable: false }),
        };
    }

    get cost() {
        let _cost = 0;
        if (this.SELECTED !== false) {
            // Custom costs calculations
            if (this.baseInfo?.cost) {
                _cost = this.baseInfo.cost(this, this.item);
            } else {
                // Generic cost calculations
                _cost = parseFloat(this.BASECOST);

                let costPerLevel = this.baseInfo?.costPerLevel ? this.baseInfo?.costPerLevel(this) : 0;
                const levels = parseInt(this.LEVELS) || 0;
                // Override default costPerLevel?
                if (this.LVLCOST && levels > 0) {
                    const _costPerLevel = parseFloat(this.LVLCOST || 0) / parseFloat(this.LVLVAL || 1) || 1;
                    costPerLevel = _costPerLevel;
                }
                _cost += levels * costPerLevel;
            }
        }

        // Some parent modifiers need to override/tweak the adder costs (WEAPONSMITH)
        if (this.parent?.baseInfo?.adderCostAdjustment) {
            _cost = this.parent.baseInfo.adderCostAdjustment({ adder: this, adderCost: _cost });
        }

        // Some ADDERs have ADDERs (for example TRANSPORT_FAMILIARITY)
        for (const adder of this.adders) {
            _cost += adder.cost;
        }

        // TRANSPORT_FAMILIARITY (and others) may have a maximum cost per category
        if (this.SELECTED === false && this.item?.type === "skill") {
            const maxCost = parseFloat(this.BASECOST) || 0;
            if (maxCost > 0 && _cost > maxCost) {
                if (
                    this.item.system.XMLID !== "TRANSPORT_FAMILIARITY" &&
                    this.item.system.XMLID !== "WEAPON_FAMILIARITY" &&
                    this.item.system.XMLID !== "SURVIVAL" &&
                    this.item.system.XMLID !== "GAMBLING" &&
                    !(this.item.system.XMLID === "COMPUTER_PROGRAMMING" && this.item.is5e) &&
                    !(this.item.system.XMLID === "SYSTEMS_OPERATION" && this.item.is5e)
                ) {
                    console.warn(
                        `We found another example of a skill with category limitations ${this.item.system.XMLID}`,
                    );
                }
                _cost = Math.min(maxCost, _cost);
            }
        }

        return _cost;
    }
}

export class HeroAdderModel2 extends HeroAdderModelCommon {}

export class HeroAdderModel extends HeroAdderModelCommon {
    static defineSchema() {
        return {
            ...super.defineSchema(),
            ADDER: new ArrayField(new EmbeddedDataField(HeroAdderModel2)),
            //MODIFIER: new ArrayField(new EmbeddedDataField(HeroModifierModel2)),
            //POWER: new ArrayField(new EmbeddedDataField(HeroPowerModel)),
        };
    }
}

class HeroModifierModelCommon extends HeroItemModCommonModel {
    get cost() {
        let _cost;

        // Custom costs calculations
        if (this.baseInfo?.cost) {
            _cost = this.baseInfo.cost(this, this.item);
        } else {
            // Generic cost calculations
            _cost = parseFloat(this.BASECOST);

            let costPerLevel = this.baseInfo?.costPerLevel(this) || 0;
            const levels = parseInt(this.LEVELS) || 0;
            if (!costPerLevel && this.LVLCOST) {
                console.warn(
                    `${this.item?.actor.name}/${this.item?.detailedName()}/${this.XMLID}: is missing costPerLevel, using LVLCOST & LVLVAL`,
                );
                costPerLevel = parseFloat(this.LVLCOST || 0) / parseFloat(this.LVLVAL || 1) || 1;
            }
            _cost += levels * costPerLevel;
        }

        // Some MODIFIERs have ADDERs
        for (const adder of this.adders) {
            _cost += adder.cost;
        }

        // Some MODIFIERs have MODIFIERs (CONTINUOUSCONCENTRATION, ACTIVATEONLY, etc.)
        for (const modifier of this.modifiers) {
            _cost += modifier.cost;
        }

        // Some modifiers have a minimumLimitation (REQUIRESASKILLROLL)
        if (this.baseInfo?.minimumLimitation) {
            if (this.baseInfo?.minimumLimitation < 0) {
                _cost = Math.min(this.baseInfo?.minimumLimitation, _cost);
            } else {
                _cost = Math.max(this.baseInfo?.minimumLimitation, _cost);
            }
        }

        return _cost;
    }

    get addersDescription() {
        const textArray = [];
        for (const _adder of this.adders) {
            if (_adder.addersDescription) {
                textArray.push(_adder.addersDescription(_adder));
            } else {
                textArray.push(_adder.OPTION_ALIAS || _adder.ALIAS);
            }
        }
        return textArray.join(", ");
    }
    get BOOSTABLE() {
        return this.ADDER.find((adder) => adder.XMLID === "BOOSTABLE");
    }

    get CLIPS() {
        return this.ADDER.find((adder) => adder.XMLID === "CLIPS");
    }

    get INCREASEDRELOAD() {
        return this.ADDER.find((adder) => adder.XMLID === "INCREASEDRELOAD");
    }

    get CONTINUING() {
        return this.ADDER.find((adder) => adder.XMLID === "CONTINUING");
    }

    get FUEL() {
        return this.ADDER.find((adder) => adder.XMLID === "FUEL");
    }

    get RECOVERABLE() {
        return this.ADDER.find((adder) => adder.XMLID === "RECOVERABLE");
    }
}

class HeroModifierModel2 extends HeroModifierModelCommon {}

export class HeroModifierModel extends HeroModifierModelCommon {
    static defineSchema() {
        return {
            ...super.defineSchema(),
            ADDER: new ArrayField(new EmbeddedDataField(HeroAdderModel)),
            MODIFIER: new ArrayField(new EmbeddedDataField(HeroModifierModel2)),
            //POWER: new ArrayField(new EmbeddedDataField(HeroPowerModel)),
        };
    }
}

class HeroPowerModel extends HeroItemModCommonModel {
    get cost() {
        let _cost = 0;

        // There may be confusion between a POWER and a POWER modifier (connecting power).
        // Errors may result in cost functions.
        try {
            // Custom costs calculations
            if (this.baseInfo?.cost) {
                _cost = this.baseInfo.cost(this);
            } else {
                // Generic cost calculations
                _cost = parseFloat(this.BASECOST);

                const costPerLevel = this.baseInfo?.costPerLevel(this) || 0;
                const levels = parseInt(this.LEVELS) || 0;
                _cost += levels * costPerLevel;
            }

            // POWER-adders do not have ADDER (that we are aware of)
            for (const adder of this.adders) {
                _cost += adder.cost;
            }
        } catch (e) {
            console.error(e);
        }

        return _cost;
    }
}

export class HeroSystem6eItemTypeDataModelGetters extends HeroObjectCacheMixin(foundry.abstract.TypeDataModel) {
    prepareDerivedData() {
        super.prepareDerivedData();

        this.composeMemoizableObjectFunction("damage");
        this.composeMemoizableObjectFunction("description");
        this.composeMemoizableObjectFunction("dcvDetails");
        this.composeMemoizableObjectFunction("effect");
        this.composeMemoizableObjectFunction("ocvDetails");
        this.composeMemoizableObjectFunction("range");
    }

    get description() {
        try {
            return this.parent.getItemDescription();
        } catch (e) {
            console.error(e, this);
            return e.message ?? "error";
        }
    }

    #cachedParsedXml = new TimeClearedCache();

    get hdcHTMLCollection() {
        try {
            if (this._hdcXml) {
                if (!this.#cachedParsedXml.cacheValue) {
                    this.#cachedParsedXml.cacheValue = new DOMParser().parseFromString(this._hdcXml, "text/xml");
                }
                return this.#cachedParsedXml.cacheValue;
            }
            return null;
        } catch (e) {
            console.error(e);
        }
        return null;
    }

    get hdcJson() {
        return HeroSystem6eItem.itemDataFromXml(this._hdcXml, this.parent.actor);
    }

    get range() {
        let range = this.baseInfo?.rangeForItem(this.item);
        try {
            if (!range) {
                // This should never happen, missing something from CONFIG.mjs?  Perhaps with super old actors?
                console.error(`Missing range`, this);
                return CONFIG.HERO.RANGE_TYPES.SELF;
            }

            // Short circuit if there are no modifiers
            if (this.MODIFIER === undefined) {
                return range;
            }

            // Range Modifiers "self", "no range", "standard", or "los" based on base power.
            // It is the modified up or down but the only other types that should be added are:
            // "range based on str" or "limited range"
            const RANGED = this.MODIFIER.find((o) => o.XMLID === "RANGED");
            const NORANGE = this.MODIFIER.find((o) => o.XMLID === "NORANGE");
            const limitedRange =
                RANGED?.OPTIONID === "LIMITEDRANGE" || // Advantage form
                !!this.MODIFIER.find((o) => o.XMLID === "LIMITEDRANGE"); // Limitation form
            const rangeBasedOnStrength =
                RANGED?.OPTIONID === "RANGEBASEDONSTR" || // Advantage form
                !!this.MODIFIER.find((o) => o.XMLID === "RANGEBASEDONSTR"); // Limitation form
            const LOS = this.MODIFIER.find((o) => o.XMLID === "LOS");
            const NORMALRANGE = this.MODIFIER.find((o) => o.XMLID === "NORMALRANGE");
            const UOO = this.MODIFIER.find((o) => o.XMLID === "UOO");
            const BOECV = this.MODIFIER.find((o) => o.XMLID === "BOECV");

            // Based on EGO combat value comes with line of sight
            if (BOECV) {
                range = CONFIG.HERO.RANGE_TYPES.LINE_OF_SIGHT;
            }

            // Self only powers cannot be bought to have range unless they become usable on others at which point
            // they gain no range.
            if (range === CONFIG.HERO.RANGE_TYPES.SELF) {
                if (UOO) {
                    range = CONFIG.HERO.RANGE_TYPES.NO_RANGE;
                }
            }

            // No range can be bought to have range.
            if (range === CONFIG.HERO.RANGE_TYPES.NO_RANGE) {
                if (RANGED) {
                    range = CONFIG.HERO.RANGE_TYPES.STANDARD;
                }
            }

            // Standard range can be bought up or bought down.
            if (range === CONFIG.HERO.RANGE_TYPES.STANDARD) {
                if (NORANGE) {
                    range = CONFIG.HERO.RANGE_TYPES.NO_RANGE;
                } else if (LOS) {
                    range = CONFIG.HERO.RANGE_TYPES.LINE_OF_SIGHT;
                } else if (limitedRange) {
                    range = CONFIG.HERO.RANGE_TYPES.LIMITED_RANGE;
                } else if (rangeBasedOnStrength) {
                    range = CONFIG.HERO.RANGE_TYPES.RANGE_BASED_ON_STR;
                }
            }

            // Line of sight can be bought down
            if (range === CONFIG.HERO.RANGE_TYPES.LINE_OF_SIGHT) {
                if (NORMALRANGE) {
                    range = CONFIG.HERO.RANGE_TYPES.STANDARD;
                } else if (rangeBasedOnStrength) {
                    range = CONFIG.HERO.RANGE_TYPES.RANGE_BASED_ON_STR;
                } else if (limitedRange) {
                    range = CONFIG.HERO.RANGE_TYPES.LIMITED_RANGE;
                } else if (NORANGE) {
                    range = CONFIG.HERO.RANGE_TYPES.NO_RANGE;
                }
            }
        } catch (e) {
            console.error(e);
        }

        return range;
    }

    get duration() {
        const hasContinuous = this.item.findModsByXmlid("CONTINUOUS");
        const hasPersistent = this.item.findModsByXmlid("PERSISTENT");
        const hasInherent = this.item.findModsByXmlid("INHERENT");
        const hasActivationRoll = this.item.findModsByXmlid("ACTIVATIONROLL"); // 5e
        const hasRequiresASkillRoll = this.item.findModsByXmlid("REQUIRESASKILLROLL"); // 6e
        const hasConstsEndurance = this.item.findModsByXmlid("COSTSEND");
        const hasNonPersistent = this.item.findModsByXmlid("NONPERSISTENT");
        const hasInstant = this.item.findModsByXmlid("INSTANT");
        let duration = this.item.baseInfo?.duration;

        if (duration === CONFIG.HERO.DURATION_TYPES.INSTANT && hasContinuous) {
            duration = CONFIG.HERO.DURATION_TYPES.CONSTANT;
        }

        if (duration === CONFIG.HERO.DURATION_TYPES.CONSTANT && hasPersistent) {
            duration = CONFIG.HERO.DURATION_TYPES.PERSISTENT;
        }

        if (duration === CONFIG.HERO.DURATION_TYPES.PERSISTENT && hasInherent) {
            duration = CONFIG.HERO.DURATION_TYPES.INHERENT;
        }

        if (duration === CONFIG.HERO.DURATION_TYPES.PERSISTENT && (hasActivationRoll || hasRequiresASkillRoll)) {
            duration = CONFIG.HERO.DURATION_TYPES.CONSTANT;
        }

        if (duration === CONFIG.HERO.DURATION_TYPES.PERSISTENT && hasConstsEndurance) {
            duration = CONFIG.HERO.DURATION_TYPES.CONSTANT;
        }

        if (duration === CONFIG.HERO.DURATION_TYPES.PERSISTENT && hasNonPersistent) {
            duration = CONFIG.HERO.DURATION_TYPES.CONSTANT;
        }

        if (duration === CONFIG.HERO.DURATION_TYPES.CONSTANT && hasInstant) {
            duration = CONFIG.HERO.DURATION_TYPES.INSTANT;
        }

        return duration;
    }

    get #rollProps() {
        if (!this.item.hasSuccessRoll()) {
            return {};
        }

        // TODO: Can this be simplified. Should we add some test cases?
        // TODO: Luck and unluck...

        // No Characteristic = no roll (Skill Enhancers for example) except for FINDWEAKNESS
        const { roll, tags } = !this.CHARACTERISTIC
            ? this.item._getNonCharacteristicsBasedRollComponents(this)
            : this.item._getSkillRollComponents(this);
        return { roll, tags };
    }

    get roll() {
        return this.#rollProps.roll;
    }

    get tags() {
        return this.#rollProps.tags;
    }

    // Make sure all the attributes in the HDC XML are in our data model
    debugModelProps() {
        try {
            if (this._hdcXml) {
                for (const attribute of this.hdcHTMLCollection.firstChild.attributes) {
                    if (this.schema.fields[attribute.name] === undefined) {
                        const msg = `${this.parent.type}/${this.XMLID}/${this.item?.system?.ALIAS} HeroSystem6eItemTypeDataModelGetters is missing ${attribute.name} property.`;
                        // Equipment converted to a Power may have extra attributes in the XML that we aren't modeling, so just log for those.
                        // FUTURE: Consider making equipment a dedicated schema, looping thru those to determine which attributes we don't need to alert on.
                        //         Alternatively, we could add equipment schema to the item schema.
                        if (["PRICE", "WEIGHT"].includes(attribute.name)) {
                            console.debug(msg);
                            return; // Do not return msg as these props aren't always expected
                        }
                        console.error(msg);
                        return msg;
                    }

                    if (this.ADDER) {
                        for (const adder of this.ADDER) {
                            if (adder.debugModelProps) {
                                adder.debugModelProps();
                            } else {
                                console.error(`debugModelProps is missing`);
                            }
                        }
                    }

                    if (this.MODIFIER) {
                        for (const modifier of this.MODIFIER) {
                            if (modifier.debugModelProps) {
                                modifier.debugModelProps();
                            } else {
                                console.error(`debugModelProps is missing`);
                            }
                        }
                    }

                    if (this.POWER) {
                        for (const power of this.POWER) {
                            power.debugModelProps();
                        }
                    }
                }
            }
        } catch (e) {
            console.error(e);
            return e;
        }
    }

    #baseInfo = null;

    get baseInfo() {
        // cache getPowerInfo
        this.#baseInfo ??= getPowerInfo({ item: this.parent, xmlTag: this.xmlTag });
        if (!this.#baseInfo) {
            if (!squelch(this.id)) {
                console.warn(`${this.item.name}/${this.XMLID} has no baseInfo`);
            }
        }
        return this.#baseInfo;
    }

    get item() {
        return this.parent;
    }

    get actor() {
        return this.item.actor;
    }

    get activePoints() {
        return this.item.activePoints;
    }

    get characterPointCost() {
        return this.item.characterPointCost;
    }

    get realCost() {
        return this.item.realCost;
    }

    get _activePointsWithoutEndMods() {
        return this.item._activePointsWithoutEndMods;
    }

    get _advantages() {
        return this.item._advantages;
    }

    get killing() {
        return this.item.getMakeAttack().killing;
    }

    get knockbackMultiplier() {
        return this.item.getMakeAttack().knockbackMultiplier;
    }

    get usesStrength() {
        return this.item.getMakeAttack().usesStrength;
    }

    get usesTk() {
        return this.item.getMakeAttack().usesTk;
    }

    get piercing() {
        return this.item.getMakeAttack().piercing;
    }

    get penetrating() {
        return this.item.getMakeAttack().penetrating;
    }

    get stunBodyDamage() {
        return this.item.getMakeAttack().stunBodyDamage;
    }

    get endEstimate() {
        return this.item.end;
    }

    get end() {
        console.warn(`${this.item.name} system.end property is deprecated`);
        return this.item.end;
    }

    get ocvEstimated() {
        console.error("deprecated ocvEstimated");
        return 0;
    }

    get dcvEstimated() {
        console.error("deprecated dcvEstimated");
        return 0;
    }

    get noHitLocations() {
        if (["maneuver", "martialart"].includes(this.item.type)) {
            // Flash doesn't have a hit location
            if (maneuverFlashBasis(this.item)) {
                return true;
            }

            // Block doesn't use a hit location
            if (maneuverBlockBasis(this.item)) {
                return true;
            }
        }

        // Specific power overrides.
        switch (this.item.system.XMLID) {
            case "CHOKE":
            case "DISARM":
            case "DIVEFORCOVER":
            case "GRAB":
            case "GRABBY":
            case "SHOVE":
            case "THROW":
            case "TRIP":
            case "ENTANGLE":
            case "DARKNESS":
            case "IMAGES":
            case "ABSORPTION":
            case "AID":
            case "SUCCOR":
            case "DISPEL":
            case "DRAIN":
            case "HEALING":
            case "SUPPRESS":
            case "TRANSFER":
            case "EGOATTACK":
            case "MINDCONTROL":
            case "MENTALILLUSIONS":
            case "MINDSCAN":
            case "TELEPATHY":
            case "CHANGEENVIRONMENT":
            case "FLASH":
            case "TRANSFORM":
            case "SUSCEPTIBILITY":
            case "LUCK":
            case "UNLUCK":
            case "FORCEWALL":
                return true;
        }

        return false;
    }

    #genericDetails = function (prop) {
        const propUpper = prop.toUpperCase();
        const propLower = prop.toLowerCase();
        const _details = {
            tags: [],
        };

        if (!["OCV", "OMCV", "DCV", "DMCV"].includes(propUpper)) {
            console.error("unexpected prop", prop);
        }

        if (!propUpper || this[propUpper] === "--") {
            return {};
        }

        const cv = this.actor?.system.characteristics[propLower]?.value || 0;
        if (cv !== 0) {
            _details.tags.push({ name: propUpper, value: cv });
        }

        if ((parseInt(this[propUpper]) || 0) !== 0) {
            _details.tags.push({ name: this.item.name, value: parseInt(this[propUpper]) });
        }

        // Unclear when this would get used (maneuver?)
        if (this[propLower] === "-v/10") {
            const velocity = calculateVelocityInSystemUnits(this.actor);
            if (velocity !== 0) {
                _details.tags.push({ name: "Velocity", value: -parseInt(velocity / 10) });
            }
        }

        for (const cslDetail of combatSkillLevelsForAttack(this.item).details) {
            if (cslDetail[propLower]) {
                _details.tags.push({ name: cslDetail.item.name, value: parseInt(cslDetail[propLower]) });
            }
        }

        _details.value = _details.tags.reduce((accum, currItem) => accum + currItem.value, 0);
        _details.tooltip = _details.tags.map((m) => `${m.value.signedString()} ${m.name}`).join("<br>");

        return _details;
    };

    get ocvDetails() {
        return this.#genericDetails(this.attacksWith);
    }

    get dcvDetails() {
        return this.#genericDetails(this.defendsWith);
    }

    get damage() {
        // Potential performance improvment, move to prepareData?
        return getFullyQualifiedEffectFormulaFromItem(this.item, {});
    }

    get effect() {
        const maneuverEffect = getManeuverEffectWithPlaceholdersReplaced(this.item);
        return maneuverEffect || null;
    }

    get uses() {
        console.error("deprecated");
        return this.attacksWith;
    }

    /**
     * What does this item use as its attack combat value, OCV or OMCV?
     *
     * WARNING: It is invalid to call this on a non attack power and expect it to have a correct value
     *
     * @returns {"ocv"|"omcv"}
     */
    get attacksWith() {
        let _attacksWith = "ocv";

        if (this.baseInfo?.type.includes("mental")) {
            _attacksWith = "omcv";
        }

        // Alternate Combat Value (e.g. uses OMCV against DCV)

        // 6e uses Altnernate Combat Value modifier
        const acv = this.item.findModsByXmlid("ACV");
        if (acv) {
            switch (acv.OPTIONID) {
                case "MENTALOCV": // uses OCV against DMCV
                case "MENTALOCVDCV": //uses OCV against DCV
                case "NONMENTALDMCV": // uses OCV against DMCV
                    return "ocv";

                case "MENTALDCV": // uses OMCV against DCV
                case "NONMENTALOMCVDMCV": // uses OMCV against DMCV
                case "NONMENTALOMCV": // uses OMCV against DCV
                    return "omcv";
            }

            console.error(`${this.item?.detailedName()} has unhandled ACV OPTIONID "${acv.system.OPTIONID}"`);

            return _attacksWith;
        }

        // 5e uses Based on Ego Combat Value modifier
        const boecv = this.item.findModsByXmlid("BOECV");
        if (boecv) {
            return "omcv";
        }

        return _attacksWith;
    }

    get targets() {
        console.error("deprecated");
        return this.defendsWith;
    }

    get defendsWith() {
        let _defendsWith = "dcv";

        if (this.baseInfo.type.includes("mental")) {
            _defendsWith = "dmcv";
        }

        // 6e uses Alternate Combat Value (uses OMCV against DCV)
        const acv = this.item.findModsByXmlid("ACV");
        if (acv) {
            switch (acv.OPTIONID) {
                case "MENTALOCV": // uses OCV against DMCV
                case "NONMENTALOMCVDMCV": // uses OMCV against DMCV
                case "NONMENTALDMCV": // uses OCV against DMCV
                    return "dmcv";

                case "MENTALDCV": // uses OMCV against DCV
                case "MENTALOCVDCV": // uses OCV against DCV
                case "NONMENTALOMCV": // uses OMCV against DCV
                    return "dcv";
            }

            console.error(`${this.item?.detailedName()} has unhandled ACV OPTIONID "${acv.system.OPTIONID}"`);

            return _defendsWith;
        }

        // 5e uses Based on Ego Combat Value modifier
        const boecv = this.item.findModsByXmlid("BOECV");
        if (boecv) {
            // 5e TELEKINESIS is DCV (REF: FRED pg 231)
            if (this.item.is5e && this.item.system.XMLID === "TELEKINESIS") {
                return "dcv";
            }

            // Everything else: When you use EGO to attack, you defend with EGO (pg FRED pg 374)
            return "dmcv";
        }

        return _defendsWith;
    }

    get ocv() {
        // Powers never/rarely give OCV bonus
        return 0;
    }

    get dcv() {
        // Powers never/rarely give DCV bonus
        return 0;
    }

    get chargeModifier() {
        return this.chargeItemModifier || this.chargeItemParentModifier;
    }

    get chargeItemModifier() {
        const modFromItemGetter = this.item.modifiers.find((m) => m.XMLID === "CHARGES");
        if (!modFromItemGetter) {
            return modFromItemGetter;
        }
        const itemChargeMod = this.item.system.MODIFIER.find(
            (m) => m.XMLID === "CHARGES" && m.ID === modFromItemGetter.ID,
        );

        return itemChargeMod;
    }

    get chargeItemParentModifier() {
        const modFromItemGetter = this.item.modifiers.find((m) => m.XMLID === "CHARGES");

        if (!modFromItemGetter) {
            return modFromItemGetter;
        }

        const parentChargeMod = this.item.parentItem?.system.MODIFIER.find(
            (m) => m.XMLID === "CHARGES" && m.ID === modFromItemGetter.ID,
        );
        //console.log(`CHARGE from parent [${this.item.parentItem.name}]`);
        return parentChargeMod;
    }
}

export class HeroSystem6eItemTypeDataModelProps extends HeroSystem6eItemTypeDataModelGetters {
    static defineSchema() {
        return {
            AFFECTS_TOTAL: new BooleanField({ initial: null, nullable: true }),
            ADD_MODIFIERS_TO_BASE: new StringField(),
            OPTION: new StringField(),
            OPTIONID: new StringField(),
            OPTION_ALIAS: new StringField(),
            ADDER: new ArrayField(new EmbeddedDataField(HeroAdderModel)),
            ALIAS: new StringField(),
            TEXT: new StringField(),
            BASECOST: new HeroNumberField({ integer: false }),
            COLOR: new StringField(),
            GRAPHIC: new StringField(),
            ID: new HeroNumberField({ integer: true }),
            INPUT: new StringField(),
            LEVELS: new HeroNumberField({ integer: true }),
            MODIFIER: new ArrayField(new EmbeddedDataField(HeroModifierModel)),
            MULTIPLIER: new HeroNumberField({ integer: false }),
            NAME: new StringField(),
            NOTES: new StringField(),
            PARENTID: new HeroNumberField({ integer: true }),
            POSITION: new HeroNumberField({ integer: true }),
            POWER: new ArrayField(new EmbeddedDataField(HeroPowerModel)),
            NATIVE_TONGUE: new BooleanField({ initial: null, nullable: true }),
            SFX: new StringField(),
            XMLID: new StringField(),
            SHOW_ACTIVE_COST: new BooleanField({ initial: null, nullable: true }),
            INCLUDE_NOTES_IN_PRINTOUT: new BooleanField({ initial: null, nullable: true }),
            _active: new ObjectField(), // action  (consider renaming); We don't store anything in the database, but handy to have it initilized
            _hdcXml: new StringField(),
            is5e: new BooleanField({ initial: null, nullable: true }),
            xmlTag: new StringField(),
            USE_END_RESERVE: new BooleanField({ initial: null, nullable: true }),
            FREE_POINTS: new HeroNumberField({ integer: true }),
            value: new HeroNumberField({ integer: true }), // ENEDURANCERESERVE
            //max: new HeroNumberField({ integer: true }), // ENEDURANCERESERVE (use LEVELS instead)
            active: new BooleanField({ initial: true, nullable: true }), // is power,skill,equipment active (consider renaming)
            csl: new ArrayField(new StringField()), // Combat Skill levels
            checked: new BooleanField({ initial: false }), // DEADLYBLOW
            CARRIED: new BooleanField({ nullable: true }), // Typically for equipment; extending to include VPP
            FILE_ASSOCIATION: new StringField({ nullable: true }), // Follower file association in HDC
            errors: new ArrayField(new StringField()), // During upload we sometimes put stuff in here for debugging

            _charges: new HeroNumberField({ initial: 0, integer: true }),
            _clips: new HeroNumberField({ initial: 1, integer: true }),
            ablative: new HeroNumberField({ initial: 0, integer: true }), // Store # of times threshold has been exceeded

            //attackActions: new SetField( new ObjectField()),  // Maybe not
            //templates: new SetField( new ObjectField()), // Reference for continuous END cost

            // Kluge to get v14 ForceReplacement to work, by
            // making the difference between actor types different
            // when performing an update to type.
            // The ForcedReplacement of system requires
            // system to be different (which isn't documented in FoundryVTT) #4047
            _type: new StringField({ initial: "null", nullable: false }),
        };
    }

    get numCharges() {
        // Charges with a MP are typically on the parentItem not the slot
        // so we use a helper to get the right one.
        if (!this.item.system.chargeModifier) {
            //console.error(`${this.item.name} has no CHARGE modifier`, this);
            return 0;
        }

        const itemWithChargeModifier = this.item.system.chargeModifier.parent.item;
        if (!itemWithChargeModifier) {
            //console.error(`${this.name} has no itemWithChargeModifier`, this);
            return 0;
        }

        return itemWithChargeModifier.system._charges ?? 0;
    }

    get chargesMax() {
        if (!this.item.system.chargeModifier) {
            //console.error(`${this.name} has no CHARGE modifier`, this);
            return 0;
        }

        // OPTION_ALIAS is a free form text field.
        // OPTIONID is a word that we will convert to a number.
        const OPTIONID = hdcTextNumberToNumeric(this.item.system.chargeModifier.OPTIONID);
        const OPTION_ALIAS = parseInt(this.item.system.chargeModifier.OPTION_ALIAS) || 0;
        const chargesMax = Math.min(OPTIONID, OPTION_ALIAS);
        return chargesMax;
    }

    get clips() {
        // Charges with a MP are typically on the parentItem not the slot
        // so we use a helper to get the right one.
        if (!this.item.system.chargeModifier) {
            //console.error(`${this.item.name} charges, yet no CHARGE modifier was found`, this);
            return 0;
        }

        const itemWithChargeModifier = this.item.system.chargeModifier.parent.item;
        if (!itemWithChargeModifier) {
            //console.error(`${this.name} has no itemWithChargeModifier`, this);
            return 0;
        }

        if (!itemWithChargeModifier.findModsByXmlid("CLIPS")) {
            //console.error(`${this.name} has no CLIPS adder`, this);
            return 0;
        }

        return itemWithChargeModifier.system._clips;
    }

    // Total usable clips for display: _clips counts spares, so add the loaded clip while it still has charges
    get clipsTotal() {
        return this.clips + (this.numCharges > 0 ? 1 : 0);
    }

    get clipsMax() {
        if (!this.item.system.chargeModifier) {
            //console.error(`${this.name} has no CHARGE modifier`, this);
            return 0;
        }

        if (!this.item.system.chargeModifier.CLIPS) {
            //console.error(`${this.name} has no CLIPS modifier`, this);
            return 0;
        }

        // Max clips gain 2x clips for each level where charges modifier cost + clips adder cost is <= -0.
        // Max clips gain 4x clips for each level where charges modifer cost + clips adder cost is > -0. Not clear if that's just the crossing or for all steps thereafter as well.
        // NOTE: All adders are considered before clip cost for figuring number of clips.
        const chargeAdders = this.item.system.chargeModifier.adders;
        const adderCostExcludingClips = chargeAdders
            .filter((adder) => adder.XMLID !== "CLIPS")
            .reduce((accum, adder) => accum + adder.cost, 0);
        const addersLevelsExcludingClips =
            adderCostExcludingClips * -4 + (this.item.system.chargeModifier.OPTIONID === "ONE" ? 1 : 0);
        const chargeLevelsExcludingClips =
            getChargeOptionIdToLevel(this.item.system.chargeModifier.OPTIONID) - addersLevelsExcludingClips;
        const clipLevels = this.item.system.chargeModifier.CLIPS?.LEVELS || 0;
        const levelsAsLimitation =
            chargeLevelsExcludingClips < 0 ? Math.min(clipLevels, Math.abs(chargeLevelsExcludingClips)) : 0;
        const levelsAsAdvantage =
            chargeLevelsExcludingClips >= 0 ? clipLevels : Math.max(0, clipLevels + chargeLevelsExcludingClips);
        const clipsMax = Math.pow(2, levelsAsLimitation) * Math.pow(4, levelsAsAdvantage);
        return clipsMax;
    }

    async setChargesAndSave(value) {
        if (!this.item.system.chargeModifier) {
            console.error(`${this.name} called setChargesAndSave but has no CHARGE modifier`, this);
            return;
        }
        const itemWithChargeModifier = this.item.system.chargeModifier.parent.item;
        if (!itemWithChargeModifier) {
            console.error(`${this.name} was unable to find itemWithChargeModifier`, this);
            return;
        }

        return itemWithChargeModifier.update({ "system._charges": value });
    }

    async setClipsAndSave(value) {
        if (!this.item.system.chargeModifier) {
            console.error(`${this.name} called setChargesAndSave but has no CHARGE modifier`, this);
            return;
        }
        if (!this.item.system.chargeModifier.CLIPS) {
            console.error(`${this.name} called setChargesAndSave but has no CLIPS modifier`, this);
            return;
        }
        const itemWithChargeModifier = this.item.system.chargeModifier.parent.item;
        if (!itemWithChargeModifier) {
            console.error(`${this.name} was unable to find itemWithChargeModifier`, this);
            return;
        }

        return itemWithChargeModifier.update({ "system._clips": value });
    }

    // Inverse of clipsTotal: the loaded clip is not stored in _clips, so it can't be
    // removed here — zero it by spending its charges instead
    async setClipsTotalAndSave(value) {
        const loaded = this.numCharges > 0 ? 1 : 0;
        const spares = Math.clamp((parseInt(value) || 0) - loaded, 0, Math.max(0, this.clipsMax - 1));
        return this.setClipsAndSave(spares);
    }
}

/**
 * Level fields that hold a purchased defense.
 *
 * Hero Designer exports one per defense a power protects: ARMOR two, Force Field and Barrier four,
 * Damage Resistance five. LEVELS holds their sum, so `cost()` needs LEVELS alone.
 *
 * @type {string[]}
 */
export const DEFENSE_LEVEL_FIELDS = ["PDLEVELS", "EDLEVELS", "MDLEVELS", "FDLEVELS", "POWDLEVELS"];

/**
 * Whether stored power data records a purchased defense in level fields.
 *
 * Presence decides, not value. Hero Designer exports `PDLEVELS="0"` for a defense nobody bought.
 *
 * @param {object} data Stored power data.
 * @returns {boolean} True when the data carries at least one defense level field.
 */
function hasPurchasedDefenseLevelFields(data) {
    return DEFENSE_LEVEL_FIELDS.some((key) => data?.[key] !== undefined);
}

/**
 * Sum the level fields that hold a purchased defense. `HeroSystem6eItem#_preUpdate` writes this into
 * LEVELS whenever an update changes one of those fields, so the locked cell and the cost stay in step.
 *
 * Hero Designer sums the same fields into LEVELS. Measured on its own exports: `Test6e_Barrier.hdc`
 * holds PD 1, ED 2, MD 3 and POWD 4 in LEVELS 10, and `Test5e_DamageReduction.hdc` sums five fields
 * into LEVELS 15. Barrier geometry stays out, because `cost()` adds LENGTHLEVELS, HEIGHTLEVELS,
 * WIDTHLEVELS and BODYLEVELS on top of the LEVELS total. FDLEVELS is a StringField, so Number()
 * converts its text.
 *
 * @param {object} data Stored power data.
 * @returns {number} The total of the defense level fields present.
 */
export function sumPurchasedDefenseLevels(data) {
    return DEFENSE_LEVEL_FIELDS.reduce((total, key) => total + (Number(data?.[key]) || 0), 0);
}

export class HeroSystem6eItemPower extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        // Note that the return is just a simple object
        return {
            ...super.defineSchema(),
            ...multipowerFrameworkSchema(), // Items can be in a multipower
            AFFECTS_PRIMARY: new BooleanField({ initial: null, nullable: true }),
            AFFECTS_TOTAL: new BooleanField({ initial: null, nullable: true }),
            ACTIVE: new StringField(), // XMLID=DETECT
            BODYLEVELS: new StringField(),
            DEFENSE: new StringField(),
            DOESBODY: new StringField(),
            DOESDAMAGE: new StringField(),
            DOESKNOCKBACK: new StringField(),
            DURATION: new StringField(),
            ED: new StringField(),
            EDLEVELS: new HeroNumberField({ integer: true }),
            END: new StringField(),
            ENDCOLUMNOUTPUT: new StringField(),
            FDLEVELS: new StringField(),
            GROUP: new StringField(),
            HEIGHTLEVELS: new StringField(),
            INT: new StringField(),
            KILLING: new StringField(),
            LENGTHLEVELS: new StringField(),
            MDLEVELS: new HeroNumberField({ integer: true }),
            NUMBER: new HeroNumberField({ integer: true, positive: true }),
            OCV: new StringField(),
            OPTION: new StringField(),
            OPTIONID: new StringField(),
            OPTION_ALIAS: new StringField(),
            PD: new StringField(),
            PDLEVELS: new HeroNumberField({ integer: true }),
            POINTS: new StringField(),
            POWDLEVELS: new HeroNumberField({ integer: true }),
            PRE: new StringField(),
            QUANTITY: new HeroNumberField({ integer: true, initial: 1 }),
            RANGE: new StringField(), // PH: FIXME: Shouldn't this be a NumberField?
            STR: new StringField(),
            TARGET: new StringField(),
            USECUSTOMENDCOLUMN: new StringField(),
            USESTANDARDEFFECT: new BooleanField({ initial: null, nullable: true }),
            VISIBLE: new StringField(),
            WIDTHLEVELS: new StringField(),

            // Skill
            CHARACTERISTIC: new StringField(),
            EVERYMAN: new BooleanField({ initial: null, nullable: true }),
            FAMILIARITY: new BooleanField({ initial: null, nullable: true }),
            INTBASED: new StringField(),
            LEVELSONLY: new BooleanField({ initial: null, nullable: true }),
            PROFICIENCY: new BooleanField({ initial: null, nullable: true }),
            ROLL: new StringField(),
            TYPE: new StringField(),

            // Perk
            BASEPOINTS: new StringField(),
            DISADPOINTS: new HeroNumberField({ integer: true, min: 0 }),

            // Equipment
            PRICE: new HeroNumberField({ integer: false, min: 0.0, initial: 0.0 }),
            WEIGHT: new HeroNumberField({ integer: false, min: 0.0, initial: 0.0 }),
        };
    }

    /**
     * Whether LEVELS totals the purchased defense rather than purchasing something of its own.
     *
     * @returns {boolean} True when the item carries a purchased-defense level field.
     */
    get levelsTotalPurchasedDefenses() {
        return hasPurchasedDefenseLevelFields(this.toObject(false));
    }
}

export class HeroSystem6eItemEquipment extends HeroSystem6eItemPower {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        // Note that the return is just a simple object
        return {
            ...super.defineSchema(),
            CARRIED: new BooleanField({ nullable: true }), // Consider removing as it is a duplicate definition (from HeroSystem6eItemTypeDataModelProps)
        };
    }
}

export class HeroSystem6eItemSkill extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        // Note that the return is just a simple object
        return {
            ...super.defineSchema(),
            ...multipowerFrameworkSchema(), // Skills can be in a multipower framework
            CHARACTERISTIC: new StringField(),
            EVERYMAN: new BooleanField({ initial: null, nullable: true }),
            FAMILIARITY: new BooleanField({ initial: null, nullable: true }),
            INTBASED: new BooleanField({ initial: null, nullable: true }),
            LEVELSONLY: new BooleanField({ initial: null, nullable: true }),
            OPTION: new StringField(),
            OPTIONID: new StringField(),
            OPTION_ALIAS: new StringField(),
            PROFICIENCY: new BooleanField({ initial: null, nullable: true }),
            ROLL: new StringField(),
            TEXT: new StringField(),
            TYPE: new StringField(),

            active: new BooleanField({ initial: true, nullable: true }), // should be part of  HeroSystem6eItemTypeDataModelProps and not needed here
        };
    }

    static migrateData(source) {
        // Some old (possibly manually created SKILLS) have LEVELS defined incorrectly by current requirements.
        // These are so old that we don't even have XMLID's, so these skills likely don't work.
        // Keeping migration for now to avoid errors. https://github.com/dmdorman/hero6e-foundryvtt/issues/3675
        if (source.LEVELS !== undefined && isNaN(source.LEVELS)) {
            if (typeof source.LEVELS === "object") {
                if (source.LEVELS.value !== undefined) {
                    source.LEVELS = source.LEVELS.value;
                    return;
                }
            }
        }

        return source;
    }
}

export class HeroSystem6eItemPerk extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        //const { ObjectField, StringField, ArrayField, EmbeddedDataField } = foundry.data.fields;
        // Note that the return is just a simple object
        return {
            ...super.defineSchema(),
            BASEPOINTS: new StringField(),
            DISADPOINTS: new HeroNumberField({ integer: true, min: 0 }),
            INTBASED: new StringField(),
            NUMBER: new HeroNumberField({ integer: true, positive: true }),
            OPTION: new StringField(),
            OPTIONID: new StringField(),
            ROLL: new StringField(),
            TEXT: new StringField(),
        };
    }
}
export class HeroSystem6eItemManeuver extends HeroSystem6eItemTypeDataModelGetters {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        const { StringField } = foundry.data.fields;
        // Note that the return is just a simple object
        return {
            ADDSTR: new BooleanField({ initial: null, nullable: true }),
            DC: new StringField(),
            DCV: new StringField(),
            DISPLAY: new StringField(),
            EFFECT: new StringField(),
            OCV: new StringField(),
            PHASE: new StringField(),
            RANGE: new HeroNumberField({ initial: 0, nullable: false }),
            USEWEAPON: new BooleanField({ initial: null, nullable: true }),
            WEAPONEFFECT: new StringField(),
            XMLID: new StringField(),

            // Trying to make combat maneuver more like martial arts
            CATEGORY: new StringField(),
            CUSTOM: new StringField(),
            DAMAGETYPE: new StringField(),
            MAXSTR: new HeroNumberField({ initial: 0, nullable: false }),

            // NOTE: These don't exist in the HDC XML (because maneuvers aren't in there). We do
            //       need them, because we can copy advantages from Hand-to-Hand attacks.
            ADDER: new ArrayField(new EmbeddedDataField(HeroAdderModel)),
            MODIFIER: new ArrayField(new EmbeddedDataField(HeroModifierModel2)),

            _active: new ObjectField(), // action; We don't store anything in the database, but handy to have it initilized
            is5e: new BooleanField({ initial: null, nullable: true }),
            active: new BooleanField({ initial: null, nullable: true }),

            // Minimal schema, so _preCreate's stamp is stripped without this field; the
            // upload's skip-recreate check compares it against game.system.version
            versionHeroSystem6eCreated: new StringField(),
        };
    }

    get ocv() {
        // parseInt returns -2 for "-2/x" multiattack, but we really want 0 use use Number
        return Number(this.OCV) || 0;
    }

    get dcv() {
        return parseInt(this.DCV) || 0;
    }
}

export class HeroSystem6eItemMartialArt extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        //const { ObjectField, StringField, ArrayField, EmbeddedDataField } = foundry.data.fields;
        // Note that the return is just a simple object
        return {
            ...super.defineSchema(),

            ACTIVECOST: new HeroNumberField(),
            ADDSTR: new BooleanField({ initial: null, nullable: true }),
            CATEGORY: new StringField(),
            CUSTOM: new StringField(),
            DAMAGETYPE: new StringField(),
            DC: new StringField(),
            DCV: new StringField(),
            DISPLAY: new StringField(),
            EFFECT: new StringField(),
            MAXSTR: new HeroNumberField({ initial: 0, nullable: false }),
            OCV: new StringField(),
            PHASE: new StringField(),
            RANGE: new HeroNumberField({ initial: 0, nullable: false }),
            STRMULT: new StringField(),
            TEXT: new StringField(),
            USEWEAPON: new BooleanField({ initial: null, nullable: true }),
            WEAPONEFFECT: new StringField(),
        };
    }

    get killing() {
        return this.parent.getMakeAttack().killing;
    }

    get knockbackMultiplier() {
        return this.parent.getMakeAttack().knockbackMultiplier;
    }

    get usesStrength() {
        return this.parent.getMakeAttack().usesStrength;
    }

    get piercing() {
        return this.parent.getMakeAttack().piercing;
    }

    get penetrating() {
        return this.parent.getMakeAttack().penetrating;
    }

    get stunBodyDamage() {
        console.warn("can we use inherited stunBodyDamage?");
        return this.parent.getMakeAttack().stunBodyDamage;
    }

    // PH: This is almost the same as what it is overriding. Remove the options for this function and move things into item to combine.
    get damage() {
        return getFullyQualifiedEffectFormulaFromItem(this.item, { ignoreDeadlyBlow: true });
    }

    get ocv() {
        return parseInt(this.OCV) || 0;
    }

    get dcv() {
        return parseInt(this.DCV) || 0;
    }
}

export class HeroSystem6eItemDisadvantage extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        //const { ObjectField, StringField, ArrayField, EmbeddedDataField } = foundry.data.fields;
        // Note that the return is just a simple object
        return {
            ...super.defineSchema(),
            SHOWALIAS: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
            PRIVATE: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
            GROUP: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
            SELECTED: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
            REQUIRED: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
            INCLUDEINBASE: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
            DISPLAYINSTRING: new BooleanField({ initial: null, nullable: true }), // Disadvantages Normal Characteristic Maxima
        };
    }
}

export class HeroSystem6eItemTalent extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        return {
            ...super.defineSchema(),

            AFFECTS_PRIMARY: new BooleanField({ initial: null, nullable: true }),
            CHARACTERISTIC: new StringField(),
            GROUP: new StringField(),

            QUANTITY: new HeroNumberField({ integer: true }),
            ROLL: new StringField(),
            TEXT: new StringField(),
        };
    }
}

export class HeroSystem6eItemMisc extends HeroSystem6eItemTypeDataModelProps {
    /// https://foundryvtt.wiki/en/development/api/DataModel

    static defineSchema() {
        //const { ObjectField, StringField, ArrayField, EmbeddedDataField } = foundry.data.fields;
        // Note that the return is just a simple object
        return { ...super.defineSchema() };
    }
}

export class HeroItemCharacteristic extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            XMLID: new StringField(),
            ID: new HeroNumberField({ integer: true }),
            BASECOST: new HeroNumberField({ integer: false }),
            LEVELS: new HeroNumberField({ integer: true }),
            ALIAS: new StringField(),
            POSITION: new HeroNumberField({ integer: true }),
            MULTIPLIER: new HeroNumberField({ integer: false }),
            GRAPHIC: new StringField(),
            COLOR: new StringField(),
            SFX: new StringField(),
            SHOW_ACTIVE_COST: new BooleanField({ initial: null, nullable: true }),
            INCLUDE_NOTES_IN_PRINTOUT: new BooleanField({ initial: null, nullable: true }),
            NAME: new StringField(),
            AFFECTS_PRIMARY: new BooleanField({ initial: null, nullable: true }),
            AFFECTS_TOTAL: new BooleanField({ initial: null, nullable: true }),
            _hdcXml: new StringField(),
            is5e: new BooleanField({ initial: null, nullable: true }),
            xmlTag: new StringField(),
        };
    }

    // native characteristics don't use _active as we don't currently allow
    // them to be modified, although perhaps _STRENGTHDAMAGE can be reworked to do so.
    get _active() {
        return {};
    }

    get active() {
        return true;
    }

    #baseInfo = null;

    get baseInfo() {
        // cache getPowerInfo
        // this.schema.name is used for characteristics
        const xmlTag = this.XMLID ?? this.schema.name;
        if (!xmlTag) {
            if (!squelch(`${this.id}-xmlTag`)) {
                console.error(`Unknown xmlTag for ${this.name}`);
            }
        }
        this.#baseInfo ??= getPowerInfo({ item: this, xmlTag });
        // if (!this.#baseInfo) {
        //     debugger;
        // }
        return this.#baseInfo;
    }

    get actor() {
        if (this.parent instanceof HeroSystem6eActor) {
            return this.parent;
        }
        if (this.parent.parent instanceof HeroSystem6eActor) {
            return this.parent.parent;
        }
        return null;
    }

    #cachedParsedXml = new TimeClearedCache();

    get hdcHTMLCollection() {
        try {
            if (this._hdcXml) {
                if (!this.#cachedParsedXml.cacheValue) {
                    this.#cachedParsedXml.cacheValue = new DOMParser().parseFromString(this._hdcXml, "text/xml");
                }
                return this.#cachedParsedXml.cacheValue;
            }
            return null;
        } catch (e) {
            console.error(e);
        }
        return null;
    }

    get name() {
        return `Natural ${this.XMLID}`;
    }

    get description() {
        return `${this.LEVELS + this.#baseInfo.base(this.actor)} ${this.baseInfo?.name}`;
    }

    // Allows HeroItemCharacteristic to be accessed like an item.
    // Used with conditionalDefenses
    get system() {
        return this;
    }

    debugModelProps() {
        try {
            if (this._hdcXml) {
                for (const attribute of this.hdcHTMLCollection.firstChild.attributes) {
                    if (this.schema.fields[attribute.name] === undefined) {
                        const e = `${this.xmlTag} HeroItemCharacteristic is missing ${attribute.name} property.`;
                        console.error(e);
                        return e;
                    }
                }
            }
        } catch (e) {
            console.error(e);
            return e;
        }
    }
}

/**
 * A characteristic node as callers read it: the class below plus the fields `defineSchema` builds at
 * runtime. A `@property` tag on a class docblock declares nothing, so the stored fields ride on an
 * intersection. A real class field would shadow the value the DataModel writes, so none is declared.
 *
 * @typedef {HeroActorCharacteristic & { value: number, max: number }} HeroCharacteristicNode
 */

export class HeroActorCharacteristic extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            max: new HeroNumberField({ required: true, integer: true, initial: 0 }),
            value: new HeroNumberField({ required: true, integer: true, initial: 0 }),
        };
    }

    /**
     * Number of purchased LEVELS for this characteristic. Answers 0 when the node or the field is missing.
     *
     * @returns {number} Purchased LEVELS.
     */
    get levels() {
        return this.actor.system[this.KEY]?.LEVELS || 0;
    }

    /**
     * base is the starting points you get for free
     *
     * For 5e dependents (calculated/figured) this is the formula result WITHOUT active effects on
     * the source primaries: an AID DEX must not move the displayed OCV base — the max column
     * carries the adjusted number and the tooltip explains it. Item-granted primaries
     * (characteristic-bought-as-a-power, e.g. an active +10 DEX item) are real purchases per
     * 5ER p. 139-40 and DO stay in the base.
     *
     * @returns {number|null} Base points, or null when no config entry answers a base.
     */
    get base() {
        // Some 5e characteristics are calculated or figured
        if (this.actor.is5e === true) {
            if (this.baseInfo?.behaviors.includes("calculated")) {
                if (this.#baseInfo.calculated5eCharacteristic) {
                    // Calculated formulas read the source's current *value*, which non-item effects
                    // (adjustments included) inflate; evaluate against effect-free sources instead.
                    return this.#evaluateFormulaAgainstEffectFreeSources(this.#baseInfo.calculated5eCharacteristic);
                }
            } else if (this.baseInfo?.behaviors.includes("figured")) {
                // Figured formulas read base + LEVELS (and per-item sums), which effects never
                // touch, so a direct evaluation is already effect-free.
                return this.baseInfo.figured5eCharacteristic(this.actor);
            }
        }

        // Not every actor will have all characteristics
        // return null when this characteristic isn't valid

        return this.baseInfo?.base?.(this.actor) ?? null;
    }

    /**
     * Evaluates a 5e dependent formula with each source primary's current value transiently reset
     * to its effect-free amount: base + purchased LEVELS + item-granted amounts (the fromItem
     * entries of the effect collection — item boosts are purchases, not effects, per 5ER p. 139-40).
     *
     * @param {(actor: HeroSystem6eActor) => number} formula - 5e dependent characteristic formula.
     *
     * @returns {number} Formula result.
     */
    #evaluateFormulaAgainstEffectFreeSources(formula) {
        const actor = this.actor;
        const { patch, restore } = actor._createTransientPatcher();
        try {
            const maxChangesByKey = actor._collectActiveEffectMaxChanges();
            for (const behavior of this.baseInfo?.behaviors ?? []) {
                const sourceKey = behavior.match(/^(?:figured|calculated)([A-Z]+)$/)?.[1]?.toLowerCase();
                if (!sourceKey) continue;

                const source = actor.getCharacteristic(sourceKey);
                if (!source) continue;

                const itemEntries = (maxChangesByKey.get(sourceKey) ?? []).filter((entry) => entry.fromItem);
                const effectFreeValue = actor._applyActiveEffectChangeEntries(source.basePlusLevels ?? 0, itemEntries);
                patch(`system.characteristics.${sourceKey}.value`, effectFreeValue);
            }
            return formula(actor);
        } finally {
            restore();
        }
    }

    /**
     * Effect-free source amount: the free base plus purchased LEVELS.
     *
     * @returns {number} Base plus purchased LEVELS.
     */
    get basePlusLevels() {
        return (this.base ?? 0) + this.levels;
    }

    /**
     * Whether the sheet should lock this characteristic's LEVELS input. 5e calculated combat values
     * (OCV/DCV/OMCV/DMCV) derive entirely from DEX/EGO and cannot be purchased (cost per level 0);
     * purchasable calculated abilities (LEAPING at 1 CP per inch) keep an editable input.
     */
    get levelsLocked() {
        if (this.actor.is5e !== true) return false;
        if (!this.baseInfo?.behaviors.includes("calculated")) return false;
        return !(this.baseInfo?.costPerLevel?.(this) > 0);
    }

    /**
     * The max this characteristic would have absent all (non-item) active effects — the sheet
     * compares the live max against this for over/under-max coloring, so an AID lights the box up
     * while a plain purchase does not. The base getter already evaluates 5e dependent formulas
     * against effect-free sources, so base + purchased LEVELS is the natural expectation. 5e SPD
     * keeps a fractional base (1 + DEX/10) but its stored max floors, so compare against the
     * floored value to avoid false coloring.
     */
    get expectedMax() {
        const raw = this.basePlusLevels;
        if (this.actor?.is5e === true && this.KEY === "SPD") return Math.floor(raw);
        return roundFavorPlayerAwayFromZero(raw);
    }

    /** Sheet coloring for the max box: adjusted above/below its effect-free expectation. */
    get maxCssClass() {
        if (this.max > this.expectedMax) return "over-max";
        if (this.max < this.expectedMax) return "under-max";
        return "";
    }

    /**
     * Sheet coloring for the value box: damage/overheal against max wins; at rest (value === max)
     * it inherits the max comparison so an adjusted current reads adjusted too.
     */
    get valueCssClass() {
        if (this.value > this.max) return "over-max";
        if (this.value < this.max) return "under-max";
        return this.maxCssClass;
    }

    /**
     * Tooltip for the value box: the blocking-effects list when present, otherwise the max
     * CHANGES explanation so an adjusted current explains itself. Input locking stays bound to
     * valueTitle alone.
     */
    get valueTooltip() {
        return this.valueTitle || this.maxTitle;
    }

    /**
     * Active items granting this primary characteristic as a Power (e.g. a magic ring's +35 STR).
     * Per 5ER p. 139-40 these add to figured characteristics unless bought with the No Figured
     * Characteristics limitation (or in a Multipower slot, which HD exports as NOFIGURED).
     */
    get baseItemsContributingToFiguredCharacteristics() {
        return this.actor.items.filter(
            (item) =>
                item.system.XMLID === this.KEY &&
                !item.findModsByXmlid("NOFIGURED") &&
                item.effects.find((e) => e.disabled === false),
        );
    }

    /**
     * Sum of this primary's item-granted contributions to a figured characteristic, each item
     * divided and rounded SEPARATELY. 5ER p. 140: "calculate the Figured Characteristics deriving
     * from that Primary Characteristic from each 'part' of the Primary Characteristic separately"
     * (15 STR + 45 STR bought as a Power gives +8 and +23 STUN, not round(60/2) = 30).
     * @param {number} divisor - The figured formula's ratio (e.g. 5 for PD = STR/5).
     */
    baseSumFiguredCharacteristicsFromItems(divisor) {
        try {
            const powersWithThisCharacteristic = this.baseItemsContributingToFiguredCharacteristics;
            return powersWithThisCharacteristic.reduce((accumulator, currentItem) => {
                return accumulator + roundFavorPlayerAwayFromZero(currentItem.system.LEVELS / divisor);
            }, 0);
        } catch (e) {
            console.error(e);
        }
        return 0;
    }

    /**
     * As baseSumFiguredCharacteristicsFromItems but without per-part rounding. Used for SPD, whose
     * fractional remainders are real (5ER p. 33-35: DEX 18 gives SPD 2.8; the fraction is kept and
     * only the final total is floored), so rounding each part would destroy the fraction the
     * character may have paid to top up.
     * @param {number} divisor - The figured formula's ratio (10 for SPD = 1 + DEX/10).
     */
    baseSumFiguredCharacteristicsNoRoundingFromItems(divisor) {
        try {
            const powersWithThisCharacteristic = this.baseItemsContributingToFiguredCharacteristics;
            return powersWithThisCharacteristic.reduce((accumulator, currentItem) => {
                return accumulator + currentItem.system.LEVELS / divisor;
            }, 0);
        } catch (e) {
            console.error(e);
        }
        return 0;
    }

    get realCost() {
        if (this.baseInfo?.cost) {
            return this.baseInfo.cost(this);
        }
        const cost = Math.round(this.levels * (this.baseInfo?.costPerLevel(this.item) || 0));
        return cost;
    }

    /**
     * Report the active points paid for this characteristic.
     *
     * @returns {number} Active points for this characteristic.
     */
    get activePoints() {
        return this.realCost;
    }

    get roll() {
        if (this.baseInfo?.behaviors.includes("success")) {
            // Override for automaton/EGO
            // An automaton cannot make EGO Rolls
            if (this.baseInfo.key === "EGO" && this.actor?.isAutomaton()) {
                return null;
            }

            const newRoll = Math.round(9 + this.value * 0.2);
            if (!this.actor.is5e && this.value < 0) {
                return 9;
            }

            return newRoll;
        }

        return null;
    }

    get valueTitle() {
        // Active Effects may be blocking updates
        const ary = [];
        const activeEffects = this.actor.appliedEffects.filter((ae) =>
            ae.changes.find((p) => p.key === `system.characteristics.${this.key}.value`),
        );
        let _valueTitle = "";
        for (const ae of activeEffects) {
            ary.push(`<li>${escapeHtmlForTooltip(ae.name)}</li>`);
        }
        if (ary.length > 0) {
            _valueTitle = "<b>PREVENTING CHANGES</b>\n<ul class='left'>";
            _valueTitle += ary.join("\n ");
            _valueTitle += "</ul>";
        }
        return _valueTitle;
    }

    /**
     * Tooltip content for the (locked) max box: lists every active effect responsible for the max
     * differing from its natural value, so the sheet can explain a changed number instead of
     * changing it silently.
     */
    get maxTitle() {
        const ary = [];
        const effectChangesOf = (ae) => activeEffectChanges(ae);

        // One tooltip line per effect: name with the change's signed amount, the same
        // "Attacker: Item" origin string the effect config sheet shows as HERO.Origin, and the
        // seconds left before it fades/expires.
        const describeEffect = (ae, viaKey, change) => {
            const delta = Number(change?.value);
            const deltaText = Number.isFinite(delta) && delta !== 0 ? delta.signedString() : "";
            const detail = [viaKey && escapeHtmlForTooltip(viaKey.toUpperCase()), deltaText].filter(Boolean).join(" ");
            const parts = [`${escapeHtmlForTooltip(ae.name)}${detail ? ` (${detail})` : ""}`];

            const originItem = ae.origin ? foundry.utils.fromUuidSync(ae.origin) : null;
            if (originItem) {
                const originToken = foundry.utils.fromUuidSync(ae.origin.match(/(.*).Actor/)?.[1]);
                const ownerName = originToken?.name || originItem.actor?.name;
                parts.push(
                    `${ownerName ? `${escapeHtmlForTooltip(ownerName)}: ` : ""}${escapeHtmlForTooltip(originItem.name)}`,
                );
            }

            // Durationless effects (statuses like Prone) report an Infinity/null remaining — only a
            // real countdown is worth showing.
            const remaining = ae._prepareDuration?.().remaining;
            if (Number.isFinite(remaining) && remaining > 0) {
                parts.push(`${Math.ceil(remaining)}s remaining`);
            }

            return `<li>${parts.join(" — ")}</li>`;
        };

        // Single effect walk shared by the direct and 5e-source passes below.
        const applicableEffects = [];
        for (const ae of this.actor.allApplicableEffects()) {
            if (ae.disabled || ae.isSuppressed) continue;
            applicableEffects.push(ae);
        }

        // Effects that directly target this characteristic's max.
        for (const ae of applicableEffects) {
            const change = effectChangesOf(ae).find((p) => p.key === `system.characteristics.${this.key}.max`);
            if (change) {
                ary.push(describeEffect(ae, undefined, change));
            }
        }

        // 5e dependents also recompute when a source primary is adjusted (5ER p. 105), so surface
        // those effects too — an AID DEX should explain why the OCV max moved. Figured
        // characteristics ignore adjustment powers (they only move for actual changes or generic
        // effects), and item-held effects feed through the item-sum path, so both are skipped.
        if (this.actor.is5e === true && this.baseInfo) {
            const isCalculatedDependent = !!this.baseInfo.calculated5eCharacteristic;
            const listed = new Set();
            for (const behavior of this.baseInfo.behaviors ?? []) {
                const sourceKey = behavior.match(/^(?:figured|calculated)([A-Z]+)$/)?.[1]?.toLowerCase();
                if (!sourceKey) continue;

                for (const ae of applicableEffects) {
                    if (listed.has(ae.id ?? ae.name)) continue;
                    if (ae.parent !== this.actor) continue;
                    if (!isCalculatedDependent && ae.flags?.[game.system.id]?.type === "adjustment") continue;
                    const change = effectChangesOf(ae).find((p) => p.key === `system.characteristics.${sourceKey}.max`);
                    if (change) {
                        listed.add(ae.id ?? ae.name);
                        ary.push(describeEffect(ae, sourceKey, change));
                    }
                }
            }
        }

        let _maxTitle = "";
        if (ary.length > 0) {
            _maxTitle = "<b>CHANGES</b>\n<ul class='left'>";
            _maxTitle += ary.join("\n ");
            _maxTitle += "</ul>";
        }
        return _maxTitle;
    }

    get notes() {
        if (this.baseInfo?.notes) {
            return this.baseInfo.notes(this);
        }
        return null;
    }

    get XMLID() {
        return this.key?.toUpperCase();
    }

    get key() {
        return this.schema.name;
    }

    get KEY() {
        return this.schema.name.toUpperCase();
    }

    get item() {
        if (this.parent instanceof HeroActorCharacteristic) {
            return this.parent;
        }
        if (this.parent.parent[this.XMLID]) {
            return this.parent.parent[this.XMLID];
        }
        return null;
    }

    /** Cached config entry. */
    #baseInfo = null;

    /**
     * Config entry for this characteristic.
     *
     * @returns {object} The 5e or 6e config entry for this key.
     */
    get baseInfo() {
        const key = this.schema.name?.toUpperCase();
        if (!key) {
            console.error(`Unable to determine KEY for characteristic in datamodel`);
        }

        const xmlTag = key.replace("FTL", "POWER");

        this.#baseInfo ??= getPowerInfo({ XMLID: key, actor: this.actor, xmlTag });
        return this.#baseInfo;
    }

    /**
     * Owning actor for this node.
     *
     * @returns {HeroSystem6eActor|null} The owning actor.
     */
    get actor() {
        if (this.parent.parent.parent instanceof HeroSystem6eActor) {
            return this.parent.parent.parent;
        }
        return null;
    }
}

export class HeroCharacteristicsModel extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            str: new EmbeddedDataField(HeroActorCharacteristic),
            dex: new EmbeddedDataField(HeroActorCharacteristic),
            con: new EmbeddedDataField(HeroActorCharacteristic),
            int: new EmbeddedDataField(HeroActorCharacteristic),
            ego: new EmbeddedDataField(HeroActorCharacteristic),
            pre: new EmbeddedDataField(HeroActorCharacteristic),
            com: new EmbeddedDataField(HeroActorCharacteristic),
            ocv: new EmbeddedDataField(HeroActorCharacteristic),
            dcv: new EmbeddedDataField(HeroActorCharacteristic),
            omcv: new EmbeddedDataField(HeroActorCharacteristic),
            dmcv: new EmbeddedDataField(HeroActorCharacteristic),
            spd: new EmbeddedDataField(HeroActorCharacteristic),
            pd: new EmbeddedDataField(HeroActorCharacteristic),
            ed: new EmbeddedDataField(HeroActorCharacteristic),
            rec: new EmbeddedDataField(HeroActorCharacteristic),
            end: new EmbeddedDataField(HeroActorCharacteristic),
            body: new EmbeddedDataField(HeroActorCharacteristic),
            stun: new EmbeddedDataField(HeroActorCharacteristic),

            running: new EmbeddedDataField(HeroActorCharacteristic),
            swimming: new EmbeddedDataField(HeroActorCharacteristic),
            leaping: new EmbeddedDataField(HeroActorCharacteristic),

            flight: new EmbeddedDataField(HeroActorCharacteristic),
            ftl: new EmbeddedDataField(HeroActorCharacteristic), // Faster Than Light
            gliding: new EmbeddedDataField(HeroActorCharacteristic),
            swinging: new EmbeddedDataField(HeroActorCharacteristic),
            teleportation: new EmbeddedDataField(HeroActorCharacteristic),
            tunneling: new EmbeddedDataField(HeroActorCharacteristic),

            basesize: new EmbeddedDataField(HeroActorCharacteristic),
            def: new EmbeddedDataField(HeroActorCharacteristic), // 5e Base and Vehicles
            size: new EmbeddedDataField(HeroActorCharacteristic), // Vehicle
        };
    }
}

export class HeroActorCharacterBasicConfigurationModel extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            BASE_POINTS: new HeroNumberField(),
            DISAD_POINTS: new HeroNumberField(),
            EXPERIENCE: new HeroNumberField(),
            EXPORT_TEMPLATE: new ObjectField(),
            RULES: new ObjectField(),
            xmlTag: new StringField(),
            _hdcXml: new StringField(),
        };
    }
}

export class HeroActorCharacterInfoModel extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            ALTERNATE_IDENTITIES: new StringField(),
            APPEARANCE: new StringField(),
            BACKGROUND: new StringField(),
            CAMPAIGN_NAME: new StringField(),
            CAMPAIGN_USE: new StringField(),
            CHARACTER_NAME: new StringField(),
            EYE_COLOR: new StringField(),
            GENRE: new StringField(),
            GM: new StringField(),
            HAIR_COLOR: new StringField(),
            HEIGHT: new HeroConstrainedNumberField({
                integer: false,
                initial: convertCmToInches(DEFAULT_CHARACTER_HEIGHT_CM),
                minExclusive: 0,
                nullable: true,
            }),
            NOTES1: new StringField(),
            NOTES2: new StringField(),
            NOTES3: new StringField(),
            NOTES4: new StringField(),
            NOTES5: new StringField(),
            PERSONALITY: new StringField(),
            PLAYER_NAME: new StringField(),
            QUOTE: new StringField(),
            TACTICS: new StringField(),
            WEIGHT: new HeroConstrainedNumberField({
                integer: false,
                initial: convertKgToLbs(DEFAULT_CHARACTER_MASS_KG),
                minExclusive: 0,
                nullable: true,
            }),
            RULES: new ObjectField(),
            xmlTag: new StringField(),
            _hdcXml: new StringField(),
        };
    }
}

export class HeroActorTemplateModel extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            version: new StringField(),
            extends: new StringField(),
            id: new StringField(),
            originalPath: new StringField(),
            MAINAPP: new ObjectField(),
            CHARACTERISTICS: new ObjectField(),
            SKILLS: new ObjectField(),
            SKILL_ENHANCERS: new ObjectField(),
            MARTIAL_ARTS: new ObjectField(),
            PERKS: new ObjectField(),
            TALENTS: new ObjectField(),
            POWERS: new ObjectField(),
            MODIFIERS: new ObjectField(),
            DISADVANTAGES: new ObjectField(),
            _name: new StringField(),
        };
    }

    get name() {
        return this.extends ?? this._name ?? this.originalPath;
    }
}

export class HeroActorCharacterModel extends foundry.abstract.DataModel {
    static defineSchema() {
        return {
            BASIC_CONFIGURATION: new EmbeddedDataField(HeroActorCharacterBasicConfigurationModel),
            CHARACTER_INFO: new EmbeddedDataField(HeroActorCharacterInfoModel),
            TEMPLATE: new EmbeddedDataField(HeroActorTemplateModel), // Most HDC files this is a string
            version: new StringField(),
            xmlTag: new StringField(),
            _hdcXml: new StringField(),
        };
    }

    static migrateData(source) {
        // Most TEMPLATEs are just a string but sometimes they are an object.
        // So we are coercing strings to the object as ObjectField can't be a simple string.
        // TODO: With Millennium cityCity check to see if this item/skill really works, if not we should delete these.
        if (typeof source.TEMPLATE === "string") {
            source.TEMPLATE = { _name: source.TEMPLATE };
        }

        // Super Old HDC files store template in a different location
        else if (typeof source.BASIC_CONFIGURATION?.TEMPLATE === "string") {
            source.TEMPLATE = { _name: source.BASIC_CONFIGURATION.TEMPLATE };
        }

        return source;
    }
}

/**
 * The height before body-affecting powers double it: a stored input, a Base Size table row, or nothing.
 *
 * @param {string} type The actor type.
 * @param {HeroActorModel} model The actor model holding CHARACTER_INFO and the characteristics.
 *
 * @returns {number|null} Height in metres, or null when the type has no height.
 */
function baseHeightMetres(type, model) {
    if (type === "vehicle") {
        return DEFAULT_VEHICLE_HEIGHT_CM / 100;
    }

    if (type === "base2") {
        return baseHeightMeters(model.characteristics.basesize?.value || 0);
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

export class HeroActorModel extends HeroObjectCacheMixin(foundry.abstract.TypeDataModel) {
    static defineSchema() {
        return {
            CHARACTER: new EmbeddedDataField(HeroActorCharacterModel),

            // Plan is to eventually use the Actor.Item version of these
            STR: new EmbeddedDataField(HeroItemCharacteristic),
            DEX: new EmbeddedDataField(HeroItemCharacteristic),
            CON: new EmbeddedDataField(HeroItemCharacteristic),
            INT: new EmbeddedDataField(HeroItemCharacteristic),
            EGO: new EmbeddedDataField(HeroItemCharacteristic),
            PRE: new EmbeddedDataField(HeroItemCharacteristic),
            COM: new EmbeddedDataField(HeroItemCharacteristic),
            OCV: new EmbeddedDataField(HeroItemCharacteristic),
            DCV: new EmbeddedDataField(HeroItemCharacteristic),
            OMCV: new EmbeddedDataField(HeroItemCharacteristic),
            DMCV: new EmbeddedDataField(HeroItemCharacteristic),
            SPD: new EmbeddedDataField(HeroItemCharacteristic),
            PD: new EmbeddedDataField(HeroItemCharacteristic),
            ED: new EmbeddedDataField(HeroItemCharacteristic),
            REC: new EmbeddedDataField(HeroItemCharacteristic),
            END: new EmbeddedDataField(HeroItemCharacteristic),
            BODY: new EmbeddedDataField(HeroItemCharacteristic),
            STUN: new EmbeddedDataField(HeroItemCharacteristic),

            RUNNING: new EmbeddedDataField(HeroItemCharacteristic),
            SWIMMING: new EmbeddedDataField(HeroItemCharacteristic),
            LEAPING: new EmbeddedDataField(HeroItemCharacteristic),

            BASESIZE: new EmbeddedDataField(HeroItemCharacteristic),
            DEF: new EmbeddedDataField(HeroItemCharacteristic), // 5e Base and Vehicle
            SIZE: new EmbeddedDataField(HeroItemCharacteristic), // vehicle
            hap: new SchemaField({
                value: new HeroNumberField({ integer: true, initial: 0, min: 0, nullable: false }),
            }),

            characteristics: new EmbeddedDataField(HeroCharacteristicsModel),

            versionHeroSystem6eUpload: new StringField(),
            versionHeroSystem6eCreated: new StringField(),

            is5e: new BooleanField({ initial: null, nullable: true }),
            heroicIdentity: new BooleanField({ initial: null, nullable: true }),
            initiativeCharacteristic: new StringField(),
            _hdcXml: new StringField(),

            // Kluge to get v14 ForceReplacement to work, by
            // making the difference between actor types different
            // when performing an update to type.
            // The ForcedReplacement of system requires
            // system to be different (which isn't documented in FoundryVTT) #4047
            _type: new StringField({ initial: "pc", nullable: false }),

            // DERIVED VALUES - NOT PERSISTED

            strength: new SchemaField(
                {
                    liftKg: new NumberField({ initial: 0, min: 0 }),
                    liftLbs: new NumberField({ initial: 0, min: 0 }),
                    runningThrowSystemUnits: new NumberField({ initial: 0, min: 0 }),
                },
                { persisted: false },
            ),

            encumbrance: new SchemaField(
                {
                    actorIsStrengthBased: new BooleanField({ initial: false }),
                    strengthTooLow: new BooleanField({ initial: false }),
                    massExponent: new NumberField({ initial: 0, integer: true }),
                    bodyMassKg: new NumberField({ initial: 0, min: 0, nullable: true }),
                    heightMultiplier: new NumberField({ initial: 1 }),
                    heightMetres: new NumberField({ initial: 0, min: 0, nullable: true }),
                    widthMetres: new NumberField({ initial: 0, min: 0 }),
                    reachSystemUnits: new NumberField({ initial: 0, min: 0 }),
                    carriedMassKg: new NumberField({ initial: 0, min: 0 }),
                    carriedWeightLbs: new NumberField({ initial: 0, min: 0 }),
                    percent: new NumberField({ initial: 0, integer: true, min: 0 }),
                    dcvPenalty: new NumberField({ initial: 0, integer: true, max: 0 }),
                    dexRollPenalty: new NumberField({ initial: 0, integer: true, max: 0 }),
                    movementPenaltyInSystemUnits: new NumberField({ initial: 0, integer: true, max: 0 }),
                    endCostPerTurn: new NumberField({ initial: 0, integer: true, min: 0 }),
                },
                { persisted: false },
            ),
        };
    }

    prepareDerivedData() {
        super.prepareDerivedData();

        this._clearDerivedData();

        this._prepareStrength();
        this._prepareEncumbrance();
        this._prepareBodyAffectingFigures();
    }

    /**
     * Reset every derived block of this system data to its schema defaults.
     */
    _clearDerivedData() {
        for (const [name, field] of Object.entries(this.schema.fields)) {
            if (field.persisted !== false) {
                continue;
            }

            const defaults = field.getInitialValue(this);
            const current = this[name];

            if (current instanceof Object) {
                // Empty the block in place so a reference captured earlier reads the defaults.
                Object.assign(current, defaults);
            } else {
                // A scalar has no members to empty, so the field itself takes the default.
                this[name] = defaults;
            }
        }
    }

    /**
     * Derive how much this actor can lift and how far it can throw.
     */
    _prepareStrength() {
        if (!this.characteristics) {
            return;
        }

        const strDetails = this.actor.strDetails();

        this.strength.liftKg = strDetails.liftKg;
        this.strength.liftLbs = convertKgToLbs(strDetails.liftKg);
        this.strength.runningThrowSystemUnits = strDetails.runningThrowSystemUnits;
    }

    /**
     * Write the derived encumbrance block for this actor.
     */
    _prepareEncumbrance() {
        const actor = this.actor;

        if (!this.characteristics) {
            return;
        }

        const derivedState = encumbranceDerivedState({
            carriedHeft: actor.carriedHeft,
            liftKg: this.strength.liftKg,
            actorIsStrengthBased: actor.hasCharacteristic("STR"),
            is5e: actor.is5e,
        });

        Object.assign(this.encumbrance, derivedState);
    }

    /**
     * Write the body mass, size, and strength-threshold fields of the encumbrance block.
     */
    _prepareBodyAffectingFigures() {
        if (!this.characteristics) {
            return;
        }

        const actor = this.actor;
        const bodyAffecting = bodyAffectingLevels(actor.items);

        // Only a vehicle has SIZE, so this answers 0 for every other type and adds no doublings.
        const sizeLevels = this.characteristics.size?.value || 0;

        // CHARACTER_INFO stores WEIGHT in pounds. For a vehicle it is the size-0 base mass, which SIZE
        // doubles here rather than at create time.
        const carriesWeight = !NO_WEIGHT_TYPES.has(actor.type);

        const baseMassKg = carriesWeight ? convertLbsToKg(this.CHARACTER.CHARACTER_INFO.WEIGHT) : null;

        const exponent = massExponent({
            is5e: actor.is5e,
            densityLevels: bodyAffecting.densityLevels,
            shrinkingLevels: bodyAffecting.shrinkingLevels,
            growthLevels: bodyAffecting.growthLevels,
            growthCategory: bodyAffecting.growthCategory,
            sizeLevels,
        });

        const heightDoublings = heightMultiplier({
            is5e: actor.is5e,
            growthLevels: bodyAffecting.growthLevels,
            shrinkingLevels: bodyAffecting.shrinkingLevels,
            growthCategory: bodyAffecting.growthCategory,
            sizeLevels,
        });

        const baseHeight = baseHeightMetres(actor.type, this);

        Object.assign(this.encumbrance, {
            massExponent: exponent,
            bodyMassKg: carriesWeight ? bodyMassKg({ baseMassKg, exponent }) : null,
            heightMultiplier: heightDoublings,
            heightMetres: baseHeight === null ? null : baseHeight * heightDoublings,
            widthMetres: widthMetres({
                is5e: actor.is5e,
                growthLevels: bodyAffecting.growthLevels,
                shrinkingLevels: bodyAffecting.shrinkingLevels,
                growthCategory: bodyAffecting.growthCategory,
                sizeLevels,
            }),
            reachSystemUnits: reachSystemUnits({
                is5e: actor.is5e,
                growthLevels: bodyAffecting.growthLevels,
                growthCategory: bodyAffecting.growthCategory,
            }),
        });

        if (this.encumbrance.actorIsStrengthBased) {
            this.encumbrance.strengthTooLow = strengthTooLowForMass({
                strengthValue: actor.getCharacteristic("str").value,
                exponent,
            });
        }
    }

    #cachedParsedXml = new TimeClearedCache();

    get hdcHTMLCollection() {
        try {
            if (this._hdcXml) {
                if (!this.#cachedParsedXml.cacheValue) {
                    this.#cachedParsedXml.cacheValue = new DOMParser().parseFromString(this._hdcXml, "text/xml");
                }
                return this.#cachedParsedXml.cacheValue;
            }
            return null;
        } catch (e) {
            console.error(e);
        }
        return null;
    }

    get actor() {
        return this.parent;
    }

    debugModelProps() {
        try {
            // Not sure what to do here as we don't follow the XML -> JSON -> DataModel exacly the same
            // if (this._hdcXml) {
            //     for (const attribute of this.hdcHTMLCollection.children[0].attributes) {
            //         if (this.schema.fields[attribute.name] === undefined) {
            //             console.error(`${this.xmlTag} HeroActorModel is missing ${attribute.name} property.`);
            //         }
            //     }
            // }
            for (const item of this.actor.items) {
                if (item.system.debugModelProps) {
                    item.system.debugModelProps();
                }
            }
        } catch (e) {
            console.error(e);
        }
    }
}

export class HeroActorModelPc extends HeroActorModel {
    static defineSchema() {
        return {
            ...super.defineSchema(),
            // Kluge to get v14 ForceReplacement to work, by
            // making the difference between actor types different #4047
            _type: new StringField({ initial: "pc", nullable: false }),
        };
    }
}

export class HeroActorModelNpc extends HeroActorModel {
    static defineSchema() {
        return {
            ...super.defineSchema(),
            // Kluge to get v14 ForceReplacement to work, by
            // making the difference between actor types different #4047
            _type: new StringField({ initial: "npc", nullable: false }),
        };
    }
}
