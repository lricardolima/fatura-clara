async function up(connection) {
    await connection.query(`
        CREATE TABLE IF NOT EXISTS card_invoices (
            id CHAR(36) NOT NULL PRIMARY KEY,
            userId VARCHAR(255) NOT NULL,
            cartCardId VARCHAR(255) NOT NULL,
            dueDate DATE NOT NULL,
            reportedTotalCents INT NOT NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            UNIQUE KEY invoice_card_due_date (cartCardId, dueDate),
            KEY invoice_user_due_date (userId, dueDate),
            FOREIGN KEY (userId) REFERENCES users(id),
            FOREIGN KEY (cartCardId) REFERENCES cart_cards(id)
        ) ENGINE=InnoDB
    `);

    await connection.query(`
        CREATE TABLE IF NOT EXISTS invoice_entries (
            id CHAR(36) NOT NULL PRIMARY KEY,
            invoiceId CHAR(36) NOT NULL,
            cartClientId VARCHAR(255) NULL,
            legacyPurchaseId VARCHAR(255) NULL,
            type ENUM('purchase', 'fee', 'refund') NOT NULL,
            description VARCHAR(255) NOT NULL,
            transactionDate DATE NULL,
            amountCents INT NOT NULL,
            installmentNumber SMALLINT NULL,
            installmentQuantity SMALLINT NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            UNIQUE KEY invoice_legacy_purchase (invoiceId, legacyPurchaseId),
            KEY invoice_entry_legacy_purchase (legacyPurchaseId),
            FOREIGN KEY (invoiceId) REFERENCES card_invoices(id),
            FOREIGN KEY (cartClientId) REFERENCES cart_clients(id),
            FOREIGN KEY (legacyPurchaseId) REFERENCES cart_checks(id) ON DELETE SET NULL
        ) ENGINE=InnoDB
    `);
}

module.exports = { version: '001-card-invoices', up };
