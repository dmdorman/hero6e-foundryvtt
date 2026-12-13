import {
    encumbranceDerivedState,
    encumbranceOffsetLevels,
    encumbrancePenaltiesForPercent,
    encumbrancePercentCarried,
} from "../utility/encumbrance.mjs";

/**
 * One item list and the levels the encumbrance purchase answers.
 *
 * The blank level count is the case that separates `Number` from `parseInt`: `parseInt("")` is NaN, which would
 * cancel the actor's whole penalty.
 */
const OFFSET_ROWS = Object.freeze([
    Object.freeze({ title: "one active encumbrance level count of 2", levels: [2], expected: 2 }),
    Object.freeze({ title: "two active encumbrance purchases", levels: [2, 3], expected: 5 }),
    Object.freeze({ title: "a string level count", levels: ["2"], expected: 2 }),
    Object.freeze({ title: "a blank level count", levels: [""], expected: 0 }),
]);

/**
 * One actor state and the whole derived block the rule answers for it.
 *
 * The 5e and 6e rows at 60 percent differ only in the movement field: the rule states metres, and a 5e system
 * unit holds two of them.
 */
const DERIVED_STATE_ROWS = Object.freeze([
    Object.freeze({
        title: "an unloaded 6e actor",
        carriedMassKg: 0,
        percentCarried: 0,
        is5e: false,
        block: Object.freeze({
            carriedMassKg: 0,
            percent: 0,
            dcvPenalty: 0,
            dexRollPenalty: 0,
            endCostPerTurn: 0,
            movementPenaltyInSystemUnits: 0,
        }),
    }),
    Object.freeze({
        title: "a 6e actor at 60 percent",
        carriedMassKg: 60,
        percentCarried: 60,
        is5e: false,
        block: Object.freeze({
            carriedMassKg: 60,
            percent: 60,
            dcvPenalty: -3,
            dexRollPenalty: -3,
            endCostPerTurn: 2,
            movementPenaltyInSystemUnits: -4,
        }),
    }),
    Object.freeze({
        title: "a 5e actor at 60 percent",
        carriedMassKg: 60,
        percentCarried: 60,
        is5e: true,
        block: Object.freeze({
            carriedMassKg: 60,
            percent: 60,
            dcvPenalty: -3,
            dexRollPenalty: -3,
            endCostPerTurn: 2,
            movementPenaltyInSystemUnits: -2,
        }),
    }),
    Object.freeze({
        title: "a 5e actor at 15 percent, where the rule gives no movement penalty",
        carriedMassKg: 15,
        percentCarried: 15,
        is5e: true,
        block: Object.freeze({
            carriedMassKg: 15,
            percent: 15,
            dcvPenalty: -1,
            dexRollPenalty: -1,
            endCostPerTurn: 0,
            movementPenaltyInSystemUnits: 0,
        }),
    }),
]);

/**
 * The encumbrance rule, stated here rather than read from the module under test.
 *
 * Each row names one percent of lift capacity and the four figures the rule gives at that percent. Every
 * threshold appears on both sides, so a boundary moved by one point fails two rows.
 */
const PENALTY_ROWS = Object.freeze([
    Object.freeze({ percent: 0, dcvPenalty: 0, dexRollPenalty: 0, movementPenaltyInMeters: 0, endCostPerTurn: 0 }),
    Object.freeze({ percent: 9, dcvPenalty: 0, dexRollPenalty: 0, movementPenaltyInMeters: 0, endCostPerTurn: 0 }),
    Object.freeze({ percent: 10, dcvPenalty: -1, dexRollPenalty: -1, movementPenaltyInMeters: 0, endCostPerTurn: 0 }),
    Object.freeze({ percent: 24, dcvPenalty: -1, dexRollPenalty: -1, movementPenaltyInMeters: 0, endCostPerTurn: 0 }),
    Object.freeze({ percent: 25, dcvPenalty: -2, dexRollPenalty: -2, movementPenaltyInMeters: -2, endCostPerTurn: 1 }),
    Object.freeze({ percent: 49, dcvPenalty: -2, dexRollPenalty: -2, movementPenaltyInMeters: -2, endCostPerTurn: 1 }),
    Object.freeze({ percent: 50, dcvPenalty: -3, dexRollPenalty: -3, movementPenaltyInMeters: -4, endCostPerTurn: 2 }),
    Object.freeze({ percent: 74, dcvPenalty: -3, dexRollPenalty: -3, movementPenaltyInMeters: -4, endCostPerTurn: 2 }),
    Object.freeze({ percent: 75, dcvPenalty: -4, dexRollPenalty: -4, movementPenaltyInMeters: -8, endCostPerTurn: 3 }),
    Object.freeze({ percent: 89, dcvPenalty: -4, dexRollPenalty: -4, movementPenaltyInMeters: -8, endCostPerTurn: 3 }),
    Object.freeze({ percent: 90, dcvPenalty: -5, dexRollPenalty: -5, movementPenaltyInMeters: -16, endCostPerTurn: 4 }),
]);

/**
 * Register the encumbrance rule tests.
 *
 * @param {Object} quench The external Quench module testing framework instance.
 */
export function registerEncumbrancePenaltyTests(quench) {
    quench.registerBatch(
        `${game.system.id}.utils.encumbrance`,
        (context) => {
            const { describe, it, assert } = context;

            describe("Encumbrance Penalties", function () {
                describe("Carried mass to percent of capacity", function () {
                    /**
                     * Mass carried, capacity, and the percent the rule reports for that pair.
                     *
                     * Zero capacity with a load has no bound, so that row expects Infinity. Zero capacity with
                     * no load is the interpreted 100 percent case.
                     */
                    const PERCENT_ROWS = Object.freeze([
                        Object.freeze({ carriedMassKg: 0, liftKg: 100, percent: 0 }),
                        Object.freeze({ carriedMassKg: 50, liftKg: 100, percent: 50 }),
                        Object.freeze({ carriedMassKg: 130, liftKg: 100, percent: 130 }),
                        Object.freeze({ carriedMassKg: 10, liftKg: 0, percent: Infinity }),
                        Object.freeze({ carriedMassKg: 0, liftKg: 0, percent: 100 }),
                    ]);

                    for (const row of PERCENT_ROWS) {
                        it(`${row.carriedMassKg} kg against a ${row.liftKg} kg lift answers ${row.percent} percent`, function () {
                            const percent = encumbrancePercentCarried({
                                carriedMassKg: row.carriedMassKg,
                                liftKg: row.liftKg,
                            });

                            assert.equal(
                                percent,
                                row.percent,
                                `${row.carriedMassKg} kg against ${row.liftKg} kg answered ${percent} percent`,
                            );
                        });
                    }
                });

                describe("Encumbrance Penalty Skill Levels", function () {
                    for (const row of OFFSET_ROWS) {
                        it(`${row.title} answers ${row.expected} levels`, function () {
                            const items = row.levels.map((levels) => ({
                                pslPenaltyType: CONFIG.HERO.PENALTY_SKILL_LEVELS_TYPES.encumbrance,
                                isActive: true,
                                system: { LEVELS: levels },
                            }));

                            const levels = encumbranceOffsetLevels(items);

                            assert.equal(levels, row.expected, `the purchases answered ${levels} levels`);
                        });
                    }

                    it("a purchase against another penalty contributes nothing", function () {
                        const items = [
                            {
                                pslPenaltyType: CONFIG.HERO.PENALTY_SKILL_LEVELS_TYPES.armor,
                                isActive: true,
                                system: { LEVELS: 4 },
                            },
                        ];

                        const levels = encumbranceOffsetLevels(items);

                        assert.equal(levels, 0, `an armour purchase contributed ${levels} levels`);
                    });

                    it("an inactive purchase contributes nothing", function () {
                        const items = [
                            {
                                pslPenaltyType: CONFIG.HERO.PENALTY_SKILL_LEVELS_TYPES.encumbrance,
                                isActive: false,
                                system: { LEVELS: 4 },
                            },
                        ];

                        const levels = encumbranceOffsetLevels(items);

                        assert.equal(levels, 0, `an inactive purchase contributed ${levels} levels`);
                    });
                });

                describe("Derived encumbrance block", function () {
                    for (const row of DERIVED_STATE_ROWS) {
                        it(`${row.title} derives the whole block`, function () {
                            const state = encumbranceDerivedState({
                                carriedMassKg: row.carriedMassKg,
                                percentCarried: row.percentCarried,
                                is5e: row.is5e,
                            });

                            assert.deepEqual(state, row.block, `the derived state answered ${JSON.stringify(state)}`);
                        });
                    }
                });

                describe("Percent carried to penalties", function () {
                    for (const row of PENALTY_ROWS) {
                        it(`${row.percent}% carried answers DCV ${row.dcvPenalty}, DEX roll ${row.dexRollPenalty}, movement ${row.movementPenaltyInMeters} m, END ${row.endCostPerTurn} per turn`, function () {
                            const penalties = encumbrancePenaltiesForPercent(row.percent);

                            assert.equal(
                                penalties.dcvPenalty,
                                row.dcvPenalty,
                                `${row.percent}% answered a DCV penalty of ${penalties.dcvPenalty}`,
                            );

                            assert.equal(
                                penalties.dexRollPenalty,
                                row.dexRollPenalty,
                                `${row.percent}% answered a DEX roll penalty of ${penalties.dexRollPenalty}`,
                            );

                            assert.equal(
                                penalties.movementPenaltyInMeters,
                                row.movementPenaltyInMeters,
                                `${row.percent}% answered a movement penalty of ${penalties.movementPenaltyInMeters} m`,
                            );

                            assert.equal(
                                penalties.endCostPerTurn,
                                row.endCostPerTurn,
                                `${row.percent}% answered an END cost of ${penalties.endCostPerTurn} per turn`,
                            );
                        });
                    }
                });
            });
        },
        { displayName: "HERO: Encumbrance Penalties" },
    );
}
