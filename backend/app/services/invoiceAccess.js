const { Transaction } = require('sequelize');
const { CardInvoice, CartCard, sequelize } = require('../models');

function findInvoice(req, options) {
    return CardInvoice.findOne({ where: { id: req.params.invoiceId, userId: req.user.id }, ...options });
}

async function withInvoiceWrite(req, res, action, allowReviewed = false, lockCard = false) {
    const options = lockCard ? { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED } : {};
    const [status, data] = await sequelize.transaction(options, async transaction => {
        let card;
        if (lockCard) {
            const source = await findInvoice(req, { transaction, attributes: ['cartCardId'] });
            if (!source) return [404, { message: 'Fatura não encontrada.' }];
            card = await CartCard.findOne({
                where: { id: source.cartCardId, userId: req.user.id }, transaction, lock: transaction.LOCK.UPDATE
            });
            if (!card) return [404, { message: 'Cartão não encontrado.' }];
        }
        const invoice = await findInvoice(req, { transaction, lock: transaction.LOCK.UPDATE });
        if (!invoice) return [404, { message: 'Fatura não encontrada.' }];
        if (invoice.reviewedAt && !allowReviewed) {
            return [409, { message: 'Reabra a fatura antes de fazer alterações.' }];
        }
        return action(invoice, transaction, card);
    });

    if (status === 204) return res.sendStatus(status);
    return res.status(status).json(data);
}

module.exports = { findInvoice, withInvoiceWrite };
