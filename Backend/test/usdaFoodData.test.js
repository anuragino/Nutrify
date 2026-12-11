const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getApiKey,
  getFoodDetails,
  normalizeFood,
  normalizePortions,
  searchFoods,
} = require("../utils/usdaFoodData");

test("normalizes USDA nutrients and only returns portion sizes with valid gram weights", () => {
  const food = normalizeFood({
    fdcId: 123,
    description: "Sample food",
    dataType: "Foundation",
    foodNutrients: [
      { nutrientId: 1008, value: 120 },
      { nutrientId: 1003, value: 4.5 },
      { nutrient: { id: 1079 }, amount: 2 },
    ],
    foodPortions: [
      { portionDescription: "1 cup", gramWeight: 240 },
      { portionDescription: "1 piece", gramWeight: 0 },
      { portionDescription: "1 cup", gramWeight: 250 },
    ],
  });

  assert.equal(food.externalId, "123");
  assert.equal(food.source, "usda");
  assert.equal(food.nutrition.calories, 120);
  assert.equal(food.nutrition.protein, 4.5);
  assert.equal(food.nutrition.fiber, 2);
  assert.equal(food.nutrition.sodium, null);
  assert.deepEqual(food.portions.map(({ label, gramsPerUnit }) => ({ label, gramsPerUnit })), [
    { label: "1 cup", gramsPerUnit: 240 },
  ]);
});

test("normalizes USDA portion labels from their measure fields", () => {
  assert.deepEqual(
    normalizePortions([{ amount: 2, modifier: "slices", gramWeight: "56" }]),
    [{ id: "0-56", label: "2 slices", gramsPerUnit: 56 }]
  );
});

test("uses a branded household serving only when FoodData Central specifies grams", () => {
  const brandedFood = normalizeFood({
    fdcId: 456,
    description: "Branded food",
    dataType: "Branded",
    servingSize: 32,
    servingSizeUnit: "g",
    householdServingFullText: "2 Tbsp",
    foodNutrients: [
      { nutrient: { id: 1008 }, amount: 312 },
      { nutrient: { id: 1003 }, amount: 12.5 },
    ],
  });
  const fluidServing = normalizeFood({
    fdcId: 457,
    description: "Fluid food",
    dataType: "Branded",
    servingSize: 240,
    servingSizeUnit: "ml",
    householdServingFullText: "1 cup",
    foodNutrients: [{ nutrient: { id: 1008 }, amount: 100 }],
  });

  assert.equal(brandedFood.nutrition.calories, 975);
  assert.equal(brandedFood.nutrition.protein, 39.0625);
  assert.equal(fluidServing.nutrition.calories, null);
  assert.deepEqual(brandedFood.portions, [
    { id: "serving-32", label: "2 Tbsp (32 g)", gramsPerUnit: 32 },
  ]);
  assert.deepEqual(fluidServing.portions, []);
});

test("uses a configured API key and limits DEMO_KEY fallback to non-production", () => {
  const oldKey = process.env.USDA_FDC_API_KEY;
  const oldNodeEnv = process.env.NODE_ENV;

  try {
    process.env.USDA_FDC_API_KEY = "test-key";
    process.env.NODE_ENV = "production";
    assert.equal(getApiKey(), "test-key");

    delete process.env.USDA_FDC_API_KEY;
    assert.throws(() => getApiKey(), { code: "USDA_API_KEY_MISSING" });

    process.env.NODE_ENV = "test";
    assert.equal(getApiKey(), "DEMO_KEY");
  } finally {
    if (oldKey === undefined) delete process.env.USDA_FDC_API_KEY;
    else process.env.USDA_FDC_API_KEY = oldKey;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldNodeEnv;
  }
});

test("searches FoodData Central using normalized results", async () => {
  const originalFetch = global.fetch;
  const oldKey = process.env.USDA_FDC_API_KEY;
  process.env.USDA_FDC_API_KEY = "test-key";
  let requestedUrl;

  global.fetch = async (url) => {
    requestedUrl = new URL(url);
    return {
      ok: true,
      json: async () => ({
        foods: [
          {
            fdcId: 455,
            description: "Branded apple snack",
            dataType: "Branded",
            servingSize: 50,
            servingSizeUnit: "g",
            foodNutrients: [{ nutrientId: 1008, value: 320 }],
          },
          {
            fdcId: 456,
            description: "Example apple",
            dataType: "Foundation",
            foodNutrients: [{ nutrientId: 1008, value: 52 }],
          },
          {
            fdcId: 457,
            description: "Unconvertible branded drink",
            dataType: "Branded",
            servingSize: 240,
            servingSizeUnit: "ml",
            foodNutrients: [{ nutrientId: 1008, value: 100 }],
          },
        ],
      }),
    };
  };

  try {
    const foods = await searchFoods("apple");
    assert.equal(foods[0].name, "Example apple");
    assert.equal(foods[1].name, "Branded apple snack");
    assert.equal(foods.length, 2);
    assert.equal(foods[0].nutrition.calories, 52);
    assert.equal(requestedUrl.pathname, "/fdc/v1/foods/search");
    assert.equal(requestedUrl.searchParams.get("query"), "apple");
    assert.equal(requestedUrl.searchParams.get("api_key"), "test-key");
  } finally {
    global.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.USDA_FDC_API_KEY;
    else process.env.USDA_FDC_API_KEY = oldKey;
  }
});

test("fetches USDA food detail records", async () => {
  const originalFetch = global.fetch;
  const oldKey = process.env.USDA_FDC_API_KEY;
  process.env.USDA_FDC_API_KEY = "test-key";
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      fdcId: 789,
      description: "Example portioned food",
      foodNutrients: [{ nutrient: { id: 1008 }, amount: 88 }],
      foodPortions: [{ portionDescription: "1 cup", gramWeight: 200 }],
    }),
  });

  try {
    const food = await getFoodDetails("789");
    assert.equal(food.externalId, "789");
    assert.equal(food.nutrition.calories, 88);
    assert.equal(food.portions[0].gramsPerUnit, 200);
  } finally {
    global.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.USDA_FDC_API_KEY;
    else process.env.USDA_FDC_API_KEY = oldKey;
  }
});
