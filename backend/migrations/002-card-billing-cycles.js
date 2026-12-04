async function addColumn(connection, table, column, definition) {
    const [rows] = await connection.execute(
        'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
        [table, column]
    );
    if (!rows.length) await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

async function up(connection) {
    await addColumn(connection, 'cart_cards', 'closingDay', 'TINYINT UNSIGNED NULL');
    await addColumn(connection, 'cart_cards', 'dueDay', 'TINYINT UNSIGNED NULL');
    await addColumn(connection, 'card_invoices', 'closingDate', 'DATE NULL');
    await addColumn(connection, 'card_invoices', 'reviewedAt', 'DATETIME NULL');
    await addColumn(connection, 'invoice_entries', 'seriesId', 'CHAR(36) NULL');

    await connection.query(`
        UPDATE invoice_entries
        SET seriesId = id
        WHERE seriesId IS NULL AND type = 'purchase' AND installmentQuantity > 1
    `);

    const [indexes] = await connection.execute(
        'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
        ['invoice_entries', 'invoice_installment_series']
    );
    if (!indexes.length) {
        await connection.query('ALTER TABLE invoice_entries ADD UNIQUE KEY invoice_installment_series (seriesId, installmentNumber)');
    }
}

module.exports = { version: '002-card-billing-cycles', up };
