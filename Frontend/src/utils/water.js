const MILLILITERS_PER_LITER = 1000;

// Anchor at local noon so shifting dates does not cross a timezone or DST boundary.
export function shiftDate(value, days) {
    const shifted = new Date(`${value}T12:00:00`);
    shifted.setDate(shifted.getDate() + days);
    const year = shifted.getFullYear();
    const month = String(shifted.getMonth() + 1).padStart(2, "0");
    const day = String(shifted.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function getProgressPercent(totalMl, goalMl) {
    if (!Number.isFinite(totalMl) || !Number.isFinite(goalMl) || totalMl <= 0 || goalMl <= 0) {
        return 0;
    }

    return Math.min((totalMl / goalMl) * 100, 100);
}

// Convert supported units to the integer milliliters stored by the API.
export function toMilliliters(value, unit) {
    const text = String(value);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || (unit !== "ml" && unit !== "L")) {
        return null;
    }

    const [wholePart, fractionPart = ""] = text.split(".");
    if ((unit === "ml" && fractionPart.length > 0) || (unit === "L" && fractionPart.length > 3)) {
        return null;
    }

    const whole = Number(wholePart || "0");
    const fractionalMl = unit === "L" ? Number(fractionPart.padEnd(3, "0") || "0") : 0;
    const milliliters = unit === "L"
        ? whole * MILLILITERS_PER_LITER + fractionalMl
        : whole;
    return Number.isSafeInteger(milliliters) && milliliters > 0 ? milliliters : null;
}
