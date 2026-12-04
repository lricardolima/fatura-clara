const { createHash } = require('node:crypto');
const sequelize = require('../app/config/db.config');
const migrations = [
    require('../migrations/001-card-invoices'),
    require('../migrations/002-card-billing-cycles'),
    require('../migrations/003-invoice-receipts'),
    require('../migrations/004-pdf-settings')
];

async function migrateDatabase(initialize) {
    const client = await sequelize.connectionManager.getConnection({ type: 'WRITE' });
    const connection = client.promise();
    const lockName = createHash('sha256').update(`cardplan-migrations:${sequelize.config.database}`).digest('hex');
    let locked = false;

    try {
        const [[result]] = await connection.execute('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
        locked = result.acquired === 1;
        if (!locked) throw new Error('Outra execução está atualizando o banco do CardPlan.');

        if (initialize) await initialize();

        await connection.query(`
            CREATE TABLE IF NOT EXISTS cardplan_migrations (
                version VARCHAR(100) NOT NULL PRIMARY KEY,
                appliedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB
        `);

        for (const migration of migrations) {
            const [applied] = await connection.execute(
                'SELECT version FROM cardplan_migrations WHERE version = ?', [migration.version]
            );
            if (applied.length) continue;

            await migration.up(connection);
            await connection.execute('INSERT INTO cardplan_migrations (version) VALUES (?)', [migration.version]);
            console.log(`Migração ${migration.version} aplicada.`);
        }
    } finally {
        try {
            if (locked) await connection.execute('SELECT RELEASE_LOCK(?)', [lockName]);
        } finally {
            await sequelize.connectionManager.releaseConnection(client);
        }
    }
}

async function runDatabaseCommand(initialize) {
    try {
        await migrateDatabase(initialize);
        console.log('Banco do CardPlan atualizado.');
    } catch (error) {
        console.error('Falha ao preparar o banco:', error.sqlMessage || error.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
}

if (require.main === module) runDatabaseCommand();

module.exports = { runDatabaseCommand };
