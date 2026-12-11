import { useContext, useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import PropTypes from "prop-types";
import { faArrowTrendDown, faBullseye, faCalendarDays, faScaleBalanced } from "@fortawesome/free-solid-svg-icons";
import { authContext } from "../contexts/authContext";
import API_BASE_URL from "../api";
import Header from "./header";
import "./css/plan.css";

const INITIAL_FORM = {
    age: "",
    heightCm: "",
    currentWeightKg: "",
    targetWeightKg: "",
    durationDays: "90",
    activityLevel: "light"
};

async function requestPlan(path, token, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...options.headers
        }
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || "Could not update your nutrition plan.");
    }
    return data;
}

function formatPlanDate(value) {
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(date);
}

function getLatestCheckIn(checkIns = []) {
    return [...checkIns].sort((left, right) => right.date.localeCompare(left.date))[0];
}

function getProgressPercent(plan, latestWeight) {
    const total = plan.targetWeightKg - plan.currentWeightKg;
    if (!total) return 0;
    const progress = (latestWeight - plan.currentWeightKg) / total;
    return Math.max(0, Math.min(1, progress)) * 100;
}

export default function Plan() {
    const { loggedUser } = useContext(authContext);
    const [plan, setPlan] = useState(null);
    const [form, setForm] = useState(INITIAL_FORM);
    const [targetDraft, setTargetDraft] = useState(null);
    const [checkInWeight, setCheckInWeight] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    useEffect(() => {
        let active = true;
        requestPlan("/plans/active", loggedUser.token)
            .then(({ plan: activePlan }) => {
                if (!active) return;
                setPlan(activePlan);
                if (activePlan) {
                    setTargetDraft({
                        calories: String(activePlan.targets.calories),
                        protein: String(activePlan.targets.protein),
                        carbohydrates: String(activePlan.targets.carbohydrates),
                        fat: String(activePlan.targets.fat)
                    });
                    setForm({
                        age: String(activePlan.age),
                        heightCm: String(activePlan.heightCm),
                        currentWeightKg: String(activePlan.currentWeightKg),
                        targetWeightKg: String(activePlan.targetWeightKg),
                        durationDays: String(activePlan.durationDays),
                        activityLevel: activePlan.activityLevel
                    });
                    setCheckInWeight(String(
                        getLatestCheckIn(activePlan.checkIns)?.weightKg || activePlan.currentWeightKg
                    ));
                }
            })
            .catch((requestError) => {
                if (active) setError(requestError.message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [loggedUser.token]);

    const latestCheckIn = useMemo(
        () => getLatestCheckIn(plan?.checkIns),
        [plan?.checkIns]
    );
    const currentWeight = latestCheckIn?.weightKg ?? plan?.currentWeightKg;
    const progressPercent = plan ? getProgressPercent(plan, currentWeight) : 0;
    const remainingDays = plan
        ? Math.max(0, Math.ceil(
            (new Date(`${plan.endDate}T00:00:00Z`) - new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`))
            / 86400000
        ))
        : 0;

    function updateForm(event) {
        const { name, value } = event.target;
        setForm((current) => ({ ...current, [name]: value }));
    }

    async function createPlan(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setMessage("");
        try {
            const result = await requestPlan("/plans", loggedUser.token, {
                method: "POST",
                body: JSON.stringify({
                    ...form,
                    age: Number(form.age),
                    heightCm: Number(form.heightCm),
                    currentWeightKg: Number(form.currentWeightKg),
                    targetWeightKg: Number(form.targetWeightKg),
                    durationDays: Number(form.durationDays)
                })
            });
            setPlan(result.plan);
            setTargetDraft({
                calories: String(result.plan.targets.calories),
                protein: String(result.plan.targets.protein),
                carbohydrates: String(result.plan.targets.carbohydrates),
                fat: String(result.plan.targets.fat)
            });
            setCheckInWeight(String(form.currentWeightKg));
            setMessage("Your plan is ready. Daily targets are estimates you can review.");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function saveTargets(event) {
        event.preventDefault();
        if (!plan) return;

        setSaving(true);
        setError("");
        setMessage("");
        try {
            const result = await requestPlan(`/plans/${plan._id}/targets`, loggedUser.token, {
                method: "PUT",
                body: JSON.stringify(Object.fromEntries(
                    Object.entries(targetDraft).map(([key, value]) => [key, Number(value)])
                ))
            });
            setPlan(result.plan);
            setMessage("Your daily targets have been updated.");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function saveCheckIn(event) {
        event.preventDefault();
        if (!plan) return;

        setSaving(true);
        setError("");
        setMessage("");
        try {
            const result = await requestPlan(`/plans/${plan._id}/checkins`, loggedUser.token, {
                method: "POST",
                body: JSON.stringify({ weightKg: Number(checkInWeight) })
            });
            setPlan(result.plan);
            setMessage("Today’s progress has been saved.");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <main className="container plan-container">
            <Header />
            <header className="plan-hero">
                <p className="plan-eyebrow">YOUR PERSONAL JOURNEY</p>
                <h1>A steady plan, made for you.</h1>
                <p>Set a realistic goal, get a flexible nutrition starting point, and track your progress over time.</p>
            </header>

            {loading ? (
                <p className="plan-status" role="status">Loading your plan…</p>
            ) : plan ? (
                <section className="active-plan" aria-labelledby="active-plan-title">
                    <div className="active-plan-top">
                        <div>
                            <p className="plan-eyebrow">ACTIVE PLAN</p>
                            <h2 id="active-plan-title">
                                {plan.targetWeightKg < plan.currentWeightKg ? "Your weight-loss journey" : "Your weight-gain journey"}
                            </h2>
                            <p>{formatPlanDate(plan.startDate)} – {formatPlanDate(plan.endDate)}</p>
                        </div>
                        <span className="plan-days-left">
                            <strong>{remainingDays}</strong>
                            <small>days left</small>
                        </span>
                    </div>

                    <div className="plan-weight-progress">
                        <div className="plan-weight-labels">
                            <span>Start <strong>{plan.currentWeightKg} kg</strong></span>
                            <span>Latest <strong>{currentWeight} kg</strong></span>
                            <span>Goal <strong>{plan.targetWeightKg} kg</strong></span>
                        </div>
                        <div
                            className="plan-progress-track"
                            role="progressbar"
                            aria-label="Progress toward your target weight"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow={Math.round(progressPercent)}
                        >
                            <span style={{ width: `${progressPercent}%` }} />
                        </div>
                        <p>{Math.round(progressPercent)}% of the planned weight change so far. Progress can vary day to day.</p>
                    </div>

                    <div className="plan-target-grid" aria-label="Suggested daily nutrition targets">
                        <article>
                            <span>Calories</span>
                            <strong>{plan.targets.calories}</strong>
                            <small>kcal / day</small>
                        </article>
                        <article>
                            <span>Protein</span>
                            <strong>{plan.targets.protein} g</strong>
                            <small>daily target</small>
                        </article>
                        <article>
                            <span>Carbohydrates</span>
                            <strong>{plan.targets.carbohydrates} g</strong>
                            <small>daily target</small>
                        </article>
                        <article>
                            <span>Fat</span>
                            <strong>{plan.targets.fat} g</strong>
                            <small>daily target</small>
                        </article>
                    </div>

                    <form className="plan-checkin" onSubmit={saveCheckIn}>
                        <div>
                            <p className="plan-eyebrow">DAILY CHECK-IN</p>
                            <h3>How are you doing today?</h3>
                            <p>Weight is optional to track and your entries stay private to your account.</p>
                        </div>
                        <label htmlFor="plan-checkin-weight">Today&apos;s weight (kg)</label>
                        <div className="plan-checkin-controls">
                            <input
                                id="plan-checkin-weight"
                                type="number"
                                min="30"
                                max="350"
                                step="0.1"
                                value={checkInWeight}
                                onChange={(event) => setCheckInWeight(event.target.value)}
                                required
                            />
                            <button className="btn" type="submit" disabled={saving}>
                                {saving ? "Saving…" : "Save check-in"}
                            </button>
                        </div>
                    </form>

                    <details className="plan-edit-details">
                        <summary>Customize daily nutrition targets</summary>
                        <form className="target-edit-form" onSubmit={saveTargets}>
                            <p>
                                Keep calories within the plan&apos;s estimated safe range. Macro amounts should
                                roughly match the calorie target.
                            </p>
                            <div className="target-edit-grid">
                                <label>
                                    Calories (kcal)
                                    <input
                                        type="number"
                                        min="1200"
                                        max="10000"
                                        value={targetDraft?.calories || ""}
                                        onChange={(event) => setTargetDraft((current) => ({ ...current, calories: event.target.value }))}
                                        required
                                    />
                                </label>
                                <label>
                                    Protein (g)
                                    <input
                                        type="number"
                                        min="0"
                                        max="600"
                                        value={targetDraft?.protein || ""}
                                        onChange={(event) => setTargetDraft((current) => ({ ...current, protein: event.target.value }))}
                                        required
                                    />
                                </label>
                                <label>
                                    Carbohydrates (g)
                                    <input
                                        type="number"
                                        min="0"
                                        max="1200"
                                        value={targetDraft?.carbohydrates || ""}
                                        onChange={(event) => setTargetDraft((current) => ({ ...current, carbohydrates: event.target.value }))}
                                        required
                                    />
                                </label>
                                <label>
                                    Fat (g)
                                    <input
                                        type="number"
                                        min="0"
                                        max="500"
                                        value={targetDraft?.fat || ""}
                                        onChange={(event) => setTargetDraft((current) => ({ ...current, fat: event.target.value }))}
                                        required
                                    />
                                </label>
                            </div>
                            <button className="btn" type="submit" disabled={saving}>
                                {saving ? "Saving…" : "Save targets"}
                            </button>
                        </form>
                    </details>

                    <details className="plan-edit-details">
                        <summary>Adjust your goal or start a new plan</summary>
                        <PlanForm form={form} onChange={updateForm} onSubmit={createPlan} saving={saving} />
                    </details>
                </section>
            ) : (
                <section className="plan-create-card">
                    <div className="plan-create-heading">
                        <span aria-hidden="true"><FontAwesomeIcon icon={faBullseye} /></span>
                        <div>
                            <p className="plan-eyebrow">START WITH THE BASICS</p>
                            <h2>Create your nutrition plan</h2>
                            <p>Share your measurements and goal to get an editable daily starting target.</p>
                        </div>
                    </div>
                    <PlanForm form={form} onChange={updateForm} onSubmit={createPlan} saving={saving} />
                </section>
            )}

            {error && <p className="plan-error" role="alert">{error}</p>}
            {message && <p className="plan-message" role="status">{message}</p>}

            <aside className="plan-disclaimer">
                <FontAwesomeIcon icon={faScaleBalanced} aria-hidden="true" />
                <p>
                    These are general estimates, not medical advice. They use a simplified adult energy estimate
                    and a gradual goal pace. Your needs can differ; adjust targets with a qualified professional,
                    especially if you have a medical condition, are pregnant, or are recovering from an eating disorder.
                </p>
            </aside>

            {plan?.checkIns?.length > 0 && (
                <section className="plan-history">
                    <div>
                        <p className="plan-eyebrow">YOUR CONSISTENCY</p>
                        <h2>Recent check-ins</h2>
                    </div>
                    <div className="plan-history-list">
                        {[...plan.checkIns].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 7).map((checkIn) => (
                            <article key={checkIn.date}>
                                <span><FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" /> {formatPlanDate(checkIn.date)}</span>
                                <strong>{checkIn.weightKg} kg</strong>
                            </article>
                        ))}
                    </div>
                </section>
            )}
        </main>
    );
}

function PlanForm({ form, onChange, onSubmit, saving }) {
    return (
        <form className="plan-form" onSubmit={onSubmit}>
            <div className="plan-form-grid">
                <label>
                    Age
                    <span className="plan-input-wrap">
                        <input name="age" type="number" min="18" max="100" value={form.age} onChange={onChange} required />
                        <small>years</small>
                    </span>
                </label>
                <label>
                    Height
                    <span className="plan-input-wrap">
                        <input name="heightCm" type="number" min="120" max="230" step="0.1" value={form.heightCm} onChange={onChange} required />
                        <small>cm</small>
                    </span>
                </label>
                <label>
                    Current weight
                    <span className="plan-input-wrap">
                        <input name="currentWeightKg" type="number" min="30" max="350" step="0.1" value={form.currentWeightKg} onChange={onChange} required />
                        <small>kg</small>
                    </span>
                </label>
                <label>
                    Goal weight
                    <span className="plan-input-wrap">
                        <input name="targetWeightKg" type="number" min="30" max="350" step="0.1" value={form.targetWeightKg} onChange={onChange} required />
                        <small>kg</small>
                    </span>
                </label>
                <label>
                    Plan duration
                    <span className="plan-input-wrap">
                        <input name="durationDays" type="number" min="7" max="365" value={form.durationDays} onChange={onChange} required />
                        <small>days</small>
                    </span>
                </label>
                <label>
                    Usual activity
                    <select name="activityLevel" value={form.activityLevel} onChange={onChange} required>
                        <option value="sedentary">Mostly sitting</option>
                        <option value="light">Light activity</option>
                        <option value="moderate">Moderately active</option>
                        <option value="veryActive">Very active</option>
                    </select>
                </label>
            </div>
            <div className="plan-form-footer">
                <span><FontAwesomeIcon icon={faArrowTrendDown} aria-hidden="true" /> Gentle goals are easier to sustain.</span>
                <button className="btn" type="submit" disabled={saving}>
                    {saving ? "Creating…" : "Create my plan"}
                </button>
            </div>
        </form>
    );
}

PlanForm.propTypes = {
    form: PropTypes.shape({
        age: PropTypes.string.isRequired,
        heightCm: PropTypes.string.isRequired,
        currentWeightKg: PropTypes.string.isRequired,
        targetWeightKg: PropTypes.string.isRequired,
        durationDays: PropTypes.string.isRequired,
        activityLevel: PropTypes.string.isRequired
    }).isRequired,
    onChange: PropTypes.func.isRequired,
    onSubmit: PropTypes.func.isRequired,
    saving: PropTypes.bool.isRequired
};
