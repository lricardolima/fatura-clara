// models/CartCard.js
const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');
const User = require('./userModel');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

const dayType = sequelize.getDialect() === 'postgres' ? DataTypes.SMALLINT : DataTypes.TINYINT.UNSIGNED;

class CartCard extends Model {}

CartCard.init({
    id: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
        unique: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            len: [2, 255]
        }
    },
    closingDay: dayType,
    dueDay: dayType,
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
    modelName: 'CartCard',
    tableName: 'cart_cards',
    timestamps: true,
    hooks: {
        beforeCreate: async (cartCard) => {
            const rawId = uuidv4();
            cartCard.id = crypto.createHash('sha256').update(rawId).digest('hex');
        }
    }
});

CartCard.associate = models => {
    CartCard.belongsTo(models.User, {
        foreignKey: 'userId',
        as: 'user'
    });
    CartCard.hasMany(models.CartCheck, {
        foreignKey: 'cartCardId',
        as: 'cartChecks'
    });
};

module.exports = CartCard;
