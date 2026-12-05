const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');

class InvoiceEntry extends Model {}

InvoiceEntry.init({
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    invoiceId: { type: DataTypes.UUID, allowNull: false },
    cartClientId: DataTypes.STRING,
    legacyPurchaseId: DataTypes.STRING,
    seriesId: DataTypes.UUID,
    type: { type: DataTypes.ENUM('purchase', 'fee', 'refund'), allowNull: false },
    description: { type: DataTypes.STRING, allowNull: false },
    transactionDate: DataTypes.DATEONLY,
    amountCents: { type: DataTypes.INTEGER, allowNull: false },
    purchaseTotalCents: DataTypes.INTEGER,
    installmentNumber: DataTypes.SMALLINT,
    installmentQuantity: DataTypes.SMALLINT
}, {
    sequelize,
    modelName: 'InvoiceEntry',
    tableName: 'invoice_entries'
});

InvoiceEntry.associate = ({ CardInvoice }) => {
    InvoiceEntry.belongsTo(CardInvoice, { foreignKey: 'invoiceId', as: 'invoice' });
};

module.exports = InvoiceEntry;
