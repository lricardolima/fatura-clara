// models/CartCheck.js
const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');
const User = require('./userModel');
const CartClient = require('./cartClientModel');
const CartCard = require('./cartCardModel');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

class CartCheck extends Model {}

CartCheck.init({
    id: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
        unique: true
    },
    cartClientId: {
        type: DataTypes.STRING,
        allowNull: false,
        references: {
            model: CartClient,
            key: 'id'
        }
    },
    establishment: {
        type: DataTypes.STRING,
        allowNull: false
    },
    cartCardId: {
        type: DataTypes.STRING,
        allowNull: false,
        references: {
            model: CartCard,
            key: 'id'
        }
    },
    purchaseDate: {
        type: DataTypes.DATE,
        allowNull: false
    },
    installmentNumber: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    installmentQuantity: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    installmentValue: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false
    },
    amountDue: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false
    },
    totalDue: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false
    },
    lastInstallmentDate: {
        type: DataTypes.DATE,
        allowNull: false
    },
    userId: {
        type: DataTypes.STRING,
        allowNull: false,
        references: {
            model: User,
            key: 'id'
        }
    }
}, {
    sequelize,
    modelName: 'CartCheck',
    tableName: 'cart_checks',
    timestamps: true,
    hooks: {
        beforeCreate: async (cartCheck) => {
            const rawId = uuidv4();
            cartCheck.id = crypto.createHash('sha256').update(rawId).digest('hex');
        }
    }
});

CartCheck.associate = models => {
    CartCheck.belongsTo(models.CartClient, {
        foreignKey: 'cartClientId',
        as: 'cartClient'
    });
    CartCheck.belongsTo(models.CartCard, {
        foreignKey: 'cartCardId',
        as: 'cartCard'
    });
    CartCheck.hasMany(models.InvoiceEntry, {
        foreignKey: 'legacyPurchaseId',
        as: 'invoiceEntries',
        onDelete: 'SET NULL'
    });
    CartCheck.belongsTo(models.User, {
        foreignKey: 'userId',
        as: 'user'
    });
};

module.exports = CartCheck;
