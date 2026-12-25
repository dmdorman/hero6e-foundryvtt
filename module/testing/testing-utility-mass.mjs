import {
    bodyMassKg,
    bodyAffectingLevels,
    heightMultiplier,
    massExponent,
    reachSystemUnits,
    strengthMassThreshold,
    strengthTooLowForMass,
    widthMetres,
} from "../utility/mass.mjs";
import { convertLbsToKg } from "../utility/units.mjs";
import { trimFloatNoise } from "../utility/util.mjs";

/**
 * One body-affecting purchase set and the mass exponent it answers.
 */
const EXPONENT_ROWS = Object.freeze([
    Object.freeze({
        title: "5e with no body-affecting purchases",
        is5e: true,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "",
        exponent: 0,
    }),
    Object.freeze({
        title: "5e with two Density Increase levels",
        is5e: true,
        densityLevels: 2,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "",
        exponent: 2,
    }),
    Object.freeze({
        title: "5e with three Growth levels",
        is5e: true,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 3,
        growthCategory: "",
        exponent: 3,
    }),
    Object.freeze({
        title: "5e with one Shrinking level",
        is5e: true,
        densityLevels: 0,
        shrinkingLevels: 1,
        growthLevels: 0,
        growthCategory: "",
        exponent: -3,
    }),
    Object.freeze({
        title: "5e with one Density Increase, two Growth, and one Shrinking level",
        is5e: true,
        densityLevels: 1,
        shrinkingLevels: 1,
        growthLevels: 2,
        growthCategory: "",
        exponent: 0,
    }),
    Object.freeze({
        title: "6e with no body-affecting purchases",
        is5e: false,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "",
        exponent: 0,
    }),
    Object.freeze({
        title: "6e Large",
        is5e: false,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "LARGE",
        exponent: 3,
    }),
    Object.freeze({
        title: "6e Huge",
        is5e: false,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "HUGE",
        exponent: 9,
    }),
    Object.freeze({
        title: "6e Colossal",
        is5e: false,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "COLOSSAL",
        exponent: 18,
    }),
    Object.freeze({
        title: "6e Huge with one Density Increase level",
        is5e: false,
        densityLevels: 1,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "HUGE",
        exponent: 10,
    }),
    Object.freeze({
        title: "6e Large with one Shrinking level",
        is5e: false,
        densityLevels: 0,
        shrinkingLevels: 1,
        growthLevels: 0,
        growthCategory: "LARGE",
        exponent: 0,
    }),
    Object.freeze({
        title: "6e with an unknown Growth category",
        is5e: false,
        densityLevels: 0,
        shrinkingLevels: 0,
        growthLevels: 0,
        growthCategory: "MEGALODO",
        exponent: 0,
    }),
]);

/**
 * One strength figure, one exponent, and whether the low strength effects apply.
 *
 * The two threshold rows pin the inclusive comparison: the penalty lands at the threshold itself, and
 * the row beside each one fails if the comparison turns strict.
 */
const TOO_LOW_ROWS = Object.freeze([
    Object.freeze({ strengthValue: 0, exponent: 0, tooLow: true }),
    Object.freeze({ strengthValue: 45, exponent: 9, tooLow: true }),
    Object.freeze({ strengthValue: 46, exponent: 9, tooLow: false }),
    Object.freeze({ strengthValue: -15, exponent: -3, tooLow: true }),
    Object.freeze({ strengthValue: -14, exponent: -3, tooLow: false }),
    Object.freeze({ strengthValue: 15, exponent: 3, tooLow: true }),
    Object.freeze({ strengthValue: 16, exponent: 3, tooLow: false }),
]);

/**
 * One body-affecting set, and the height multiplier, width, and reach it answers in each edition.
 *
 * Width bases on 1 metre. 5e doubles width every 3 levels; 6e doubles it per category. 5e reach is 0
 * below 3 levels, 1 inch at 3, and doubles every further 3. 6e reach is the chart's 1, 3, 7, 15, 31, and
 * 63 metres.
 */
const SIZE_ROWS = Object.freeze([
    Object.freeze({
        title: "5e with no body-affecting purchases",
        is5e: true,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "",
        height: 1,
        width: 1,
        reach: 0,
    }),
    Object.freeze({
        title: "5e with two Growth levels",
        is5e: true,
        growthLevels: 2,
        shrinkingLevels: 0,
        growthCategory: "",
        height: 4,
        width: 1,
        reach: 0,
    }),
    Object.freeze({
        title: "5e with three Growth levels",
        is5e: true,
        growthLevels: 3,
        shrinkingLevels: 0,
        growthCategory: "",
        height: 8,
        width: 2,
        reach: 1,
    }),
    Object.freeze({
        title: "5e with six Growth levels",
        is5e: true,
        growthLevels: 6,
        shrinkingLevels: 0,
        growthCategory: "",
        height: 64,
        width: 4,
        reach: 2,
    }),
    Object.freeze({
        title: "5e with nine Growth levels",
        is5e: true,
        growthLevels: 9,
        shrinkingLevels: 0,
        growthCategory: "",
        height: 512,
        width: 8,
        reach: 4,
    }),
    Object.freeze({
        title: "5e with one Shrinking level",
        is5e: true,
        growthLevels: 0,
        shrinkingLevels: 1,
        growthCategory: "",
        height: 0.5,
        width: 0.5,
        reach: 0,
    }),
    Object.freeze({
        title: "6e with no body-affecting purchases",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "",
        height: 1,
        width: 1,
        reach: 0,
    }),
    Object.freeze({
        title: "6e Large",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "LARGE",
        height: 2,
        width: 2,
        reach: 1,
    }),
    Object.freeze({
        title: "6e Enormous",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "ENORMOUS",
        height: 4,
        width: 4,
        reach: 3,
    }),
    Object.freeze({
        title: "6e Huge",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "HUGE",
        height: 8,
        width: 8,
        reach: 7,
    }),
    Object.freeze({
        title: "6e Gigantic",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "GIGANTIC",
        height: 16,
        width: 16,
        reach: 15,
    }),
    Object.freeze({
        title: "6e Gargantuan",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "GARGANTUAN",
        height: 32,
        width: 32,
        reach: 31,
    }),
    Object.freeze({
        title: "6e Colossal",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 0,
        growthCategory: "COLOSSAL",
        height: 64,
        width: 64,
        reach: 63,
    }),
    Object.freeze({
        title: "6e Large with one Shrinking level",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 1,
        growthCategory: "LARGE",
        height: 1,
        width: 1,
        reach: 1,
    }),
    Object.freeze({
        title: "6e Huge with two Shrinking levels",
        is5e: false,
        growthLevels: 0,
        shrinkingLevels: 2,
        growthCategory: "HUGE",
        height: 2,
        width: 2,
        reach: 7,
    }),
]);

/**
 * Register the body mass utility batch.
 *
 * @param {object} quench The Quench instance the hook delivered.
 */
export function registerBodyMassTests(quench) {
    quench.registerBatch(
        `${game.system.id}.utils.mass`,
        (context) => {
            const { describe, it, assert } = context;

            describe("Body Mass", function () {
                describe("Body-affecting levels from items", function () {
                    it("sums the three body-affecting powers and reads the Growth category", function () {
                        const items = [
                            { isActive: true, system: { XMLID: "DENSITYINCREASE", LEVELS: 2 } },
                            { isActive: true, system: { XMLID: "SHRINKING", LEVELS: 1 } },
                            { isActive: true, system: { XMLID: "GROWTH", LEVELS: 3, OPTIONID: "HUGE" } },
                        ];

                        const bodyAffecting = bodyAffectingLevels(items);

                        assert.deepEqual(
                            bodyAffecting,
                            { densityLevels: 2, shrinkingLevels: 1, growthLevels: 3, growthCategory: "HUGE" },
                            `the body-affecting levels answered ${JSON.stringify(bodyAffecting)}`,
                        );
                    });

                    it("an inactive body-affecting power contributes nothing", function () {
                        const items = [
                            { isActive: false, system: { XMLID: "DENSITYINCREASE", LEVELS: 4 } },
                            { isActive: true, system: { XMLID: "SHRINKING", LEVELS: 1 } },
                        ];

                        const bodyAffecting = bodyAffectingLevels(items);

                        assert.equal(
                            bodyAffecting.densityLevels,
                            0,
                            `an inactive purchase contributed ${bodyAffecting.densityLevels}`,
                        );
                        assert.equal(bodyAffecting.shrinkingLevels, 1, "the active purchase stopped counting");
                    });

                    it("a missing level count contributes nothing", function () {
                        const items = [{ isActive: true, system: { XMLID: "DENSITYINCREASE" } }];

                        const bodyAffecting = bodyAffectingLevels(items);

                        assert.equal(
                            bodyAffecting.densityLevels,
                            0,
                            `a missing level count contributed ${bodyAffecting.densityLevels}`,
                        );
                    });

                    it("no Growth item answers level 0 and the empty category", function () {
                        const bodyAffecting = bodyAffectingLevels([]);

                        assert.deepEqual(
                            bodyAffecting,
                            { densityLevels: 0, shrinkingLevels: 0, growthLevels: 0, growthCategory: "" },
                            `the empty item list answered ${JSON.stringify(bodyAffecting)}`,
                        );
                    });
                });

                describe("Mass exponent", function () {
                    for (const row of EXPONENT_ROWS) {
                        it(`${row.title} answers exponent ${row.exponent}`, function () {
                            const exponent = massExponent({
                                is5e: row.is5e,
                                densityLevels: row.densityLevels,
                                shrinkingLevels: row.shrinkingLevels,
                                growthLevels: row.growthLevels,
                                growthCategory: row.growthCategory,
                                sizeLevels: 0,
                            });

                            assert.equal(exponent, row.exponent, `${row.title} answered exponent ${exponent}`);
                        });
                    }

                    it("SIZE 3 adds three mass doublings", function () {
                        const exponent = massExponent({
                            is5e: false,
                            densityLevels: 0,
                            shrinkingLevels: 0,
                            growthLevels: 0,
                            growthCategory: "",
                            sizeLevels: 3,
                        });

                        assert.equal(exponent, 3);
                    });
                });

                describe("Body mass", function () {
                    it("100 kg at exponent 9 answers 51,200 kg", function () {
                        assert.equal(bodyMassKg({ baseMassKg: 100, exponent: 9 }), 51200);
                    });

                    it("100 kg at exponent -3 answers 12.5 kg", function () {
                        assert.equal(bodyMassKg({ baseMassKg: 100, exponent: -3 }), 12.5);
                    });
                });

                describe("Strength threshold from the mass exponent", function () {
                    it("exponent 9 answers threshold 45", function () {
                        assert.equal(strengthMassThreshold({ exponent: 9 }), 45);
                    });

                    it("exponent -3 answers threshold -15", function () {
                        assert.equal(strengthMassThreshold({ exponent: -3 }), -15);
                    });
                });

                describe("Strength below the mass threshold", function () {
                    for (const row of TOO_LOW_ROWS) {
                        it(`STR ${row.strengthValue} at exponent ${row.exponent} answers tooLow ${row.tooLow}`, function () {
                            const tooLow = strengthTooLowForMass({
                                strengthValue: row.strengthValue,
                                exponent: row.exponent,
                            });

                            assert.equal(
                                tooLow,
                                row.tooLow,
                                `STR ${row.strengthValue} at exponent ${row.exponent} answered tooLow ${tooLow}`,
                            );
                        });
                    }
                });

                describe("Height, width, and reach from the body-affecting levels", function () {
                    for (const row of SIZE_ROWS) {
                        it(`${row.title} answers height x${row.height}, width ${row.width} m, reach ${row.reach}`, function () {
                            const height = heightMultiplier({
                                is5e: row.is5e,
                                growthLevels: row.growthLevels,
                                shrinkingLevels: row.shrinkingLevels,
                                growthCategory: row.growthCategory,
                                sizeLevels: 0,
                            });

                            const width = widthMetres({
                                is5e: row.is5e,
                                growthLevels: row.growthLevels,
                                shrinkingLevels: row.shrinkingLevels,
                                growthCategory: row.growthCategory,
                                sizeLevels: 0,
                            });

                            const reach = reachSystemUnits({
                                is5e: row.is5e,
                                growthLevels: row.growthLevels,
                                growthCategory: row.growthCategory,
                            });

                            assert.equal(height, row.height, `${row.title} answered height x${height}`);
                            assert.equal(width, row.width, `${row.title} answered width ${width} m`);
                            assert.equal(reach, row.reach, `${row.title} answered reach ${reach}`);
                        });
                    }

                    it("SIZE 1 answers height 1.25 and width 1.25 between the doublings", function () {
                        const height = heightMultiplier({
                            is5e: false,
                            growthLevels: 0,
                            shrinkingLevels: 0,
                            growthCategory: "",
                            sizeLevels: 1,
                        });

                        const width = widthMetres({
                            is5e: false,
                            growthLevels: 0,
                            shrinkingLevels: 0,
                            growthCategory: "",
                            sizeLevels: 1,
                        });

                        assert.strictEqual(height, 1.25);
                        assert.strictEqual(width, 1.25);
                    });

                    it("SIZE 3 doubles height once and width once", function () {
                        const height = heightMultiplier({
                            is5e: false,
                            growthLevels: 0,
                            shrinkingLevels: 0,
                            growthCategory: "",
                            sizeLevels: 3,
                        });

                        const width = widthMetres({
                            is5e: false,
                            growthLevels: 0,
                            shrinkingLevels: 0,
                            growthCategory: "",
                            sizeLevels: 3,
                        });

                        assert.equal(height, 2);
                        assert.equal(width, 2);
                    });

                    it("SIZE 18 doubles height six times", function () {
                        const height = heightMultiplier({
                            is5e: false,
                            growthLevels: 0,
                            shrinkingLevels: 0,
                            growthCategory: "",
                            sizeLevels: 18,
                        });

                        assert.equal(height, 64);
                    });
                });
            });

            describe("Stored pounds to kilograms", function () {
                it("Hero Designer's exported 100 kg pounds convert to 100 kg", function () {
                    // 220.4622476037958 lb is the WEIGHT thirteen .hdc fixtures carry for the 100 kg default.
                    assert.equal(convertLbsToKg(220.4622476037958), 100);
                });

                it("the second 100 kg export double converts to 100 kg too", function () {
                    // 5eTestSpecialPowerWoman.hdc stores 220.46224760379584, two ulps above the other files.
                    assert.equal(convertLbsToKg(220.46224760379584), 100);
                });

                it("Hero Designer's exported 150 kg pounds convert to 150 kg", function () {
                    // 330.69337140569377 lb is the WEIGHT 5e150kgMan.hdc carries.
                    assert.equal(convertLbsToKg(330.69337140569377), 150);
                });

                it("a size-3 doubling of exported 100 kg answers 800 kg exactly", function () {
                    assert.equal(convertLbsToKg(220.4622476037958) * 8, 800);
                });

                it("a size-3 doubling of exported 150 kg answers 1200 kg exactly", function () {
                    assert.equal(convertLbsToKg(330.69337140569377) * 8, 1200);
                });

                it("sheet-stored 100 kg pounds convert with the exact factor", function () {
                    // 220.46226218487757 lb is what the sheet stores for a typed 100 kg: 100 / 0.45359237.
                    assert.equal(convertLbsToKg(220.46226218487757), 100);
                });

                it("sheet-stored 100.01 kg pounds display 100.01 kg", function () {
                    // 220.48430841109607 lb is what the sheet stores for a typed 100.01 kg.
                    assert.equal(trimFloatNoise(convertLbsToKg(220.48430841109607)), 100.01);
                });

                it("hand-entered 220.46 pounds convert with the exact factor", function () {
                    assert.equal(convertLbsToKg(220.46), 99.9989738902);
                });
            });
        },
        {
            displayName: "HERO: Body Mass",
        },
    );
}
