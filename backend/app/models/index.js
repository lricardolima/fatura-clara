// models/index.js
const sequelize = require('../config/db.config');

const User = require('./userModel');
const CartCard = require('./cartCardModel');
const CartCheck = require('./cartCheckModel');
const CartClient = require('./cartClientModel');
const CardInvoice = require('./cardInvoiceModel');
const InvoiceEntry = require('./invoiceEntryModel');
const InvoiceReceipt = require('./invoiceReceiptModel');

const models = {
    User,
    CartCard,
    CartCheck,
    CartClient,
    CardInvoice,
    InvoiceEntry,
    InvoiceReceipt
};

// Inicializar associações
Object.keys(models).forEach(modelName => {
    if (models[modelName].associate) {
        models[modelName].associate(models);
    }
});

module.exports = {
    ...models,
    sequelize
};
