const ACTIVITY_MULTIPLIERS = Object.freeze({
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  veryActive: 1.725,
});

function validatePlanInput(input) {
  const age = Number(input?.age);
  const heightCm = Number(input?.heightCm);
  const currentWeightKg = Number(input?.currentWeightKg);
  const targetWeightKg = Number(input?.targetWeightKg);
  const durationDays = Number(input?.durationDays);
  const activityLevel = input?.activityLevel;

  if (!Number.isInteger(age) || age < 18 || age > 100) {
    return { error: "Personal nutrition plans are available for adults aged 18 or over." };
  }
  if (!Number.isFinite(heightCm) || heightCm < 120 || heightCm > 230) {
    return { error: "Height must be between 120 and 230 cm." };
  }
  if (!Number.isFinite(currentWeightKg) || currentWeightKg < 30 || currentWeightKg > 350
    || !Number.isFinite(targetWeightKg) || targetWeightKg < 30 || targetWeightKg > 350) {
    return { error: "Current and target weights must be between 30 and 350 kg." };
  }
  if (!Number.isInteger(durationDays) || durationDays < 7 || durationDays > 365) {
    return { error: "Choose a plan duration between 7 and 365 days." };
  }
  if (!Object.hasOwn(ACTIVITY_MULTIPLIERS, activityLevel)) {
    return { error: "Choose a valid daily activity level." };
  }
  if (Math.abs(targetWeightKg - currentWeightKg) < 0.1) {
    return { error: "Choose a target weight at least 0.1 kg away from your current weight." };
  }

  const weeklyChange = Math.abs(targetWeightKg - currentWeightKg) / (durationDays / 7);
  if (weeklyChange > 0.5) {
    return { error: "Choose a longer duration so the planned weight change averages no more than 0.5 kg per week." };
  }

  return {
    value: {
      age,
      heightCm,
      currentWeightKg,
      targetWeightKg,
      durationDays,
      activityLevel,
    },
  };
}

function calculateNutritionTargets(input) {
  const activityMultiplier = ACTIVITY_MULTIPLIERS[input.activityLevel];
  const bmr = 10 * input.currentWeightKg
    + 6.25 * input.heightCm
    - 5 * input.age
    - 78;
  const maintenanceCalories = Math.round(bmr * activityMultiplier);
  const dailyWeightChangeKg = (input.targetWeightKg - input.currentWeightKg) / input.durationDays;
  const goalAdjustment = Math.max(-500, Math.min(300, dailyWeightChangeKg * 7700));
  const calories = Math.max(1200, Math.round(bmr), Math.round(maintenanceCalories + goalAdjustment));
  const protein = Math.round(Math.min(input.targetWeightKg * 1.4, calories * 0.3 / 4));
  const fat = Math.round(calories * 0.3 / 9);
  const carbohydrates = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  return {
    calories,
    protein,
    carbohydrates,
    fat,
    maintenanceCalories,
  };
}

function validateTargetAdjustments(input, plan) {
  const targets = {
    calories: Number(input?.calories),
    protein: Number(input?.protein),
    carbohydrates: Number(input?.carbohydrates),
    fat: Number(input?.fat),
  };
  if (Object.values(targets).some((value) => !Number.isFinite(value))) {
    return { error: "Enter a valid calorie and macro target for each field." };
  }

  const estimatedBmr = 10 * plan.currentWeightKg
    + 6.25 * plan.heightCm
    - 5 * plan.age
    - 78;
  const minimumCalories = Math.max(1200, Math.round(estimatedBmr));
  const maximumCalories = Math.max(
    minimumCalories,
    Math.min(10000, plan.targets.maintenanceCalories + 300)
  );
  if (targets.calories < minimumCalories || targets.calories > maximumCalories) {
    return {
      error: `Calories must stay between ${minimumCalories} and ${maximumCalories} per day for this estimate.`,
    };
  }
  if (targets.protein < 0 || targets.protein > 600
    || targets.carbohydrates < 0 || targets.carbohydrates > 1200
    || targets.fat < 0 || targets.fat > 500) {
    return { error: "Daily macro targets are outside the supported ranges." };
  }

  const macroCalories = targets.protein * 4 + targets.carbohydrates * 4 + targets.fat * 9;
  if (macroCalories < targets.calories * 0.75 || macroCalories > targets.calories * 1.25) {
    return { error: "Macro targets should add up to roughly 75–125% of the calorie target." };
  }
  return { value: targets };
}

module.exports = {
  ACTIVITY_MULTIPLIERS,
  calculateNutritionTargets,
  validateTargetAdjustments,
  validatePlanInput,
};
