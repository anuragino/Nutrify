const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
    getFoodLogDate,
    getFoodLogDateVariants,
    parseFoodLogDateRange
} = require("../utils/foodDate");

test("formats food log dates as stable ISO calendar dates", () => {
    assert.equal(getFoodLogDate(new Date("2026-12-11T23:59:00.000Z")), "2026-12-11");
});

test("looks up canonical and legacy day-first food log dates", () => {
    assert.deepEqual(getFoodLogDateVariants("2026-12-11"), ["2026-12-11", "11/12/2026"]);
});

test("accepts local-day ranges spanning daylight-saving transitions", () => {
    assert.ok(parseFoodLogDateRange("2026-03-08T05:00:00.000Z", "2026-03-09T04:00:00.000Z"));
    assert.ok(parseFoodLogDateRange("2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z"));
});

test("rejects malformed or unreasonable food history ranges", () => {
    assert.equal(parseFoodLogDateRange("not-a-date", "2026-12-12T00:00:00.000Z"), null);
    assert.equal(parseFoodLogDateRange("2026-99-99T99:99:99.000Z", "2026-12-13T00:00:00.000Z"), null);
    assert.equal(parseFoodLogDateRange("2026-12-12T00:00:00.000Z", "2026-12-12T12:00:00.000Z"), null);
});
