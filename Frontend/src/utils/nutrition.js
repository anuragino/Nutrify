export function scaleNutrition(per100g, grams) {
    const multiplier = Number(grams) / 100;
    if (!Number.isFinite(multiplier) || multiplier < 0) {
        return {};
    }

    return Object.fromEntries(
        Object.entries(per100g || {}).map(([name, value]) => {
            const numericValue = Number(value);
            return [
                name,
                value === null || value === undefined || !Number.isFinite(numericValue)
                    ? null
                    : numericValue * multiplier
            ];
        })
    );
}
