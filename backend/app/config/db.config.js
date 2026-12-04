const { Sequelize } = require('sequelize');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

function databaseOptions(env) {
    const url = env.DATABASE_URL?.trim();
    const dialect = url ? 'postgres' : env.DB_DIALECT;
    if (!['mysql', 'postgres'].includes(dialect)) {
        throw new Error('Defina DB_DIALECT como mysql ou postgres, ou informe DATABASE_URL do PostgreSQL.');
    }

    const options = {
        dialect,
        logging: false,
        pool: { max: 5, min: 0, acquire: 30000, idle: 10000 }
    };

    if (dialect === 'postgres' && (env.DB_SSL === 'true' || (url && env.DB_SSL !== 'false'))) {
        options.dialectOptions = { ssl: { rejectUnauthorized: true }, enableChannelBinding: true };
    }

    if (url) {
        try {
            const parsed = new URL(url);
            if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !parsed.hostname ||
                !parsed.username || !parsed.password || parsed.pathname.length <= 1) throw new Error();
            return {
                ...options,
                host: parsed.hostname.replace(/^\[|\]$/g, ''),
                port: Number(parsed.port || 5432),
                database: decodeURIComponent(parsed.pathname.slice(1)),
                username: decodeURIComponent(parsed.username),
                password: decodeURIComponent(parsed.password)
            };
        } catch {
            throw new Error('DATABASE_URL inválida. Use a URL de conexão PostgreSQL do provedor.');
        }
    }

    const required = ['DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_HOST'];
    const missing = required.filter(key => !env[key]);
    if (missing.length) throw new Error(`Variáveis de ambiente ausentes: ${missing.join(', ')}`);

    const port = Number(env.DB_PORT || (dialect === 'mysql' ? 3306 : 5432));
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT inválida.');

    return { ...options, database: env.DB_NAME, username: env.DB_USER, password: env.DB_PASSWORD, host: env.DB_HOST, port };
}

if (!process.env.JWT_SECRET) throw new Error('Variável de ambiente ausente: JWT_SECRET.');

module.exports = new Sequelize(databaseOptions(process.env));
