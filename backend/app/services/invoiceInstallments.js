const { Op } = require('sequelize');
const { CardInvoice, InvoiceEntry } = require('../models');
const { monthsBetween } = require('./billingCycle');

async function getInstallmentSuggestions(invoice, transaction) {
    const entries = await InvoiceEntry.findAll({
        where: { purchaseTotalCents: null, seriesId: { [Op.ne]: null }, type: 'purchase', installmentQuantity: { [Op.gt]: 1 } },
        include: {
            model: CardInvoice,
            as: 'invoice',
            attributes: ['id', 'dueDate'],
            where: { userId: invoice.userId, cartCardId: invoice.cartCardId }
        },
        order: [[{ model: CardInvoice, as: 'invoice' }, 'dueDate', 'DESC'], ['id', 'ASC']],
        transaction
    });

    const processed = new Set();
    const recorded = new Set(entries.map(entry => `${entry.seriesId}:${entry.installmentNumber}`));
    const alreadyInInvoice = new Set(entries.filter(entry => entry.invoiceId === invoice.id).map(entry => entry.seriesId));
    const suggestions = [];

    for (const entry of entries) {
        const months = monthsBetween(entry.invoice.dueDate, invoice.dueDate);
        if (months < 1 || processed.has(entry.seriesId)) continue;
        processed.add(entry.seriesId);

        const installmentNumber = entry.installmentNumber + months;
        if (installmentNumber > entry.installmentQuantity ||
            alreadyInInvoice.has(entry.seriesId) ||
            recorded.has(`${entry.seriesId}:${installmentNumber}`)) continue;

        suggestions.push({
            sourceEntryId: entry.id,
            seriesId: entry.seriesId,
            type: entry.type,
            description: entry.description,
            amountCents: entry.amountCents,
            cartClientId: entry.cartClientId,
            legacyPurchaseId: entry.legacyPurchaseId,
            transactionDate: entry.transactionDate,
            installmentNumber,
            installmentQuantity: entry.installmentQuantity
        });
    }

    return suggestions;
}

module.exports = { getInstallmentSuggestions };
