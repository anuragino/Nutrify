// Use the browser's local calendar date instead of UTC, which can shift logs by a day.
export function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function formatDateDisplay(value) {
    const [year, month, day] = value.split("-");
    return `${day} ${month} ${year}`;
}

export function getLocalDateRange(date) {
    const [year, month, day] = date.split("-").map(Number);
    const start = new Date(year, month - 1, day);
    const end = new Date(year, month - 1, day + 1);
    return { startAt: start.toISOString(), endAt: end.toISOString() };
}
