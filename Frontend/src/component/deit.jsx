import { useContext, useEffect, useMemo, useState } from "react";
import { authContext } from "../contexts/authContext";
import Header from "./header"
import "./css/diet.css"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendar } from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import API_BASE_URL from "../api";
import { formatDateDisplay, formatLocalDate, getLocalDateRange } from "../utils/date";

const ADDITIONAL_NUTRIENTS = [
    { key: "sugars", label: "Sugars", unit: "g" },
    { key: "sodium", label: "Sodium", unit: "mg" },
    { key: "potassium", label: "Potassium", unit: "mg" },
    { key: "calcium", label: "Calcium", unit: "mg" },
    { key: "iron", label: "Iron", unit: "mg" },
    { key: "vitaminC", label: "Vitamin C", unit: "mg" },
    { key: "vitaminD", label: "Vitamin D", unit: "µg" }
];

function formatNutrient(value, unit) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
        return "—";
    }
    return `${Number(Number(value).toFixed(1))} ${unit}`;
}

function formatServing(item) {
    const grams = Number(item.quantity);
    const gramsText = `${Number.isFinite(grams) ? Number(grams.toFixed(1)) : 0} g`;
    if (!item.portionLabel || item.portionLabel === "g") return gramsText;

    const amount = Number(item.portionAmount);
    const portionText = Number.isFinite(amount) && amount !== 1
        ? `${Number(amount.toFixed(2))} × ${item.portionLabel}`
        : item.portionLabel;
    return `${portionText} (${gramsText})`;
}

export default function Diet(){

    const navigate = useNavigate();

    // Context Data (Globally exist)
    const loggedData = useContext(authContext)
    const { setLoggedUser } = loggedData;

    // items i.e. foodItem that will display
    const [items, setItems] = useState([])
    const [loadError, setLoadError] = useState("")
    const [loading, setLoading] = useState(true)

    // current Date diet Track
    const [date, setDate] = useState(formatLocalDate(new Date()));

    // Initialy when you hadn't eaten
    const total = useMemo(() => items.reduce((result, item) => {
        if (item.details) {
            result.totalCaloreis += item.details.calories || 0;
            result.totalProtein += item.details.protein || 0;
            result.totalCarbs += item.details.carbohydrates || 0;
            result.totalFats += item.details.fat || 0;
            result.totalFiber += item.details.fiber || 0;
        }
        return result;
    }, {
        totalCaloreis: 0,
        totalProtein: 0,
        totalCarbs: 0,
        totalFats: 0,
        totalFiber: 0
    }), [items]);

    // it'll be called when the date changes (fetch will be called and setItems will happen)
    useEffect(()=>{
        const controller = new AbortController();
        let isCurrentRequest = true;
        setLoading(true);
        setItems([]);
        setLoadError("");
        const range = new URLSearchParams(getLocalDateRange(date));
        fetch(`${API_BASE_URL}/track/${loggedData.loggedUser.userid}/${date}?${range}`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${loggedData.loggedUser.token}`
            },
            signal: controller.signal
        })
        .then(async (response)=>{
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not load your food entries.");
            }
            if (!Array.isArray(data)) {
                throw new Error("The server returned an invalid food log.");
            }
            // Adding the foodItem that will display
            if (isCurrentRequest) setItems(data);
        })
        .catch((error)=>{
            if (error instanceof Error && error.name === "AbortError") return;
            if (isCurrentRequest) {
                setLoadError(error instanceof Error ? error.message : "Could not load your food entries.");
            }
        })
        .finally(()=>{
            if (isCurrentRequest) setLoading(false);
        });
        return () => {
            isCurrentRequest = false;
            controller.abort();
        };
    }, [date, loggedData.loggedUser.token, loggedData.loggedUser.userid])

    useEffect(() => {
        setLoggedUser((prevState) => {
            return { ...prevState, Total: total };
        });
    }, [setLoggedUser, total]);

    // function logout(){
    //     localStorage.removeItem("nutrify-user");
    //     loggedData.setLoggedUser(null);
    //     navigate("/login");
    // } 
    
    return(
        <main className="container diet-container">
            <Header/>
            <header className="diet-heading">
                <p className="diet-eyebrow">YOUR FOOD JOURNAL</p>
                <h1>Food history</h1>
                <p>Look back on your meals and nutrition, one day at a time.</p>
            </header>
            <div className="logdate">
                <div className="date-input-container">
                    <span className="date-input-label">Choose a date</span>
                    <span className="date-input-display" aria-hidden="true">{formatDateDisplay(date)}</span>
                    <input
                        id="diet-date"
                        aria-label="Select meal history date"
                        lang="en-GB"
                        type="date"
                        className="styled-date-input"
                        value={date} // set value to date state
                        onChange={(event) => {
                            setDate(event.target.value);
                        }}
                    />
                    <label htmlFor="diet-date">
                        <FontAwesomeIcon className="calendar-icon" icon={faCalendar} />
                    </label>

                </div>
            </div>

            {/* Display the total Calories you have eaten today or on a particular Date */}
            <section className="item cal-div diet-summary" aria-label="Nutrition summary">
                <div className="tol-cal">
                    <div className="diet-summary-title">
                        <p className="diet-eyebrow">DAILY TOTAL</p>
                        <h2>Nutrition summary</h2>
                    </div>
                    <article className="nutrient nut1">
                        <img className="cal-img" src="/symbol/calories.png" alt="Calories" />
                        <h3 className="n-value">{total.totalCaloreis} Kcal</h3>
                    </article>
                </div>
                
                <div className="nut-info">
                    <article className="nutrient">
                        <img className="nut-img1" src="/symbol/Protein.png" alt="protein" />
                        <p className="n-value">{total.totalProtein}g</p>
                    </article>

                    <article className="nutrient">
                        <img className="nut-img1" src="/symbol/carb.png" alt="carb" />
                        <p className="n-value">{total.totalCarbs}g</p>
                    </article>

                    <article className="nutrient">
                        <img className="nut-img1" src="/symbol/fat.png" alt="fat" />
                        <p className="n-value">{total.totalFats}g</p>
                    </article>

                    <article className="nutrient">
                        <img className="nut-img1" src="/symbol/Fiber.png" alt="fiber" />
                        <p className="n-value">{total.totalFiber}g</p>
                    </article>
                </div>
            </section>

            <section className="diet-entries" aria-labelledby="diet-entries-title">
                <div className="diet-section-heading">
                    <div>
                        <p className="diet-eyebrow">MEALS</p>
                        <h2 id="diet-entries-title">Food items</h2>
                    </div>
                    {!loading && <span className="diet-entry-count">{items.length} {items.length === 1 ? "entry" : "entries"}</span>}
                </div>
                {loading ? (
                    <p className="diet-loading" role="status">Loading your food history...</p>
                ) : loadError ? (
                    <p className="error" role="alert">{loadError}</p>
                ) : items.length ? (
                    items.map((item) => {
                        if (!item?.details) return null;
                        const additionalNutrients = ADDITIONAL_NUTRIENTS.filter(
                            (nutrient) => item.details[nutrient.key] !== null
                                && item.details[nutrient.key] !== undefined
                        );
                        return (
                            <article className="item diet-entry" key={item._id}>
                                <div className="diet-entry-title">
                                    <h3>{item.foodName || item.foodId?.name || "Food entry"}</h3>
                                    <p>
                                        {formatNutrient(item.details.calories, "kcal")}
                                        {" · "}{formatServing(item)}
                                        {item.foodSource === "usda" && " · USDA FoodData Central"}
                                    </p>
                                </div>
                                <div className="nut-info">
                                    <article className="nt">
                                        <p className="n-title">Protein</p>
                                        <p className="n-value">{formatNutrient(item.details.protein, "g")}</p>
                                    </article>
                                    <article className="nt">
                                        <p className="n-title">Carbs</p>
                                        <p className="n-value">{formatNutrient(item.details.carbohydrates, "g")}</p>
                                    </article>
                                    <article className="nt">
                                        <p className="n-title">Fat</p>
                                        <p className="n-value">{formatNutrient(item.details.fat, "g")}</p>
                                    </article>
                                    <article className="nt">
                                        <p className="n-title">Fiber</p>
                                        <p className="n-value">{formatNutrient(item.details.fiber, "g")}</p>
                                    </article>
                                </div>
                                {additionalNutrients.length > 0 && (
                                    <details className="diet-additional-nutrients">
                                        <summary>Additional nutrition</summary>
                                        <div className="additional-nutrient-grid">
                                            {additionalNutrients.map((nutrient) => (
                                                <div key={nutrient.key}>
                                                    <span>{nutrient.label}</span>
                                                    <strong>{formatNutrient(item.details[nutrient.key], nutrient.unit)}</strong>
                                                </div>
                                            ))}
                                        </div>
                                    </details>
                                )}
                            </article>
                        );
                    })
                ) : (
                    <div className="eat-food">
                        <img src="/addfood.png" alt="" aria-hidden="true" />
                        <h3>No meals logged for this day</h3>
                        <p>Start tracking a meal to build your daily nutrition history.</p>
                        <button className="btn" type="button" onClick={() => navigate("/track")}>
                            Add a meal
                        </button>
                    </div>
                )}
            </section>
        </main>
    )
}
