import test from "node:test";
import assert from "node:assert/strict";
import { getProgressPercent, shiftDate, toMilliliters } from "../src/utils/water.js";

test("caps progress at the configured goal", () => {
    assert.equal(getProgressPercent(1000, 2000), 50);
    assert.equal(getProgressPercent(3000, 2000), 100);
    assert.equal(getProgressPercent(0, 2000), 0);
});

test("shifts dates across month and leap-day boundaries", () => {
    assert.equal(shiftDate("2026-03-01", -1), "2026-02-28");
    assert.equal(shiftDate("2024-03-01", -1), "2024-02-29");
    assert.equal(shiftDate("2026-12-31", 1), "2027-01-01");
});

test("converts liter values with up to three decimal places exactly", () => {
    assert.equal(toMilliliters("1.005", "L"), 1005);
    assert.equal(toMilliliters("0.25", "L"), 250);
    assert.equal(toMilliliters("2", "L"), 2000);
});

test("accepts only positive whole milliliters", () => {
    assert.equal(toMilliliters("250", "ml"), 250);
    assert.equal(toMilliliters("250.5", "ml"), null);
});

test("rejects invalid units, precision, and unsafe or non-positive amounts", () => {
    assert.equal(toMilliliters("0.0001", "L"), null);
    assert.equal(toMilliliters("0", "L"), null);
    assert.equal(toMilliliters("-1", "ml"), null);
    assert.equal(toMilliliters("9007199254740992", "ml"), null);
    assert.equal(toMilliliters("2", "gallons"), null);
});
