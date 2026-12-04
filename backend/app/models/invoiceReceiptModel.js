const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');

class InvoiceReceipt extends Model {}

InvoiceReceipt.init({
    id: { type: DataTypes.UUID, primaryKey: true },
    invoiceId: { type: DataTypes.UUID, allowNull: false },
    cartClientId: { type: DataTypes.STRING, allowNull: false },
    amountCents: { type: DataTypes.INTEGER, allowNull: false },
    receivedDate: { type: DataTypes.DATEONLY, allowNull: false },
    canceledAt: DataTypes.DATE(3)
}, {
    sequelize,
    modelName: 'InvoiceReceipt',
    tableName: 'invoice_receipts'
});

module.exports = InvoiceReceipt;
