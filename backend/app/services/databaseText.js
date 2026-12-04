const { Op, col, fn, where } = require('sequelize');
const sequelize = require('../config/db.config');

function matchingText(field, value, scope = {}) {
    if (sequelize.getDialect() === 'mysql') return { ...scope, [field]: value };
    return { ...scope, [Op.and]: where(fn('lower', col(field)), fn('lower', value)) };
}

module.exports = { matchingText };
