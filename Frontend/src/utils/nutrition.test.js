import test from "node:test";
import assert from "node:assert/strict";
import { scaleNutrition } from "./nutrition.js";

test("scales all available per-100g nutrients by the selected gram amount", () => {
    assert.deepEqual(
        scaleNutrition({ calories: 120, protein: 4, sodium: 80 }, 150),
        { calories: 180, protein: 6, sodium: 120 }
    );
});

test("preserves unavailable nutrient values and rejects invalid quantities", () => {
    assert.deepEqual(scaleNutrition({ fiber: null, fat: 5 }, 50), {
        fiber: null,
        fat: 2.5
    });
    assert.deepEqual(scaleNutrition({ calories: 10 }, Number.NaN), {});
});
