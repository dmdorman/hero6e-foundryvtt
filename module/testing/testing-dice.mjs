import { setQuenchTimeout } from "./quench-helper.mjs";

import { HeroRoller } from "../heroRoller/dice.mjs";

import {
    Roll1Mock,
    Roll1Through6Mock,
    Roll2Mock,
    Roll3Mock,
    Roll5Mock,
    Roll6Mock,
    RollAlternatingLuckAndUnluck,
} from "../heroRoller/dice-testing-helper.mjs";

export function registerDiceTests(quench) {
    quench.registerBatch(
        `${game.system.id}.utils.dice`,
        (context) => {
            const { describe, expect, it } = context;
            describe("HeroRoller Tests", function () {
                // Mocha's 2000ms default is too short when several actors are created at the same time.
                setQuenchTimeout(this, 20000);

                describe("chaining", function () {
                    it("should skip the roll type change when apply is falsy and use the default when omitted", function () {
                        const roller = new HeroRoller().makeSuccessRoll();

                        roller.makeNormalRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeNormalRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeNormalRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeNormalRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);

                        roller.makeKillingRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);
                        roller.makeKillingRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);
                        roller.makeKillingRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);
                        roller.makeKillingRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);

                        roller.makeSuccessRoll();
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeKillingRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeKillingRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeKillingRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);
                        roller.makeKillingRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);

                        roller.makeAdjustmentRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);
                        roller.makeAdjustmentRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);
                        roller.makeAdjustmentRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);
                        roller.makeAdjustmentRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ADJUSTMENT);

                        roller.makeEntangleRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ADJUSTMENT);
                        roller.makeEntangleRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ADJUSTMENT);
                        roller.makeEntangleRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ADJUSTMENT);
                        roller.makeEntangleRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ENTANGLE);

                        roller.makeFlashRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ENTANGLE);
                        roller.makeFlashRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ENTANGLE);
                        roller.makeFlashRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ENTANGLE);
                        roller.makeFlashRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.FLASH);

                        roller.makeEffectRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.FLASH);
                        roller.makeEffectRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.FLASH);
                        roller.makeEffectRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.FLASH);
                        roller.makeEffectRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.EFFECT);

                        roller.makeLuckRoll(0);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.EFFECT);
                        roller.makeLuckRoll(false);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.EFFECT);
                        roller.makeLuckRoll(null);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.EFFECT);
                        roller.makeLuckRoll(undefined);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.LUCK);
                    });

                    it("should set the roll type when apply is truthy", function () {
                        const roller = new HeroRoller();

                        roller.makeNormalRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);

                        roller.makeKillingRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);

                        roller.makeSuccessRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.SUCCESS);

                        roller.makeKillingRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);

                        roller.makeAdjustmentRoll(1);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ADJUSTMENT);

                        roller.makeEntangleRoll("blah");
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.ENTANGLE);

                        roller.makeFlashRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.FLASH);

                        roller.makeEffectRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.EFFECT);

                        roller.makeLuckRoll(true);
                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.LUCK);
                    });
                });

                describe("formula", function () {
                    it("should be able to handle no terms and get a 0 formula", async function () {
                        const roller = new HeroRoller();

                        await roller.roll();

                        expect(roller.getFormula()).to.equal("0");
                    });

                    it("should handle formulas with numeric term", async function () {
                        const roller = new HeroRoller().addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("7");
                    });

                    it("should handle formulas with negative numeric term", async function () {
                        const roller = new HeroRoller().addNumber(-7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("-7");
                    });

                    it("should handle formulas with multiple negative numeric term", async function () {
                        const roller = new HeroRoller().addNumber(-7).addNumber(-7).addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("-7 - 7 + 7");
                    });

                    it("should handle formulas with multiple numeric terms", async function () {
                        const roller = new HeroRoller().addNumber(7).addNumber(3).addNumber(2);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("7 + 3 + 2");
                    });

                    it("should handle formulas with multiple numeric terms of varied sign", async function () {
                        const roller = new HeroRoller().addNumber(-7).addNumber(3).addNumber(-2);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("-7 + 3 - 2");
                    });

                    it("should drop zero numeric terms by default", async function () {
                        const roller = new HeroRoller().addNumber(7).addNumber(0, "OCV");
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("7");
                    });

                    it("should keep zero numeric terms with showZero", async function () {
                        const roller = new HeroRoller().addNumber(7).addNumber(0, "OCV", undefined, { showZero: true });
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("7 + 0");
                    });

                    it("should keep a leading zero numeric term with showZero", async function () {
                        const roller = new HeroRoller()
                            .addNumber(0, "OCV", undefined, { showZero: true })
                            .addNumber(-3);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("0 - 3");
                        expect(roller.tags()).to.deep.include({ name: "OCV", value: 0, title: undefined });
                    });

                    it("should handle formulas with whole dice", async function () {
                        const roller = new HeroRoller().addDice(2);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("2d6");
                    });

                    it("should handle formulas with half dice", async function () {
                        const roller = new HeroRoller().addHalfDice(2);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("2(½d6)");
                    });

                    it("should handle formulas with half dice", async function () {
                        const roller = new HeroRoller().addHalfDice(1);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("½d6");
                    });

                    it("should handle formulas with whole dice minus 1", async function () {
                        const roller = new HeroRoller().addDiceMinus1(1);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("1d6-1");
                    });

                    it("should handle formulas with whole dice minus 1", async function () {
                        const roller = new HeroRoller().addDiceMinus1(2);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("2(d6-1)");
                    });

                    it("should handle formulas with a mix", async function () {
                        const roller = new HeroRoller()
                            .addNumber(11)
                            .addNumber(-3)
                            .addNumber(2)
                            .addDice(-3)
                            .addHalfDice(1)
                            .addHalfDice(-1)
                            .addDice(9)
                            .addNumber(1);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("11 - 3 + 2 - 3d6 + ½d6 - ½d6 + 9d6 + 1");
                    });

                    it("should handle removing largest terms from simple formulas (explosions)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).addDice(10);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6");

                        roller.removeNHighestRankTerms(2);

                        expect(roller.getFormula()).to.equal("8d6");
                    });

                    it("should serialize mock rolls as evaluated core-shaped roll data", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).addDice(3).addNumber(2);
                        await roller.roll();

                        // ChatMessage validation JSON.parses each roll and requires `evaluated`;
                        // stored messages must also deserialize without the testing mock classes.
                        for (const rawRoll of roller.rawRolls()) {
                            const data = JSON.parse(JSON.stringify(rawRoll));
                            expect(data.evaluated).to.equal(true);
                            expect(data.class).to.equal("HeroRoll");
                            for (const term of data.terms) {
                                expect(term.class in foundry.dice.terms).to.equal(true);
                            }
                        }
                    });

                    it("should handle removing largest terms from multi term formulas and 1 part completely (explosions)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).addDice(10).addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6 + 7");

                        roller.removeNHighestRankTerms(1);

                        expect(roller.getFormula()).to.equal("10d6");
                    });

                    it("should handle removing largest terms from multi term formulas (explosions)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).addDice(10).addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6 + 7");

                        roller.removeNHighestRankTerms(3);

                        expect(roller.getFormula()).to.equal("8d6");
                    });

                    it("should handle removing first terms from simple formulas (damage negation)", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).addDice(10);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6");

                        roller.removeFirstNTerms(2);

                        expect(roller.getFormula()).to.equal("8d6");
                    });

                    it("should handle removing first terms from multi term formulas and 1 part completely (damage negation)", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).addDice(10).addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6 + 7");

                        roller.removeFirstNTerms(2);

                        expect(roller.getFormula()).to.equal("8d6 + 7");
                    });

                    it("should gracefully handle removing all terms that exist", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).addDice(10).addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6 + 7");

                        roller.removeFirstNTerms(12);

                        expect(roller.getFormula()).to.equal("");
                    });

                    it("should gracefully handle removing more terms than exist", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).addDice(10).addNumber(7);
                        await roller.roll();

                        expect(roller.getFormula()).to.equal("10d6 + 7");

                        roller.removeFirstNTerms(22);

                        expect(roller.getFormula()).to.equal("");
                    });
                });

                describe("tags", async function () {
                    it("should generate tags for a positive number term", async function () {
                        const description = "tag test positive number";
                        const number = 7;
                        const roller = new HeroRoller({}).addNumber(number, description);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: undefined }]);
                    });

                    it("should generate tags for a negative number term", async function () {
                        const description = "tag test negative number";
                        const number = -7;
                        const roller = new HeroRoller({}).addNumber(number, description);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: undefined }]);
                    });

                    it("should generate tags for multiple negative number term", async function () {
                        const description = "tag test negative number";
                        const number = -7;
                        const description2 = description + " #2";
                        const number2 = -8;
                        const roller = new HeroRoller({})
                            .addNumber(number, description)
                            .addNumber(number2, description2);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([
                            { name: description, value: number, title: undefined },
                            { name: description2, value: number2, title: undefined },
                        ]);
                    });

                    it("should provide an undefined tooltip if not provided", async function () {
                        const description = "tag test no tooltip";
                        const number = -7;
                        const description2 = description + " #2";
                        const number2 = -8;
                        const roller = new HeroRoller({})
                            .addNumber(number, description)
                            .addNumber(number2, description2);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([
                            { name: description, value: number, title: undefined },
                            { name: description2, value: number2, title: undefined },
                        ]);
                    });

                    it("should pass through tooltips", async function () {
                        const description = "tag test negative number";
                        const tooltip = "tag test tooltip ... this space for rent";
                        const number = -7;
                        const description2 = description + " #2";
                        const tooltip2 = "tag test tooltip ... this space for rent" + " #2";
                        const number2 = -8;
                        const roller = new HeroRoller({})
                            .addNumber(number, description, tooltip)
                            .addNumber(number2, description2, tooltip2);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([
                            { name: description, value: number, title: tooltip },
                            { name: description2, value: number2, title: tooltip2 },
                        ]);
                    });

                    it("should generate tags for addDice with no tooltip", async function () {
                        const description = "tag test positive number";
                        const number = 7;
                        const roller = new HeroRoller({}).addDice(number, description);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: undefined }]);
                    });
                    it("should generate tags for addDice with tooltip", async function () {
                        const description = "tag test positive number";
                        const tooltip = "test positive number tooltip";
                        const number = 7;
                        const roller = new HeroRoller({}).addDice(number, description, tooltip);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: tooltip }]);
                    });

                    it("should generate tags for addHalfDice with no tooltip", async function () {
                        const description = "tag test positive number";
                        const number = 7;
                        const roller = new HeroRoller({}).addHalfDice(number, description);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: undefined }]);
                    });
                    it("should generate tags for addHalfDice with tooltip", async function () {
                        const description = "tag test positive number";
                        const tooltip = "test positive number tooltip";
                        const number = 7;
                        const roller = new HeroRoller({}).addHalfDice(number, description, tooltip);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: tooltip }]);
                    });

                    it("should generate tags for addDiceMinus1 with no tooltip", async function () {
                        const description = "tag test positive number";
                        const number = 7;
                        const roller = new HeroRoller({}).addDiceMinus1(number, description);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: undefined }]);
                    });
                    it("should generate tags for addDiceMinus1 with tooltip", async function () {
                        const description = "tag test positive number";
                        const tooltip = "test positive number tooltip";
                        const number = 7;
                        const roller = new HeroRoller({}).addDiceMinus1(number, description, tooltip);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: tooltip }]);
                    });

                    it("should generate tags for addDieMinus1Min1 with no tooltip", async function () {
                        const description = "tag test positive number";
                        const number = 7;
                        const roller = new HeroRoller({}).addDiceMinus1(number, description);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: undefined }]);
                    });
                    it("should generate tags for addDieMinus1Min1 with tooltip", async function () {
                        const description = "tag test positive number";
                        const tooltip = "test positive number tooltip";
                        const number = 7;
                        const roller = new HeroRoller({}).addDiceMinus1(number, description, tooltip);
                        await roller.roll();

                        expect(roller.tags()).to.deep.equal([{ name: description, value: number, title: tooltip }]);
                    });
                });

                describe("Success numbers", function () {
                    it("should move the target and report one tag per number", function () {
                        const roller = new HeroRoller().makeSuccessRoll(true, 10, "Base Test roll");

                        roller.addSuccessNumber(2, "dex").addSuccessNumber(-3, "Encumbered 60%", "Encumbered 60% -3");

                        expect(roller.getSuccessValue()).to.equal(9);
                        expect(roller.successTags()).to.deep.equal([
                            { value: 2, name: "dex", title: undefined },
                            { value: -3, name: "Encumbered 60%", title: "Encumbered 60% -3" },
                        ]);
                    });

                    it("should keep the type tag at the running target", function () {
                        const roller = new HeroRoller().makeSuccessRoll(true, 10, "Base Test roll");

                        roller.addSuccessNumber(-3, "Encumbered 60%");

                        expect(roller.tags()[0]).to.deep.equal({
                            name: "Base Test roll",
                            value: 7,
                            title: undefined,
                        });
                    });

                    it("should move the target and tag it when the roll has no type tag", function () {
                        const roller = new HeroRoller().makeSuccessRoll(true, 10);

                        roller.addSuccessNumber(-3, "Encumbered 60%");

                        expect(roller.getSuccessValue()).to.equal(7);
                        expect(roller.tags()).to.deep.equal([{ value: -3, name: "Encumbered 60%", title: undefined }]);
                    });

                    it("should skip a falsy number without a tag", function () {
                        const roller = new HeroRoller().makeSuccessRoll(true, 10, "Base Test roll");

                        roller.addSuccessNumber(0, "Zero").addSuccessNumber(undefined, "Nothing");

                        expect(roller.getSuccessValue()).to.equal(10);
                        expect(roller.successTags()).to.deep.equal([]);
                    });

                    it("should throw for a roll that is not a success roll", function () {
                        const roller = new HeroRoller().makeNormalRoll();

                        expect(() => roller.addSuccessNumber(1, "Nope")).to.throw();
                    });

                    it("should order tags as type, success numbers, then dice formula terms", function () {
                        const roller = new HeroRoller()
                            .makeSuccessRoll(true, 10, "Base Test roll")
                            .addSuccessNumber(-3, "Encumbered 60%")
                            .addNumber(1, "AP penalty");

                        expect(roller.tags().map((tag) => tag.name)).to.deep.equal([
                            "Base Test roll",
                            "Encumbered 60%",
                            "AP penalty",
                        ]);
                    });

                    it("should survive clone with the added number and the running target", function () {
                        const roller = new HeroRoller().makeSuccessRoll(true, 10, "Base Test roll");

                        roller.addSuccessNumber(-3, "Encumbered 60%", "tip");

                        const postRoller = roller.clone();

                        expect(postRoller.getSuccessValue()).to.equal(7);
                        expect(postRoller.successTags()).to.deep.equal([
                            { value: -3, name: "Encumbered 60%", title: "tip" },
                        ]);
                    });
                });

                describe("serialize/deserialize", async function () {
                    it("should generate the same object when serialized and deserialized - success roll", async function () {
                        const roller = new HeroRoller()
                            .makeSuccessRoll()
                            .addDice(7)
                            .addNumber(7)
                            .addDiceMinus1(3)
                            .addHalfDice(2)
                            .addNumber(1);

                        await roller.roll();

                        const postRoller = roller.clone();

                        expect(roller.getSuccessTerms()).to.deep.equal(postRoller.getSuccessTerms());
                        expect(roller.getFormula()).to.equal(postRoller.getFormula());
                    });

                    it("should generate the same object when serialized and deserialized - killing roll", async function () {
                        const roller = new HeroRoller()
                            .makeKillingRoll(true, { d6Count: 6, d6Less1DieCount: 1, halfDieCount: 12, constant: 2 })
                            .addDice(7)
                            .addNumber(7)
                            .addDiceMinus1(3)
                            .addHalfDice(2)
                            .addNumber(1);

                        await roller.roll();

                        const postRoller = roller.clone();

                        expect(roller.getBaseTerms()).to.deep.equal(postRoller.getBaseTerms());
                        expect(roller.getStunMultiplier()).to.deep.equal(postRoller.getStunMultiplier());
                        expect(roller.getStunMultiplierDiceParts()).to.deep.equal(
                            postRoller.getStunMultiplierDiceParts(),
                        );
                        expect(roller.getFormula()).to.equal(postRoller.getFormula());
                    });

                    it("should be possible to roll after serialization/deserialization", async function () {
                        const roller = new HeroRoller()
                            .makeSuccessRoll()
                            .addDice(7)
                            .addNumber(7)
                            .addDiceMinus1(3)
                            .addHalfDice(2)
                            .addNumber(1);

                        const postRoller = roller.clone();

                        await postRoller.roll();

                        expect(roller.getSuccessTerms()).to.not.deep.equal(postRoller.getSuccessTerms());
                        expect(roller.getFormula()).to.not.equal(postRoller.getFormula());
                    });

                    it("should be possible to modify the roll type on a clone to easily get normal body from killing attacks", async function () {
                        const roller = new HeroRoller({}).makeKillingRoll().addDice(2);

                        await roller.roll();

                        const postRoller = await roller.cloneWhileModifyingType(HeroRoller.ROLL_TYPE.NORMAL);

                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.KILLING);
                        expect(postRoller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);

                        expect(roller.getFormula()).to.equal(postRoller.getFormula());

                        // Works for full dice terms only
                        function simplisticNormalBodyCalculation(value) {
                            if (value >= 6) return 2;
                            else if (value <= 1) return 0;
                            else return 1;
                        }
                        const origBodyTerms = roller.getBodyTerms();
                        expect(postRoller.getBodyTerms()).to.deep.equal(
                            origBodyTerms.map((term) => simplisticNormalBodyCalculation(term)),
                        );
                    });

                    it("should be possible to modify the roll type to the same type on a clone to get the same results as a clone", async function () {
                        const roller = new HeroRoller()
                            .makeNormalRoll()
                            .addDice(7)
                            .addNumber(7)
                            .addDiceMinus1(3)
                            .addHalfDice(2)
                            .addNumber(1);

                        await roller.roll();

                        const postRoller = await roller.cloneWhileModifyingType(HeroRoller.ROLL_TYPE.NORMAL);

                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);
                        expect(postRoller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);

                        expect(roller.getBaseTerms()).to.deep.equal(postRoller.getBaseTerms());
                        expect(roller.getFormula()).to.equal(postRoller.getFormula());
                    });

                    it("should be possible to modify the roll type to the same type on a clone to get the same results as a clone and roll afterwards", async function () {
                        const roller = new HeroRoller()
                            .makeNormalRoll()
                            .addDice(7)
                            .addNumber(7)
                            .addDiceMinus1(3)
                            .addHalfDice(2)
                            .addNumber(1);

                        const postRoller = await roller.cloneWhileModifyingType(HeroRoller.ROLL_TYPE.NORMAL);

                        expect(roller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);
                        expect(postRoller._type).to.equal(HeroRoller.ROLL_TYPE.NORMAL);

                        await postRoller.roll();

                        expect(roller.getBaseTerms()).to.not.deep.equal(postRoller.getBaseTerms());
                        expect(roller.getFormula()).to.not.equal(postRoller.getFormula());
                    });
                });

                describe("degenerate rolling", function () {
                    it("should work with no terms and get a 0 roll", async function () {
                        const roller = new HeroRoller();

                        await roller.roll();

                        expect(roller.getBaseTotal()).to.equal(0);
                    });
                });

                describe("Basic roll", function () {
                    it("should throw if requesting inappropriate pieces of information", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addNumber(1);

                        // Basic dice don't use STUN multipliers
                        expect(function addStunMultiplier_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(0);
                        }).to.not.throw();
                        expect(function addStunMultiplier() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(1);
                        }).to.throw();

                        // No hit locations for basic dice
                        expect(function addToHitLocation_false() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(false);
                        }).to.not.throw();
                        expect(function addToHitLocation() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(true);
                        }).to.throw();

                        // Basic dice don't do BODY
                        expect(function modifyToDoBody_false() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(false);
                        }).to.not.throw();
                        expect(function modifyToDoBody() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(true);
                        }).to.throw();

                        await roller.roll();

                        expect(function () {
                            return roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            return roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            return roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should handle a 1 pip equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addNumber(1);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([1]);
                        expect(roller.getSuccessTotal()).to.equal(1);
                    });

                    it("should take a 1 term, 1 die equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addDice(1);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0]]);
                        expect(roller.getSuccessTotal()).to.equal(TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should take a 2 term, 1 die equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addDice(1).addNumber(1);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0], 1]);
                        expect(roller.getSuccessTotal()).to.equal(TestRollMock.DieClass.rollArray[0] + 1);
                    });

                    it("should take a typical attack roll equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeSuccessRoll()
                            .addNumber(11)
                            .addNumber(9)
                            .addNumber(-2)
                            .addNumber(-2)
                            .addNumber(3)
                            .addDice(-3);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([
                            11,
                            9,
                            -2,
                            -2,
                            3,
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getSuccessTotal()).deep.to.equal(19 - 3 * TestRollMock.DieClass.rollArray[0]);
                    });
                });

                describe("Success roll", function () {
                    it("should throw if requesting inappropriate pieces of information", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addNumber(1);

                        // Success dice don't use STUN multipliers
                        expect(function addStunMultiplier_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(0);
                        }).to.not.throw();
                        expect(function addStunMultiplier() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(1);
                        }).to.throw();

                        // No hit locations for success dice
                        expect(function addToHitLocation_false() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(false);
                        }).to.not.throw();
                        expect(function addToHitLocation() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(true);
                        }).to.throw();

                        // Success dice don't do BODY
                        expect(function modifyToDoBody_false() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(false);
                        }).to.not.throw();
                        expect(function modifyToDoBody() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(true);
                        }).to.throw();

                        await roller.roll();

                        expect(function () {
                            return roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            return roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            return roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should handle a 1 pip equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addNumber(1);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([1]);
                        expect(roller.getSuccessTotal()).to.equal(1);
                    });

                    it("should take a 1 term, 1 die equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addDice(1);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0]]);
                        expect(roller.getSuccessTotal()).to.equal(TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should take a 2 term, 1 die equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addDice(1).addNumber(1);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0], 1]);
                        expect(roller.getSuccessTotal()).to.equal(TestRollMock.DieClass.rollArray[0] + 1);
                    });

                    it("should take a typical attack roll equation", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeSuccessRoll()
                            .addNumber(11)
                            .addNumber(9)
                            .addNumber(-2)
                            .addNumber(-2)
                            .addNumber(3)
                            .addDice(-3);

                        await roller.roll();

                        expect(roller.getSuccessTerms()).deep.to.equal([
                            11,
                            9,
                            -2,
                            -2,
                            3,
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getSuccessTotal()).deep.to.equal(19 - 3 * TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should allow auto success determination of true without specific value set", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getAutoSuccess()).to.equal(true);
                    });

                    it("should allow auto success determination of false without specific value set", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getAutoSuccess()).to.equal(false);
                    });

                    it("should allow auto success determination of true", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll(true, 11).addDice(3);

                        await roller.roll();

                        expect(roller.getAutoSuccess()).to.equal(true);
                    });

                    it("should allow auto success determination of false", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeSuccessRoll(true, 11).addDice(3);

                        await roller.roll();

                        expect(roller.getAutoSuccess()).to.equal(false);
                    });

                    it("should allow auto success determination of true in roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeSuccessRoll(true, 11)
                            .addNumber(11)
                            .addDice(-3);

                        await roller.roll();

                        expect(roller.getSuccess()).to.equal(true);
                    });

                    it("should allow auto success determination of false in roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeSuccessRoll(true, 11)
                            .addNumber(11)
                            .addDice(-3);

                        await roller.roll();

                        expect(roller.getSuccess()).to.equal(false);
                    });

                    it("should allow a more complex success determination of true (just making it)", async function () {
                        const TestRollMock = Roll3Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeSuccessRoll(true, 9)
                            .addNumber(18)
                            .addDice(-3);

                        await roller.roll();

                        expect(roller.getSuccess()).to.equal(true);
                    });

                    it("should allow a more complex success determination of true (just failing it)", async function () {
                        const TestRollMock = Roll3Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeSuccessRoll(true, 9)
                            .addNumber(19)
                            .addDice(-3);

                        await roller.roll();

                        expect(roller.getSuccess()).to.equal(false);
                    });
                });

                describe("Normal roll", function () {
                    it("should throw if requesting inappropriate pieces of information", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addNumber(1);

                        await roller.roll();

                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            return roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should handle a 1 pip equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addNumber(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([1]);
                        expect(roller.getStunTotal()).deep.to.equal(1);

                        expect(roller.getBodyTerms()).deep.to.equal([0]);
                        expect(roller.getBodyTotal()).deep.to.equal(0);
                    });

                    it("should handle a -1 pip equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addNumber(-1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([-1]);
                        expect(roller.getStunTotal()).deep.to.equal(-1);

                        expect(roller.getBodyTerms()).deep.to.equal([0]);
                        expect(roller.getBodyTotal()).deep.to.equal(0);
                    });

                    it("should handle a 1 die equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0]]);
                        expect(roller.getStunTotal()).deep.to.equal(TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getBodyTerms()).deep.to.equal([2]);
                        expect(roller.getBodyTotal()).deep.to.equal(2);
                    });

                    it("should handle a minus 1 die equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(-1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([-TestRollMock.DieClass.rollArray[0]]);
                        expect(roller.getStunTotal()).deep.to.equal(-TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getBodyTerms()).deep.to.equal([-2]);
                        expect(roller.getBodyTotal()).deep.to.equal(-2);
                    });

                    it("should handle a 1 die minus 1 equation (roll 6)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDiceMinus1(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0] - 1]);
                        expect(roller.getStunTotal()).deep.to.equal(TestRollMock.DieClass.rollArray[0] - 1);

                        expect(roller.getBodyTerms()).deep.to.equal([1]);
                        expect(roller.getBodyTotal()).deep.to.equal(1);
                    });

                    it("should handle a 1 die minus 1 equation (roll 2)", async function () {
                        const TestRollMock = Roll2Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDiceMinus1(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0] - 1]);
                        expect(roller.getStunTotal()).deep.to.equal(TestRollMock.DieClass.rollArray[0] - 1);

                        expect(roller.getBodyTerms()).deep.to.equal([0]);
                        expect(roller.getBodyTotal()).deep.to.equal(0);
                    });

                    it("should handle a minus (1 die minus 1) equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDiceMinus1(-1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([-1 * (TestRollMock.DieClass.rollArray[0] - 1)]);
                        expect(roller.getStunTotal()).deep.to.equal(-1 * (TestRollMock.DieClass.rollArray[0] - 1));

                        expect(roller.getBodyTerms()).deep.to.equal([-1]);
                        expect(roller.getBodyTotal()).deep.to.equal(-1);
                    });

                    it("should handle a multiple dice equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getBodyTerms()).deep.to.equal([2, 2, 2]);
                        expect(roller.getBodyTotal()).deep.to.equal(6);
                    });

                    it("should handle a multiple negative dice equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(-3);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(-3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getBodyTerms()).deep.to.equal([-2, -2, -2]);
                        expect(roller.getBodyTotal()).deep.to.equal(-6);
                    });

                    it("should calculate BODY correctly for a half die with a roll of 3", async function () {
                        const TestRollMock = Roll3Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(1).addHalfDice(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            TestRollMock.DieClass.rollArray[0] + Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getBodyTerms()).deep.to.equal([1, 0]);
                        expect(roller.getBodyTotal()).deep.to.equal(1);
                    });

                    it("should handle a multiple dice and a half die equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(3).addHalfDice(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * TestRollMock.DieClass.rollArray[0] + Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getBodyTerms()).deep.to.equal([2, 2, 2, 1]);
                        expect(roller.getBodyTotal()).deep.to.equal(7);
                    });

                    it("should handle a multiple dice and a 1 equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(3).addNumber(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * TestRollMock.DieClass.rollArray[0] + 1);

                        expect(roller.getBodyTerms()).deep.to.equal([2, 2, 2, 0]);
                        expect(roller.getBodyTotal()).deep.to.equal(6);
                    });

                    it("should handle a multiple dice and a die minus 1 equation", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(3).addDiceMinus1(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0] - 1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * TestRollMock.DieClass.rollArray[0] + TestRollMock.DieClass.rollArray[0] - 1,
                        );

                        expect(roller.getBodyTerms()).deep.to.equal([2, 2, 2, 1]);
                        expect(roller.getBodyTotal()).deep.to.equal(7);
                    });

                    it("should handle a standard effect full roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .modifyToStandardEffect()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL,
                            1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * HeroRoller.STANDARD_EFFECT_DIE_ROLL + HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL + 1,
                        );

                        expect(roller.getBodyTerms()).deep.to.equal([1, 1, 1, 0, 0]);
                        expect(roller.getBodyTotal()).deep.to.equal(3);
                    });

                    it("should handle a standard effect d6 - 1 roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .modifyToStandardEffect()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * HeroRoller.STANDARD_EFFECT_DIE_ROLL + HeroRoller.STANDARD_EFFECT_DIE_ROLL + 1,
                        );

                        expect(roller.getBodyTerms()).deep.to.equal([1, 1, 1, 1, 0]);
                        expect(roller.getBodyTotal()).deep.to.equal(4);
                    });

                    it("should work with hit locations and not apply standard effect", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .modifyToStandardEffect()
                            .addToHitLocation()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        // Should be no difference in BODY and STUN from roll (be standard effect)
                        expect(roller.getStunTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * HeroRoller.STANDARD_EFFECT_DIE_ROLL + HeroRoller.STANDARD_EFFECT_DIE_ROLL + 1,
                        );

                        expect(roller.getBodyTerms()).deep.to.equal([1, 1, 1, 1, 0]);
                        expect(roller.getBodyTotal()).deep.to.equal(4);

                        // But we should be able to get a hit location that is not
                        // determined by standard effect.
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 18,
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should work with hit locations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .addToHitLocation()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        // But we should be able to get a hit location that is not
                        // determined by standard effect.
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Head",
                            side: "none",
                            fullName: "Head",
                            num: 3,
                            stunMultiplier: 2,
                            bodyMultiplier: 2,
                        });
                    });

                    it('should work with a "none" hit locations', async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .addToHitLocation(true, "none")
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        // But we should be able to get a hit location that is not
                        // determined by standard effect.
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Head",
                            side: "none",
                            fullName: "Head",
                            num: 3,
                            stunMultiplier: 2,
                            bodyMultiplier: 2,
                        });
                    });

                    it("should work with a guaranteed hit location", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .addToHitLocation(true, "Foot", false, "ignore me", true, 17)
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        // But we should be able to get a hit location that is not
                        // determined by standard effect.
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 17, // Foot is either 17 or 18. The test code above chooses 17.
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should work with a guaranteed hit location but no hit side", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .addToHitLocation(true, "Foot", false, "ignore me", true, 18)
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        // But we should be able to get a hit location that is not
                        // determined by standard effect.
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 18, // Foot is either 17 or 18. The test code above chooses 18.
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should work with a guaranteed hit location and hit side", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .addToHitLocation(true, "Foot", true, "Right", true, 17)
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        // But we should be able to get a hit location that is not
                        // determined by standard effect.
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "Right",
                            fullName: "Right Foot",
                            num: 17, // Foot is either 17 or 18. The test code above chooses 17.
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should work in the presence of an explosion modifier", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).deep.to.equal([1, 2, 3, 3, 1]);
                        expect(roller.getStunTotal()).deep.to.equal(10);

                        roller.removeNHighestRankTerms(2);

                        expect(roller.getStunTerms()).deep.to.equal([2, 1, 1]);
                        expect(roller.getStunTotal()).deep.to.equal(4);
                    });

                    it("should work with damage reduction that doesn't remove all DC", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(5);

                        await roller.roll();

                        roller.removeNDC(4);

                        expect(roller.getStunTerms()).to.deep.equal([1]);
                        expect(roller.getStunTotal()).to.deep.equal(1);

                        expect(roller.getBodyTerms()).to.deep.equal([0]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("1d6");
                    });

                    it("should work with damage reduction that removes all DC", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(5);

                        await roller.roll();

                        roller.removeNDC(5);

                        expect(roller.getStunTerms()).to.deep.equal([]);
                        expect(roller.getStunTotal()).to.deep.equal(0);

                        expect(roller.getBodyTerms()).to.deep.equal([]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("");
                    });

                    it("should work with damage reduction that removes more than all DC", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(5);

                        await roller.roll();

                        roller.removeNDC(8);

                        expect(roller.getStunTerms()).to.deep.equal([]);
                        expect(roller.getStunTotal()).to.deep.equal(0);

                        expect(roller.getBodyTerms()).to.deep.equal([]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("");
                    });

                    it("should work with damage reduction that removes some DC but leaves partial DC", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(5).addNumber(1);

                        await roller.roll();

                        roller.removeNDC(5);

                        expect(roller.getStunTerms()).to.deep.equal([1]);
                        expect(roller.getStunTotal()).to.deep.equal(1);

                        expect(roller.getBodyTerms()).to.deep.equal([0]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("1");
                    });

                    it("should work with damage reduction that removes some DC but leaves partial DC", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addDice(5).addHalfDice(1);

                        await roller.roll();

                        roller.removeNDC(5);

                        expect(roller.getStunTerms()).to.deep.equal([1]);
                        expect(roller.getStunTotal()).to.deep.equal(1);

                        expect(roller.getBodyTerms()).to.deep.equal([0]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("½d6");
                    });

                    it("should work with damage reduction that removes some DC but leaves partial DC when partial comes first", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeNormalRoll().addHalfDice(1).addDice(5);

                        await roller.roll();

                        roller.removeNDC(5);

                        expect(roller.getStunTerms()).to.deep.equal([1]);
                        expect(roller.getStunTotal()).to.deep.equal(1);

                        expect(roller.getBodyTerms()).to.deep.equal([0]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("½d6");
                    });

                    it("should support STUN only", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeNormalRoll()
                            .modifyToDoNoBody()
                            .addHalfDice(1)
                            .addDice(2)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunTerms()).to.deep.equal([3, 6, 6, 1]);
                        expect(roller.getStunTotal()).to.deep.equal(16);

                        expect(roller.getBodyTerms()).to.deep.equal([0, 0, 0, 0]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("½d6 + 2d6 + 1");
                    });
                });

                describe("Killing roll", function () {
                    it("should throw if requesting inappropriate pieces of information", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addNumber(1);

                        await roller.roll();

                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should calculate the default stun multiplier correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);
                    });

                    it("should not calculate the default stun multiplier correctly for 5e in reverse order", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true) // This locks in the multipler as a 6e
                            .modifyTo5e(true)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.not.equal(TestRollMock.DieClass.rollArray[0] - 1);
                    });

                    it("should calculate default stun multiplier correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));
                    });

                    it("should calculate default stun multiplier correctly for 6e in reverse order", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .modifyTo5e(false)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));
                    });

                    it("should calculate a stun multiplier with no parts correctly for 5e as a minimum 1", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(1);
                    });

                    it("should calculate a stun multiplier with a const (1) correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 1,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(1);
                    });

                    it("should calculate a stun multiplier with a fixed const correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 66,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(66);
                    });

                    it("should calculate a stun multiplier with a half die correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 1,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] / 2);
                    });

                    it("should calculate a stun multiplier with a die minus a pip correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 1,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);
                    });

                    it("should calculate a stun multiplier with a die correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should calculate a multipart stun multiplier with a die and constant correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 1,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] + 1);
                    });

                    it("should calculate a multipart stun multiplier with a die and half die correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 1,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(
                            TestRollMock.DieClass.rollArray[0] + TestRollMock.DieClass.rollArray[0] / 2,
                        );
                    });

                    it("should calculate a multipart stun multiplier with a die and die minus 1 correctly for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 0,
                                d6Less1DieCount: 1,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(
                            TestRollMock.DieClass.rollArray[0] + (TestRollMock.DieClass.rollArray[0] - 1),
                        );
                    });

                    it("should calculate a stun multiplier with no parts correctly for 6e as a minimum 1", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(1);
                    });

                    it("should calculate a stun multiplier with a const (1) correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 1,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(1);
                    });

                    it("should calculate a stun multiplier with a fixed const correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 66,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(66);
                    });

                    it("should calculate a stun multiplier with a half die correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 1,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] / 2);
                    });

                    it("should calculate a stun multiplier with a die minus a pip correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 0,
                                halfDieCount: 0,
                                d6Less1DieCount: 1,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);
                    });

                    it("should calculate a stun multiplier with a die correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should calculate a multipart stun multiplier with a die and constant correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 0,
                                d6Less1DieCount: 0,
                                constant: 1,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] + 1);
                    });

                    it("should calculate a multipart stun multiplier with a die and half die correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 1,
                                d6Less1DieCount: 0,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(
                            TestRollMock.DieClass.rollArray[0] + TestRollMock.DieClass.rollArray[0] / 2,
                        );
                    });

                    it("should calculate a multipart stun multiplier with a die and die minus 1 correctly for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true, {
                                d6Count: 1,
                                halfDieCount: 0,
                                d6Less1DieCount: 1,
                                constant: 0,
                            })
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getStunMultiplier()).to.equal(
                            TestRollMock.DieClass.rollArray[0] + (TestRollMock.DieClass.rollArray[0] - 1),
                        );
                    });

                    it("should handle a pip", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([1]);
                        expect(roller.getBodyTotal()).to.equal(1);

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);

                        expect(roller.getStunTerms()).deep.to.equal([1 * (TestRollMock.DieClass.rollArray[0] - 1)]);
                        expect(roller.getStunTotal()).deep.to.equal(1 * (TestRollMock.DieClass.rollArray[0] - 1));
                    });

                    it("should handle a half die", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addHalfDice(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getBodyTotal()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunMultiplier()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunTerms()).deep.to.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );
                    });

                    it("should handle a die", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addDice(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0]]);
                        expect(roller.getBodyTotal()).to.equal(TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1),
                        );
                    });

                    it("should handle a die less a pip", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDiceMinus1(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0] - 1]);
                        expect(roller.getBodyTotal()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);

                        expect(roller.getStunMultiplier()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunTerms()).deep.to.equal([
                            (TestRollMock.DieClass.rollArray[0] - 1) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            (TestRollMock.DieClass.rollArray[0] - 1) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );
                    });

                    it("should handle a die plus a pip", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([TestRollMock.DieClass.rollArray[0], 1]);
                        expect(roller.getBodyTotal()).to.equal(TestRollMock.DieClass.rollArray[0] + 1);

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1);

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1),
                            1 * (TestRollMock.DieClass.rollArray[0] - 1),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(roller.getBodyTotal() * roller.getStunMultiplier());
                    });

                    it("should handle multiple dice", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                            TestRollMock.DieClass.rollArray[0] * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                            TestRollMock.DieClass.rollArray[0] * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * TestRollMock.DieClass.rollArray[0] * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );
                    });

                    it("should handle multiple dice with increased stun multiplier", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addStunMultiplier(7)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) + 7,
                        );

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] *
                                (Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) + 7),
                            TestRollMock.DieClass.rollArray[0] *
                                (Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) + 7),
                            TestRollMock.DieClass.rollArray[0] *
                                (Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) + 7),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 *
                                TestRollMock.DieClass.rollArray[0] *
                                (Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) + 7),
                        );
                    });

                    it("should handle multiple dice with decreased stun multiplier", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addStunMultiplier(-1)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(
                            Math.max(1, Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) - 1),
                        );

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] *
                                Math.max(1, Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) - 1),
                            TestRollMock.DieClass.rollArray[0] *
                                Math.max(1, Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) - 1),
                            TestRollMock.DieClass.rollArray[0] *
                                Math.max(1, Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) - 1),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 *
                                TestRollMock.DieClass.rollArray[0] *
                                Math.max(1, Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) - 1),
                        );
                    });

                    it("should clamp decreased stun multiplier at 2 levels (which means always 1 STUNx) for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addStunMultiplier(-2)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(1);

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * 1,
                            TestRollMock.DieClass.rollArray[0] * 1,
                            TestRollMock.DieClass.rollArray[0] * 1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * TestRollMock.DieClass.rollArray[0] * 1);
                    });

                    it("should clamp decreased stun multiplier at 2 levels (which means always 1 STUNx) for 6e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addStunMultiplier(-3)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(1);

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * 1,
                            TestRollMock.DieClass.rollArray[0] * 1,
                            TestRollMock.DieClass.rollArray[0] * 1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * TestRollMock.DieClass.rollArray[0] * 1);
                    });

                    it("should support decreased stun multiplier at 1 level for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addStunMultiplier(-1)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(TestRollMock.DieClass.rollArray[0] - 1 - 1);

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1 - 1),
                            TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1 - 1),
                            TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1 - 1),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * TestRollMock.DieClass.rollArray[0] * (TestRollMock.DieClass.rollArray[0] - 1 - 1),
                        );
                    });

                    it("should clamp decreased stun multiplier at 4 levels (which means always 1 STUNx) for 5e", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .addStunMultiplier(-5)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.equal(1);

                        expect(roller.getStunTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0] * 1,
                            TestRollMock.DieClass.rollArray[0] * 1,
                            TestRollMock.DieClass.rollArray[0] * 1,
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * TestRollMock.DieClass.rollArray[0] * 1);
                    });

                    it("should handle a standard effect full roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(true)
                            .makeKillingRoll(true)
                            .modifyToStandardEffect()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL,
                            1,
                        ]);
                        expect(roller.getBodyTotal()).to.equal(
                            3 * HeroRoller.STANDARD_EFFECT_DIE_ROLL + HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL + 1,
                        );

                        // The STUN multiplier is not subject to the standard effect rule!
                        expect(roller.getStunMultiplier()).to.equal(
                            Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                        );

                        expect(roller.getStunTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                            HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL *
                                Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                            1 * Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 *
                                HeroRoller.STANDARD_EFFECT_DIE_ROLL *
                                Math.max(1, TestRollMock.DieClass.rollArray[0] - 1) +
                                HeroRoller.STANDARD_EFFECT_HALF_DIE_ROLL *
                                    Math.max(1, TestRollMock.DieClass.rollArray[0] - 1) +
                                1 * Math.max(1, TestRollMock.DieClass.rollArray[0] - 1),
                        );
                    });

                    it("should handle a standard effect d6 - 1 roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .modifyToStandardEffect()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL,
                            1,
                        ]);
                        expect(roller.getBodyTotal()).to.equal(
                            3 * HeroRoller.STANDARD_EFFECT_DIE_ROLL + 1 * HeroRoller.STANDARD_EFFECT_DIE_ROLL + 1,
                        );

                        // The STUN multiplier is not subject to the standard effect rule!
                        expect(roller.getStunMultiplier()).to.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunTerms()).deep.to.equal([
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                            HeroRoller.STANDARD_EFFECT_DIE_ROLL * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                            1 * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 *
                                HeroRoller.STANDARD_EFFECT_DIE_ROLL *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) +
                                1 *
                                    HeroRoller.STANDARD_EFFECT_DIE_ROLL *
                                    Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) +
                                1 * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );
                    });

                    it("should use hit location and not stun multiplier with killing attacks", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addToHitLocation(1)
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(function () {
                            return roller.getStunMultiplier();
                        }).to.throw();

                        expect(roller.getStunTerms()).deep.to.equal([
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * 1 * TestRollMock.DieClass.rollArray[0]);

                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 18,
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should use hit location with increased stun multiplier with killing attacks", async function () {
                        const TestRollMock = Roll6Mock;
                        const increasedStunMultiplier = 7;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addStunMultiplier(increasedStunMultiplier)
                            .addToHitLocation()
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(function () {
                            return roller.getStunMultiplier();
                        }).to.throw();

                        expect(roller.getStunTerms()).deep.to.equal([
                            (1 + increasedStunMultiplier) * TestRollMock.DieClass.rollArray[0],
                            (1 + increasedStunMultiplier) * TestRollMock.DieClass.rollArray[0],
                            (1 + increasedStunMultiplier) * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(
                            3 * (1 + increasedStunMultiplier) * TestRollMock.DieClass.rollArray[0],
                        );
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 18,
                            stunMultiplier: 8,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should use hit location with decreased stun multiplier (floor 1) with killing attacks", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addStunMultiplier(-1)
                            .addToHitLocation()
                            .addDice(3);

                        await roller.roll();

                        expect(roller.getBodyTerms()).deep.to.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);

                        expect(function () {
                            return roller.getStunMultiplier();
                        }).to.throw();

                        expect(roller.getStunTerms()).deep.to.equal([
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).deep.to.equal(3 * 1 * TestRollMock.DieClass.rollArray[0]);
                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 18,
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should handle hit locations (roll 6) with killing attacks", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addToHitLocation()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Foot",
                            side: "none",
                            fullName: "Foot",
                            num: 18,
                            stunMultiplier: 1,
                            bodyMultiplier: 0.5,
                        });
                    });

                    it("should handle hit locations (roll 1) with killing attacks", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addToHitLocation()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        const hitLocation = roller.getHitLocation();
                        expect(hitLocation).to.deep.equal({
                            name: "Head",
                            side: "none",
                            fullName: "Head",
                            num: 3,
                            stunMultiplier: 5,
                            bodyMultiplier: 2,
                        });
                    });

                    it("should work with damage reduction that does not remove all DC by whole dice", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(3);

                        await roller.roll();

                        // Remove 3 DC/1 die
                        roller.removeNDC(3);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.deep.equal(1);

                        expect(roller.getStunTerms()).to.deep.equal([
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getFormula()).to.equal("2d6");
                    });

                    it("should work with damage reduction that removes 2 DC (1/2d6) when it exists", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(2).addHalfDice(1);

                        await roller.roll();

                        // Remove 2 DC/ a 1/2 d6
                        roller.removeNDC(2);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.deep.equal(1);

                        expect(roller.getStunTerms()).to.deep.equal([
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getFormula()).to.equal("2d6");
                    });

                    it("should work with damage reduction that removes 2 DC (1d6-1) when it exists", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addDice(2)
                            .addDiceMinus1(1);

                        await roller.roll();

                        // Remove 2 DC/ a 1d6-1 term
                        roller.removeNDC(2);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.deep.equal(1);

                        expect(roller.getStunTerms()).to.deep.equal([
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getFormula()).to.equal("2d6");
                    });

                    it("should work with damage reduction that removes 1 DC (+1) when it exists", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(2).addNumber(1);

                        await roller.roll();

                        // Remove 1 DC/ a +1 pip term
                        roller.removeNDC(1);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getStunMultiplier()).to.deep.equal(1);

                        expect(roller.getStunTerms()).to.deep.equal([
                            1 * TestRollMock.DieClass.rollArray[0],
                            1 * TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(2 * TestRollMock.DieClass.rollArray[0]);

                        expect(roller.getFormula()).to.equal("2d6");
                    });

                    it("should work with damage reduction that removes 1 DC when it doesn't exist as a unique term (1)", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(1);

                        await roller.roll();

                        // Remove 1 DC to a 1/2 die term
                        roller.removeNDC(1);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunMultiplier()).to.deep.equal(1);

                        expect(roller.getStunTerms()).to.deep.equal([
                            1 * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(
                            1 * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getFormula()).to.equal("½d6");
                    });

                    it("should work with damage reduction that removes 1 DC when it doesn't exist as a unique term (6)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(1);

                        await roller.roll();

                        // Remove 1 DC to a 1/2 die term
                        roller.removeNDC(1);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(Math.ceil(TestRollMock.DieClass.rollArray[0] / 2));

                        expect(roller.getStunMultiplier()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getStunTerms()).to.deep.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getFormula()).to.equal("½d6");
                    });

                    it("should work with damage reduction that removes 2 DC when it doesn't exist as a unique term (1", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(1);

                        await roller.roll();

                        // Remove 2 DC to a +1 pip term
                        roller.removeNDC(2);

                        expect(roller.getBodyTerms()).to.deep.equal([1]);
                        expect(roller.getBodyTotal()).to.deep.equal(1);

                        expect(roller.getStunMultiplier()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getStunTerms()).to.deep.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) * 1,
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) * 1,
                        );

                        expect(roller.getFormula()).to.equal("1");
                    });

                    it("should work with damage reduction that removes 2 DC when it doesn't exist as a unique term (6)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(1);

                        await roller.roll();

                        // Remove 2 DC to a +1 pip term
                        roller.removeNDC(2);

                        expect(roller.getBodyTerms()).to.deep.equal([1]);
                        expect(roller.getBodyTotal()).to.deep.equal(1);

                        expect(roller.getStunMultiplier()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getStunTerms()).to.deep.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) * 1,
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) * 1,
                        );

                        expect(roller.getFormula()).to.equal("1");
                    });

                    it("should work with damage reduction that removes 4 DC when it doesn't exist as a unique term (6)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeKillingRoll(true).addDice(3);

                        await roller.roll();

                        // Remove 4 DC to a 1 1/2 d6
                        roller.removeNDC(4);

                        expect(roller.getBodyTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getBodyTotal()).to.deep.equal(
                            TestRollMock.DieClass.rollArray[0] + Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getStunMultiplier()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getStunTerms()).to.deep.equal([
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) * TestRollMock.DieClass.rollArray[0],
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) *
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getStunTotal()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) * TestRollMock.DieClass.rollArray[0] +
                                Math.ceil(TestRollMock.DieClass.rollArray[0] / 2) *
                                    Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getFormula()).to.equal("1d6 + ½d6");
                    });

                    it("should work with damage reduction that removes 4 DC when it doesn't that many DC", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeKillingRoll(true)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        // Remove 4 DC from a 3 DC should be empty
                        roller.removeNDC(4);

                        expect(roller.getBodyTerms()).to.deep.equal([]);
                        expect(roller.getBodyTotal()).to.deep.equal(0);

                        expect(roller.getStunMultiplier()).to.deep.equal(
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );

                        expect(roller.getStunTerms()).to.deep.equal([]);
                        expect(roller.getStunTotal()).to.deep.equal(0);

                        expect(roller.getFormula()).to.equal("");
                    });
                });

                describe("Adjustment roll", function () {
                    it("should throw if asking for inappropriate interpretations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeAdjustmentRoll()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should return the rolled active points for a lowest roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeAdjustmentRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getAdjustmentTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getAdjustmentTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should return the rolled active points for a highest roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeAdjustmentRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getAdjustmentTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                        ]);
                        expect(roller.getAdjustmentTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0]);
                    });

                    it("should return the rolled active points for a multi term roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeAdjustmentRoll().addDice(3).addHalfDice(1);

                        await roller.roll();

                        expect(roller.getAdjustmentTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        ]);
                        expect(roller.getAdjustmentTotal()).to.equal(
                            3 * TestRollMock.DieClass.rollArray[0] +
                                1 * Math.ceil(TestRollMock.DieClass.rollArray[0] / 2),
                        );
                    });

                    it("should return the rolled active points for a multi term roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeAdjustmentRoll().addDice(3).addNumber(1);

                        await roller.roll();

                        expect(roller.getAdjustmentTerms()).to.deep.equal([
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            TestRollMock.DieClass.rollArray[0],
                            1,
                        ]);
                        expect(roller.getAdjustmentTotal()).to.equal(3 * TestRollMock.DieClass.rollArray[0] + 1 * 1);
                    });

                    it("should return the rolled active points for a negative term roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeAdjustmentRoll().addDice(-3).addNumber(1);

                        await roller.roll();

                        expect(roller.getAdjustmentTerms()).to.deep.equal([
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                            -TestRollMock.DieClass.rollArray[0],
                            1,
                        ]);
                        expect(roller.getAdjustmentTotal()).to.equal(-3 * TestRollMock.DieClass.rollArray[0] + 1 * 1);
                    });
                });

                describe("Flash roll", function () {
                    it("should throw if asking for inappropriate interpretations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeFlashRoll()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should return the rolled active points for a lowest roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeFlashRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([0, 0, 0]);
                        expect(roller.getFlashTotal()).to.equal(3 * 0);
                    });

                    it("should return the rolled active points for a highest roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeFlashRoll().addDice(3);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([2, 2, 2]);
                        expect(roller.getFlashTotal()).to.equal(3 * 2);
                    });

                    it("should return the rolled active points for a negative term roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeFlashRoll()
                            .addDice(-3)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([-2, -2, -2, 1, 0]);
                        expect(roller.getFlashTotal()).to.equal(-3 * 2 + 1 * 1 + 1 * 0);
                    });

                    it("should return the rolled active points for a multi term roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeFlashRoll().addDice(3).addHalfDice(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([0, 0, 0, 0]);
                        expect(roller.getFlashTotal()).to.equal(3 * 0 + 1 * 0);
                    });

                    it("should return the rolled active points for a multi term roll", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeFlashRoll().addDice(3).addNumber(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([0, 0, 0, 0]);
                        expect(roller.getFlashTotal()).to.equal(3 * 0 + 1 * 0);
                    });

                    it("should return the rolled active points for a multi term roll", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeFlashRoll()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([2, 2, 2, 1, 0]);
                        expect(roller.getFlashTotal()).to.equal(3 * 2 + 1 * 1 + 1 * 0);
                    });

                    it("should correctly handle half dice for 5e with a 6", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeFlashRoll().addHalfDice(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([1]);
                        expect(roller.getFlashTotal()).to.equal(1);
                    });

                    it("should correctly handle half dice for 5e with a 5", async function () {
                        const TestRollMock = Roll5Mock;

                        const roller = new HeroRoller({}, TestRollMock).modifyTo5e(true).makeFlashRoll().addHalfDice(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([0]);
                        expect(roller.getFlashTotal()).to.equal(0);
                    });

                    it("should correctly handle half dice for 6e with a 5", async function () {
                        const TestRollMock = Roll5Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .modifyTo5e(false)
                            .makeFlashRoll()
                            .addHalfDice(1);

                        await roller.roll();

                        expect(roller.getFlashTerms()).to.deep.equal([1]);
                        expect(roller.getFlashTotal()).to.equal(1);
                    });
                });

                describe("Entangle roll", async function () {
                    it("should throw if asking for inappropriate interpretations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEntangleRoll()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should support body calculations for a roll of 1", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEntangleRoll()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getEntangleTerms()).to.deep.equal([0, 0, 0, 0, 1]);
                        expect(roller.getEntangleTotal()).to.equal(1);
                    });

                    it("should support body calculations for a roll of 3", async function () {
                        const TestRollMock = Roll3Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEntangleRoll()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(roller.getEntangleTerms()).to.deep.equal([1, 1, 1, 0, 1]);
                        expect(roller.getEntangleTotal()).to.equal(4);
                    });

                    it("should support body calculations for a roll of 6", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEntangleRoll()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(3);

                        await roller.roll();

                        expect(roller.getEntangleTerms()).to.deep.equal([2, 2, 2, 1, 3]);
                        expect(roller.getEntangleTotal()).to.equal(10);
                    });

                    it("should support body calculations for a roll of negative 6", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEntangleRoll()
                            .addDice(-3)
                            .addHalfDice(1)
                            .addNumber(3);

                        await roller.roll();

                        expect(roller.getEntangleTerms()).to.deep.equal([-2, -2, -2, 1, 3]);
                        expect(roller.getEntangleTotal()).to.equal(-2);
                    });

                    it("should render when hit locations were requested", async function () {
                        const TestRollMock = Roll1Mock;

                        // Grab maneuvers roll as entangle with hit locations enabled; the
                        // tooltip has no location sub-roller to show and must not try
                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEntangleRoll()
                            .addToHitLocation(true, "none")
                            .addDice(3);

                        await roller.roll();

                        const html = await roller.render("Grab");
                        expect(html).to.be.a("string");
                        expect(html).to.not.include("Hit Location");
                    });
                });

                describe("Effect roll", async function () {
                    it("should throw if asking for inappropriate interpretations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEffectRoll()
                            .addDice(3)
                            .addDiceMinus1(1)
                            .addNumber(1);

                        await roller.roll();

                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                    });

                    it("should support calculations for a roll of 1", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEffectRoll()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(3);

                        await roller.roll();

                        expect(roller.getEffectTerms()).to.deep.equal([1, 1, 1, 1, 3]);
                        expect(roller.getEffectTotal()).to.equal(7);
                    });

                    it("should support calculations for a roll of 6", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEffectRoll()
                            .addDice(3)
                            .addHalfDice(1)
                            .addNumber(3);

                        await roller.roll();

                        expect(roller.getEffectTerms()).to.deep.equal([6, 6, 6, 3, 3]);
                        expect(roller.getEffectTotal()).to.equal(24);
                    });
                });

                describe("Luck roll", async function () {
                    it("should throw if asking for inappropriate interpretations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeLuckRoll().addDice(3);

                        // Should not be able to use any other term types other than addDice for a Luck roll.
                        expect(function addDiceMinus1_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addDiceMinus1(0);
                        }).to.not.throw();
                        expect(function addDiceMinus1() {
                            const tempRoller = roller.clone();
                            tempRoller.addDiceMinus1(1);
                        }).to.throw();

                        expect(function addDieMinus1Min1_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addDieMinus1Min1(0);
                        }).to.not.throw();
                        expect(function addDieMinus1Min1() {
                            const tempRoller = roller.clone();
                            tempRoller.addDieMinus1Min1(1);
                        }).to.throw();

                        expect(function addHalfDice_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addHalfDice(0);
                        }).to.not.throw();
                        expect(function addHalfDice() {
                            const tempRoller = roller.clone();
                            tempRoller.addHalfDice(1);
                        }).to.throw();

                        expect(function addNumber_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addNumber(0);
                        }).to.not.throw();
                        expect(function addNumber() {
                            const tempRoller = roller.clone();
                            tempRoller.addNumber(1);
                        }).to.throw();

                        // Luck dice don't use STUN multipliers
                        expect(function addStunMultiplier_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(0);
                        }).to.not.throw();
                        expect(function addStunMultiplier() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(1);
                        }).to.throw();

                        // No hit locations for luck dice
                        expect(function addToHitLocation_false() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(false);
                        }).to.not.throw();
                        expect(function addToHitLocation() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(true);
                        }).to.throw();

                        // Luck dice don't do BODY
                        expect(function modifyToDoBody_false() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(false);
                        }).to.not.throw();
                        expect(function modifyToDoBody() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(true);
                        }).to.throw();

                        // It makes no sense to have a standard effect for luck dice
                        expect(function modifyToStandardEffect_false() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToStandardEffect(false);
                        }).to.not.throw();
                        expect(function modifyToStandardEffect() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToStandardEffect(true);
                        }).to.throw();

                        await roller.roll();

                        // Should only be able to get luck terms
                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should support calculations for dice that roll 1-5 (count as 0)", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeLuckRoll().addDice(3);

                        await roller.roll();

                        // Dice rolling 6 count as 1 for luck, numbers <=5 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([0, 0, 0]);
                        expect(roller.getLuckTotal()).to.equal(0);
                    });

                    it("should support calculations for dice that roll 6 (count as 1)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeLuckRoll().addDice(3);

                        await roller.roll();

                        // Dice rolling 6 count as 1 for luck, numbers <=5 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([1, 1, 1]);
                        expect(roller.getLuckTotal()).to.equal(3);
                    });

                    it("should support calculations for that roll 5 (count as 0)", async function () {
                        const TestRollMock = Roll5Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeLuckRoll().addDice(3);

                        await roller.roll();

                        // Dice rolling 6 count as 1 for luck, numbers <=5 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([0, 0, 0]);
                        expect(roller.getLuckTotal()).to.equal(0);
                    });

                    it("should support calculations with alternating dice rolls", async function () {
                        const TestRollMock = RollAlternatingLuckAndUnluck;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).makeLuckRoll().addDice(5);

                        await roller.roll();

                        // Dice rolling 6 count as 1 for luck, numbers <=5 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([1, 0, 1, 0, 1]);
                        expect(roller.getLuckTotal()).to.equal(3);
                    });

                    it("should support calculations with ramping dice rolls", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).makeLuckRoll().addDice(14);

                        await roller.roll();

                        // Dice rolling 6 count as 1 for luck, numbers <=5 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0]);
                        expect(roller.getLuckTotal()).to.equal(2);
                    });
                });

                describe("Unluck roll", async function () {
                    it("should throw if asking for inappropriate interpretations", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeUnluckRoll().addDice(3);

                        // Should not be able to use any other term types other than addDice for an unluck roll.
                        expect(function addDiceMinus1_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addDiceMinus1(0);
                        }).to.not.throw();
                        expect(function addDiceMinus1() {
                            const tempRoller = roller.clone();
                            tempRoller.addDiceMinus1(1);
                        }).to.throw();

                        expect(function addDieMinus1Min1_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addDieMinus1Min1(0);
                        }).to.not.throw();
                        expect(function addDieMinus1Min1() {
                            const tempRoller = roller.clone();
                            tempRoller.addDieMinus1Min1(1);
                        }).to.throw();

                        expect(function addHalfDice_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addHalfDice(0);
                        }).to.not.throw();
                        expect(function addHalfDice() {
                            const tempRoller = roller.clone();
                            tempRoller.addHalfDice(1);
                        }).to.throw();

                        expect(function addNumber_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addNumber(0);
                        }).to.not.throw();
                        expect(function addNumber() {
                            const tempRoller = roller.clone();
                            tempRoller.addNumber(1);
                        }).to.throw();

                        // Unluck dice don't use STUN multipliers
                        expect(function addStunMultiplier_0() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(0);
                        }).to.not.throw();
                        expect(function addStunMultiplier() {
                            const tempRoller = roller.clone();
                            tempRoller.addStunMultiplier(1);
                        }).to.throw();

                        // No hit locations for unluck dice
                        expect(function addToHitLocation_false() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(false);
                        }).to.not.throw();
                        expect(function addToHitLocation() {
                            const tempRoller = roller.clone();
                            tempRoller.addToHitLocation(true);
                        }).to.throw();

                        // Unluck dice don't do BODY
                        expect(function modifyToDoBody_false() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(false);
                        }).to.not.throw();
                        expect(function modifyToDoBody() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToDoBody(true);
                        }).to.throw();

                        // It makes no sense to have a standard effect for unluck dice
                        expect(function modifyToStandardEffect_false() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToStandardEffect(false);
                        }).to.not.throw();
                        expect(function modifyToStandardEffect() {
                            const tempRoller = roller.clone();
                            tempRoller.modifyToStandardEffect(true);
                        }).to.throw();

                        await roller.roll();

                        // Should only be able to get unluck terms
                        expect(function () {
                            return roller.getSuccessTerms();
                        }).to.throw();
                        expect(function () {
                            return roller.getSuccessTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getBodyTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getStunTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplier();
                        }).to.throw();
                        expect(function () {
                            roller.getStunMultiplierDiceParts();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getAdjustmentTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEntangleTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getFlashTotal();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTerms();
                        }).to.throw();
                        expect(function () {
                            roller.getEffectTotal();
                        }).to.throw();
                    });

                    it("should support calculations for dice that roll 1 (count as 1)", async function () {
                        const TestRollMock = Roll1Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeUnluckRoll().addDice(3);

                        await roller.roll();

                        // Dice rolling 1 count as 1 for unluck, numbers > 1 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([1, 1, 1]);
                        expect(roller.getLuckTotal()).to.equal(3);
                    });

                    it("should support calculations for dice that roll 6 (count as 0)", async function () {
                        const TestRollMock = Roll6Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeUnluckRoll().addDice(3);

                        await roller.roll();

                        // Dice rolling 1 count as 1 for unluck, numbers > 1 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([0, 0, 0]);
                        expect(roller.getLuckTotal()).to.equal(0);
                    });

                    it("should support calculations for that roll 5 (count as 0)", async function () {
                        const TestRollMock = Roll5Mock;

                        const roller = new HeroRoller({}, TestRollMock).makeUnluckRoll().addDice(3);

                        await roller.roll();

                        // Dice rolling 1 count as 1 for unluck, numbers > 1 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([0, 0, 0]);
                        expect(roller.getLuckTotal()).to.equal(0);
                    });

                    it("should support calculations with alternating dice rolls", async function () {
                        const TestRollMock = RollAlternatingLuckAndUnluck;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).makeUnluckRoll().addDice(5);

                        await roller.roll();

                        // Dice rolling 1 count as 1 for unluck, numbers > 1 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([0, 1, 0, 1, 0]);
                        expect(roller.getLuckTotal()).to.equal(2);
                    });

                    it("should support calculations with ramping dice rolls", async function () {
                        const TestRollMock = Roll1Through6Mock;
                        TestRollMock.resetIndex();

                        const roller = new HeroRoller({}, TestRollMock).makeUnluckRoll().addDice(14);

                        await roller.roll();

                        // Dice rolling 1 count as 1 for unluck, numbers > 1 count as 0
                        expect(roller.getLuckTerms()).to.deep.equal([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
                        expect(roller.getLuckTotal()).to.equal(3);
                    });
                });

                describe("Flavors", async function () {
                    async function turnRollToTrueFalsePromise(roller) {
                        try {
                            await roller.roll();
                            return true;
                        } catch {
                            return false;
                        }
                    }

                    it("should support providing a valid flavor string", async function () {
                        const TestRollMock = Roll6Mock;
                        const flavorStringToBeSanitized = "this is a FoundryVTT flavor string without square brackets";

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEffectRoll()
                            .addDice(1, flavorStringToBeSanitized)
                            .addHalfDice(1, flavorStringToBeSanitized)
                            .addDiceMinus1(1, flavorStringToBeSanitized)
                            .addDieMinus1Min1(1, flavorStringToBeSanitized)
                            .addNumber(3, flavorStringToBeSanitized);

                        expect(await turnRollToTrueFalsePromise(roller)).to.be.true;
                    });

                    // For the FoundryVTT roller in the message tab, the "[" and "]" provide flavor
                    it("should support providing a flavor string with '[' characters", async function () {
                        const TestRollMock = Roll6Mock;
                        const flavorStringToBeSanitized =
                            "this is a FoundryVTT flavor string with [square brackets which are themselves flavour text]";

                        const roller = new HeroRoller({}, TestRollMock)
                            .makeEffectRoll()
                            .addDice(1, flavorStringToBeSanitized)
                            .addHalfDice(1, flavorStringToBeSanitized)
                            .addDiceMinus1(1, flavorStringToBeSanitized)
                            .addDieMinus1Min1(1, flavorStringToBeSanitized)
                            .addNumber(3, flavorStringToBeSanitized);

                        expect(await turnRollToTrueFalsePromise(roller)).to.be.true;
                    });
                });
            });
        },
        { displayName: "HERO: Dice" },
    );
}
