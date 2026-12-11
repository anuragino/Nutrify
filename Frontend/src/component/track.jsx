import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faArrowLeftLong,
    faCamera,
    faMagnifyingGlass
} from "@fortawesome/free-solid-svg-icons";
import { authContext } from "../contexts/authContext";
import API_BASE_URL from "../api";
import Food from "./food";
import Header from "./header";
import "./css/track.css";

async function fetchSearchEndpoint(url, token, signal) {
    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal
    });
    const data = await response.json();
    if (response.status === 404) return null;
    if (!response.ok) {
        throw new Error(data.message || "Could not search for food.");
    }
    return data;
}

export default function Track() {
    const { loggedUser } = useContext(authContext);
    const [foodItems, setFoodItems] = useState([]);
    const [food, setFood] = useState(null);
    const [suggestedGrams, setSuggestedGrams] = useState(null);
    const [identifiedFoods, setIdentifiedFoods] = useState([]);
    const [photoScanning, setPhotoScanning] = useState(false);
    const [photoError, setPhotoError] = useState("");
    const [photoNotice, setPhotoNotice] = useState("");
    const [visible, setVisible] = useState(false);
    const [searchValue, setSearchValue] = useState("");
    const [searchError, setSearchError] = useState("");
    const [searchWarning, setSearchWarning] = useState("");
    const [selectionWarning, setSelectionWarning] = useState("");
    const [searchLoading, setSearchLoading] = useState(false);
    const [foodDetailsLoading, setFoodDetailsLoading] = useState(false);
    const detailsRequest = useRef(null);
    const searchInput = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        const query = searchValue.trim();
        if (query.length < 2 || food?.name === query) {
            setFoodItems([]);
            setSearchError("");
            setSearchWarning("");
            setSearchLoading(false);
            return undefined;
        }

        const controller = new AbortController();
        setSearchLoading(true);
        setSearchError("");
        setSearchWarning("");
        const timeoutId = setTimeout(async () => {
            try {
                const [localResult, usdaResult] = await Promise.allSettled([
                    fetchSearchEndpoint(
                        `${API_BASE_URL}/foods/${encodeURIComponent(query)}`,
                        loggedUser.token,
                        controller.signal
                    ),
                    fetchSearchEndpoint(
                        `${API_BASE_URL}/foods/usda/search?q=${encodeURIComponent(query)}`,
                        loggedUser.token,
                        controller.signal
                    )
                ]);
                if (controller.signal.aborted) return;

                const localFoods = localResult.status === "fulfilled" && Array.isArray(localResult.value)
                    ? localResult.value.map((item) => ({
                        ...item,
                        image: item.imageUrl,
                        source: "local"
                    }))
                    : [];
                const usdaFoods = usdaResult.status === "fulfilled" && Array.isArray(usdaResult.value?.foods)
                    ? usdaResult.value.foods
                    : [];
                const results = [...localFoods, ...usdaFoods];
                const failedSearches = [localResult, usdaResult]
                    .filter((result) => result.status === "rejected");

                setFoodItems(results);
                setSearchError(results.length
                    ? ""
                    : failedSearches.length === 2
                        ? "Food search is temporarily unavailable. Please try again."
                        : "No matching food found.");
                setSearchWarning(failedSearches.length
                    ? failedSearches[0].reason.message
                    : "");
            } catch (error) {
                if (error instanceof Error && error.name === "AbortError") return;
                setFoodItems([]);
                setSearchError(error instanceof Error ? error.message : "Could not search for food.");
            } finally {
                if (!controller.signal.aborted) {
                    setSearchLoading(false);
                }
            }
        }, 450);

        return () => {
            clearTimeout(timeoutId);
            controller.abort();
        };
    }, [food, loggedUser.token, searchValue]);

    useEffect(() => () => detailsRequest.current?.abort(), []);

    function handleSearchChange(event) {
        detailsRequest.current?.abort();
        detailsRequest.current = null;
        setFoodDetailsLoading(false);
        setFood(null);
        setSuggestedGrams(null);
        setSelectionWarning("");
        setSearchValue(event.target.value);
        setVisible(true);
    }

    function handleSearchFocus() {
        detailsRequest.current?.abort();
        detailsRequest.current = null;
        setFoodDetailsLoading(false);
        if (food) {
            setFood(null);
            setSuggestedGrams(null);
            setSearchValue("");
            setSelectionWarning("");
        }
        setVisible(true);
    }

    async function selectFood(item) {
        detailsRequest.current?.abort();
        detailsRequest.current = null;
        setFoodDetailsLoading(false);
        setFood(item);
        setFoodItems([]);
        setSearchValue(item.name);
        setVisible(false);
        setSelectionWarning("");

        if (item.source !== "usda") return;

        const controller = new AbortController();
        detailsRequest.current = controller;
        setFoodDetailsLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/foods/usda/${encodeURIComponent(item.externalId)}`, {
                headers: { Authorization: `Bearer ${loggedUser.token}` },
                signal: controller.signal
            });
            const data = await response.json();
            if (!response.ok || !data.food) {
                throw new Error(data.message || "Could not load serving sizes.");
            }
            if (!controller.signal.aborted) setFood(data.food);
        } catch (error) {
            if (controller.signal.aborted) return;
            setSelectionWarning(
                error instanceof Error
                    ? `${error.message} You can still log this food by weight.`
                    : "Serving sizes could not be loaded. You can still log this food by weight."
            );
        } finally {
            if (!controller.signal.aborted) {
                setFoodDetailsLoading(false);
                if (detailsRequest.current === controller) detailsRequest.current = null;
            }
        }
    }

    async function identifyFoodPhoto(event) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;

        setPhotoError("");
        setPhotoNotice("");
        setIdentifiedFoods([]);
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            setPhotoError("Choose a JPEG, PNG, or WebP photo.");
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            setPhotoError("Photos must be 8 MB or smaller.");
            return;
        }

        const formData = new FormData();
        formData.append("image", file);
        setPhotoScanning(true);
        try {
            const response = await fetch(`${API_BASE_URL}/foods/identify`, {
                method: "POST",
                body: formData,
                headers: { Authorization: `Bearer ${loggedUser.token}` }
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Could not identify foods in this photo.");
            }
            setIdentifiedFoods(Array.isArray(data.foods) ? data.foods : []);
            setPhotoNotice(data.notice || "Photo matches and serving sizes are estimates. Confirm before logging.");
            if (!Array.isArray(data.foods) || data.foods.length === 0) {
                setPhotoError("No clear food matches found. Try another photo or search by name.");
            }
        } catch (error) {
            setPhotoError(error instanceof Error ? error.message : "Could not identify foods in this photo.");
        } finally {
            setPhotoScanning(false);
        }
    }

    function searchRecognizedFood(candidate) {
        detailsRequest.current?.abort();
        detailsRequest.current = null;
        setFoodDetailsLoading(false);
        setFood(null);
        setSuggestedGrams(candidate.estimatedGrams);
        setFoodItems([]);
        setSearchValue(candidate.name);
        setVisible(true);
        setSearchError("");
        setSearchWarning("");
        setSelectionWarning("");
        setSearchLoading(false);
        searchInput.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    return (
        <main className="container track-container">
            <Header />
            <button className="back-arrow" type="button" onClick={() => navigate("/home")}>
                <FontAwesomeIcon className="bak-arr" icon={faArrowLeftLong} aria-hidden="true" />
                <span>Back to home</span>
            </button>

            <header className="track-heading">
                <p className="track-eyebrow">FOOD JOURNAL</p>
                <h1>Add a meal</h1>
                <p>Search your food and add it to today&apos;s nutrition log.</p>
            </header>

            <div className="search">
                <FontAwesomeIcon className="search-icon" icon={faMagnifyingGlass} aria-hidden="true" />
                <input
                    ref={searchInput}
                    type="search"
                    className="search-inp"
                    onFocus={handleSearchFocus}
                    onChange={handleSearchChange}
                    placeholder="Search local foods and USDA foods"
                    value={searchValue}
                    autoComplete="off"
                    aria-label="Search foods"
                    aria-controls={visible && Boolean(searchValue.trim()) ? "food-search-results" : undefined}
                    aria-expanded={visible && Boolean(searchValue.trim())}
                />
                {visible && searchValue.trim() && food?.name !== searchValue.trim() && (
                    <div className="search-results" id="food-search-results" role="listbox">
                        {searchLoading && <p className="search-status">Searching foods…</p>}
                        {!searchLoading && foodItems.map((item) => (
                            <button
                                className="search-item"
                                key={`${item.source}-${item.externalId || item._id}`}
                                type="button"
                                role="option"
                                aria-selected="false"
                                onClick={() => selectFood(item)}
                            >
                                <span className="search-item-name">
                                    <span>{item.name}</span>
                                    <small>
                                        {item.source === "usda"
                                            ? `USDA${item.brandOwner ? ` · ${item.brandOwner}` : ""}`
                                            : "Nutrify"}
                                    </small>
                                </span>
                                {Number.isFinite(item.nutrition?.calories ?? item.calories) && (
                                    <span>{Math.round(item.nutrition?.calories ?? item.calories)} kcal / 100 g</span>
                                )}
                            </button>
                        ))}
                        {!searchLoading && searchError && (
                            <p className="search-status" role="status">{searchError}</p>
                        )}
                    </div>
                )}
            </div>
            <section className="food-photo-search" aria-labelledby="food-photo-title">
                <div className="food-photo-copy">
                    <span className="food-photo-icon" aria-hidden="true">
                        <FontAwesomeIcon icon={faCamera} />
                    </span>
                    <div>
                        <h2 id="food-photo-title">Identify food from a photo</h2>
                        <p>Take a picture or choose one to get possible food matches.</p>
                    </div>
                </div>
                <label className={`food-photo-button${photoScanning ? " is-disabled" : ""}`} htmlFor="food-photo-input">
                    <FontAwesomeIcon icon={faCamera} aria-hidden="true" />
                    {photoScanning ? "Analyzing photo…" : "Take or choose photo"}
                    <input
                        id="food-photo-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        disabled={photoScanning}
                        onChange={identifyFoodPhoto}
                    />
                </label>
                <p className="food-photo-privacy">
                    Your photo is sent to Google Gemini for identification and is not stored by Nutrify.
                    Matches and portion weights are estimates; confirm them before tracking.
                </p>
                {photoError && <p className="search-warning" role="alert">{photoError}</p>}
                {photoNotice && <p className="food-photo-notice" role="status">{photoNotice}</p>}
                {identifiedFoods.length > 0 && (
                    <div className="photo-match-list" aria-label="Possible foods in the photo">
                        {identifiedFoods.map((candidate) => (
                            <button
                                type="button"
                                className="photo-match"
                                key={`${candidate.name}-${candidate.estimatedGrams}`}
                                onClick={() => searchRecognizedFood(candidate)}
                            >
                                <span>
                                    <strong>{candidate.name}</strong>
                                    <small>{candidate.confidence}% match · about {candidate.estimatedGrams} g</small>
                                </span>
                                <span>Find nutrition</span>
                            </button>
                        ))}
                    </div>
                )}
            </section>
            <p className="food-data-note">
                USDA FoodData Central results include portion sizes when the source provides a gram weight.
            </p>
            {searchWarning && <p className="search-warning" role="status">{searchWarning}</p>}
            {selectionWarning && <p className="search-warning" role="status">{selectionWarning}</p>}

            {food ? (
                <Food
                    food={food}
                    detailsLoading={foodDetailsLoading}
                    suggestedGrams={suggestedGrams}
                />
            ) : (
                <div className="notF">
                    <img src="/searchfood.png" alt="" aria-hidden="true" />
                    <h2>{searchValue.trim() ? "Choose a food to continue" : "Start with a search"}</h2>
                    <p>Find a food in our library to see its nutrients and log your portion.</p>
                </div>
            )}
        </main>
    );
}
