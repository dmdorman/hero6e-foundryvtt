import { _startIfIsAContinuingCharge, HeroSystem6eItem } from "../item/item.mjs";
import { _onRollBreakfall } from "../item/item-attack.mjs";
import { isActivatedForThisUse_TestingOnly } from "../item/item-requires-roll.mjs";
import { HeroRoll, HeroRoller } from "../heroRoller/dice.mjs";
import { activeEffectChangeType, activeEffectChanges } from "../utility/active-effects.mjs";
import { convertCmToInches, convertKgToLbs } from "../utility/units.mjs";
import { expireEffects, getPowerInfo } from "../utility/util.mjs";
import {
    getAndSetGameSetting,
    recomputeWeightDerivedData,
    unlinkedTokenActors,
} from "../settings/settings-helpers.mjs";
import {
    createQuenchActor,
    createQuenchScene,
    deleteQuenchActor,
    deleteQuenchScenes,
    setQuenchTimeout,
    waitUntil,
} from "./quench-helper.mjs";
import {
    getCharacteristicMaxFromActor,
    getCharacteristicValueFromActor,
    updateCharacteristicPropertiesOnActor,
} from "./characteristic-assertions.mjs";

/**
 * Create one carried equipment item on an actor through the shipped XML import path.
 *
 * @param {HeroSystem6eActor} actor Actor to carry the item.
 * @param {string} name Item name.
 * @param {number} weightLbs Weight, in pounds.
 *
 * @returns {Promise<HeroSystem6eItem>} The created item.
 */
async function addCarriedWeight(actor, name, weightLbs) {
    const chunk = `
        <EQUIPMENT>
            <POWER XMLID="EGOATTACK" ID="1709342586861" BASECOST="0.0" LEVELS="1"
                ALIAS="Ego Attack" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst"
                COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes"
                INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="${name}" USESTANDARDEFFECT="No"
                QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes" PRICE="0.0"
                WEIGHT="${weightLbs}" CARRIED="Yes"/>
        </EQUIPMENT>
    `;

    return HeroSystem6eItem.create(HeroSystem6eItem.itemDataFromXml(chunk, actor), {
        parent: actor,
    });
}

/**
 * Add one body-affecting power to the actor.
 *
 * @param {HeroSystem6eActor} actor Actor receiving the power.
 * @param {string} xmlid One of DENSITYINCREASE, GROWTH, SHRINKING.
 * @param {object} options
 * @param {number} options.levels LEVELS written on the power.
 * @param {string} options.category 6e Growth OPTIONID, for example "HUGE". Pass the empty string for
 *                                   the powers without options.
 * @param {string} options.name Fixture name.
 *
 * @returns {Promise<HeroSystem6eItem>} The created item.
 */
async function addBodyAffectingPower(actor, xmlid, { levels, category, name }) {
    const option = category ? ` OPTION="${category}" OPTIONID="${category}" OPTION_ALIAS="${category}"` : "";

    // A bare POWER makes an item of type power. The EQUIPMENT wrapper would make type equipment,
    // and an equipment item answers isActive false, so the body-affecting filter would skip it.
    const chunk = `
        <POWER XMLID="${xmlid}" ID="1709342586870" BASECOST="0.0" LEVELS="${levels}"
            ALIAS="${name}" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst"
            COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes"${option}
            INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="${name}" QUANTITY="1"
            AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes"/>`;

    return HeroSystem6eItem.create(HeroSystem6eItem.itemDataFromXml(chunk, actor), {
        parent: actor,
    });
}

/**
 * Value an effect contributes to a characteristic's max.
 * @param {ActiveEffect} effect
 * @param {string} characteristic - lower case characteristic key, e.g. "str"
 * @returns {*} The change's value, or undefined when the effect does not touch it.
 */
function effectChangeValue(effect, characteristic) {
    return activeEffectChanges(effect).find((change) => change.key === `system.characteristics.${characteristic}.max`)
        ?.value;
}

/**
 * Effects an item owns, keyed by the identity setActiveEffects uses to decide
 * between updating an existing effect and creating a new one.
 * @param {Item} item
 * @returns {Map<string, ActiveEffect[]>}
 */
function effectsByIdentity(item) {
    const byIdentity = new Map();
    for (const effect of item.effects) {
        const identity = `${effect.origin ?? item.uuid}/${effect.system?.XMLID ?? effect.name}`;
        byIdentity.set(identity, [...(byIdentity.get(identity) ?? []), effect]);
    }
    return byIdentity;
}

/**
 * Human readable list of every effect identity an item carries more than once.
 * @param {Actor} actor
 * @returns {string[]}
 */
function duplicateEffectIdentities(actor) {
    const duplicates = [];
    for (const item of actor.items) {
        for (const [identity, effects] of effectsByIdentity(item)) {
            if (effects.length > 1) {
                duplicates.push(`${item.name}: ${effects.length} x ${identity}`);
            }
        }
    }
    return duplicates;
}

/**
 * Registers tests for item-owned ActiveEffect lifecycle plumbing: effect
 * changes and durations must land in the document schema (`system.changes`,
 * `duration.units/value`, `start.time`) for updates to take effect, and the
 * find-then-create passes that maintain them must never race into duplicates.
 *
 * @param {Object} quench - The external Quench module testing framework instance.
 */
export function registerItemActiveEffectSyncTests(quench) {
    quench.registerBatch(
        `${game.system.id}.activeEffects`,
        (context) => {
            const { describe, it, assert, before, after } = context;

            describe("Active Effects", function () {
                // Mocha's 2000ms default is too short when several actors are created at the same time.
                setQuenchTimeout(this, 20000);

                // A world with the percentage away from 100 scales every carried weight, which would fail
                // the encumbrance cases below for a reason no case controls.
                let carriedWeightPercentage = null;

                before(async function () {
                    carriedWeightPercentage = await getAndSetGameSetting("equipmentWeightPercentage", 100);
                });

                after(async function () {
                    await getAndSetGameSetting("equipmentWeightPercentage", carriedWeightPercentage);
                });

                describe("Item ActiveEffect Sync", function () {
                    let testActor;

                    before(async function () {
                        testActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "AE Sync",
                        });
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor: testActor });
                    });

                    it("Should update a movement power's existing effect through system.changes when LEVELS change", async function () {
                        const powerInfo = getPowerInfo({ xmlid: "FLIGHT", actor: testActor, xmlTag: "POWER" });
                        const itemData = foundry.utils.mergeObject(
                            HeroSystem6eItem.itemDataFromXml(powerInfo.xml, testActor),
                            { system: { LEVELS: 10 } },
                        );
                        const [item] = await testActor.createEmbeddedDocuments("Item", [itemData]);

                        // Idempotent: guarantees the movement effect exists whether or not
                        // the creation hooks already built it
                        await item.setActiveEffects();
                        const flightAe = () =>
                            item.effects.find((ae) => ae.system.XMLID === "FLIGHT") ?? item.effects.contents[0];
                        const flightChange = () =>
                            flightAe()?.system.changes.find((c) => c.key === "system.characteristics.flight.max");

                        assert.ok(flightAe(), "Movement effect created for the FLIGHT power.");
                        assert.strictEqual(
                            parseInt(flightChange()?.value),
                            10,
                            "Effect change carries the initial LEVELS.",
                        );
                        assert.strictEqual(
                            parseInt(getCharacteristicMaxFromActor(testActor, "FLIGHT")),
                            10,
                            "Actor flight max reflects the transferred effect.",
                        );

                        // Re-syncing after a LEVELS change hits the UPDATE branch of
                        // setActiveEffects — the path that must write system.changes
                        await item.update({ "system.LEVELS": 15 });
                        await item.setActiveEffects();

                        assert.strictEqual(
                            parseInt(flightChange()?.value),
                            15,
                            "Existing effect's system.changes updated to the new LEVELS.",
                        );
                        assert.strictEqual(
                            parseInt(getCharacteristicMaxFromActor(testActor, "FLIGHT")),
                            15,
                            "Actor flight max follows the updated effect.",
                        );
                    });

                    it("Should start a continuing charge by writing V14 duration and start fields", async function () {
                        // 3 Continuing (1 Turn) Charges: CONTINUING is an ADDER inside the
                        // CHARGES modifier, found via findModsByXmlid's recursion
                        const chargeXml = `
                        <POWER XMLID="ENERGYBLAST" ID="1000000000001" BASECOST="0.0" LEVELS="1" ALIAS="Blast" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="Continuing Blast" INPUT="ED" USESTANDARDEFFECT="No" QUANTITY="1" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            <MODIFIER XMLID="CHARGES" ID="1000000000002" BASECOST="-1.25" LEVELS="0" ALIAS="Charges" POSITION="-1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="THREE" OPTIONID="THREE" OPTION_ALIAS="3" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" COMMENTS="" PRIVATE="No" FORCEALLOW="No">
                                <NOTES />
                                <ADDER XMLID="CONTINUING" ID="1000000000003" BASECOST="0.5" LEVELS="0" ALIAS="Continuing" POSITION="-1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="TURN" OPTIONID="TURN" OPTION_ALIAS="1 Turn" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" SHOWALIAS="Yes" PRIVATE="No" REQUIRED="No" INCLUDEINBASE="No" DISPLAYINSTRING="Yes" GROUP="No" SELECTED="YES">
                                    <NOTES />
                                </ADDER>
                            </MODIFIER>
                        </POWER>
                    `;
                        const [item] = await testActor.createEmbeddedDocuments("Item", [
                            HeroSystem6eItem.itemDataFromXml(chargeXml, testActor),
                        ]);
                        assert.ok(item.findModsByXmlid("CHARGES"), "Item carries the CHARGES modifier.");
                        assert.strictEqual(
                            item.findModsByXmlid("CONTINUING")?.OPTIONID,
                            "TURN",
                            "CONTINUING adder found through the modifier recursion.",
                        );

                        // The charge tracker uses the item's first effect; give it one the
                        // way activation does when none was built by the power itself
                        const [ae] = await item.createEmbeddedDocuments("ActiveEffect", [
                            { name: "_Quench Continuing Charge", img: "icons/svg/clockwork.svg" },
                        ]);

                        await _startIfIsAContinuingCharge(item);

                        const started = item.effects.get(ae.id);
                        assert.strictEqual(started._source.duration.units, "seconds", "Duration units written.");
                        assert.strictEqual(
                            parseInt(started._source.duration.value),
                            12,
                            "1 Turn charge lasts 12 seconds.",
                        );
                        assert.strictEqual(
                            started._source.start.time,
                            game.time.worldTime,
                            "Effect start anchored to the current world time.",
                        );
                        assert.strictEqual(
                            started.updateDuration().remaining,
                            12,
                            "Charge effect now counts down instead of lasting forever.",
                        );
                    });

                    it("Should keep a single effect when an effect-bearing power's LEVELS change", async function () {
                        const powerInfo = getPowerInfo({ xmlid: "DENSITYINCREASE", actor: testActor, xmlTag: "POWER" });
                        const itemData = foundry.utils.mergeObject(
                            HeroSystem6eItem.itemDataFromXml(powerInfo.xml, testActor),
                            { system: { LEVELS: 2 } },
                        );
                        const [item] = await testActor.createEmbeddedDocuments("Item", [itemData]);

                        await item.setActiveEffects();
                        assert.strictEqual(item.effects.size, 1, "One effect for the newly created power.");

                        // DENSITYINCREASE adds 5 STR per level
                        const strAdd = () => parseInt(effectChangeValue(item.effects.contents[0], "str"));
                        assert.strictEqual(strAdd(), 10, "Effect change carries the initial LEVELS.");

                        // The update re-enters setActiveEffects from _preUpdate; that pass must
                        // finish before the update commits or it races itself into a second effect
                        await item.update({ "system.LEVELS": 4 });

                        assert.strictEqual(item.effects.size, 1, "Changing LEVELS did not add a second effect.");
                        assert.strictEqual(strAdd(), 20, "The one effect was updated in place.");
                        assert.deepEqual(
                            duplicateEffectIdentities(testActor),
                            [],
                            "No item on the actor carries the same effect twice.",
                        );
                    });

                    it("Should not leave AE sync disabled on the actor after a failed XML upload", async function () {
                        // Malformed XML returns early inside uploadFromXml's try, exercising the
                        // finally that clears _uploadSweepActive without the upload throwing.
                        await testActor.uploadFromXml("this is not valid xml <<<");
                        assert.notOk(testActor._uploadSweepActive, "Upload marker cleared after a failed upload.");

                        const powerInfo = getPowerInfo({ xmlid: "DENSITYINCREASE", actor: testActor, xmlTag: "POWER" });
                        const itemData = foundry.utils.mergeObject(
                            HeroSystem6eItem.itemDataFromXml(powerInfo.xml, testActor),
                            { system: { LEVELS: 2 } },
                        );
                        const [item] = await testActor.createEmbeddedDocuments("Item", [itemData]);

                        await item.setActiveEffects();
                        assert.strictEqual(
                            item.effects.size,
                            1,
                            "AE sync still creates an effect after a failed upload.",
                        );

                        // DENSITYINCREASE adds 5 STR per level
                        const strAdd = () => parseInt(effectChangeValue(item.effects.contents[0], "str"));
                        assert.strictEqual(strAdd(), 10, "New effect carries the initial LEVELS.");

                        await item.update({ "system.LEVELS": 4 });

                        assert.strictEqual(item.effects.size, 1, "LEVELS change updated in place, no duplicate.");
                        assert.strictEqual(
                            strAdd(),
                            20,
                            "AE sync still reflects LEVELS updates after a failed upload.",
                        );
                    });
                });

                describe("Upload ActiveEffect Duplication", function () {
                    // Covers all three find-then-create branches of setActiveEffects: the
                    // generic CONFIG effect (DENSITYINCREASE), movement (FLIGHT) and senses
                    // (NIGHTVISION).
                    const contents = `
                    <?xml version="1.0" encoding="UTF-16"?>
                    <CHARACTER version="6.0" TEMPLATE="builtIn.Superheroic6E.hdt">
                        <BASIC_CONFIGURATION BASE_POINTS="200" DISAD_POINTS="150" EXPERIENCE="0" RULES="Default" />
                        <CHARACTER_INFO CHARACTER_NAME="TEST 6e AE Duplication" ALTERNATE_IDENTITIES="" PLAYER_NAME="" HEIGHT="78.74015748031496" WEIGHT="220.4622476037958" HAIR_COLOR="Brown" EYE_COLOR="Brown" CAMPAIGN_NAME="" GENRE="" GM="">
                            <BACKGROUND />
                            <PERSONALITY />
                            <QUOTE />
                            <TACTICS />
                            <CAMPAIGN_USE />
                            <APPEARANCE />
                            <NOTES1 />
                            <NOTES2 />
                            <NOTES3 />
                            <NOTES4 />
                            <NOTES5 />
                        </CHARACTER_INFO>
                        <CHARACTERISTICS>
                            <STR XMLID="STR" ID="1780000000001" BASECOST="0.0" LEVELS="0" ALIAS="STR" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STR>
                            <DEX XMLID="DEX" ID="1780000000002" BASECOST="0.0" LEVELS="0" ALIAS="DEX" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </DEX>
                            <CON XMLID="CON" ID="1780000000003" BASECOST="0.0" LEVELS="0" ALIAS="CON" POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </CON>
                            <BODY XMLID="BODY" ID="1780000000004" BASECOST="0.0" LEVELS="0" ALIAS="BODY" POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </BODY>
                            <INT XMLID="INT" ID="1780000000005" BASECOST="0.0" LEVELS="0" ALIAS="INT" POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </INT>
                            <EGO XMLID="EGO" ID="1780000000006" BASECOST="0.0" LEVELS="0" ALIAS="EGO" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </EGO>
                            <PRE XMLID="PRE" ID="1780000000007" BASECOST="0.0" LEVELS="0" ALIAS="PRE" POSITION="7" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PRE>
                            <PD XMLID="PD" ID="1780000000008" BASECOST="0.0" LEVELS="0" ALIAS="PD" POSITION="9" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </PD>
                            <ED XMLID="ED" ID="1780000000009" BASECOST="0.0" LEVELS="0" ALIAS="ED" POSITION="10" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </ED>
                            <SPD XMLID="SPD" ID="1780000000010" BASECOST="0.0" LEVELS="0" ALIAS="SPD" POSITION="11" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SPD>
                            <REC XMLID="REC" ID="1780000000011" BASECOST="0.0" LEVELS="0" ALIAS="REC" POSITION="12" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </REC>
                            <END XMLID="END" ID="1780000000012" BASECOST="0.0" LEVELS="0" ALIAS="END" POSITION="13" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </END>
                            <STUN XMLID="STUN" ID="1780000000013" BASECOST="0.0" LEVELS="0" ALIAS="STUN" POSITION="14" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </STUN>
                            <RUNNING XMLID="RUNNING" ID="1780000000014" BASECOST="0.0" LEVELS="0" ALIAS="Running" POSITION="15" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </RUNNING>
                            <SWIMMING XMLID="SWIMMING" ID="1780000000015" BASECOST="0.0" LEVELS="0" ALIAS="Swimming" POSITION="16" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </SWIMMING>
                            <LEAPING XMLID="LEAPING" ID="1780000000016" BASECOST="0.0" LEVELS="0" ALIAS="Leaping" POSITION="17" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                            <NOTES />
                            </LEAPING>
                        </CHARACTERISTICS>
                        <SKILLS />
                        <PERKS />
                        <TALENTS />
                        <MARTIALARTS />
                        <POWERS>
                            <POWER XMLID="DENSITYINCREASE" ID="1780000000101" BASECOST="0.0" LEVELS="3" ALIAS="Density Increase" POSITION="0" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes">
                                <NOTES />
                            </POWER>
                            <POWER XMLID="FLIGHT" ID="1780000000102" BASECOST="0.0" LEVELS="10" ALIAS="Flight" POSITION="1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" QUANTITY="1" AFFECTS_PRIMARY="Yes" AFFECTS_TOTAL="Yes">
                                <NOTES />
                            </POWER>
                            <POWER XMLID="NIGHTVISION" ID="1780000000103" BASECOST="5.0" LEVELS="0" ALIAS="Nightvision" POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes" GROUP="SIGHTGROUP">
                                <NOTES />
                            </POWER>
                        </POWERS>
                        <DISADVANTAGES />
                        <EQUIPMENT />
                    </CHARACTER>
                `;

                    let actor;

                    before(async function () {
                        actor = await createQuenchActor({ quench: this, contents, is5e: false, actorType: "pc" });

                        // Re-uploading the same file updates existing items instead of creating them —
                        // the path where the per-item sync overlaps the upload's own sweep
                        await actor.uploadFromXml(
                            contents.replace(/CHARACTER_NAME=".*?"/, `CHARACTER_NAME="${actor.name}"`),
                            { quenchUpload: true },
                        );
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor });
                    });

                    for (const xmlid of ["DENSITYINCREASE", "FLIGHT", "NIGHTVISION"]) {
                        it(`should give ${xmlid} exactly one effect`, function () {
                            const item = actor.items.find((i) => i.system.XMLID === xmlid);
                            assert.ok(item, `${xmlid} survived the re-upload.`);
                            assert.strictEqual(item.effects.size, 1, `${xmlid} has a single effect.`);
                        });
                    }

                    it("should not leave duplicate effects on any item", function () {
                        assert.deepEqual(
                            duplicateEffectIdentities(actor),
                            [],
                            "No item carries the same effect identity twice.",
                        );
                    });
                });

                describe("Encumbrance Penalty On Characteristics", function () {
                    // One 5e pc at DEX 10 and STR 10, carrying 60 kg/132.3 lbs.
                    const CARRIED_LBS = 132.3;

                    const CARRIED_EQUIPMENT_XML = `
                        <EQUIPMENT>
                            <POWER XMLID="ARMOR" ID="1709342537943" BASECOST="0.0" LEVELS="0" ALIAS="Armor"
                                POSITION="2" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255"
                                SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME=""
                                QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes" PDLEVELS="0" EDLEVELS="0"
                                PRICE="10.0" WEIGHT="${CARRIED_LBS}" CARRIED="Yes"/>
                        </EQUIPMENT>
                    `;

                    // 5e Basic RSR: TYPE 2 is the characteristic category, CHARACTERISTIC names the target.
                    const DEX_ACTIVATION_XML = `
                        <EQUIPMENT>
                            <POWER XMLID="AID" ID="1709342537944" BASECOST="5.0" LEVELS="1" ALIAS="Dex Activation"
                                POSITION="3" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255"
                                SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes"
                                NAME="Dex Activation Probe" INPUT="BODY" USESTANDARDEFFECT="No"
                                QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes">
                                <MODIFIER XMLID="REQUIRESASKILLROLL" ID="1709342537945" BASECOST="-0.5" LEVELS="0"
                                    ALIAS="Requires A DEX Roll" POSITION="-1" MULTIPLIER="1.0" GRAPHIC="Burst"
                                    COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="BASICRSR"
                                    OPTIONID="BASICRSR" OPTION_ALIAS="Basic RSR" INCLUDE_NOTES_IN_PRINTOUT="Yes"
                                    NAME="" COMMENTS="" PRIVATE="No" FORCEALLOW="No" TYPE="2"
                                    CHARACTERISTIC="DEX">
                                    <NOTES/>
                                </MODIFIER>
                            </POWER>
                        </EQUIPMENT>
                    `;

                    let encumberedActor = null;
                    let baseline = null;

                    before(async function () {
                        encumberedActor = await createQuenchActor({
                            quench: this,
                            is5e: true,
                            actorType: "pc",
                            name: "Encumbered Probe",
                        });

                        await updateCharacteristicPropertiesOnActor(encumberedActor, "STR", { value: 10 });
                        await updateCharacteristicPropertiesOnActor(encumberedActor, "DEX", { value: 10 });

                        baseline = {
                            dex: getCharacteristicMaxFromActor(encumberedActor, "DEX"),
                            ocv: getCharacteristicMaxFromActor(encumberedActor, "OCV"),
                            dcv: getCharacteristicMaxFromActor(encumberedActor, "DCV"),
                        };

                        await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(CARRIED_EQUIPMENT_XML, encumberedActor),
                            { parent: encumberedActor },
                        );

                        await waitUntil(() => Boolean(encumberedActor.getEncumbrancePenaltyEffects()[0]), 5000);
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor: encumberedActor });
                    });

                    it("STR 10 lifts 100 kg", function () {
                        const strValue = encumberedActor.getCharacteristic("str").value;
                        const liftKg = encumberedActor.strDetails(strValue).liftKg;

                        assert.equal(liftKg, 100, `STR ${strValue} answered a lift of ${liftKg} kg`);
                    });

                    it("carried item weight reaches the actor as kilograms", function () {
                        const carriedKg = encumberedActor.carriedHeft.mass;

                        assert.closeTo(carriedKg, 60, 0.2, `${CARRIED_LBS} lb answered ${carriedKg} kg`);
                    });

                    it("carrying 60% of capacity does not change DEX", function () {
                        const dexNow = getCharacteristicMaxFromActor(encumberedActor, "DEX");

                        assert.equal(dexNow, baseline.dex, `DEX moved from ${baseline.dex} to ${dexNow}`);
                    });

                    it("carrying 60% of capacity does not change OCV", function () {
                        const ocvNow = getCharacteristicMaxFromActor(encumberedActor, "OCV");

                        assert.equal(ocvNow, baseline.ocv, `OCV moved from ${baseline.ocv} to ${ocvNow}`);
                    });

                    it("carrying 60% of capacity lowers DCV by exactly 3", function () {
                        const dcvNow = getCharacteristicMaxFromActor(encumberedActor, "DCV");

                        assert.equal(dcvNow, baseline.dcv - 3, `DCV moved from ${baseline.dcv} to ${dcvNow}`);
                    });

                    it("the derived block reports the carried mass in kilograms", function () {
                        const carriedKg = encumberedActor.system.encumbrance.carriedMassKg;

                        assert.closeTo(carriedKg, 60, 0.2, `the block reported ${carriedKg} kg carried`);
                    });

                    it("the derived block reports 60 percent of capacity", function () {
                        const percent = encumberedActor.system.encumbrance.percent;

                        assert.equal(percent, 60, `the block reported ${percent} percent of capacity`);
                    });

                    it("the derived block reports the DCV penalty of 3", function () {
                        const penalty = encumberedActor.system.encumbrance.dcvPenalty;

                        assert.equal(penalty, -3, `the block reported a DCV penalty of ${penalty}`);
                    });

                    it("the derived block reports the DEX roll penalty of 3", function () {
                        const penalty = encumberedActor.system.encumbrance.dexRollPenalty;

                        assert.equal(penalty, -3, `the block reported a DEX roll penalty of ${penalty}`);
                    });

                    it("the penalties accumulator holds the DEX roll penalty", function () {
                        const penalty = encumberedActor.system.penalties.dexRoll;

                        assert.equal(penalty, -3, `the accumulator holds ${penalty}`);
                    });

                    it("the DEX roll answers the base roll minus the accumulated penalty", function () {
                        // DEX 10 answers a base roll of 11, and the 60 percent band takes 3.
                        const roll = encumberedActor.getCharacteristic("dex").roll;

                        assert.equal(roll, 8, `the DEX roll answered ${roll}`);
                    });

                    it("the roll penalty tags name the encumbrance effect", function () {
                        const tags = encumberedActor.rollPenaltyTags("system.penalties.dexRoll");

                        assert.equal(tags.length, 1, `the actor answered ${tags.length} penalty tags`);
                        assert.equal(tags[0].name, "Encumbered 60%", `the tag read ${tags[0].name}`);
                        assert.equal(tags[0].value, -3, `the tag reported ${tags[0].value}`);
                    });

                    it("the DEX characteristic card names the encumbrance penalty", async function () {
                        const messagesBefore = game.messages.size;

                        await encumberedActor.onCharacteristicSuccessRoll({ label: "DEX" });

                        const card = game.messages.contents[game.messages.size - 1];
                        const content = card?.content ?? "";

                        assert.include(content, "Encumbered 60%", "the card did not name the encumbrance penalty");
                        assert.include(content, "(8-)", "the card did not carry the penalised target");

                        if (card) {
                            await card.delete();
                        }

                        assert.equal(game.messages.size, messagesBefore, "the test left its chat message behind");
                    });

                    it("the DEX activation card names the encumbrance penalty", async function () {
                        const activationItem = await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(DEX_ACTIVATION_XML, encumberedActor),
                            { parent: encumberedActor },
                        );

                        const messagesBefore = game.messages.size;

                        await isActivatedForThisUse_TestingOnly(activationItem, HeroRoll, {});

                        const card = game.messages.contents[game.messages.size - 1];
                        const content = card?.content ?? "";

                        assert.include(
                            content,
                            "Encumbered 60%",
                            "the activation card did not name the encumbrance penalty",
                        );
                        assert.include(
                            content,
                            "Base dex roll 11",
                            "the activation card did not carry the un-penalised base target",
                        );
                        assert.include(content, "3d6 + 3", "the activation formula did not carry the penalty term");

                        await activationItem.delete();

                        if (card) {
                            await card.delete();
                        }

                        assert.equal(game.messages.size, messagesBefore, "the test left its chat message behind");
                    });

                    // A skill activation is a skill roll, so the DEX roll penalty belongs to it too.
                    // The bare <SKILL> root makes a skill-type item; an <EQUIPMENT> wrapper would force type
                    // "equipment", and uncarried equipment is never active, so a RAR would never match it.
                    const BREAKFALL_SKILL_XML = `
                        <SKILL XMLID="BREAKFALL" ID="1709342537946" BASECOST="3.0" LEVELS="0" ALIAS="Breakfall"
                            POSITION="4" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255"
                            SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME=""
                            CHARACTERISTIC="DEX" FAMILIARITY="No" PROFICIENCY="No" LEVELSONLY="No">
                            <NOTES/>
                        </SKILL>
                    `;

                    const BREAKFALL_ACTIVATION_XML = `
                        <EQUIPMENT>
                            <POWER XMLID="AID" ID="1709342537947" BASECOST="5.0" LEVELS="1" ALIAS="Breakfall Activation"
                                POSITION="5" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255"
                                SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes"
                                NAME="Breakfall Activation Probe" INPUT="BODY" USESTANDARDEFFECT="No"
                                QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes">
                                <MODIFIER XMLID="REQUIRESASKILLROLL" ID="1709342537948" BASECOST="-0.5" LEVELS="0"
                                    ALIAS="Requires A Breakfall Roll" POSITION="-1" MULTIPLIER="1.0" GRAPHIC="Burst"
                                    COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="BASICRSR"
                                    OPTIONID="BASICRSR" OPTION_ALIAS="Basic RSR" INCLUDE_NOTES_IN_PRINTOUT="Yes"
                                    NAME="" COMMENTS="" PRIVATE="No" FORCEALLOW="No" TYPE="0" ROLLALIAS="Breakfall">
                                    <NOTES/>
                                </MODIFIER>
                            </POWER>
                        </EQUIPMENT>
                    `;

                    it("the DEX skill activation card names the encumbrance penalty", async function () {
                        await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(BREAKFALL_SKILL_XML, encumberedActor),
                            { parent: encumberedActor },
                        );

                        const activationItem = await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(BREAKFALL_ACTIVATION_XML, encumberedActor),
                            { parent: encumberedActor },
                        );

                        const messagesBefore = game.messages.size;

                        await isActivatedForThisUse_TestingOnly(activationItem, HeroRoll, {});

                        const card = game.messages.contents[game.messages.size - 1];
                        const content = card?.content ?? "";

                        assert.include(
                            content,
                            "Encumbered 60%",
                            "the skill activation card did not name the encumbrance penalty",
                        );
                        // 9 base + 2 dex - 3 encumbrance - 1 AP (the fixture's 5 AP against the default divisor).
                        assert.include(
                            content,
                            "Base Breakfall roll 7",
                            `the skill activation card did not carry the penalised target: ${content}`,
                        );
                        assert.include(
                            content,
                            "AP Penalty -1",
                            "the skill activation card dropped the AP penalty term",
                        );

                        await activationItem.delete();

                        if (card) {
                            await card.delete();
                        }

                        assert.equal(game.messages.size, messagesBefore, "the test left its chat message behind");
                    });

                    it("prepareSkillRoll sums components and penalty for a DEX skill", function () {
                        const breakfall = encumberedActor.items.find((i) => i.name === "Breakfall");

                        const roller = breakfall.prepareSkillRoll(new HeroRoller());

                        assert.equal(roller.getSuccessValue(), 8, `the target answered ${roller.getSuccessValue()}`);

                        const tagNames = roller.successTags().map((tag) => tag.name);

                        assert.deepEqual(
                            tagNames,
                            ["Base Skill", "dex", "Encumbered 60%"],
                            `the tags read ${tagNames.join(", ")}`,
                        );
                    });

                    it("prepareSkillRoll carries no DEX penalty for a GENERAL skill", async function () {
                        const generalSkill = await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(
                                `
                                <SKILL XMLID="KNOWLEDGE_SKILL" ID="1709342537949" BASECOST="2.0" LEVELS="0"
                                    ALIAS="KS" POSITION="6" MULTIPLIER="1.0" GRAPHIC="Burst"
                                    COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes"
                                    INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" INPUT="sandwiches"
                                    CHARACTERISTIC="GENERAL" FAMILIARITY="No" PROFICIENCY="No"
                                    LEVELSONLY="No" TYPE="General">
                                    <NOTES/>
                                </SKILL>
                            `,
                                encumberedActor,
                            ),
                            { parent: encumberedActor },
                        );

                        const roller = generalSkill.prepareSkillRoll(new HeroRoller());

                        assert.equal(roller.getSuccessValue(), 11, `the target answered ${roller.getSuccessValue()}`);

                        const penaltyTags = roller.successTags().filter((tag) => tag.name === "Encumbered 60%");

                        assert.equal(penaltyTags.length, 0, "a GENERAL skill carried the DEX roll penalty");

                        await generalSkill.delete();
                    });

                    it("prepareSkillRoll leaves item-backed tags to the vetted array", async function () {
                        const perception = await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(
                                `
                                <SKILL XMLID="PERCEPTION" ID="1709342537950" BASECOST="3.0" LEVELS="0"
                                    ALIAS="Perception" POSITION="8" MULTIPLIER="1.0" GRAPHIC="Burst"
                                    COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes"
                                    INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" INPUT=""
                                    CHARACTERISTIC="INT" FAMILIARITY="No" PROFICIENCY="No"
                                    LEVELSONLY="No" TYPE="Some">
                                    <NOTES/>
                                </SKILL>
                            `,
                                encumberedActor,
                            ),
                            { parent: encumberedActor },
                        );

                        const enhancedPerception = await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(
                                `
                                <POWER XMLID="ENHANCEDPERCEPTION" ID="1738452641594" BASECOST="0.0" LEVELS="3"
                                    ALIAS="Enhanced Perception" POSITION="0" MULTIPLIER="1.0" GRAPHIC="Burst"
                                    COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="ALL"
                                    OPTIONID="ALL" OPTION_ALIAS="all Sense Groups" INCLUDE_NOTES_IN_PRINTOUT="Yes"
                                    NAME="" QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes">
                                </POWER>
                            `,
                                encumberedActor,
                            ),
                            { parent: encumberedActor },
                        );

                        // Omitting the array keeps the active Enhanced Perception tag, as the activation branch needs.
                        const allRoller = perception.prepareSkillRoll(new HeroRoller());

                        const allNames = allRoller.successTags().map((tag) => tag.name);

                        assert.include(allNames, "Enhanced Perception", `the tags read ${allNames.join(", ")}`);

                        // An empty array is the caller saying no item contributes, e.g. every box unchecked.
                        const emptyRoller = perception.prepareSkillRoll(new HeroRoller(), []);

                        const emptyNames = emptyRoller.successTags().map((tag) => tag.name);

                        assert.notInclude(
                            emptyNames,
                            "Enhanced Perception",
                            `the vetted run kept the tag: ${emptyNames.join(", ")}`,
                        );

                        assert.equal(
                            allRoller.getSuccessValue() - emptyRoller.getSuccessValue(),
                            3,
                            "the dropped Enhanced Perception tag was worth less or more than its 3 levels",
                        );

                        // A vetted entry lands in place of the dropped tag, with the caller's own title.
                        const vettedRoller = perception.prepareSkillRoll(new HeroRoller(), [
                            { value: 3, name: "Enhanced Perception", title: "ALL vetted" },
                        ]);

                        assert.equal(
                            vettedRoller.getSuccessValue(),
                            allRoller.getSuccessValue(),
                            "the vetted entry did not restore the target",
                        );

                        const vettedTag = vettedRoller.successTags().find((tag) => tag.name === "Enhanced Perception");

                        assert.equal(vettedTag.title, "ALL vetted", "the vetted entry landed with a different title");

                        await enhancedPerception.delete();
                        await perception.delete();
                    });

                    it("the knockback recovery roll carries the DEX roll penalty", async function () {
                        await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(BREAKFALL_SKILL_XML, encumberedActor),
                            { parent: encumberedActor },
                        );

                        const scene = await createQuenchScene({ quench: this });
                        const [token] = await scene.createEmbeddedDocuments("Token", [{ actorId: encumberedActor.id }]);

                        const messagesBefore = game.messages.size;

                        // The chat button hands dataset strings; 5e KB total 4 answers -1 per 2".
                        const button = {
                            dataset: { targetTokenId: token.uuid, knockbackResultTotal: "4" },
                            blur: () => {},
                        };

                        try {
                            await _onRollBreakfall({
                                currentTarget: button,
                                target: { closest: () => ({ dataset: {} }) },
                            });

                            await waitUntil(() => game.messages.size > messagesBefore, 5000);

                            const card = game.messages.contents[game.messages.size - 1];
                            const content = card?.content ?? "";

                            // Base Skill 9 + dex 2 - 3 encumbrance - 2 KB penalty.
                            assert.include(
                                content,
                                "(6-) roll",
                                `the card did not state the penalized target:\n${content}`,
                            );
                            assert.include(
                                content,
                                "Encumbered 60%",
                                "the recovery card did not name the encumbrance penalty",
                            );
                            assert.include(content, "KB Penalty", "the recovery card dropped the KB penalty row");
                        } finally {
                            const leftover = game.messages.contents.slice(messagesBefore);

                            await Promise.all(leftover.map((message) => message.delete()));

                            await token.delete();
                            await deleteQuenchScenes();
                        }
                    });

                    it("the derived block writes the movement penalty in the actor's own units", function () {
                        // A 5e system unit holds 2 metres, so the rule's −4 m answers −2 here.
                        const penalty = encumberedActor.system.encumbrance.movementPenaltyInSystemUnits;

                        assert.equal(penalty, -2, `the block reported a movement penalty of ${penalty} system units`);
                    });

                    it("the derived block reports 2 END per turn", function () {
                        const endCost = encumberedActor.system.encumbrance.endCostPerTurn;

                        assert.equal(endCost, 2, `the block reported ${endCost} END per turn`);
                    });

                    it("an encumbrance Penalty Skill Level leaves the derived block at the rule's figure", async function () {
                        const offsetItem = await HeroSystem6eItem.create(
                            {
                                name: "Encumbrance Offset",
                                type: "skill",
                                system: { XMLID: "PENALTY_SKILL_LEVELS", LEVELS: 2, OPTION_ALIAS: "Encumbrance" },
                            },
                            { parent: encumberedActor },
                        );

                        const block = JSON.parse(JSON.stringify(encumberedActor.system.encumbrance));

                        await offsetItem.delete();

                        assert.equal(
                            block.dcvPenalty,
                            -3,
                            `the block moved off the rule's DCV figure to ${block.dcvPenalty}`,
                        );

                        assert.equal(
                            block.dexRollPenalty,
                            -3,
                            `the block moved off the rule's DEX roll figure to ${block.dexRollPenalty}`,
                        );

                        assert.equal(
                            block.movementPenaltyInSystemUnits,
                            -2,
                            `an offset moved the movement penalty to ${block.movementPenaltyInSystemUnits} system units`,
                        );

                        assert.equal(
                            block.endCostPerTurn,
                            2,
                            `an offset moved the END cost to ${block.endCostPerTurn}`,
                        );
                    });

                    it("an encumbrance Penalty Skill Level offsets the DCV the effect applies", async function () {
                        const offsetItem = await HeroSystem6eItem.create(
                            {
                                name: "Encumbrance Offset",
                                type: "skill",
                                system: { XMLID: "PENALTY_SKILL_LEVELS", LEVELS: 2, OPTION_ALIAS: "Encumbrance" },
                            },
                            { parent: encumberedActor },
                        );

                        const dcvWithOffset = getCharacteristicMaxFromActor(encumberedActor, "DCV");

                        await offsetItem.delete();

                        const dcvWithoutOffset = getCharacteristicMaxFromActor(encumberedActor, "DCV");

                        assert.equal(
                            dcvWithOffset,
                            baseline.dcv - 1,
                            `2 levels of offset answered a DCV of ${dcvWithOffset} against a baseline of ${baseline.dcv}`,
                        );

                        assert.equal(
                            dcvWithoutOffset,
                            baseline.dcv - 3,
                            `the penalty never returned to the unoffset figure: ${dcvWithoutOffset}`,
                        );
                    });

                    describe("Derived effect overrides", function () {
                        after(async function () {
                            await encumberedActor.setDerivedEffectOverride("encumbrance", null);
                        });

                        it("a disabled override drops the penalty and keeps the row", async function () {
                            await encumberedActor.setDerivedEffectOverride("encumbrance", { disabled: true });

                            const effect = encumberedActor.getEncumbrancePenaltyEffects()[0];
                            const dcvNow = getCharacteristicMaxFromActor(encumberedActor, "DCV");

                            assert.isTrue(effect.disabled, "the override did not reach the effect");
                            assert.equal(dcvNow, baseline.dcv, `a suppressed penalty still moved DCV to ${dcvNow}`);
                        });

                        it("the override survives the next derivation pass", async function () {
                            await encumberedActor.setDerivedEffectOverride("encumbrance", { disabled: true });

                            await encumberedActor.update({ name: "Encumbered Probe rewritten" });

                            const effect = encumberedActor.getEncumbrancePenaltyEffects()[0];
                            const dcvNow = getCharacteristicMaxFromActor(encumberedActor, "DCV");

                            assert.isTrue(effect.disabled, "the rebuild dropped the stored suppression");
                            assert.equal(dcvNow, baseline.dcv, `the rebuilt penalty moved DCV to ${dcvNow}`);
                        });

                        it("dropping the override restores the penalty", async function () {
                            await encumberedActor.setDerivedEffectOverride("encumbrance", { disabled: true });

                            await encumberedActor.setDerivedEffectOverride("encumbrance", null);

                            const dcvNow = getCharacteristicMaxFromActor(encumberedActor, "DCV");

                            assert.equal(
                                dcvNow,
                                baseline.dcv - 3,
                                `the penalty did not return after the override dropped: DCV ${dcvNow}`,
                            );
                            assert.isUndefined(
                                encumberedActor.getFlag(game.system.id, "derivedOverrides"),
                                "dropping the last override left an empty container on the actor",
                            );
                        });

                        it("an update on the non-persisted effect stores an override instead of throwing", async function () {
                            await encumberedActor.setDerivedEffectOverride("encumbrance", null);

                            const effect = encumberedActor.getEncumbrancePenaltyEffects()[0];

                            await effect.update({ disabled: true });

                            const stored = encumberedActor.getFlag(game.system.id, "derivedOverrides.encumbrance");

                            assert.deepEqual(stored, { disabled: true }, `the update stored ${JSON.stringify(stored)}`);
                            assert.isTrue(
                                encumberedActor.getEncumbrancePenaltyEffects()[0].disabled,
                                "the rebuilt effect did not carry the stored suppression",
                            );
                        });

                        it("an edit override survives the pass and leaves other fields live", async function () {
                            await encumberedActor.setDerivedEffectOverride("encumbrance", null);
                            await encumberedActor.setDerivedEffectOverride("encumbrance", { name: "GM renamed" });

                            await encumberedActor.update({ name: "Encumbered Probe rename check" });

                            const effect = encumberedActor.getEncumbrancePenaltyEffects()[0];

                            assert.strictEqual(effect.name, "GM renamed", "the rebuild overwrote the edited name");
                            assert.isFalse(effect.disabled, "an unedited field picked up another test's override");
                        });
                    });
                });

                describe("Derived Encumbrance State", function () {
                    let freshActor = null;

                    before(async function () {
                        freshActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "Encumbrance Defaults",
                        });
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor: freshActor });
                    });

                    it("a fresh actor reads the derived encumbrance defaults", function () {
                        const derived = JSON.parse(JSON.stringify(freshActor.system.encumbrance));

                        assert.deepEqual(derived, {
                            actorIsStrengthBased: true,
                            strengthTooLow: false,
                            massExponent: 0,
                            bodyMassKg: 100,
                            heightMultiplier: 1,
                            heightMetres: 2,
                            widthMetres: 1,
                            reachSystemUnits: 0,
                            carriedMassKg: 0,
                            carriedWeightLbs: 0,
                            percent: 0,
                            dcvPenalty: 0,
                            dexRollPenalty: 0,
                            movementPenaltyInSystemUnits: 0,
                            endCostPerTurn: 0,
                        });
                    });

                    it("the derived encumbrance block never reaches _source", function () {
                        assert.notProperty(freshActor._source.system, "encumbrance");
                    });

                    it("prepare resets a derived value an earlier cycle wrote", function () {
                        freshActor.system.encumbrance.percent = 55;
                        freshActor.system.encumbrance.dcvPenalty = -3;
                        freshActor.system.encumbrance.dexRollPenalty = -3;
                        freshActor.system.encumbrance.strengthTooLow = true;

                        freshActor.prepareData();

                        assert.deepEqual(JSON.parse(JSON.stringify(freshActor.system.encumbrance)), {
                            actorIsStrengthBased: true,
                            strengthTooLow: false,
                            massExponent: 0,
                            bodyMassKg: 100,
                            heightMultiplier: 1,
                            heightMetres: 2,
                            widthMetres: 1,
                            reachSystemUnits: 0,
                            carriedMassKg: 0,
                            carriedWeightLbs: 0,
                            percent: 0,
                            dcvPenalty: 0,
                            dexRollPenalty: 0,
                            movementPenaltyInSystemUnits: 0,
                            endCostPerTurn: 0,
                        });
                    });

                    it("the reset writes defaults into the block the actor already holds", function () {
                        const heldBlock = freshActor.system.encumbrance;

                        heldBlock.percent = 55;

                        freshActor.prepareData();

                        assert.strictEqual(freshActor.system.encumbrance, heldBlock);
                        assert.equal(heldBlock.percent, 0);
                    });
                });

                describe("Derived Body Mass and Strength Threshold", function () {
                    let hugeActor = null;
                    let shrunkActor = null;
                    let denseActor = null;

                    before(async function () {
                        hugeActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "Body Mass Huge",
                        });
                        await updateCharacteristicPropertiesOnActor(hugeActor, "STR", { value: 45 });
                        await hugeActor.update({ "system.CHARACTER.CHARACTER_INFO.WEIGHT": convertKgToLbs(100) });
                        await addBodyAffectingPower(hugeActor, "GROWTH", {
                            levels: 0,
                            category: "HUGE",
                            name: "Huge Growth Quench",
                        });

                        shrunkActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "Body Mass Shrunk",
                        });
                        await updateCharacteristicPropertiesOnActor(shrunkActor, "STR", { value: 0 });
                        await shrunkActor.update({ "system.CHARACTER.CHARACTER_INFO.WEIGHT": convertKgToLbs(100) });
                        await addBodyAffectingPower(shrunkActor, "SHRINKING", {
                            levels: 1,
                            category: "",
                            name: "One Shrink Quench",
                        });

                        denseActor = await createQuenchActor({
                            quench: this,
                            is5e: true,
                            actorType: "pc",
                            name: "Body Mass Dense 5e",
                        });
                        await updateCharacteristicPropertiesOnActor(denseActor, "STR", { value: 0 });
                        await addBodyAffectingPower(denseActor, "DENSITYINCREASE", {
                            levels: 1,
                            category: "",
                            name: "One Density Quench",
                        });
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor: hugeActor });
                        await deleteQuenchActor({ quench: this, actor: shrunkActor });
                        await deleteQuenchActor({ quench: this, actor: denseActor });
                    });

                    it("6e Huge answers exponent 9, 51,200 kg, height x8, 16 m, width 8 m, reach 7", function () {
                        const derived = hugeActor.system.encumbrance;

                        assert.strictEqual(derived.massExponent, 9);
                        assert.strictEqual(derived.bodyMassKg, 51200);
                        assert.strictEqual(derived.heightMultiplier, 8);
                        assert.strictEqual(derived.heightMetres, 16);
                        assert.strictEqual(derived.widthMetres, 8);
                        assert.strictEqual(derived.reachSystemUnits, 7);
                    });

                    it("STR 45 at the Huge threshold answers strengthTooLow true", function () {
                        assert.strictEqual(hugeActor.system.encumbrance.strengthTooLow, true);
                    });

                    it("STR 46 above the Huge threshold answers strengthTooLow false", async function () {
                        await updateCharacteristicPropertiesOnActor(hugeActor, "STR", { value: 46 });

                        assert.strictEqual(hugeActor.system.encumbrance.strengthTooLow, false);
                    });

                    it("6e one Shrinking level answers exponent -3, 12.5 kg, height x0.5, 1 m, width 0.5 m, reach 0", function () {
                        const derived = shrunkActor.system.encumbrance;

                        assert.strictEqual(derived.massExponent, -3);
                        assert.strictEqual(derived.bodyMassKg, 12.5);
                        assert.strictEqual(derived.heightMultiplier, 0.5);
                        assert.strictEqual(derived.heightMetres, 1);
                        assert.strictEqual(derived.widthMetres, 0.5);
                        assert.strictEqual(derived.reachSystemUnits, 0);
                    });

                    it("STR 0 with one Shrinking level answers strengthTooLow false", function () {
                        assert.strictEqual(shrunkActor.system.encumbrance.strengthTooLow, false);
                    });

                    it("5e one Density Increase level at STR 0 answers exponent 1 and strengthTooLow true", function () {
                        const derived = denseActor.system.encumbrance;

                        assert.strictEqual(derived.massExponent, 1);
                        assert.strictEqual(derived.strengthTooLow, true);
                    });

                    it("prepare three times answers one block", function () {
                        const once = JSON.parse(JSON.stringify(hugeActor.system.encumbrance));

                        hugeActor.prepareData();
                        hugeActor.prepareData();
                        hugeActor.prepareData();

                        assert.deepEqual(JSON.parse(JSON.stringify(hugeActor.system.encumbrance)), once);
                    });
                });

                describe("Character Weight and Height Above Zero", function () {
                    let positiveActor = null;

                    before(async function () {
                        positiveActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "Weight Height Above Zero",
                        });
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor: positiveActor });
                    });

                    it("the stored defaults pass validation", function () {
                        positiveActor.system.CHARACTER.CHARACTER_INFO.validate();
                    });

                    it("the schema rejects zero weight on validation", function () {
                        const weightField = positiveActor.system.CHARACTER.CHARACTER_INFO.schema.fields.WEIGHT;

                        let rejection = null;

                        try {
                            weightField.validate(0);
                        } catch (err) {
                            rejection = err;
                        }

                        assert.instanceOf(rejection, Error);
                    });

                    it("the schema rejects negative height on validation", function () {
                        const heightField = positiveActor.system.CHARACTER.CHARACTER_INFO.schema.fields.HEIGHT;

                        let rejection = null;

                        try {
                            heightField.validate(-12);
                        } catch (err) {
                            rejection = err;
                        }

                        assert.instanceOf(rejection, Error);
                    });
                });

                describe("Body Measurements By Actor Type On Create", function () {
                    /**
                     * Create one actor the way the create button does, and read back its stored inputs and
                     * derived body figures.
                     *
                     * @param {object} test Mocha test context. The fixture helper names the actor from it.
                     * @param {string} actorType Actor type to create.
                     *
                     * @returns {Promise<{weight: number|null, height: number|null, bodyMassKg: number|null,
                     *                    heightMetres: number|null}>} The stored values and the derived figures.
                     */
                    async function createAndReadBodyMeasurements(test, actorType) {
                        const actor = await createQuenchActor({
                            quench: test,
                            actorType,
                            is5e: false,
                            name: `body rule ${actorType}`,
                        });

                        const characterInfo = actor.system.CHARACTER.CHARACTER_INFO;
                        const derived = actor.system.encumbrance;
                        const read = {
                            weight: characterInfo.WEIGHT,
                            height: characterInfo.HEIGHT,
                            bodyMassKg: derived.bodyMassKg,
                            heightMetres: derived.heightMetres,
                        };

                        await deleteQuenchActor({ quench: test, actor });

                        return read;
                    }

                    it("pc creation stores the 100 kg and 200 cm defaults", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "pc",
                        );

                        assert.closeTo(weight, convertKgToLbs(100), 1e-6);
                        assert.closeTo(height, convertCmToInches(200), 1e-6);
                        assert.strictEqual(bodyMassKg, 100);
                        assert.strictEqual(heightMetres, 2);
                    });

                    it("npc creation stores the 100 kg and 200 cm defaults", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "npc",
                        );

                        assert.closeTo(weight, convertKgToLbs(100), 1e-6);
                        assert.closeTo(height, convertCmToInches(200), 1e-6);
                        assert.strictEqual(bodyMassKg, 100);
                        assert.strictEqual(heightMetres, 2);
                    });

                    it("automaton creation stores the 100 kg and 200 cm defaults", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "automaton",
                        );

                        assert.closeTo(weight, convertKgToLbs(100), 1e-6);
                        assert.closeTo(height, convertCmToInches(200), 1e-6);
                        assert.strictEqual(bodyMassKg, 100);
                        assert.strictEqual(heightMetres, 2);
                    });

                    it("computer creation stores neither weight nor height", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "computer",
                        );

                        assert.isNull(weight);
                        assert.isNull(height);
                        assert.isNull(bodyMassKg);
                        assert.isNull(heightMetres);
                    });

                    it("ai creation stores neither weight nor height", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "ai",
                        );

                        assert.isNull(weight);
                        assert.isNull(height);
                        assert.isNull(bodyMassKg);
                        assert.isNull(heightMetres);
                    });

                    it("base2 creation stores no figure and derives 4 m from its size 0", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "base2",
                        );

                        assert.isNull(weight);
                        assert.isNull(height);
                        assert.isNull(bodyMassKg);
                        assert.strictEqual(heightMetres, 4);
                    });

                    it("vehicle creation stores 100 kg and 1 m as its bases", async function () {
                        const { weight, height, bodyMassKg, heightMetres } = await createAndReadBodyMeasurements(
                            this,
                            "vehicle",
                        );

                        assert.closeTo(weight, convertKgToLbs(100), 1e-6);
                        assert.closeTo(height, convertCmToInches(100), 1e-6);
                        assert.strictEqual(bodyMassKg, 100);
                        assert.strictEqual(heightMetres, 1);
                    });
                });

                describe("Body Measurements Follow Size", function () {
                    it("raising a vehicle to size 3 doubles its mass three times and its height once", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: false,
                            name: "body rule size rise",
                        });

                        await actor.update({ "system.characteristics.size.value": 3 });

                        const derived = actor.system.encumbrance;

                        assert.strictEqual(derived.bodyMassKg, 800);

                        // The Vehicle Size chart's size 3 row: 2 m.
                        assert.strictEqual(derived.heightMetres, 2);

                        // The stored WEIGHT stays the size-0 base. SIZE doubles it at prepare.
                        assert.closeTo(actor.system.CHARACTER.CHARACTER_INFO.WEIGHT, convertKgToLbs(100), 1e-6);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("raising a base's size re-derives its height", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: false,
                            name: "body rule base size rise",
                        });

                        await actor.update({ "system.characteristics.basesize.value": 6 });

                        // The rule at size 6: 4 m doubled twice, 16 m. The chart's size 6 row agrees.
                        assert.strictEqual(actor.system.encumbrance.heightMetres, 16);
                        assert.isNull(actor.system.CHARACTER.CHARACTER_INFO.WEIGHT);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a size 1 base answers 5 m where the book prints 6 m", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: false,
                            name: "body rule base size one",
                        });

                        await actor.update({ "system.characteristics.basesize.value": 1 });

                        assert.strictEqual(actor.system.encumbrance.heightMetres, 5);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a size 21 base keeps doubling past the printed chart", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: false,
                            name: "body rule base size twenty one",
                        });

                        await actor.update({ "system.characteristics.basesize.value": 21 });

                        assert.strictEqual(actor.system.encumbrance.heightMetres, 500);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("editing a vehicle's base weight moves its derived mass", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: false,
                            name: "body rule weight edit",
                        });

                        await actor.update({
                            "system.CHARACTER.CHARACTER_INFO.WEIGHT": convertKgToLbs(500),
                        });

                        assert.closeTo(actor.system.CHARACTER.CHARACTER_INFO.WEIGHT, convertKgToLbs(500), 1e-6);

                        assert.closeTo(actor.system.encumbrance.bodyMassKg, 500, 1e-6);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a size 3 vehicle measures 4 m long, 2 m wide, and 16 cubic metres", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: false,
                            name: "body rule dimensions",
                        });

                        const details = actor.vehicleSizeDetails(3);

                        assert.strictEqual(details.length, 4);
                        assert.strictEqual(details.width, 2);
                        assert.strictEqual(details.height, 2);
                        assert.strictEqual(details.volume, 16);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a size 1 note states the book's printed figures", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: false,
                            name: "body rule size one note",
                        });

                        const details = actor.vehicleSizeDetails(1);

                        assert.strictEqual(
                            details.description,
                            "+5 STR, +1 BODY, -1m KB, 200 kg mass, 2.5 m long, 1.25 m wide, 1.25 m tall, 4 m³ volume",
                        );

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a size 30 vehicle keeps doubling past the printed chart", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: false,
                            name: "body rule starship",
                        });

                        const details = actor.vehicleSizeDetails(30);

                        assert.strictEqual(details.length, 2000);
                        assert.strictEqual(details.width, 1000);
                        assert.strictEqual(details.volume, 2000000000);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("the 6e size note states the bounds and the doubled mass", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: false,
                            name: "body rule size note 6e",
                        });

                        const details = actor.vehicleSizeDetails(3);

                        assert.strictEqual(
                            details.description,
                            "+15 STR, +3 BODY, -3m KB, 800 kg mass, +2 OCV to attack, 4 m long, 2 m wide, 2 m tall, 16 m³ volume",
                        );

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("the 5e size note states the bounds in system units", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "vehicle",
                            is5e: true,
                            name: "body rule size note 5e",
                        });

                        const details = actor.vehicleSizeDetails(3);

                        assert.strictEqual(
                            details.description,
                            `+15 STR, +3 BODY, -3" KB, 800 kg mass, -2 DCV, 2 hex long, 1 hex wide, 2 hex area`,
                        );

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("the 6e base note states the to-hit figure and nothing else", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: false,
                            name: "body rule base note 6e",
                        });

                        const details = actor.baseSizeDetails(actor.getCharacteristic("basesize").value);

                        assert.strictEqual(details.description, "+4 OCV to attack");

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("the 5e base note states the to-hit figure and nothing else", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: true,
                            name: "body rule base note 5e",
                        });

                        const details = actor.baseSizeDetails(actor.getCharacteristic("basesize").value);

                        assert.strictEqual(details.description, "-4 DCV");

                        await deleteQuenchActor({ quench: this, actor });
                    });
                });

                describe("Base Size ActiveEffect", function () {
                    const storedBaseSizeEffects = (actor) =>
                        actor.effects.filter((candidate) => candidate.flags?.[game.system.id]?.basesize === true);

                    it("a fresh 5e base answers -4 DCV and stores nothing", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: true,
                            name: "base size effect fresh 5e",
                        });

                        assert.strictEqual(actor.system.characteristics.dcv.max, -4);
                        assert.deepStrictEqual(storedBaseSizeEffects(actor), []);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a 5e base created with BASESIZE 6 answers -8 DCV", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: true,
                            name: "base size effect created 6",
                            system: { BASESIZE: { LEVELS: 6 } },
                        });

                        assert.strictEqual(actor.system.characteristics.dcv.max, -8);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("raising a base's BASESIZE moves the DCV figure", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: true,
                            name: "base size effect raise 5e",
                        });

                        await actor.update({ "system.characteristics.basesize.value": 6 });
                        assert.strictEqual(actor.system.characteristics.dcv.max, -8);

                        await actor.update({ "system.characteristics.basesize.value": 3 });
                        assert.strictEqual(actor.system.characteristics.dcv.max, -6);

                        await deleteQuenchActor({ quench: this, actor });
                    });

                    it("a 6e base answers undoubled DCV and stores nothing", async function () {
                        const actor = await createQuenchActor({
                            quench: this,
                            actorType: "base2",
                            is5e: false,
                            name: "base size effect 6e",
                        });

                        assert.strictEqual(actor.system.characteristics.dcv.max, 0);
                        assert.deepStrictEqual(storedBaseSizeEffects(actor), []);

                        await deleteQuenchActor({ quench: this, actor });
                    });
                });

                describe("Derived Encumbrance State Without Strength", function () {
                    let strengthlessActor = null;

                    before(async function () {
                        strengthlessActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "computer",
                            name: "Encumbrance No Strength",
                        });
                    });

                    after(async function () {
                        await deleteQuenchActor({ quench: this, actor: strengthlessActor });
                    });

                    // Any load against no capacity answers Infinity, and an untouched block answers 0. Only gear on
                    // the actor separates those two, so the weight below carries the whole claim.
                    it("a computer that carries gear answers 0 percent and no penalty", async function () {
                        assert.strictEqual(strengthlessActor.hasCharacteristic("STR"), false);

                        await addCarriedWeight(strengthlessActor, "Server Rack", 40);

                        const derived = strengthlessActor.system.encumbrance;

                        assert.strictEqual(derived.carriedWeightLbs, 40, "the gear added no weight to the block");
                        assert.closeTo(derived.carriedMassKg, 18.1436948, 1e-9);

                        assert.strictEqual(derived.actorIsStrengthBased, false);
                        assert.strictEqual(derived.percent, 0);
                        assert.strictEqual(derived.dcvPenalty, 0);
                        assert.strictEqual(derived.dexRollPenalty, 0);
                        assert.strictEqual(derived.movementPenaltyInSystemUnits, 0);
                        assert.strictEqual(derived.endCostPerTurn, 0);
                    });
                });

                describe("Weight Derived Data Recompute", function () {
                    let carriedActor = null;
                    let linkedActor = null;
                    let quenchScene = null;
                    let unlinkedToken = null;
                    let linkedToken = null;

                    /**
                     * Overwrite two derived figures so only a real recompute can put them back.
                     *
                     * @param {HeroSystem6eActor} actor Actor whose block to corrupt.
                     */
                    function corruptBlock(actor) {
                        actor.system.encumbrance.percent = 0;
                        actor.system.encumbrance.dcvPenalty = 0;
                    }

                    before(async function () {
                        carriedActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "Recompute Probe",
                        });

                        await updateCharacteristicPropertiesOnActor(carriedActor, "STR", { value: 10 });

                        await addCarriedWeight(carriedActor, "Field Anvil", 132.3);

                        // Two separate source actors. A token actor copy keeps its source id, so one source shared
                        // by both tokens would answer the same id for linked and unlinked alike.
                        linkedActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "pc",
                            name: "Recompute Linked",
                        });

                        quenchScene = await createQuenchScene({ quench: this });

                        // createEmbeddedDocuments returns documents in collection order, not creation order. Match on
                        // name so the unlinked token is the unlinked token every run.
                        const createdTokens = await quenchScene.createEmbeddedDocuments("Token", [
                            { name: "Unlinked", actorId: carriedActor.id, actorLink: false, x: 0, y: 0 },
                            { name: "Linked", actorId: linkedActor.id, actorLink: true, x: 100, y: 0 },
                        ]);

                        unlinkedToken = createdTokens.find((token) => token.name === "Unlinked");

                        linkedToken = createdTokens.find((token) => token.name === "Linked");
                    });

                    after(async function () {
                        await deleteQuenchScenes();

                        await deleteQuenchActor({ quench: this, actor: carriedActor });

                        await deleteQuenchActor({ quench: this, actor: linkedActor });
                    });

                    // 132.3 lb is 60 kg against the 100 kg lift STR 10 buys, so 60 percent and the -3 band.
                    it("recomputes the block for a linked actor and for an unlinked token actor", async function () {
                        corruptBlock(carriedActor);
                        corruptBlock(unlinkedToken.actor);

                        await recomputeWeightDerivedData([carriedActor, unlinkedToken.actor]);

                        assert.equal(
                            carriedActor.system.encumbrance.percent,
                            60,
                            `the linked actor block answered ${carriedActor.system.encumbrance.percent} percent`,
                        );

                        assert.equal(
                            carriedActor.system.encumbrance.dcvPenalty,
                            -3,
                            `the linked actor block answered a DCV penalty of ${carriedActor.system.encumbrance.dcvPenalty}`,
                        );

                        assert.equal(
                            unlinkedToken.actor.system.encumbrance.percent,
                            60,
                            `the unlinked token actor block answered ${unlinkedToken.actor.system.encumbrance.percent} percent`,
                        );

                        assert.equal(
                            unlinkedToken.actor.system.encumbrance.dcvPenalty,
                            -3,
                            `the unlinked token actor block answered a DCV penalty of ${unlinkedToken.actor.system.encumbrance.dcvPenalty}`,
                        );
                    });

                    it("derives the encumbrance effect for every actor it is given", function () {
                        const countFor = (actor) => actor.getEncumbrancePenaltyEffects().length;

                        assert.equal(
                            countFor(carriedActor),
                            1,
                            `the linked actor derives ${countFor(carriedActor)} effects`,
                        );
                        assert.equal(
                            countFor(unlinkedToken.actor),
                            1,
                            `the unlinked token actor derives ${countFor(unlinkedToken.actor)} effects`,
                        );
                    });

                    it("collects unlinked token actors and leaves linked ones out", function () {
                        const collected = unlinkedTokenActors();

                        assert.ok(
                            collected.some((actor) => actor.id === unlinkedToken.actor.id),
                            "an unlinked token actor was missing from the collection",
                        );

                        assert.ok(
                            !collected.some((actor) => actor.id === linkedToken.actor.id),
                            "a linked token's actor reached the unlinked token collection",
                        );
                    });
                });

                describe("Natural Healing", function () {
                    describe("Disabled effect", function () {
                        let testActor = null;

                        before(async function () {
                            testActor = await createQuenchActor({ quench: this, is5e: false, actorType: "pc" });
                        });

                        after(async function () {
                            await deleteQuenchActor({ quench: this, actor: testActor });
                        });

                        const findNaturalBodyHealing = () =>
                            testActor.effects.find((ae) => ae.flags[game.system.id]?.XMLID === "naturalBodyHealing");

                        // Mirrors setNaturalHealing's own rate formula (module/actor/actor.mjs) so the
                        // test can assert an exact refreshed value, not just "it changed".
                        const secondsPerBodyForRec = (recValue) => Math.floor(2.628e6 / Math.max(1, recValue));

                        it("refreshes a disabled effect's rate instead of duplicating it, then deletes it on full BODY", async function () {
                            const bodyMax = getCharacteristicMaxFromActor(testActor, "BODY");
                            assert.ok(bodyMax > 0, "Actor starts with a positive BODY max.");
                            const originalRec = getCharacteristicValueFromActor(testActor, "REC");

                            // Damage BODY: setNaturalHealing's create branch runs
                            await updateCharacteristicPropertiesOnActor(testActor, "BODY", { value: bodyMax - 1 });

                            let naturalBodyHealing = findNaturalBodyHealing();
                            assert.ok(naturalBodyHealing, "Natural healing effect created while BODY is below max.");

                            await naturalBodyHealing.update({ disabled: true });
                            assert.ok(findNaturalBodyHealing().disabled, "Effect is now disabled.");

                            // Retrigger setNaturalHealing with a different REC so a refreshed rate is
                            // distinguishable from the original; the lookup (unlike core's
                            // temporaryEffects) must still find the disabled effect.
                            const newRec = originalRec + 20;
                            await updateCharacteristicPropertiesOnActor(testActor, "REC", { value: newRec });

                            const afterRetrigger = testActor.effects.filter(
                                (ae) => ae.flags[game.system.id]?.XMLID === "naturalBodyHealing",
                            );
                            assert.strictEqual(afterRetrigger.length, 1, "No duplicate created for a disabled effect.");
                            assert.ok(
                                afterRetrigger[0].disabled,
                                "Effect was updated in place, not recreated (still disabled).",
                            );
                            assert.strictEqual(
                                afterRetrigger[0].duration.seconds,
                                secondsPerBodyForRec(newRec),
                                "Healing rate refreshed to reflect the new REC.",
                            );

                            // Restore BODY to full: the delete branch must fire even though the effect is disabled
                            await updateCharacteristicPropertiesOnActor(testActor, "BODY", { value: bodyMax });

                            assert.notOk(
                                findNaturalBodyHealing(),
                                "Disabled natural healing effect deleted once BODY returns to full.",
                            );
                        });
                    });

                    describe("BODY tick recovery", function () {
                        let testActor;

                        before(async function () {
                            testActor = await createQuenchActor({ quench: this, is5e: false, actorType: "pc" });
                        });

                        after(async function () {
                            await deleteQuenchActor({ quench: this, actor: testActor });
                        });

                        const findHealingEffect = () =>
                            testActor.effects.find((ae) => ae.flags[game.system.id]?.XMLID === "naturalBodyHealing");

                        // One BODY returns per elapsed interval. A month of world time is impractical, so the
                        // test re-arms start.time to put the next interval due (util.mjs re-arms it the same way
                        // after each tick).
                        const makeHealingDue = async () => {
                            const effect = findHealingEffect();
                            await effect.update({ "start.time": game.time.worldTime - effect.duration.seconds - 1 });
                        };

                        it("heals one BODY per elapsed interval and stops at maximum", async function () {
                            const bodyMax = getCharacteristicMaxFromActor(testActor, "BODY");

                            // Losing BODY makes setNaturalHealing create the per-interval healing effect.
                            await updateCharacteristicPropertiesOnActor(testActor, "BODY", { value: bodyMax - 2 });
                            assert.ok(findHealingEffect(), "Healing effect created while BODY sits below maximum.");

                            // A fresh interval has not elapsed, so this pass must heal nothing.
                            await expireEffects(testActor, "segment");
                            assert.equal(
                                getCharacteristicValueFromActor(testActor, "BODY"),
                                bodyMax - 2,
                                "No BODY returns before the interval elapses.",
                            );

                            await makeHealingDue();
                            await expireEffects(testActor, "segment");
                            assert.equal(
                                getCharacteristicValueFromActor(testActor, "BODY"),
                                bodyMax - 1,
                                "One BODY returns per elapsed interval.",
                            );
                            assert.ok(findHealingEffect(), "Healing effect stays while BODY stays below maximum.");

                            await makeHealingDue();
                            await expireEffects(testActor, "segment");
                            assert.equal(
                                getCharacteristicValueFromActor(testActor, "BODY"),
                                bodyMax,
                                "BODY reaches its maximum.",
                            );
                            assert.notOk(findHealingEffect(), "Healing effect ends once BODY reaches maximum.");
                        });
                    });
                });

                describe("Low Strength Penalty Effect", function () {
                    /**
                     * Movement keys the low strength halving emits in 6e.
                     *
                     * The lists are written out per edition, measured against the live tables on
                     * 2026-12-19. Do not derive them from `CONFIG.HERO.movementPowers6e` or `...5e`:
                     * a derived expectation stays green when the config table and the emitted rows
                     * drift together.
                     */
                    const MOVEMENT_KEYS_6E = Object.freeze([
                        "extradimensionalmovement",
                        "flight",
                        "ftl",
                        "leaping",
                        "running",
                        "swimming",
                        "swinging",
                        "teleportation",
                        "tunneling",
                    ]);

                    /**
                     * Movement keys the low strength halving emits in 5e. 5e adds gliding.
                     */
                    const MOVEMENT_KEYS_5E = Object.freeze([
                        "extradimensionalmovement",
                        "flight",
                        "ftl",
                        "gliding",
                        "leaping",
                        "running",
                        "swimming",
                        "swinging",
                        "teleportation",
                        "tunneling",
                    ]);

                    /**
                     * The characteristic name a change key targets, so a wrong key shape reads as
                     * wrong names in the diff rather than as an unreadable key list.
                     *
                     * @param {string} key A change key.
                     * @returns {string} The name between the characteristic prefix and the field suffix.
                     */
                    const characteristicNameOfKey = (key) => {
                        return key.replace("system.characteristics.", "").replace(".max", "");
                    };

                    describe("Derived low strength effects", function () {
                        const storedLowStrengthEffects = (actor) =>
                            actor.effects.filter((candidate) => candidate.flags?.[game.system.id]?.str0 === true);

                        const derivedLowStrengthEffects = (actor) =>
                            Array.from(actor.allApplicableEffects()).filter((candidate) => {
                                const flags = candidate.flags?.[game.system.id];
                                return flags?.lowStrengthDcv === true || flags?.lowStrengthMovement === true;
                            });

                        /**
                         * The derived effect with this name, or a failure naming the count that answered.
                         *
                         * @param {Actor} actor The actor to walk.
                         * @param {string} name The effect name to find.
                         *
                         * @returns {ActiveEffect} The one effect carrying that name.
                         */
                        const derivedEffectNamed = (actor, name) => {
                            const matches = derivedLowStrengthEffects(actor).filter(
                                (candidate) => candidate.name === name,
                            );

                            assert.strictEqual(
                                matches.length,
                                1,
                                `${actor.name}: expected exactly one derived effect named ${name}.`,
                            );

                            return matches[0];
                        };

                        /**
                         * Assert one row halves in the final pass.
                         *
                         * @param {object} row A change row from a derived low strength effect.
                         * @returns {void}
                         */
                        const assertFinalHalvingRow = (row) => {
                            assert.strictEqual(
                                activeEffectChangeType(row),
                                "multiply",
                                `Row ${row.key} is not a MULTIPLY.`,
                            );

                            assert.strictEqual(row.value, 0.5, `Row ${row.key} does not halve.`);
                            assert.strictEqual(row.phase, "final", `Row ${row.key} is not deferred to the final pass.`);
                        };

                        describe("6e pc at STR 0", function () {
                            let actor6e = null;

                            before(async function () {
                                actor6e = await createQuenchActor({
                                    quench: this,
                                    is5e: false,
                                    actorType: "pc",
                                    name: "LowStrength Derived 6e",
                                });
                                await updateCharacteristicPropertiesOnActor(actor6e, "STR", { value: 0 });

                                // The writer is gone, so this row stands in for the ones pre-conversion
                                // worlds hold: the stored shape, initial phase, halving both keys the
                                // cases read.
                                await actor6e.createEmbeddedDocuments("ActiveEffect", [
                                    {
                                        name: "STR0",
                                        flags: { [game.system.id]: { str0: true } },
                                        changes: [
                                            {
                                                key: "system.characteristics.dcv.max",
                                                value: 0.5,
                                                type: "multiply",
                                                priority: CONFIG.HERO.ACTIVE_EFFECT_PRIORITY.MULTIPLY,
                                            },
                                            {
                                                key: "system.characteristics.running.max",
                                                value: 0.5,
                                                type: "multiply",
                                                priority: CONFIG.HERO.ACTIVE_EFFECT_PRIORITY.MULTIPLY,
                                            },
                                        ],
                                    },
                                ]);
                            });

                            after(async function () {
                                await deleteQuenchActor({ quench: this, actor: actor6e });
                            });

                            it("shows the halving once while a legacy stored row sits on the actor", function () {
                                // A pc carrying nothing at STR 0 lifts nothing, so the encumbrance band answers
                                // DCV -2 and running -4. One halving answers -1 and -2; two answer 0 and -1.
                                assert.strictEqual(
                                    storedLowStrengthEffects(actor6e).length,
                                    1,
                                    "The fixture stored no row.",
                                );

                                assert.strictEqual(
                                    actor6e.system.characteristics.dcv.max,
                                    -1,
                                    "DCV is not halved exactly once.",
                                );

                                assert.strictEqual(
                                    actor6e.system.characteristics.running.max,
                                    -2,
                                    "Running is not halved exactly once.",
                                );
                            });

                            it("yields the DCV effect with one final-phase halving row", function () {
                                const rows = activeEffectChanges(derivedEffectNamed(actor6e, "lowStrength DCV"));

                                assert.deepStrictEqual(
                                    rows.map((row) => characteristicNameOfKey(row.key)),
                                    ["dcv"],
                                    "The DCV effect's row set changed.",
                                );

                                for (const row of rows) {
                                    assertFinalHalvingRow(row);
                                }
                            });

                            it("yields the movement effect with one final-phase halving row per 6e movement key", function () {
                                const rows = activeEffectChanges(derivedEffectNamed(actor6e, "lowStrength Movement"));
                                const names = rows.map((row) => characteristicNameOfKey(row.key));

                                assert.deepStrictEqual(
                                    [...names].sort(),
                                    [...MOVEMENT_KEYS_6E].sort(),
                                    "The movement effect's row set changed against the 6e movement keys.",
                                );

                                for (const row of rows) {
                                    assertFinalHalvingRow(row);
                                }
                            });
                        });

                        describe("6e pc at STR 0 with nothing stored", function () {
                            let actorNoDoc = null;

                            before(async function () {
                                actorNoDoc = await createQuenchActor({
                                    quench: this,
                                    is5e: false,
                                    actorType: "pc",
                                    name: "LowStrength Derived NoDoc 6e",
                                });
                                await updateCharacteristicPropertiesOnActor(actorNoDoc, "STR", { value: 0 });
                            });

                            after(async function () {
                                await deleteQuenchActor({ quench: this, actor: actorNoDoc });
                            });

                            it("keeps the halving with no stored document", function () {
                                assert.strictEqual(
                                    storedLowStrengthEffects(actorNoDoc).length,
                                    0,
                                    "A stored row came back.",
                                );
                                assert.strictEqual(
                                    actorNoDoc.system.characteristics.dcv.max,
                                    -1,
                                    "The halving did not survive deleting the stored row.",
                                );

                                assert.strictEqual(
                                    actorNoDoc.system.characteristics.running.max,
                                    -2,
                                    "The movement halving did not survive deleting the stored row.",
                                );
                            });
                        });

                        describe("5e pc at STR 0", function () {
                            let actor5e = null;

                            before(async function () {
                                actor5e = await createQuenchActor({
                                    quench: this,
                                    is5e: true,
                                    actorType: "pc",
                                    name: "LowStrength Derived 5e",
                                });
                                await updateCharacteristicPropertiesOnActor(actor5e, "STR", { value: 0 });
                            });

                            after(async function () {
                                await deleteQuenchActor({ quench: this, actor: actor5e });
                            });

                            it("halves DCV after the 5e maximum recompute", function () {
                                // Base DCV 3 halved once answers 2 with the player-favourable rounding, the
                                // figure the split-pass halving measurement recorded.
                                assert.strictEqual(
                                    actor5e.system.characteristics.dcv.max,
                                    2,
                                    "DCV is not halved once after the recompute.",
                                );

                                assert.strictEqual(
                                    actor5e.system.characteristics.running.max,
                                    3,
                                    "Running is not halved once.",
                                );
                            });

                            it("yields the movement effect with one row per 5e movement key", function () {
                                const rows = activeEffectChanges(derivedEffectNamed(actor5e, "lowStrength Movement"));
                                const names = rows.map((row) => characteristicNameOfKey(row.key));

                                assert.deepStrictEqual(
                                    [...names].sort(),
                                    [...MOVEMENT_KEYS_5E].sort(),
                                    "The movement effect's row set changed against the 5e movement keys.",
                                );
                            });
                        });
                    });
                });
            });
        },
        { displayName: "HERO: Item ActiveEffect Sync" },
    );
}
