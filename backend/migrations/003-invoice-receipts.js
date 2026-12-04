async function up(connection) {
    await connection.query(`
        CREATE TABLE IF NOT EXISTS invoice_receipts (
            id CHAR(36) NOT NULL PRIMARY KEY,
            invoiceId CHAR(36) NOT NULL,
            cartClientId VARCHAR(255) NOT NULL,
            amountCents INT NOT NULL,
            receivedDate DATE NOT NULL,
            canceledAt DATETIME(3) NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            KEY invoice_receipts_client (invoiceId, cartClientId, receivedDate),
            FOREIGN KEY (invoiceId) REFERENCES card_invoices(id),
            FOREIGN KEY (cartClientId) REFERENCES cart_clients(id)
        ) ENGINE=InnoDB
    `);
}

module.exports = { version: '003-invoice-receipts', up };
