const { randomUUID } = require('node:crypto');
const { Op } = require('sequelize');
const { CardInvoice } = require('../models');
const { futureBillingCycle, isDate } = require('./billingCycle');

const maxPlannedInstallments = 120;

class InstallmentPlanConflict extends Error {}

function installmentCents(total, quantity, number) {
    return Math.floor(total / quantity) + Number(number <= total % quantity);
}

async function appendFutureInstallments(invoice, card, entries, transaction) {
    const plans = entries.filter(entry => entry.purchaseTotalCents != null);
    if (!plans.length) return [];
    const horizon = Math.max(...plans.map(entry => entry.installmentQuantity));
    const cycles = Array.from({ length: horizon - 1 }, (_, index) => futureBillingCycle(invoice, card, index + 1));
    if (!cycles.every(cycle => isDate(cycle.dueDate) && (!cycle.closingDate || isDate(cycle.closingDate)))) {
        throw new InstallmentPlanConflict('O vencimento das parcelas ultrapassa o intervalo de datas aceito.');
    }
    const lastDate = new Date(`${cycles.at(-1).dueDate}T00:00:00Z`);
    const endOfMonth = new Date(Date.UTC(lastDate.getUTCFullYear(), lastDate.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const candidates = await CardInvoice.findAll({
        where: {
            userId: invoice.userId, cartCardId: card.id,
            dueDate: { [Op.between]: [`${cycles[0].dueDate.slice(0, 7)}-01`, endOfMonth] }
        },
        transaction, lock: transaction.LOCK.UPDATE
    });

    const newInvoices = [];
    const destinations = cycles.map(cycle => {
        const month = cycle.dueDate.slice(0, 7);
        const matches = candidates.filter(item => item.dueDate.startsWith(month));
        const exact = matches.find(item => item.dueDate === cycle.dueDate);
        if (!exact && matches.length > 1) {
            throw new InstallmentPlanConflict(`Há mais de uma fatura deste cartão em ${month}. Confira seus vencimentos.`);
        }
        const existing = exact || matches[0];
        if (existing?.reviewedAt) {
            throw new InstallmentPlanConflict(`A fatura com vencimento em ${existing.dueDate} já foi conferida. Reabra a fatura antes de gerar as parcelas.`);
        }
        if (existing) return existing.id;

        const id = randomUUID();
        newInvoices.push({ id, userId: invoice.userId, cartCardId: card.id, ...cycle, reportedTotalCents: 0, isProjected: true });
        return id;
    });

    if (newInvoices.length) await CardInvoice.bulkCreate(newInvoices, { transaction });
    const futureEntries = [];
    for (const entry of plans) {
        for (let number = 2; number <= entry.installmentQuantity; number++) {
            futureEntries.push({
                ...entry, id: randomUUID(), invoiceId: destinations[number - 2], installmentNumber: number,
                amountCents: installmentCents(entry.purchaseTotalCents, entry.installmentQuantity, number)
            });
        }
    }
    return futureEntries;
}

module.exports = { appendFutureInstallments, installmentCents, maxPlannedInstallments, InstallmentPlanConflict };
