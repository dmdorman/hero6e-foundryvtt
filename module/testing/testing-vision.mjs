import {
    setQuenchTimeout,
    createQuenchScene,
    deleteQuenchScenes,
    deleteQuenchActor,
    createQuenchActor,
    waitForNotificationQueueToClear,
} from "./quench-helper.mjs";
import { calculateDistanceBetween } from "../utility/range.mjs";
import { HeroSystem6eItem } from "../item/item.mjs";

/**
 * Structured vision verification pipeline optimized for rapid iteration.
 * Directly injects the external quench tracking instance at execution runtime.
 * @param {object} quench - The external Quench tracking framework instance.
 */
export function registerVisionTests(quench) {
    quench.registerBatch(
        `${game.system.id}.Vision`,
        (context) => {
            const { describe, it, assert, before, after } = context;

            // Targeted Iteration Isolation: Focus execution entirely on the Vision module
            describe("Vision", function () {
                // The default timeout tends to be insufficient with multiple actors being created at the same time.
                setQuenchTimeout(this, 20000);

                // --- UNIT TESTS LEVEL ---
                describe("Unit tests", function () {
                    it("Should resolve true via SIGHT FRINGE math if adjacent despite active invisibility", () => {
                        const detectionMode = CONFIG.Canvas.detectionModes["heroTargetingV14"];

                        const activeSenses = {
                            NORMALSIGHT: { ACTIVE: true, RANGED: true, TARGETING: true, SENSEGROUP: "SIGHTGROUP" },
                        };

                        const targetInvisibility = {
                            SIGHTGROUP: true,
                            NORMALSIGHT: true,
                            NO_FRINGE: false,
                            BRIGHT_FRINGE: false,
                        };

                        // Mock distance exactly evaluating to 1.5 meters / 1 grid space
                        const calculatedDistance = { distance: 1.5, gridSpaces: 1 };

                        const originalLog = console.log;
                        console.log = () => {}; // Suppress output text strings during strict math validation

                        try {
                            const isDetected = detectionMode._resolveSensoryMatrix(
                                activeSenses,
                                targetInvisibility,
                                calculatedDistance,
                                false,
                                {},
                                {},
                                true,
                            );
                            assert.isTrue(
                                isDetected,
                                "Matrix processor failed to unlock adjacent proximity fringe overrides.",
                            );
                        } finally {
                            console.log = originalLog;
                        }
                    });
                });

                // --- TARGETING SENSE PROFILE LEVEL ---
                describe("Targeting sense profile", function () {
                    const WHISPERS_ON_THE_WIND_XML = `<POWER XMLID="TARGETINGSENSE" ID="1765683750863" BASECOST="10.0" LEVELS="0" ALIAS="Targeting" POSITION="21" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" OPTION="NORMALHEARING" OPTIONID="NORMALHEARING" OPTION_ALIAS="Normal Hearing" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="_Quench Whispers On The Wind" QUANTITY="1" AFFECTS_PRIMARY="No" AFFECTS_TOTAL="Yes">
                            <ADDER XMLID="NORMALSMELL" ID="1745117154932" BASECOST="3.0" LEVELS="0" ALIAS="Normal Smell" POSITION="-1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" SHOWALIAS="Yes" PRIVATE="No" REQUIRED="No" INCLUDEINBASE="Yes" DISPLAYINSTRING="No" GROUP="No" LVLCOST="-1.0" LVLVAL="-1.0" SELECTED="YES" />
                            <ADDER XMLID="NORMALTOUCH" ID="1762134817344" BASECOST="3.0" LEVELS="0" ALIAS="Normal Touch" POSITION="-1" MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes" INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" SHOWALIAS="Yes" PRIVATE="No" REQUIRED="No" INCLUDEINBASE="Yes" DISPLAYINSTRING="No" GROUP="No" LVLCOST="-1.0" LVLVAL="-1.0" SELECTED="YES" />
                        </POWER>`;
                    let smellObserver;
                    let plainObserver;

                    /**
                     * Build the observer's sense profile. The token argument is unused by the method.
                     * @param {object} actor The observer.
                     * @returns {object} The sense profile.
                     */
                    const observerSenses = (actor) =>
                        CONFIG.Canvas.detectionModes.heroTargetingV14._getObserverSenses({}, actor);

                    /**
                     * Run a function and collect the console.error text it writes.
                     * @param {Function} run The function to run.
                     * @returns {object} `{ profile, errors }`.
                     */
                    const collectErrors = (run) => {
                        const errors = [];
                        const originalError = console.error;
                        try {
                            console.error = (...args) => errors.push(args.map(String).join(" "));
                            return { profile: run(), errors };
                        } finally {
                            console.error = originalError;
                        }
                    };

                    before(async function () {
                        smellObserver = await createQuenchActor({
                            quench: this,
                            is5e: true,
                            actorType: "pc",
                            img: "icons/svg/sword.svg",
                            name: "Targeting Sense Observer",
                        });
                        await HeroSystem6eItem.create(
                            HeroSystem6eItem.itemDataFromXml(WHISPERS_ON_THE_WIND_XML, smellObserver),
                            { parent: smellObserver },
                        );

                        plainObserver = await createQuenchActor({
                            quench: this,
                            is5e: true,
                            actorType: "pc",
                            img: "icons/svg/sword.svg",
                            name: "Plain Observer",
                        });
                    });

                    after(async () => {
                        await deleteQuenchActor({ quench: this, actor: smellObserver });
                        await deleteQuenchActor({ quench: this, actor: plainObserver });
                    });

                    it("Should activate the sense that a targeting sense adder names", () => {
                        const { profile, errors } = collectErrors(() => observerSenses(smellObserver));

                        assert.deepEqual(
                            errors.filter((text) => text.includes("unhandled XMLID")),
                            [],
                            "A smell or touch adder of a targeting sense reported an unhandled XMLID.",
                        );
                        assert.isTrue(profile.NORMALSMELL?.ACTIVE, "Normal Smell adder did not activate the sense.");
                        assert.isTrue(profile.NORMALTOUCH?.ACTIVE, "Normal Touch adder did not activate the sense.");
                    });

                    it("Should report smell and touch through their sense groups", () => {
                        const profile = observerSenses(smellObserver);

                        // The matrix evaluates SMELLGROUP and TOUCHGROUP by group, never by member.
                        assert.isTrue(profile.SMELLGROUP.ACTIVE, "Smell group did not report the targeting sense.");
                        assert.isTrue(profile.TOUCHGROUP.ACTIVE, "Touch group did not report the targeting sense.");
                    });

                    it("Should leave smell and touch off when the observer has no targeting sense", () => {
                        const profile = observerSenses(plainObserver);

                        assert.isFalse(profile.SMELLGROUP.ACTIVE, "Smell group activated with no smell sense.");
                        assert.isFalse(profile.TOUCHGROUP.ACTIVE, "Touch group activated with no touch sense.");
                    });
                });

                // --- WORKFLOW / SCENE WORKFLOW TESTS LEVEL ---
                describe("Integration", function () {
                    let quenchScene;
                    let pcActor;
                    let invisibleActor;
                    let tokenDocA;
                    let tokenDocB;

                    before(async function () {
                        // Recommended when doing integration test with the UI
                        await waitForNotificationQueueToClear();
                        quenchScene = await createQuenchScene({
                            quench: this,
                            width: 1000,
                            height: 750,
                        });

                        pcActor = await createQuenchActor({
                            quench: this,
                            is5e: true,
                            actorType: "pc",
                            img: "icons/svg/sword.svg",
                            name: "Observer",
                        });

                        invisibleActor = await createQuenchActor({
                            quench: this,
                            is5e: false,
                            actorType: "npc",
                            img: "icons/svg/shield.svg",
                            name: "Invisible",
                        });

                        const createdTokens = await quenchScene.createEmbeddedDocuments("Token", [
                            { name: pcActor.name, actorId: pcActor.id, x: 0, y: 0, actorLink: true },
                            { name: invisibleActor.name, actorId: invisibleActor.id, x: 500, y: 0, actorLink: true },
                        ]);

                        // createEmbeddedDocuments returns documents in collection order, not creation order. Match on
                        // name so A is always the observer and B is always the invisible token.
                        tokenDocA = createdTokens.find((token) => token.name === pcActor.name);

                        tokenDocB = createdTokens.find((token) => token.name === invisibleActor.name);
                    });

                    after(async () => {
                        await deleteQuenchScenes();
                        await deleteQuenchActor({ quench: this, actor: pcActor });
                        await deleteQuenchActor({ quench: this, actor: invisibleActor });
                    });

                    it("Should accurately track canvas distance separation parameters via live scene token metrics", () => {
                        // Proxy Actor Isolation: Call distance validation loops on the live token instances directly
                        const calculatedDistance = calculateDistanceBetween(tokenDocA, tokenDocB);

                        assert.equal(
                            calculatedDistance.gridSpaces,
                            5,
                            "Canvas scene spacing matrix grid spaces evaluated incorrectly.",
                        );
                    });
                });
            });
        },
        { displayName: "HERO: Vision" },
    );
}
