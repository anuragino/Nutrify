function getFoodLogDate(date = new Date()) {
    return date.toISOString().slice(0, 10);
}

function getFoodLogDateVariants(date) {
    const [year, month, day] = date.split("-");
    return [date, `${Number(day)}/${Number(month)}/${year}`];
}

function parseFoodLogDateRange(startAt, endAt) {
    const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    if (typeof startAt !== "string" || typeof endAt !== "string"
        || !isoTimestamp.test(startAt) || !isoTimestamp.test(endAt)) {
        return null;
    }

    const start = new Date(startAt);
    const end = new Date(endAt);
    const duration = end.getTime() - start.getTime();
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())
        || start.toISOString() !== startAt || end.toISOString() !== endAt
        || duration < 23 * 60 * 60 * 1000 || duration > 25 * 60 * 60 * 1000) {
        return null;
    }

    return { start, end };
}

module.exports = { getFoodLogDate, getFoodLogDateVariants, parseFoodLogDateRange };
