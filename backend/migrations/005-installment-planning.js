async function up(connection) {
    for (const [table, column, definition] of [
        ['card_invoices', 'isProjected', 'BOOLEAN NOT NULL DEFAULT FALSE'],
        ['invoice_entries', 'purchaseTotalCents', 'INT NULL']
    ]) {
        const [rows] = await connection.execute(
            'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            [table, column]
        );
        if (!rows.length) await connection.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

module.exports = { version: '005-installment-planning', up };
