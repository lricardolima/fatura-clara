const { randomUUID } = require('node:crypto');
const { Op } = require('sequelize');
const { CardInvoice, InvoiceEntry, CartCard, CartClient, CartCheck, sequelize } = require('../models');
const { billingCycle, isBillingDay, isDate } = require('../services/billingCycle');
const { getInstallmentSuggestions } = require('../services/invoiceInstallments');
const { findInvoice, withInvoiceWrite } = require('../services/invoiceAccess');
const { appendFutureInstallments, installmentCents, maxPlannedInstallments } = require('../services/installmentPlanning');
const clientEntryIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isId(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= 255;
}

function isCents(value) {
    return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}

function validClosingDate(closingDate, dueDate) {
    return closingDate === null || (isDate(closingDate) && closingDate <= dueDate);
}

async function getCycle(req, res) {
    const { cartCardId, date } = req.query;
    if (!isId(cartCardId) || !isDate(date)) {
        return res.status(400).json({ message: 'Selecione um cartão e uma data válida.' });
    }
    const userId = req.user.id;
    const card = await CartCard.findOne({ where: { id: cartCardId, userId } });
    if (!card) return res.status(404).json({ message: 'Cartão não encontrado.' });
    if (!isBillingDay(card.closingDay) || !isBillingDay(card.dueDay)) {
        return res.status(422).json({ message: 'Cadastre os dias de corte e vencimento deste cartão para calcular a fatura pela data da compra.' });
    }

    const cycles = [-1, 0, 1].map(offset => billingCycle(date, card.closingDay, card.dueDay, offset));
    const invoices = await CardInvoice.findAll({
        where: {
            userId,
            cartCardId: card.id,
            dueDate: {
                [Op.gte]: `${cycles[0].dueDate.slice(0, 7)}-01`,
                [Op.lt]: `${billingCycle(date, card.closingDay, card.dueDay, 2).dueDate.slice(0, 7)}-01`
            }
        },
        attributes: ['id', 'closingDate', 'dueDate'],
        order: [['dueDate', 'ASC']]
    });

    const options = cycles.map(cycle => {
        const invoice = invoices.find(item => item.dueDate === cycle.dueDate) ||
            invoices.find(item => item.dueDate.slice(0, 7) === cycle.dueDate.slice(0, 7));
        return invoice ? {
            closingDate: invoice.closingDate || cycle.closingDate,
            dueDate: invoice.dueDate,
            invoiceId: invoice.id
        } : cycle;
    });

    res.json(options.find(option => option.closingDate >= date) || options.at(-1));
}

async function listInvoices(req, res) {
    const invoices = await CardInvoice.findAll({
        where: { userId: req.user.id },
        order: [['dueDate', 'DESC'], ['id', 'ASC']]
    });
    res.json(invoices);
}

async function createInvoice(req, res) {
    const { cartCardId, dueDate, reportedTotalCents, closingDate = null } = req.body ?? {};
    const userId = req.user.id;

    if (!isId(cartCardId) || !isDate(dueDate) || !isCents(reportedTotalCents) || !validClosingDate(closingDate, dueDate)) {
        return res.status(400).json({ message: 'Informe o cartão, o vencimento e o total da fatura em centavos.' });
    }

    const [status, data] = await sequelize.transaction(async transaction => {
        const card = await CartCard.findOne({ where: { id: cartCardId, userId }, transaction, lock: transaction.LOCK.UPDATE });
        if (!card) return [404, { message: 'Cartão não encontrado.' }];

        const firstDay = `${dueDate.slice(0, 7)}-01`;
        const lastDay = new Date(Date.UTC(Number(dueDate.slice(0, 4)), Number(dueDate.slice(5, 7)), 0))
            .toISOString().slice(0, 10);
        const expected = await CardInvoice.findAll({
            where: { cartCardId: card.id, userId, isProjected: true, dueDate: { [Op.between]: [firstDay, lastDay] } },
            transaction, lock: transaction.LOCK.UPDATE
        });
        const existing = expected.find(item => item.dueDate === dueDate) || (expected.length === 1 ? expected[0] : null);
        if (existing) {
            await existing.update({
                dueDate, closingDate: closingDate || (validClosingDate(existing.closingDate, dueDate) ? existing.closingDate : null),
                reportedTotalCents, isProjected: false
            }, { transaction });
            return [200, existing];
        }
        const invoice = await CardInvoice.create({ cartCardId: card.id, dueDate, reportedTotalCents, closingDate, userId }, { transaction });
        return [201, invoice];
    });
    res.status(status).json(data);
}

async function getInvoice(req, res) {
    const invoice = await findInvoice(req, {
        include: { model: InvoiceEntry, as: 'entries' },
        order: [[{ model: InvoiceEntry, as: 'entries' }, 'createdAt', 'ASC'],
                [{ model: InvoiceEntry, as: 'entries' }, 'id', 'ASC']]
    });
    if (!invoice) return res.status(404).json({ message: 'Fatura não encontrada.' });

    res.json({ ...invoice.toJSON(), summary: summarize(invoice, invoice.entries) });
}

function summarize(invoice, entries) {
    const summary = { recordedTotalCents: 0, unassignedTotalCents: 0, unassignedCount: 0 };
    for (const entry of entries) {
        summary.recordedTotalCents += entry.amountCents;
        if (!entry.cartClientId) {
            summary.unassignedTotalCents += entry.amountCents;
            summary.unassignedCount++;
        }
    }
    summary.differenceCents = invoice.isProjected ? null : invoice.reportedTotalCents - summary.recordedTotalCents;

    return summary;
}

async function updateInvoice(req, res) {
    return withInvoiceWrite(req, res, async (invoice, transaction) => {
        const { dueDate, reportedTotalCents, closingDate = invoice.closingDate } = req.body ?? {};
        if (!isDate(dueDate) || !isCents(reportedTotalCents) || !validClosingDate(closingDate, dueDate)) {
            return [400, { message: 'Confira o corte, o vencimento e o total da fatura.' }];
        }

        await invoice.update({ dueDate, reportedTotalCents, closingDate, isProjected: false }, { transaction });
        return [200, invoice];
    }, false, true);
}

async function reviewInvoice(req, res) {
    return withInvoiceWrite(req, res, async (invoice, transaction) => {
        const { reviewed } = req.body ?? {};
        if (typeof reviewed !== 'boolean') return [400, { message: 'Informe a situação da conferência.' }];
        if (reviewed && invoice.isProjected) {
            return [409, { message: 'Informe o total da fatura do banco antes de concluir a conferência.' }];
        }
        if (reviewed && !invoice.reviewedAt) {
            const entries = await InvoiceEntry.findAll({ where: { invoiceId: invoice.id }, transaction });
            const { unassignedCount, differenceCents } = summarize(invoice, entries);
            if (unassignedCount || differenceCents) {
                return [409, { message: 'Atribua todos os lançamentos e confira a diferença antes de concluir.' }];
            }
            await invoice.update({ reviewedAt: new Date() }, { transaction });
        } else if (!reviewed && invoice.reviewedAt) {
            await invoice.update({ reviewedAt: null }, { transaction });
        }
        return [200, invoice];
    }, true);
}

async function listSuggestions(req, res) {
    const invoice = await findInvoice(req);
    if (!invoice) return res.status(404).json({ message: 'Fatura não encontrada.' });
    const suggestions = invoice.reviewedAt ? [] : await getInstallmentSuggestions(invoice);
    res.json(suggestions.map(({ seriesId, ...suggestion }) => suggestion));
}

function readEntry(body) {
    const {
        type, description, amountCents, transactionDate = null, cartClientId = null,
        legacyPurchaseId = null, installmentNumber = null, installmentQuantity = null
    } = body;

    if (!['purchase', 'fee', 'refund'].includes(type) ||
        typeof description !== 'string' || !description.trim() || description.trim().length > 255 ||
        !isCents(amountCents) || (type === 'refund' ? amountCents >= 0 : amountCents <= 0) ||
        (transactionDate !== null && !isDate(transactionDate)) ||
        (cartClientId !== null && !isId(cartClientId)) ||
        (legacyPurchaseId !== null && (type !== 'purchase' || !isId(legacyPurchaseId)))) {
        return null;
    }

    if (installmentNumber !== null || installmentQuantity !== null) {
        const validInstallments = type === 'purchase' && Number.isInteger(installmentNumber) &&
            Number.isInteger(installmentQuantity) && installmentNumber >= 1 &&
            installmentNumber <= installmentQuantity && installmentQuantity <= 32767;
        if (!validInstallments) return null;
    }

    return {
        type, description: description.trim(), amountCents, transactionDate, cartClientId,
        legacyPurchaseId, installmentNumber, installmentQuantity
    };
}

async function validateEntryReferences(invoice, data, transaction) {
    if (data.cartClientId) {
        const client = await CartClient.findOne({
            where: { id: data.cartClientId, userId: invoice.userId },
            attributes: ['id'], transaction
        });
        if (!client) return 'Selecione um responsável da sua conta.';
        data.cartClientId = client.id;
    }

    if (data.legacyPurchaseId) {
        const purchase = await CartCheck.findOne({
            where: { id: data.legacyPurchaseId, userId: invoice.userId, cartCardId: invoice.cartCardId },
            attributes: ['id'], transaction
        });
        if (!purchase) return 'Selecione uma compra do histórico deste cartão.';
        data.legacyPurchaseId = purchase.id;
    }
}

function readNewEntry(row) {
    if (row.purchaseTotalCents == null) {
        const entry = readEntry(row);
        return entry && { ...entry, purchaseTotalCents: null };
    }
    const { purchaseTotalCents, installmentQuantity } = row;
    if (row.type !== 'purchase' || row.legacyPurchaseId || row.sourceEntryId || row.amountCents != null ||
        (row.installmentNumber != null && row.installmentNumber !== 1) ||
        !isCents(purchaseTotalCents) || !Number.isInteger(installmentQuantity) ||
        installmentQuantity < 2 || installmentQuantity > maxPlannedInstallments ||
        purchaseTotalCents < installmentQuantity || !clientEntryIdPattern.test(row.clientEntryId || '')) return null;

    const entry = readEntry({
        ...row, installmentNumber: 1, amountCents: installmentCents(purchaseTotalCents, installmentQuantity, 1)
    });
    return entry && { ...entry, purchaseTotalCents };
}

async function createEntries(req, res, entries, single = false) {
    if (!Array.isArray(entries) || entries.length < 1 || entries.length > 100) {
        return res.status(400).json({ message: 'Envie de 1 a 100 lançamentos por vez.' });
    }

    const ids = entries.flatMap(row => row?.clientEntryId ? [row.clientEntryId] : []);
    if (ids.some(id => typeof id !== 'string' || !clientEntryIdPattern.test(id)) || new Set(ids).size !== ids.length) {
        return res.status(400).json({ message: 'Identificadores de lançamento inválidos.' });
    }

    const schedulesFuture = entries.some(row => row?.purchaseTotalCents != null);
    return withInvoiceWrite(req, res, async (invoice, transaction, card) => {
        const parsed = [];
        for (const [index, row] of entries.entries()) {
            const data = readNewEntry(row ?? {});
            if (!data) return [400, { message: `Revise os campos do lançamento ${index + 1}, incluindo o valor e as parcelas.` }];
            if (!data.cartClientId) return [400, { message: `Selecione um responsável para o lançamento ${index + 1}.` }];
            parsed.push(data);
        }

        if (ids.length) {
            const existing = await InvoiceEntry.findAll({ where: { id: ids, invoiceId: invoice.id }, transaction });
            if (existing.length) {
                const byId = new Map(existing.map(entry => [entry.id, entry]));
                const sameBatch = entries.every((row, index) => {
                    const saved = byId.get(row.clientEntryId);
                    return saved && Object.entries(parsed[index]).every(([key, value]) => saved[key] === value);
                });
                if (sameBatch) {
                    const saved = entries.map(row => byId.get(row.clientEntryId));
                    return [201, single ? saved[0] : saved];
                }
                return [409, { message: 'Alguns lançamentos já foram salvos. Atualize a fatura antes de reenviar.' }];
            }
        }

        const suggested = entries.some(entry => entry.sourceEntryId) ? await getInstallmentSuggestions(invoice, transaction) : [];
        const bySource = new Map(suggested.map(entry => [entry.sourceEntryId, entry]));
        const dataRows = [];
        for (const [index, row] of entries.entries()) {
            const data = parsed[index];
            if (row.sourceEntryId) {
                const suggestion = bySource.get(row.sourceEntryId);
                if (!suggestion || suggestion.type !== data.type || suggestion.installmentNumber !== data.installmentNumber ||
                    suggestion.installmentQuantity !== data.installmentQuantity) {
                    return [409, { message: 'Uma sugestão de parcela mudou. Recarregue as sugestões e tente novamente.' }];
                }
                bySource.delete(row.sourceEntryId);
                data.seriesId = suggestion.seriesId;
            } else if (data.installmentQuantity > 1) {
                data.seriesId = randomUUID();
            }

            const problem = await validateEntryReferences(invoice, data, transaction);
            if (problem) return [400, { message: `Lançamento ${index + 1}. ${problem}` }];
            dataRows.push({ ...data, ...(row.clientEntryId ? { id: row.clientEntryId } : {}), invoiceId: invoice.id });
        }

        const futureEntries = await appendFutureInstallments(invoice, card, dataRows, transaction);
        const created = await InvoiceEntry.bulkCreate(dataRows, { transaction });
        for (let index = 0; index < futureEntries.length; index += 500) {
            await InvoiceEntry.bulkCreate(futureEntries.slice(index, index + 500), { transaction });
        }
        return [201, single ? created[0] : created];
    }, false, schedulesFuture);
}

async function saveEntry(req, res) {
    if (!req.params.entryId) return createEntries(req, res, [req.body ?? {}], true);

    return withInvoiceWrite(req, res, async (invoice, transaction) => {
        const entry = await InvoiceEntry.findOne({ where: { id: req.params.entryId, invoiceId: invoice.id }, transaction });
        if (!entry) return [404, { message: 'Lançamento não encontrado.' }];

        if (req.body?.purchaseTotalCents != null) {
            return [400, { message: 'Informe o valor desta parcela para editar um lançamento existente.' }];
        }
        const data = readEntry({ legacyPurchaseId: entry.legacyPurchaseId, ...req.body });
        if (!data) return [400, { message: 'Revise o tipo, a descrição, o valor, a data e as parcelas do lançamento.' }];
        if (!data.cartClientId) return [400, { message: 'Selecione um responsável para o lançamento.' }];
        if (entry.purchaseTotalCents != null && (entry.installmentNumber !== data.installmentNumber ||
            entry.installmentQuantity !== data.installmentQuantity || data.type !== 'purchase')) {
            return [409, { message: 'A numeração de uma parcela programada não pode ser alterada.' }];
        }

        const problem = await validateEntryReferences(invoice, data, transaction);
        if (problem) return [400, { message: problem }];

        data.seriesId = data.installmentQuantity > 1 ? entry.seriesId || randomUUID() : null;
        await entry.update(data, { transaction });
        return [200, entry];
    });
}

async function saveEntries(req, res) {
    return createEntries(req, res, req.body?.entries);
}

async function deleteEntry(req, res) {
    return withInvoiceWrite(req, res, async (invoice, transaction) => {
        const deleted = await InvoiceEntry.destroy({
            where: { id: req.params.entryId, invoiceId: invoice.id }, transaction
        });
        if (!deleted) return [404, { message: 'Lançamento não encontrado.' }];
        return [204];
    });
}

async function listUnlinkedPurchases(req, res) {
    const { cartCardId } = req.query;
    const where = { userId: req.user.id, '$invoiceEntries.id$': null };
    if (cartCardId !== undefined) {
        if (!isId(cartCardId)) return res.status(400).json({ message: 'Cartão inválido.' });
        where.cartCardId = cartCardId;
    }

    const purchases = await CartCheck.findAll({
        where,
        include: { model: InvoiceEntry, as: 'invoiceEntries', attributes: [], required: false },
        order: [['purchaseDate', 'DESC'], ['id', 'ASC']]
    });
    res.json(purchases);
}

module.exports = {
    listInvoices, createInvoice, getInvoice, updateInvoice, saveEntry, deleteEntry, listUnlinkedPurchases,
    getCycle, reviewInvoice, saveEntries, listSuggestions
};
