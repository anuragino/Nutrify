import { useContext, useEffect, useRef, useState } from "react";
import { authContext } from "../contexts/authContext";
import Header from "./header";
import "./css/water.css";
import API_BASE_URL from "../api";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faCalendarDays,
    faChevronLeft,
    faChevronRight
} from "@fortawesome/free-solid-svg-icons";
import { formatDateDisplay } from "../utils/date";
import { getProgressPercent, shiftDate, toMilliliters } from "../utils/water";

const DEFAULT_DAILY_GOAL_ML = 2000;
const MILLILITERS_PER_LITER = 1000;

function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function getLocalDate() {
    return formatLocalDate(new Date());
}

function formatInputValue(amountMl, unit) {
    return unit === "L"
        ? String(Number((amountMl / MILLILITERS_PER_LITER).toFixed(3)))
        : String(amountMl);
}

function formatVolume(amountMl) {
    const liters = (amountMl / MILLILITERS_PER_LITER).toLocaleString(undefined, {
        maximumFractionDigits: 3
    });
    return `${amountMl.toLocaleString()} ml / ${liters} L`;
}

export default function Water() {
    const { loggedUser } = useContext(authContext);
    const [date, setDate] = useState(getLocalDate);
    const [amount, setAmount] = useState("250");
    const [amountUnit, setAmountUnit] = useState("ml");
    const [goalMl, setGoalMl] = useState(DEFAULT_DAILY_GOAL_ML);
    const [goalUnit, setGoalUnit] = useState("L");
    const [goalDraft, setGoalDraft] = useState(null);
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);
    const [celebrating, setCelebrating] = useState(false);
    const celebrationTimer = useRef(null);
    const totalMl = entries.reduce((total, entry) => total + entry.amountMl, 0);
    // Clamp only the progress display; keep the actual intake total available to the user.
    const progressMl = Math.min(totalMl, goalMl);
    const progressPercent = getProgressPercent(totalMl, goalMl);
    const isBusy = loading || saving;
    const goalAmount = goalDraft ?? formatInputValue(goalMl, goalUnit);
    const today = getLocalDate();

    function changeDateBy(days) {
        const nextDate = shiftDate(date, days);
        if (nextDate <= today) {
            setDate(nextDate);
        }
    }

    useEffect(() => () => {
        if (celebrationTimer.current) {
            clearTimeout(celebrationTimer.current);
        }
    }, []);

    useEffect(() => {
        // Ignore responses from an earlier date if the user changes the selected day mid-request.
        let isCurrentRequest = true;

        async function loadEntries() {
            setLoading(true);
            setEntries([]);
            setMessage(null);

            try {
                const headers = { Authorization: `Bearer ${loggedUser.token}` };
                const [entriesResponse, goalResponse] = await Promise.all([
                    fetch(`${API_BASE_URL}/water/${date}`, { headers }),
                    fetch(`${API_BASE_URL}/water/goal`, { headers })
                ]);
                const [entriesData, goalData] = await Promise.all([
                    entriesResponse.json(),
                    goalResponse.json()
                ]);

                if (!entriesResponse.ok) {
                    throw new Error(entriesData.message || "Could not load water entries.");
                }
                if (!goalResponse.ok) {
                    throw new Error(goalData.message || "Could not load your daily goal.");
                }
                if (!Array.isArray(entriesData)) {
                    throw new Error("The server returned an invalid water log.");
                }
                if (!Number.isSafeInteger(goalData.waterGoalMl) || goalData.waterGoalMl < 1) {
                    throw new Error("The server returned an invalid water goal.");
                }
                if (isCurrentRequest) {
                    setEntries(entriesData);
                    setGoalMl(goalData.waterGoalMl);
                }
            } catch (error) {
                if (isCurrentRequest) {
                    setMessage({
                        type: "error",
                        text: error instanceof Error ? error.message : "Could not load water entries."
                    });
                }
            } finally {
                if (isCurrentRequest) {
                    setLoading(false);
                }
            }
        }

        loadEntries();
        return () => {
            isCurrentRequest = false;
        };
    }, [date, loggedUser.token]);

    function celebrateGoal() {
        // Restart the animation timer so each newly reached goal gets a full celebration.
        if (celebrationTimer.current) {
            clearTimeout(celebrationTimer.current);
        }
        setCelebrating(true);
        celebrationTimer.current = setTimeout(() => {
            setCelebrating(false);
            celebrationTimer.current = null;
        }, 4000);
    }

    async function logWater(amountMl) {
        setSaving(true);
        setMessage(null);
        // Compare against the pre-save total so celebration occurs only when crossing the goal.
        const totalBeforeEntry = totalMl;

        try {
            const response = await fetch(`${API_BASE_URL}/water`, {
                method: "POST",
                body: JSON.stringify({ amountMl, date }),
                headers: {
                    Authorization: `Bearer ${loggedUser.token}`,
                    "Content-Type": "application/json"
                }
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not save this water entry.");
            }

            setEntries((currentEntries) => [data, ...currentEntries]);
            setMessage({ type: "success", text: `Added ${formatVolume(amountMl)}.` });
            if (totalBeforeEntry < goalMl && totalBeforeEntry + amountMl >= goalMl) {
                celebrateGoal();
            }
        } catch (error) {
            setMessage({
                type: "error",
                text: error instanceof Error ? error.message : "Could not save this water entry."
            });
        } finally {
            setSaving(false);
        }
    }

    async function saveGoal(event) {
        event.preventDefault();
        const nextGoalMl = toMilliliters(goalAmount, goalUnit);
        if (nextGoalMl === null) {
            setMessage({
                type: "error",
                text: "Enter a positive goal in whole milliliters or up to three decimal places in liters."
            });
            return;
        }

        setSaving(true);
        setMessage(null);
        // Lowering a goal can complete it immediately; celebrate only on a below-to-reached transition.
        const wasBelowGoal = totalMl < goalMl;

        try {
            const response = await fetch(`${API_BASE_URL}/water/goal`, {
                method: "PUT",
                body: JSON.stringify({ goalMl: nextGoalMl }),
                headers: {
                    Authorization: `Bearer ${loggedUser.token}`,
                    "Content-Type": "application/json"
                }
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not save your daily goal.");
            }
            if (!Number.isSafeInteger(data.waterGoalMl) || data.waterGoalMl < 1) {
                throw new Error("The server returned an invalid water goal.");
            }

            setGoalMl(data.waterGoalMl);
            setGoalDraft(null);
            setMessage({ type: "success", text: "Daily goal updated." });
            if (wasBelowGoal && totalMl >= data.waterGoalMl) {
                celebrateGoal();
            }
        } catch (error) {
            setMessage({
                type: "error",
                text: error instanceof Error ? error.message : "Could not save your daily goal."
            });
        } finally {
            setSaving(false);
        }
    }

    function handleSubmit(event) {
        event.preventDefault();
        const amountMl = toMilliliters(amount, amountUnit);

        if (amountMl === null) {
            setMessage({
                type: "error",
                text: "Enter whole milliliters or liters to three decimal places."
            });
            return;
        }

        logWater(amountMl);
    }

    return (
        <main className="container water-container">
            <Header />
            <header className="water-heading">
                <h1>Water intake</h1>
                <p>Log your water and see your total for the day.</p>
            </header>

            <section className="water-card" aria-label="Daily water intake">
                <div className="water-dashboard">
                    <section className="water-progress-panel" aria-labelledby="water-progress-title">
                        <h2 id="water-progress-title">Daily progress</h2>
                        <div
                            className="water-progress-ring"
                            role="progressbar"
                            aria-label="Water intake progress"
                            aria-valuemin={0}
                            aria-valuemax={goalMl}
                            aria-valuenow={progressMl}
                            aria-valuetext={`${formatVolume(totalMl)} of ${formatVolume(goalMl)}`}
                            style={{ "--progress": `${progressPercent}%` }}
                        >
                            <div className="water-ring-content">
                                <p className="water-ring-total">{formatVolume(totalMl)}</p>
                                <p className="water-ring-goal">of {formatVolume(goalMl)} goal</p>
                                <p className="water-ring-percent">{Math.round(progressPercent)}% complete</p>
                            </div>
                        </div>
                        <p className="water-progress-caption">
                            {totalMl >= goalMl
                                ? `Goal reached. Your target stays ${formatVolume(goalMl)}.`
                                : `${(goalMl - totalMl).toLocaleString()} ml to reach your goal.`}
                        </p>
                    </section>

                    <section className="water-controls-panel" aria-label="Water log controls">
                        <div className="water-date">
                            <div className="water-date-navigation">
                                <button
                                    type="button"
                                    className="water-date-arrow"
                                    aria-label="Previous day"
                                    disabled={isBusy}
                                    onClick={() => changeDateBy(-1)}
                                >
                                    <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
                                </button>
                                <div className="water-date-copy">
                                    <label htmlFor="water-date">Intake date</label>
                                    <p>{formatDateDisplay(date)}</p>
                                </div>
                                <button
                                    type="button"
                                    className="water-date-arrow"
                                    aria-label="Next day"
                                    disabled={isBusy || date >= today}
                                    onClick={() => changeDateBy(1)}
                                >
                                    <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
                                </button>
                            </div>
                            <button
                                type="button"
                                className="water-today-button"
                                disabled={isBusy || date === today}
                                onClick={() => setDate(today)}
                            >
                                Today
                            </button>
                            <div className="water-date-field">
                                <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" />
                                <span className="water-date-display" aria-hidden="true">
                                    {formatDateDisplay(date)}
                                </span>
                                <input
                                    id="water-date"
                                    className="water-date-input"
                                    aria-label="Select water intake date"
                                    lang="en-GB"
                                    type="date"
                                    value={date}
                                    max={today}
                                    required
                                    disabled={isBusy}
                                    onChange={(event) => setDate(event.target.value)}
                                />
                            </div>
                        </div>

                        <form className="water-goal-form" onSubmit={saveGoal}>
                            <div className="water-form-heading">
                                <label htmlFor="water-goal">Daily goal</label>
                                <p>Current target: {formatVolume(goalMl)}</p>
                            </div>
                            <div className="water-input-controls">
                                <input
                                    id="water-goal"
                                    type="number"
                                    min={goalUnit === "L" ? "0.001" : "1"}
                                    step={goalUnit === "L" ? "0.001" : "1"}
                                    value={goalAmount}
                                    disabled={isBusy}
                                    onChange={(event) => setGoalDraft(event.target.value)}
                                />
                                <select
                                    aria-label="Daily goal unit"
                                    value={goalUnit}
                                    disabled={isBusy}
                                    onChange={(event) => {
                                        const nextUnit = event.target.value;
                                        const currentGoalMl = toMilliliters(goalAmount, goalUnit);
                                        setGoalUnit(nextUnit);
                                        setGoalDraft(
                                            currentGoalMl === null
                                                ? ""
                                                : formatInputValue(currentGoalMl, nextUnit)
                                        );
                                    }}
                                >
                                    <option value="ml">ml</option>
                                    <option value="L">L</option>
                                </select>
                                <button className="btn water-save-goal" type="submit" disabled={isBusy}>
                                    Save goal
                                </button>
                            </div>
                        </form>

                        <form className="water-entry-form" onSubmit={handleSubmit}>
                            <label htmlFor="water-amount">Add water</label>
                            <div className="water-input-controls">
                                <input
                                    id="water-amount"
                                    type="number"
                                    min={amountUnit === "L" ? "0.001" : "1"}
                                    step={amountUnit === "L" ? "0.001" : "1"}
                                    value={amount}
                                    disabled={isBusy}
                                    onChange={(event) => setAmount(event.target.value)}
                                />
                                <select
                                    aria-label="Water amount unit"
                                    value={amountUnit}
                                    disabled={isBusy}
                                    onChange={(event) => {
                                        const nextUnit = event.target.value;
                                        const currentAmountMl = toMilliliters(amount, amountUnit);
                                        setAmountUnit(nextUnit);
                                        if (currentAmountMl !== null) {
                                            setAmount(formatInputValue(currentAmountMl, nextUnit));
                                        }
                                    }}
                                >
                                    <option value="ml">ml</option>
                                    <option value="L">L</option>
                                </select>
                                <button className="btn water-add-button" type="submit" disabled={isBusy}>
                                    Add
                                </button>
                            </div>
                        </form>

                        <div className="water-quick-add" role="group" aria-label="Quick add water">
                            {[250, 500].map((quickAmount) => (
                                <button
                                    key={quickAmount}
                                    type="button"
                                    className="water-quick-button"
                                    disabled={isBusy}
                                    onClick={() => logWater(quickAmount)}
                                >
                                    +{quickAmount} ml
                                </button>
                            ))}
                        </div>
                        <p className="water-goal-note">Your daily goal stays fixed until you choose to edit it.</p>
                    </section>
                </div>
            </section>

            <section className="water-history" aria-labelledby="water-history-title">
                <h2 id="water-history-title">Entries for {formatDateDisplay(date)}</h2>
                {loading ? (
                    <p role="status">Loading water entries...</p>
                ) : entries.length > 0 ? (
                    <ul>
                        {entries.map((entry) => (
                            <li key={entry._id}>
                                <span>{formatVolume(entry.amountMl)}</span>
                                <time dateTime={entry.createdAt}>
                                    {new Date(entry.createdAt).toLocaleTimeString([], {
                                        hour: "numeric",
                                        minute: "2-digit"
                                    })}
                                </time>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>No water logged for this day yet.</p>
                )}
            </section>

            {message && (
                <p className={`water-message ${message.type}`} role="status" aria-live="polite">
                    {message.text}
                </p>
            )}

            {celebrating && (
                <div className="water-celebration" role="status" aria-live="polite">
                    <div className="water-confetti" aria-hidden="true">
                        {Array.from({ length: 36 }, (_, index) => (
                            <span
                                key={index}
                                style={{
                                    left: `${(index * 37) % 100}%`,
                                    animationDelay: `${(index % 7) * 0.06}s`
                                }}
                            />
                        ))}
                    </div>
                    <p className="water-celebration-message">Daily goal reached! Great job!</p>
                </div>
            )}
        </main>
    );
}
