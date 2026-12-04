const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db.config');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

class User extends Model {}

User.init({
    id: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
        unique: true
    },
    username: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            len: [2, 255]
        }
    },
    password: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            len: [8, 255]
        }
    },
    phonenumber: {
        type: DataTypes.STRING,
        allowNull: true,
        validate: {
            isValidPhoneNumber(value) {
                if (value && !/^\+?\d+$/.test(value)) {
                    throw new Error('O número de telefone deve conter apenas números.');
                }
            }
        }
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            isEmail: true
        }
    },
    qrcode: {
        type: DataTypes.STRING,
        allowNull: true
    },
    resetPasswordToken: {
        type: DataTypes.STRING,
        allowNull: true
    },
    resetPasswordExpires: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
    hooks: {
        beforeCreate: async (user) => {
            const rawId = uuidv4();
            user.id = crypto.createHash('sha256').update(rawId).digest('hex');
        }
    }
});

// Associações
User.associate = (models) => {
    User.hasMany(models.CartClient, {
        foreignKey: 'userId',
        as: 'cartClients'
    });
    User.hasMany(models.CartCheck, {
        foreignKey: 'userId',
        as: 'cartChecks'
    });
    User.hasMany(models.CartCard, {
        foreignKey: 'userId',
        as: 'cartCards'
    });
};

module.exports = User;
