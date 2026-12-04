function isDate(value) {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isBillingDay(value) {
    return Number.isInteger(value) && value >= 1 && value <= 31;
}

function scheduledDate(year, month, day) {
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
}

function billingCycle(purchaseDate, closingDay, dueDay, offset = 0) {
    const purchase = new Date(`${purchaseDate}T00:00:00Z`);
    const year = purchase.getUTCFullYear();
    const month = purchase.getUTCMonth();
    const closingMonth = month + Number(purchase > scheduledDate(year, month, closingDay)) + offset;
    const closing = scheduledDate(year, closingMonth, closingDay);
    const dueMonth = closingMonth + Number(dueDay < closingDay);
    const due = scheduledDate(year, dueMonth, dueDay);
    return { closingDate: closing.toISOString().slice(0, 10), dueDate: due.toISOString().slice(0, 10) };
}

function monthsBetween(from, to) {
    return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
        Number(to.slice(5, 7)) - Number(from.slice(5, 7));
}

module.exports = { billingCycle, isBillingDay, isDate, monthsBetween };
