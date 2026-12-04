const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');

async function getOverview(req, res) {
    const { month } = req.query;
    if (typeof month !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) {
        return res.status(400).json({ message: 'Selecione um mês válido.' });
    }

    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const rows = await sequelize.query(`
        WITH invoices AS (
            SELECT i.id, i.dueDate, i.reviewedAt, i.reportedTotalCents, c.name AS cardName
            FROM card_invoices i JOIN cart_cards c ON c.id = i.cartCardId
            WHERE i.userId = :userId AND i.dueDate BETWEEN :firstDate AND :lastDate
        ),
        movements AS (
            SELECT e.invoiceId, e.cartClientId, e.amountCents AS charge, 0 AS received
            FROM invoice_entries e JOIN invoices i ON i.id = e.invoiceId
            WHERE e.cartClientId IS NOT NULL
            UNION ALL
            SELECT r.invoiceId, r.cartClientId, 0, r.amountCents
            FROM invoice_receipts r JOIN invoices i ON i.id = r.invoiceId
            WHERE r.canceledAt IS NULL
        ),
        people AS (
            SELECT invoiceId, cartClientId, SUM(charge) AS charged, SUM(received) AS received
            FROM movements GROUP BY invoiceId, cartClientId
        ),
        summaries AS (
            SELECT invoiceId, SUM(received) AS receivedCents,
                SUM(GREATEST(charged - received, 0)) AS outstandingCents
            FROM people GROUP BY invoiceId
        )
        SELECT i.*, COALESCE(s.receivedCents, 0) AS receivedCents,
            COALESCE(s.outstandingCents, 0) AS outstandingCents
        FROM invoices i LEFT JOIN summaries s ON s.invoiceId = i.id
        ORDER BY i.dueDate, i.id
    `, {
        type: QueryTypes.SELECT,
        replacements: { userId: req.user.id, firstDate: `${month}-01`, lastDate: `${month}-${lastDay}` }
    });

    const totals = { reportedTotalCents: 0, receivedCents: 0, outstandingCents: 0 };
    const invoices = rows.map(row => {
        const invoice = {
            ...row, receivedCents: Number(row.receivedCents), outstandingCents: Number(row.outstandingCents)
        };
        totals.reportedTotalCents += invoice.reportedTotalCents;
        totals.receivedCents += invoice.receivedCents;
        totals.outstandingCents += invoice.outstandingCents;
        return invoice;
    });

    res.json({ totals, invoices });
}

module.exports = { getOverview };
