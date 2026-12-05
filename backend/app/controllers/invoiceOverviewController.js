const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');

const columns = 'isProjected dueDate reviewedAt reportedTotalCents cartCardId cardName userId invoiceId cartClientId amountCents canceledAt receivedCents outstandingCents'.split(' ');
const queryInterface = sequelize.getQueryInterface();
const column = Object.fromEntries(columns.map(name => [name, queryInterface.quoteIdentifier(name)]));

async function getOverview(req, res) {
    const { month } = req.query;
    if (typeof month !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) {
        return res.status(400).json({ message: 'Selecione um mês válido.' });
    }

    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const rows = await sequelize.query(`
        WITH invoices AS (
            SELECT i.id, i.${column.isProjected}, i.${column.dueDate}, i.${column.reviewedAt}, i.${column.reportedTotalCents}, c.name AS ${column.cardName}
            FROM card_invoices i JOIN cart_cards c ON c.id = i.${column.cartCardId}
            WHERE i.${column.userId} = :userId AND i.${column.dueDate} BETWEEN :firstDate AND :lastDate
        ),
        movements AS (
            SELECT e.${column.invoiceId}, e.${column.cartClientId}, e.${column.amountCents} AS charge, 0 AS received
            FROM invoice_entries e JOIN invoices i ON i.id = e.${column.invoiceId}
            WHERE e.${column.cartClientId} IS NOT NULL
            UNION ALL
            SELECT r.${column.invoiceId}, r.${column.cartClientId}, 0, r.${column.amountCents}
            FROM invoice_receipts r JOIN invoices i ON i.id = r.${column.invoiceId}
            WHERE r.${column.canceledAt} IS NULL
        ),
        people AS (
            SELECT ${column.invoiceId}, ${column.cartClientId}, SUM(charge) AS charged, SUM(received) AS received
            FROM movements GROUP BY ${column.invoiceId}, ${column.cartClientId}
        ),
        summaries AS (
            SELECT ${column.invoiceId}, SUM(received) AS ${column.receivedCents},
                SUM(GREATEST(charged - received, 0)) AS ${column.outstandingCents}
            FROM people GROUP BY ${column.invoiceId}
        )
        SELECT i.*, COALESCE(s.${column.receivedCents}, 0) AS ${column.receivedCents},
            COALESCE(s.${column.outstandingCents}, 0) AS ${column.outstandingCents}
        FROM invoices i LEFT JOIN summaries s ON s.${column.invoiceId} = i.id
        ORDER BY i.${column.dueDate}, i.id
    `, {
        type: QueryTypes.SELECT,
        replacements: { userId: req.user.id, firstDate: `${month}-01`, lastDate: `${month}-${lastDay}` }
    });

    const totals = { reportedTotalCents: 0, receivedCents: 0, outstandingCents: 0 };
    const invoices = rows.map(row => {
        const invoice = {
            ...row, isProjected: Boolean(row.isProjected), receivedCents: Number(row.receivedCents), outstandingCents: Number(row.outstandingCents)
        };
        totals.reportedTotalCents += invoice.reportedTotalCents;
        totals.receivedCents += invoice.receivedCents;
        totals.outstandingCents += invoice.outstandingCents;
        return invoice;
    });

    res.json({ totals, invoices });
}

module.exports = { getOverview };
