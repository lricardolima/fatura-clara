const { Sequelize } = require('sequelize');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

// Verifica se todas as variáveis de ambiente necessárias estão definidas
const requiredEnvVariables = [
    'DB_NAME',
    'DB_USER',
    'DB_PASSWORD',
    'DB_HOST',
    'DB_DIALECT',
    'JWT_SECRET'
];
const missingEnvVariables = requiredEnvVariables.filter(variable => !process.env[variable]);

if (missingEnvVariables.length > 0) {
    throw new Error(`Variáveis de ambiente ausentes: ${missingEnvVariables.join(', ')}`);
}

// Cria uma instância do Sequelize
const sequelize = new Sequelize({
    database: process.env.DB_NAME,
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    dialect: process.env.DB_DIALECT,
    logging: process.env.NODE_ENV !== 'production' ? console.log : false
});

// Exporta o sequelize para ser usado em outros módulos
module.exports = sequelize;
