const { Op, QueryTypes, Transaction } = require('sequelize');
const { CartClient, InvoiceEntry, InvoiceReceipt, sequelize } = require('../models');
const { buildReceivables } = require('./invoiceReceiptController');

const columns = 'isProjected dueDate reviewedAt cardName cartCardId userId invoiceId amountCents cartClientId canceledAt'.split(' ');
const queryInterface = sequelize.getQueryInterface();
const column = Object.fromEntries(columns.map(name => [name, queryInterface.quoteIdentifier(name)]));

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
                SELECT i.id, i.${column.isProjected}, i.${column.dueDate}, i.${column.reviewedAt}, c.name AS ${column.cardName}
                FROM card_invoices i JOIN cart_cards c ON c.id = i.${column.cartCardId} AND c.${column.userId} = i.${column.userId}
                WHERE i.${column.userId} = :userId AND i.${column.dueDate} <= :lastDate
                    ${includeOverdue ? '' : `AND i.${column.dueDate} >= :firstDate`}
            ),
            movements AS (
                SELECT e.${column.invoiceId}, e.${column.amountCents} AS balance
                FROM invoice_entries e JOIN period p ON p.id = e.${column.invoiceId}
                WHERE e.${column.cartClientId} = :cartClientId
                UNION ALL
                SELECT r.${column.invoiceId}, -r.${column.amountCents}
                FROM invoice_receipts r JOIN period p ON p.id = r.${column.invoiceId}
                WHERE r.${column.cartClientId} = :cartClientId AND r.${column.canceledAt} IS NULL
            ),
            outstanding AS (
                SELECT ${column.invoiceId} FROM movements GROUP BY ${column.invoiceId} HAVING SUM(balance) > 0
            )
            SELECT p.* FROM period p JOIN outstanding o ON o.${column.invoiceId} = p.id
            ORDER BY p.${column.dueDate}, p.${column.cardName}, p.id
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
            return { ...invoice, ...person, isProjected: Boolean(invoice.isProjected) };
        });

        return { person: client, invoices: groups, totals };
    });

    if (!result) return res.status(404).json({ message: 'Responsável não encontrado.' });
    return res.json(result);
}

module.exports = { getConsolidatedReceivables };
