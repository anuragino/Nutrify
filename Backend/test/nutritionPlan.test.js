const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateNutritionTargets,
  validateTargetAdjustments,
  validatePlanInput,
} = require("../utils/nutritionPlan");

const validPlan = {
  age: 30,
  heightCm: 170,
  currentWeightKg: 80,
  targetWeightKg: 75,
  durationDays: 140,
  activityLevel: "moderate",
};

test("validates adult profile measurements, goal duration, and safe weekly change", () => {
  assert.deepEqual(validatePlanInput(validPlan), { value: validPlan });
  assert.match(validatePlanInput({ ...validPlan, age: 17 }).error, /adults/);
  assert.match(validatePlanInput({ ...validPlan, heightCm: 250 }).error, /Height/);
  assert.match(validatePlanInput({ ...validPlan, durationDays: 7 }).error, /0.5 kg per week/);
  assert.match(validatePlanInput({ ...validPlan, activityLevel: "invalid" }).error, /activity/);
});

test("calculates editable daily targets and keeps calorie goals at or above estimated BMR", () => {
  const targets = calculateNutritionTargets(validPlan);
  assert.ok(targets.calories >= targets.maintenanceCalories - 500);
  assert.ok(targets.protein > 0);
  assert.ok(targets.carbohydrates >= 0);
  assert.ok(targets.fat > 0);

  const lowWeightPlan = {
    ...validPlan,
    currentWeightKg: 30,
    targetWeightKg: 31,
    heightCm: 180,
    durationDays: 90,
    activityLevel: "sedentary",
  };
  const lowTargets = calculateNutritionTargets(lowWeightPlan);
  const estimatedBmr = 10 * lowWeightPlan.currentWeightKg
    + 6.25 * lowWeightPlan.heightCm
    - 5 * lowWeightPlan.age
    - 78;
  assert.ok(lowTargets.calories >= Math.max(1200, Math.round(estimatedBmr)));
});

test("validates manual target adjustments against the plan estimate", () => {
  const targets = calculateNutritionTargets(validPlan);
  const validTargets = validateTargetAdjustments(targets, {
    ...validPlan,
    targets,
  });
  assert.deepEqual(validTargets.value, {
    calories: targets.calories,
    protein: targets.protein,
    carbohydrates: targets.carbohydrates,
    fat: targets.fat,
  });
  assert.match(validateTargetAdjustments({
    ...targets,
    calories: 500,
  }, { ...validPlan, targets }).error, /Calories must stay/);
  assert.match(validateTargetAdjustments({
    ...targets,
    protein: 600,
  }, { ...validPlan, targets }).error, /targets should add/);
});

test("keeps the manual calorie range valid for low-maintenance profiles", () => {
  const lowMaintenancePlan = {
    age: 100,
    heightCm: 120,
    currentWeightKg: 30,
    targetWeightKg: 31,
    durationDays: 30,
    activityLevel: "sedentary",
  };
  const targets = calculateNutritionTargets(lowMaintenancePlan);
  const result = validateTargetAdjustments(targets, {
    ...lowMaintenancePlan,
    targets,
  });

  assert.equal(targets.calories, 1200);
  assert.deepEqual(result.value, {
    calories: targets.calories,
    protein: targets.protein,
    carbohydrates: targets.carbohydrates,
    fat: targets.fat,
  });
});
