// models/CartClient.js
const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');
const User = require('./userModel');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

class CartClient extends Model {}

CartClient.init({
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
    modelName: 'CartClient',
    tableName: 'cart_clients',
    timestamps: true,
    hooks: {
        beforeCreate: async (cartClient) => {
            const rawId = uuidv4();
            cartClient.id = crypto.createHash('sha256').update(rawId).digest('hex');
        }
    }
});

CartClient.associate = models => {
    CartClient.belongsTo(models.User, {
        foreignKey: 'userId',
        as: 'user'
    });
    CartClient.hasMany(models.CartCheck, {
        foreignKey: 'cartClientId',
        as: 'cartChecks'
    });
};

module.exports = CartClient;
