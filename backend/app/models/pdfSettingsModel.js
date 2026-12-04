const { DataTypes } = require('sequelize');
const sequelize = require('../config/db.config');

module.exports = sequelize.define('PdfSettings', {
    userId: { type: DataTypes.STRING, primaryKey: true },
    settings: { type: DataTypes.JSON, allowNull: false }
}, { tableName: 'pdf_settings' });
