const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');

class CardInvoice extends Model {}

CardInvoice.init({
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    userId: { type: DataTypes.STRING, allowNull: false },
    cartCardId: { type: DataTypes.STRING, allowNull: false },
    closingDate: DataTypes.DATEONLY,
    reviewedAt: DataTypes.DATE,
    isProjected: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    dueDate: { type: DataTypes.DATEONLY, allowNull: false },
    reportedTotalCents: { type: DataTypes.INTEGER, allowNull: false }
}, {
    sequelize,
    modelName: 'CardInvoice',
    tableName: 'card_invoices'
});

CardInvoice.associate = ({ InvoiceEntry }) => {
    CardInvoice.hasMany(InvoiceEntry, { foreignKey: 'invoiceId', as: 'entries' });
};

module.exports = CardInvoice;
