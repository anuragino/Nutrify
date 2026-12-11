import { test } from "node:test";
import assert from "node:assert/strict";
import { formatLocalDate, getLocalDateRange } from "../src/utils/date.js";

test("formats a local calendar date without converting it to UTC", () => {
    const localDate = new Date(2026, 11, 12, 0, 30);
    assert.equal(formatLocalDate(localDate), "2026-12-12");
});

test("builds UTC bounds for the selected local calendar day", () => {
    const { startAt, endAt } = getLocalDateRange("2026-12-12");
    assert.equal(formatLocalDate(new Date(startAt)), "2026-12-12");
    assert.equal(formatLocalDate(new Date(endAt)), "2026-12-13");
    assert.ok(new Date(endAt) - new Date(startAt) >= 23 * 60 * 60 * 1000);
    assert.ok(new Date(endAt) - new Date(startAt) <= 25 * 60 * 60 * 1000);
});
