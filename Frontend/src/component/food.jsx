import { useContext, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { authContext } from "../contexts/authContext";
import "./css/food.css";
import API_BASE_URL from "../api";
import { formatLocalDate } from "../utils/date";
import { scaleNutrition } from "../utils/nutrition";

const NUTRIENTS = [
    { name: "Calories", key: "calories", unit: "kcal" },
    { name: "Protein", key: "protein", unit: "g" },
    { name: "Carbohydrates", key: "carbohydrates", unit: "g" },
    { name: "Fat", key: "fat", unit: "g" },
    { name: "Fiber", key: "fiber", unit: "g" },
    { name: "Sugars", key: "sugars", unit: "g" },
    { name: "Sodium", key: "sodium", unit: "mg" },
    { name: "Potassium", key: "potassium", unit: "mg" },
    { name: "Calcium", key: "calcium", unit: "mg" },
    { name: "Iron", key: "iron", unit: "mg" },
    { name: "Vitamin C", key: "vitaminC", unit: "mg" },
    { name: "Vitamin D", key: "vitaminD", unit: "µg" }
];

function getFoodNutrition(food) {
    if (food.nutrition) return food.nutrition;

    return {
        calories: food.calories,
        protein: food.protein,
        carbohydrates: food.carbohydrates,
        fat: food.fat,
        fiber: food.fiber
    };
}

function formatNutrient(value, unit) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
        return "Not available";
    }

    const digits = unit === "kcal" ? 0 : 1;
    return `${Number(value).toFixed(digits)} ${unit}`;
}

export default function Food({ food, detailsLoading = false, suggestedGrams = null }) {
    const { loggedUser } = useContext(authContext);
    const [amount, setAmount] = useState(String(suggestedGrams || 100));
    const [portionId, setPortionId] = useState("grams");
    const [message, setMessage] = useState({ type: "", text: "" });
    const [tracking, setTracking] = useState(false);

    const portions = useMemo(
        () => [
            { id: "grams", label: "grams (g)", gramsPerUnit: 1 },
            ...(Array.isArray(food.portions) ? food.portions : [])
        ],
        [food.portions]
    );
    const selectedPortion = portions.find((portion) => portion.id === portionId) || portions[0];
    const amountValue = Number(amount);
    const totalGrams = amountValue * selectedPortion.gramsPerUnit;
    const nutrition = scaleNutrition(getFoodNutrition(food), totalGrams);
    const validAmount = Number.isFinite(amountValue)
        && amountValue > 0
        && amountValue <= 10000
        && Number.isFinite(totalGrams)
        && totalGrams >= 1
        && totalGrams <= 50000;

    useEffect(() => {
        setAmount(String(suggestedGrams || 100));
        setPortionId("grams");
        setMessage({ type: "", text: "" });
    }, [food.externalId, food._id, food.name, suggestedGrams]);

    function handlePortionChange(event) {
        const nextId = event.target.value;
        setPortionId(nextId);
        setAmount(nextId === "grams" ? String(suggestedGrams || 100) : "1");
        setMessage({ type: "", text: "" });
    }

    async function trackFoodItem(event) {
        event.preventDefault();
        if (!validAmount) {
            setMessage({ type: "error", text: "Enter a valid portion amount to continue." });
            return;
        }

        const isUsdaFood = food.source === "usda";
        const trackItem = {
            foodId: isUsdaFood ? undefined : food._id,
            externalFoodId: isUsdaFood ? food.externalId : undefined,
            foodName: food.name,
            foodSource: isUsdaFood ? "usda" : "local",
            details: nutrition,
            portionAmount: amountValue,
            portionLabel: portionId === "grams" ? "g" : selectedPortion.label,
            quantity: totalGrams,
            eatenDate: formatLocalDate(new Date())
        };

        setTracking(true);
        setMessage({ type: "", text: "" });
        try {
            const response = await fetch(`${API_BASE_URL}/track`, {
                method: "POST",
                body: JSON.stringify(trackItem),
                headers: {
                    Authorization: `Bearer ${loggedUser.token}`,
                    "Content-Type": "application/json"
                }
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not track this food.");
            }

            setMessage({
                type: "success",
                text: `${data.message} (${Number(totalGrams.toFixed(1))} g)`
            });
        } catch (error) {
            setMessage({
                type: "error",
                text: error instanceof Error ? error.message : "Could not track this food."
            });
        } finally {
            setTracking(false);
        }
    }

    function handleImageError(event) {
        if (!event.currentTarget.src.endsWith("/searchfood.png")) {
            event.currentTarget.src = "/searchfood.png";
        }
    }

    const image = food.image || food.imageUrl || "/searchfood.png";
    const sourceLabel = food.source === "usda"
        ? `USDA FoodData Central${food.dataType ? ` · ${food.dataType}` : ""}${food.brandOwner ? ` · ${food.brandOwner}` : ""}`
        : "Nutrify food library";

    return (
        <article className="food">
            <div className="food-img">
                <img
                    className="food-image"
                    src={image}
                    alt={food.name}
                    onError={handleImageError}
                />
            </div>

            <section className="food-info">
                <div className="food-title">
                    <p className="food-source">{sourceLabel}</p>
                    <h2>{food.name}</h2>
                    <p className="food-serving-summary">
                        Nutrition shown for {Number.isFinite(totalGrams) ? Number(totalGrams.toFixed(1)) : 0} g.
                    </p>
                    {suggestedGrams && (
                        <p className="food-estimate-note">
                            Photo estimate: about {suggestedGrams} g. Adjust the amount to match your serving.
                        </p>
                    )}
                </div>

                <form className="track-sec" onSubmit={trackFoodItem}>
                    <div className="portion-control">
                        <label htmlFor="food-portion">Serving unit</label>
                        <select
                            id="food-portion"
                            value={selectedPortion.id}
                            onChange={handlePortionChange}
                        >
                            {portions.map((portion) => (
                                <option key={portion.id} value={portion.id}>
                                    {portion.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="track-control">
                        <label className="portion-amount-label" htmlFor="food-amount">
                            {portionId === "grams" ? "Amount in grams" : "Number of portions"}
                        </label>
                        <input
                            id="food-amount"
                            type="number"
                            min={portionId === "grams" ? "1" : "0.1"}
                            max="10000"
                            step={portionId === "grams" ? "1" : "0.1"}
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                            className="inp"
                            inputMode="decimal"
                            aria-describedby="food-portion-help"
                        />
                        <button className="btn" type="submit" disabled={!validAmount || detailsLoading || tracking}>
                            {detailsLoading ? "Loading portions…" : tracking ? "Adding…" : "Track food"}
                        </button>
                    </div>
                    <p className="portion-help" id="food-portion-help">
                        {portionId === "grams"
                            ? "Nutrition is calculated from the selected weight."
                            : `${selectedPortion.gramsPerUnit} g per ${selectedPortion.label}.`}
                    </p>
                    <p className={`food-message ${message.type}`} role="status" aria-live="polite">
                        {message.text}
                    </p>
                </form>

                <section className="nutrient-info" aria-label="Nutrition for selected portion">
                    {NUTRIENTS.map((item) => (
                        <article className="nutrient" key={item.key}>
                            <span className="nutrient-name">{item.name}</span>
                            <strong className="n-value">{formatNutrient(nutrition[item.key], item.unit)}</strong>
                        </article>
                    ))}
                </section>

                {food.source === "usda" && (
                    <p className="food-attribution">
                        USDA FoodData Central data is provided for informational use.
                    </p>
                )}
            </section>
        </article>
    );
}

Food.propTypes = {
    food: PropTypes.shape({
        _id: PropTypes.string,
        externalId: PropTypes.string,
        source: PropTypes.oneOf(["local", "usda"]),
        name: PropTypes.string.isRequired,
        image: PropTypes.string,
        imageUrl: PropTypes.string,
        dataType: PropTypes.string,
        brandOwner: PropTypes.string,
        portions: PropTypes.arrayOf(PropTypes.shape({
            id: PropTypes.string.isRequired,
            label: PropTypes.string.isRequired,
            gramsPerUnit: PropTypes.number.isRequired
        })),
        nutrition: PropTypes.objectOf(PropTypes.oneOfType([
            PropTypes.number,
            PropTypes.oneOf([null])
        ])),
        calories: PropTypes.number,
        protein: PropTypes.number,
        carbohydrates: PropTypes.number,
        fat: PropTypes.number,
        fiber: PropTypes.number
    }).isRequired,
    detailsLoading: PropTypes.bool,
    suggestedGrams: PropTypes.number
};
