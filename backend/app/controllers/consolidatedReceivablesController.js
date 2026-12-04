const { Op, QueryTypes, Transaction } = require('sequelize');
const { CartClient, InvoiceEntry, InvoiceReceipt, sequelize } = require('../models');
const { buildReceivables } = require('./invoiceReceiptController');

async function getConsolidatedReceivables(req, res) {
    const { cartClientId } = req.params;
    const { month, includeOverdue } = req.query;
    if (typeof month !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) ||
        (includeOverdue !== undefined && includeOverdue !== 'true')) {
        return res.status(400).json({ message: 'Selecione um mês de vencimento válido.' });
    }

    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const userId = req.user.id;
    const result = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async transaction => {
        const client = await CartClient.findOne({ where: { id: cartClientId, userId }, attributes: ['id', 'name'], transaction });
        if (!client) return null;

        // Saldos são apurados por fatura. Um crédito em um cartão não quita outro cartão.
        const invoices = await sequelize.query(`
            WITH period AS (
                SELECT i.id, i.dueDate, i.reviewedAt, c.name AS cardName
                FROM card_invoices i JOIN cart_cards c ON c.id = i.cartCardId AND c.userId = i.userId
                WHERE i.userId = :userId AND i.dueDate <= :lastDate
                    ${includeOverdue ? '' : 'AND i.dueDate >= :firstDate'}
            ),
            movements AS (
                SELECT e.invoiceId, e.amountCents AS balance
                FROM invoice_entries e JOIN period p ON p.id = e.invoiceId
                WHERE e.cartClientId = :cartClientId
                UNION ALL
                SELECT r.invoiceId, -r.amountCents
                FROM invoice_receipts r JOIN period p ON p.id = r.invoiceId
                WHERE r.cartClientId = :cartClientId AND r.canceledAt IS NULL
            ),
            outstanding AS (
                SELECT invoiceId FROM movements GROUP BY invoiceId HAVING SUM(balance) > 0
            )
            SELECT p.* FROM period p JOIN outstanding o ON o.invoiceId = p.id
            ORDER BY p.dueDate, p.cardName, p.id
        `, {
            type: QueryTypes.SELECT, transaction,
            replacements: { userId, cartClientId, firstDate: `${month}-01`, lastDate: `${month}-${lastDay}` }
        });

        const totals = { totalCents: 0, receivedCents: 0, balanceCents: 0 };
        if (!invoices.length) return { person: client, invoices: [], totals };

        const entriesByInvoice = new Map(invoices.map(invoice => [invoice.id, []]));
        const receiptsByInvoice = new Map(invoices.map(invoice => [invoice.id, []]));
        const where = { invoiceId: { [Op.in]: [...entriesByInvoice.keys()] }, cartClientId };
        const entries = await InvoiceEntry.findAll({
            where, order: [['transactionDate', 'ASC'], ['createdAt', 'ASC'], ['id', 'ASC']], transaction
        });
        const receipts = await InvoiceReceipt.findAll({
            where: { ...where, canceledAt: null }, order: [['receivedDate', 'ASC'], ['createdAt', 'ASC'], ['id', 'ASC']], transaction
        });
        for (const entry of entries) entriesByInvoice.get(entry.invoiceId).push(entry);
        for (const receipt of receipts) receiptsByInvoice.get(receipt.invoiceId).push(receipt);

        const groups = invoices.map(invoice => {
            const { people: [person] } = buildReceivables([client], entriesByInvoice.get(invoice.id), receiptsByInvoice.get(invoice.id));
            totals.totalCents += person.totalCents;
            totals.receivedCents += person.receivedCents;
            totals.balanceCents += person.balanceCents;
            return { ...invoice, ...person };
        });

        return { person: client, invoices: groups, totals };
    });

    if (!result) return res.status(404).json({ message: 'Responsável não encontrado.' });
    return res.json(result);
}

module.exports = { getConsolidatedReceivables };
