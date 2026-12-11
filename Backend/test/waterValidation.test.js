const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isValidDateOnly, isValidAmountMl } = require("../utils/waterValidation");

test("accepts valid calendar dates, including leap days", () => {
    assert.equal(isValidDateOnly("2024-02-29"), true);
    assert.equal(isValidDateOnly("2025-02-28"), true);
});

test("rejects malformed or impossible calendar dates", () => {
    assert.equal(isValidDateOnly("2025-2-03"), false);
    assert.equal(isValidDateOnly("2025-02-29"), false);
    assert.equal(isValidDateOnly("not-a-date"), false);
});

test("accepts only positive safe integer milliliter amounts", () => {
    assert.equal(isValidAmountMl(250), true);
    assert.equal(isValidAmountMl(0), false);
    assert.equal(isValidAmountMl(-10), false);
    assert.equal(isValidAmountMl(1.5), false);
    assert.equal(isValidAmountMl("250"), false);
});
