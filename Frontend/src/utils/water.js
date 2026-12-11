const MILLILITERS_PER_LITER = 1000;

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
