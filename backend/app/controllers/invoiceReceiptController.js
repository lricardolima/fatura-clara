const { Transaction } = require('sequelize');
const { CartClient, InvoiceEntry, InvoiceReceipt, sequelize } = require('../models');
const { isDate } = require('../services/billingCycle');
const { findInvoice, withInvoiceWrite } = require('../services/invoiceAccess');

function receivableStatus(total, received) {
    if (received > total) return 'credit';
    if (received === total) return received ? 'paid' : 'zero';
    return received ? 'partial' : 'pending';
}

function buildReceivables(clients, entries, receipts) {
    const byClient = new Map();

    for (const client of clients) {
        byClient.set(client.id, {
            cartClientId: client.id, name: client.name,
            entries: [], receipts: [], totalCents: 0, receivedCents: 0
        });
    }

    for (const entry of entries) {
        const group = byClient.get(entry.cartClientId);
        if (!group) continue;

        group.entries.push(entry);
        group.totalCents += entry.amountCents;
    }

    for (const receipt of receipts) {
        const group = byClient.get(receipt.cartClientId);
        if (!group) continue;

        group.receipts.push(receipt);
        if (!receipt.canceledAt) group.receivedCents += receipt.amountCents;
    }

    const totals = { assignedCents: 0, receivedCents: 0, outstandingCents: 0, creditCents: 0 };
    const people = [...byClient.values()].map(group => {
        const { totalCents, receivedCents } = group;
        const balanceCents = totalCents - receivedCents;
        const status = receivableStatus(totalCents, receivedCents);
        totals.assignedCents += totalCents;
        totals.receivedCents += receivedCents;
        totals.outstandingCents += Math.max(balanceCents, 0);
        totals.creditCents += Math.max(-balanceCents, 0);
        return { ...group, balanceCents, status };
    });

    return { people, totals };
}

async function listReceivables(req, res) {
    const result = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async transaction => {
        const invoice = await findInvoice(req, { transaction });
        if (!invoice) return null;

        const entries = await InvoiceEntry.findAll({
            where: { invoiceId: invoice.id },
            order: [['createdAt', 'ASC'], ['id', 'ASC']],
            transaction
        });
        const receipts = await InvoiceReceipt.findAll({
            where: { invoiceId: invoice.id },
            order: [['receivedDate', 'ASC'], ['createdAt', 'ASC'], ['id', 'ASC']],
            transaction
        });
        const ids = [...new Set([...entries, ...receipts].map(row => row.cartClientId).filter(Boolean))];
        const clients = await CartClient.findAll({
            where: { id: ids, userId: invoice.userId },
            attributes: ['id', 'name'],
            order: [['name', 'ASC'], ['id', 'ASC']],
            transaction
        });

        return buildReceivables(clients, entries, receipts);
    });
    if (!result) return res.status(404).json({ message: 'Fatura não encontrada.' });
    res.json(result);
}

async function createReceipt(req, res) {
    const { id, cartClientId, amountCents, receivedDate } = req.body ?? {};
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id) ||
        typeof cartClientId !== 'string' || !cartClientId || cartClientId.length > 255 ||
        !Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 2147483647 || !isDate(receivedDate)) {
        return res.status(400).json({ message: 'Confira a pessoa, a data e o valor recebido.' });
    }

    return withInvoiceWrite(req, res, async (invoice, transaction) => {
        const client = await CartClient.findOne({
            where: { id: cartClientId, userId: invoice.userId }, attributes: ['id'], transaction
        });
        if (!client) return [404, { message: 'Responsável não encontrado.' }];

        const existing = await InvoiceReceipt.findOne({ where: { id, invoiceId: invoice.id }, transaction });
        if (existing) {
            if (existing.cartClientId === client.id && existing.amountCents === amountCents && existing.receivedDate === receivedDate) {
                return [201, existing];
            }
            return [409, { message: 'Este recebimento já foi enviado com outros dados.' }];
        }

        const scope = { invoiceId: invoice.id, cartClientId: client.id };
        const charged = await InvoiceEntry.sum('amountCents', { where: scope, transaction });
        const received = await InvoiceReceipt.sum('amountCents', { where: { ...scope, canceledAt: null }, transaction });

        if (amountCents > charged - received) {
            return [409, { message: 'O valor do recebimento ultrapassa o saldo a receber desta pessoa.' }];
        }

        const receipt = await InvoiceReceipt.create({ id, ...scope, amountCents, receivedDate }, { transaction });
        return [201, receipt];
    }, true);
}

async function cancelReceipt(req, res) {
    return withInvoiceWrite(req, res, async (invoice, transaction) => {
        const receipt = await InvoiceReceipt.findOne({
            where: { id: req.params.receiptId, invoiceId: invoice.id }, transaction
        });

        if (!receipt) return [404, { message: 'Recebimento não encontrado.' }];
        if (!receipt.canceledAt) await receipt.update({ canceledAt: new Date() }, { transaction });
        return [200, receipt];
    }, true);
}

module.exports = { listReceivables, createReceipt, cancelReceipt, buildReceivables };
