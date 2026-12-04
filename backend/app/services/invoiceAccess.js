const { CardInvoice, sequelize } = require('../models');

function findInvoice(req, options) {
    return CardInvoice.findOne({ where: { id: req.params.invoiceId, userId: req.user.id }, ...options });
}

async function withInvoiceWrite(req, res, action, allowReviewed = false) {
    const [status, data] = await sequelize.transaction(async transaction => {
        const invoice = await findInvoice(req, { transaction, lock: transaction.LOCK.UPDATE });
        if (!invoice) return [404, { message: 'Fatura não encontrada.' }];
        if (invoice.reviewedAt && !allowReviewed) {
            return [409, { message: 'Reabra a fatura antes de fazer alterações.' }];
        }
        return action(invoice, transaction);
    });

    if (status === 204) return res.sendStatus(status);
    return res.status(status).json(data);
}

module.exports = { findInvoice, withInvoiceWrite };
