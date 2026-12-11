const mongoose = require("mongoose");

const checkInSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    weightKg: { type: Number, required: true, min: 30, max: 350 },
  },
  { _id: false }
);

const nutritionPlanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true, index: true },
    age: { type: Number, required: true, min: 18, max: 100 },
    heightCm: { type: Number, required: true, min: 120, max: 230 },
    currentWeightKg: { type: Number, required: true, min: 30, max: 350 },
    targetWeightKg: { type: Number, required: true, min: 30, max: 350 },
    activityLevel: {
      type: String,
      enum: ["sedentary", "light", "moderate", "veryActive"],
      required: true,
    },
    durationDays: { type: Number, required: true, min: 7, max: 365 },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    targets: {
      calories: { type: Number, required: true, min: 1 },
      protein: { type: Number, required: true, min: 0 },
      carbohydrates: { type: Number, required: true, min: 0 },
      fat: { type: Number, required: true, min: 0 },
      maintenanceCalories: { type: Number, required: true, min: 1 },
    },
    checkIns: { type: [checkInSchema], default: [] },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true }
);

nutritionPlanSchema.index({ userId: 1, isActive: 1, createdAt: -1 });

module.exports = mongoose.model("nutritionPlans", nutritionPlanSchema);
