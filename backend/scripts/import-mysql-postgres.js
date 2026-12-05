const mysql = require('mysql2/promise');
const { User, CartCard, CartClient, CartCheck, CardInvoice, InvoiceEntry, InvoiceReceipt, sequelize } = require('../app/models');
const PdfSettings = require('../app/models/pdfSettingsModel');

const models = [User, CartCard, CartClient, CartCheck, CardInvoice, InvoiceEntry, InvoiceReceipt, PdfSettings];
const batchSize = 250;

function sourceOptions(value) {
    try {
        const url = new URL(value);
        if (url.protocol !== 'mysql:' || !url.hostname || !url.username || !url.password || url.pathname.length < 2) {
            throw new Error();
        }
        return {
            host: url.hostname.replace(/^\[|\]$/g, ''),
            port: Number(url.port || 3306),
            user: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
            database: decodeURIComponent(url.pathname.slice(1)),
            ssl: url.searchParams.get('ssl') === 'true' ? { rejectUnauthorized: true } : undefined,
            timezone: 'Z',
            dateStrings: ['DATE']
        };
    } catch {
        throw new Error('Informe MIGRATION_MYSQL_URL no formato mysql://usuario:senha@host:porta/banco.');
    }
}

async function copyTable(source, model, transaction) {
    const table = model.getTableName();
    const primaryKey = model.primaryKeyAttribute;
    const optional = new Set(['isProjected', 'purchaseTotalCents']);
    const [sourceColumns] = await source.query(`SHOW COLUMNS FROM ${mysql.escapeId(table)}`);
    const available = new Set(sourceColumns.map(column => column.Field));
    const columns = Object.keys(model.getAttributes()).filter(column => !optional.has(column) || available.has(column))
        .map(column => mysql.escapeId(column)).join(', ');
    const quotedTable = mysql.escapeId(table);
    const key = mysql.escapeId(primaryKey);
    const [[{ count }]] = await source.query(`SELECT COUNT(*) AS count FROM ${quotedTable}`);
    let lastId;
    let inserted = 0;

    for (;;) {
        const filter = lastId === undefined ? '' : ` WHERE ${key} > ?`;
        const args = lastId === undefined ? [] : [lastId];
        const [rows] = await source.query(
            `SELECT ${columns} FROM ${quotedTable}${filter} ORDER BY ${key} LIMIT ${batchSize}`, args
        );
        if (!rows.length) break;

        for (const row of rows) {
            if (model === User) {
                row.resetPasswordToken = null;
                row.resetPasswordExpires = null;
            }
            if (model === PdfSettings && typeof row.settings === 'string') row.settings = JSON.parse(row.settings);
        }

        await model.bulkCreate(rows, { transaction, hooks: false, returning: false });
        lastId = rows[rows.length - 1][primaryKey];
        inserted += rows.length;
    }

    if (inserted !== Number(count) || await model.count({ transaction }) !== inserted) {
        throw new Error(`Quantidade de registros divergente na tabela ${table}.`);
    }
    return [table, inserted];
}

async function importDatabase() {
    if (!process.argv.includes('--execute')) {
        throw new Error('Use --execute após confirmar o backup e o destino PostgreSQL vazio.');
    }
    if (sequelize.getDialect() !== 'postgres') throw new Error('O destino da importação deve ser PostgreSQL.');

    const source = await mysql.createConnection(sourceOptions(process.env.MIGRATION_MYSQL_URL));
    try {
        await source.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
        return await sequelize.transaction(async transaction => {
            await sequelize.query("SET LOCAL lock_timeout = '10s'", { transaction });
            const queryGenerator = sequelize.getQueryInterface().queryGenerator;
            const tables = models.map(model => queryGenerator.quoteTable(model.getTableName())).join(', ');
            await sequelize.query(`LOCK TABLE ${tables} IN SHARE ROW EXCLUSIVE MODE`, { transaction });

            for (const model of models) {
                if (await model.count({ transaction })) {
                    throw new Error('O destino já contém dados. Use outro banco PostgreSQL inicializado e vazio.');
                }
            }

            const copied = [];
            for (const model of models) {
                try {
                    copied.push(await copyTable(source, model, transaction));
                } catch (error) {
                    throw new Error(`Falha ao copiar ${model.getTableName()} (${error.original?.code || error.code || error.name}). Confira se a origem tem as migrações atuais e os dados esperados.`);
                }
            }
            return copied;
        });
    } finally {
        await source.end();
    }
}

importDatabase().then(copied => {
    console.log('Transferência concluída. Registros copiados e conferidos por tabela.');
    for (const [table, count] of copied) console.log(`${table}: ${count}`);
}).catch(error => {
    const code = error.original?.code || error.code;
    console.error('Falha na importação:', code || error.message);
    process.exitCode = 1;
}).finally(() => sequelize.close());
