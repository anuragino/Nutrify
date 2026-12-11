const NUTRIENT_IDS = {
  calories: 1008,
  protein: 1003,
  carbohydrates: 1005,
  fat: 1004,
  fiber: 1079,
  sugars: 2000,
  sodium: 1093,
  potassium: 1092,
  calcium: 1087,
  iron: 1089,
  vitaminC: 1162,
  vitaminD: 1114,
};

function getApiKey() {
  const configuredKey = process.env.USDA_FDC_API_KEY?.trim();
  if (configuredKey) return configuredKey;
  if (process.env.NODE_ENV !== "production") return "DEMO_KEY";

  const error = new Error("USDA FoodData Central API key is not configured.");
  error.code = "USDA_API_KEY_MISSING";
  throw error;
}

async function requestFoodDataCentral(path, params = {}) {
  const url = new URL(`https://api.nal.usda.gov/fdc/v1/${path}`);
  url.searchParams.set("api_key", getApiKey());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
  } catch (cause) {
    const error = new Error("USDA FoodData Central could not be reached.", {
      cause,
    });
    error.code = "USDA_UPSTREAM_UNAVAILABLE";
    throw error;
  }

  if (!response.ok) {
    const error = new Error("USDA FoodData Central returned an error.");
    error.code = response.status === 429 ? "USDA_RATE_LIMIT" : "USDA_UPSTREAM_ERROR";
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function getNutrientValue(nutrients = [], nutrientId) {
  const nutrient = nutrients.find(
    (item) => Number(item.nutrientId ?? item.nutrient?.id) === nutrientId
  );
  if (!nutrient) return null;

  const value = Number(nutrient.value ?? nutrient.amount);
  return Number.isFinite(value) ? value : null;
}

function normalizePortions(portions = []) {
  const normalized = [];
  const seen = new Set();

  for (const [index, portion] of portions.entries()) {
    const gramsPerUnit = Number(portion.gramWeight);
    if (!Number.isFinite(gramsPerUnit) || gramsPerUnit <= 0 || gramsPerUnit > 10000) {
      continue;
    }

    const amount = Number(portion.amount);
    const labelParts = [
      Number.isFinite(amount) && amount > 0 ? amount : null,
      portion.modifier,
      portion.measureUnit?.name,
    ].filter(Boolean);
    const label = String(portion.portionDescription || labelParts.join(" ")).trim();
    if (!label || seen.has(label.toLowerCase())) continue;

    seen.add(label.toLowerCase());
    normalized.push({
      id: `${index}-${gramsPerUnit}`,
      label,
      gramsPerUnit,
    });
  }

  return normalized;
}

function normalizeServingSizePortion(food) {
  const servingSize = Number(food.servingSize);
  const servingUnit = String(food.servingSizeUnit || "").trim().toLowerCase();
  if (!Number.isFinite(servingSize) || servingSize <= 0 || servingSize > 10000) {
    return null;
  }
  if (!["g", "gram", "grams", "gramme", "grammes"].includes(servingUnit)) {
    return null;
  }

  const householdServing = String(food.householdServingFullText || "").trim();
  const label = householdServing
    ? /\b\d+(?:\.\d+)?\s*g\b/i.test(householdServing)
      ? householdServing
      : `${householdServing} (${servingSize} g)`
    : `${servingSize} g serving`;

  return {
    id: `serving-${servingSize}`,
    label,
    gramsPerUnit: servingSize,
  };
}

function getNutritionScaleFactor(food) {
  if (food.dataType !== "Branded") return 1;
  const servingSize = Number(food.servingSize);
  const servingUnit = String(food.servingSizeUnit || "").trim().toLowerCase();
  if (!Number.isFinite(servingSize) || servingSize <= 0
    || !["g", "gram", "grams", "gramme", "grammes"].includes(servingUnit)) {
    return null;
  }
  return 100 / servingSize;
}

function normalizeFood(food) {
  const nutrients = food.foodNutrients || [];
  const scaleFactor = getNutritionScaleFactor(food);
  const nutrition = {};
  for (const [name, nutrientId] of Object.entries(NUTRIENT_IDS)) {
    const value = scaleFactor === null ? null : getNutrientValue(nutrients, nutrientId);
    nutrition[name] = value === null ? null : value * scaleFactor;
  }

  const portions = normalizePortions(food.foodPortions);
  const servingSizePortion = normalizeServingSizePortion(food);
  if (servingSizePortion && !portions.some((portion) => portion.label === servingSizePortion.label)) {
    portions.push(servingSizePortion);
  }

  return {
    source: "usda",
    externalId: String(food.fdcId),
    name: String(food.description || "Unnamed food"),
    dataType: String(food.dataType || ""),
    brandOwner: String(food.brandOwner || ""),
    image: null,
    nutrition,
    portions,
  };
}

async function searchFoods(query) {
  const response = await requestFoodDataCentral("foods/search", {
    query,
    pageSize: 50,
    dataType: "Foundation,SR Legacy,Survey (FNDDS),Branded",
  });

  const datasetRank = {
    Foundation: 0,
    "SR Legacy": 0,
    "Survey (FNDDS)": 0,
    Branded: 1,
  };

  return (response.foods || [])
    .filter((food) => food.fdcId && food.description
      && (food.dataType !== "Branded" || getNutritionScaleFactor(food) !== null))
    .map(normalizeFood)
    .sort((left, right) => (datasetRank[left.dataType] ?? 1) - (datasetRank[right.dataType] ?? 1))
    .slice(0, 20);
}

async function getFoodDetails(fdcId) {
  const food = await requestFoodDataCentral(`food/${fdcId}`);
  return normalizeFood(food);
}

module.exports = {
  getApiKey,
  getFoodDetails,
  normalizeFood,
  normalizePortions,
  normalizeServingSizePortion,
  searchFoods,
};
