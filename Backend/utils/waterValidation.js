function isValidDateOnly(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    // Round-trip in UTC so impossible dates such as February 30 are rejected.
    const parsedDate = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(parsedDate.getTime())
        && parsedDate.toISOString().slice(0, 10) === value;
}

function isValidAmountMl(value) {
    return Number.isSafeInteger(value) && value > 0;
}

module.exports = { isValidDateOnly, isValidAmountMl };
