const migration = {
    version: '001-postgres-schema',

    async up(sequelize, transaction) {
        await sequelize.query(`
            CREATE TYPE enum_invoice_entries_type AS ENUM ('purchase', 'fee', 'refund');

            CREATE TABLE card_invoices (
                id UUID PRIMARY KEY,
                "userId" VARCHAR(255) NOT NULL REFERENCES users(id),
                "cartCardId" VARCHAR(255) NOT NULL REFERENCES cart_cards(id),
                "dueDate" DATE NOT NULL,
                "reportedTotalCents" INTEGER NOT NULL,
                "closingDate" DATE,
                "reviewedAt" TIMESTAMPTZ,
                "createdAt" TIMESTAMPTZ NOT NULL,
                "updatedAt" TIMESTAMPTZ NOT NULL,
                CONSTRAINT invoice_card_due_date UNIQUE ("cartCardId", "dueDate")
            );
            CREATE INDEX invoice_user_due_date ON card_invoices ("userId", "dueDate");

            CREATE TABLE invoice_entries (
                id UUID PRIMARY KEY,
                "invoiceId" UUID NOT NULL REFERENCES card_invoices(id),
                "cartClientId" VARCHAR(255) REFERENCES cart_clients(id),
                "legacyPurchaseId" VARCHAR(255) REFERENCES cart_checks(id) ON DELETE SET NULL,
                "seriesId" UUID,
                type enum_invoice_entries_type NOT NULL,
                description VARCHAR(255) NOT NULL,
                "transactionDate" DATE,
                "amountCents" INTEGER NOT NULL,
                "installmentNumber" SMALLINT,
                "installmentQuantity" SMALLINT,
                "createdAt" TIMESTAMPTZ NOT NULL,
                "updatedAt" TIMESTAMPTZ NOT NULL,
                CONSTRAINT invoice_legacy_purchase UNIQUE ("invoiceId", "legacyPurchaseId"),
                CONSTRAINT invoice_installment_series UNIQUE ("seriesId", "installmentNumber")
            );
            CREATE INDEX invoice_entry_legacy_purchase ON invoice_entries ("legacyPurchaseId");

            CREATE TABLE invoice_receipts (
                id UUID PRIMARY KEY,
                "invoiceId" UUID NOT NULL REFERENCES card_invoices(id),
                "cartClientId" VARCHAR(255) NOT NULL REFERENCES cart_clients(id),
                "amountCents" INTEGER NOT NULL,
                "receivedDate" DATE NOT NULL,
                "canceledAt" TIMESTAMPTZ(3),
                "createdAt" TIMESTAMPTZ NOT NULL,
                "updatedAt" TIMESTAMPTZ NOT NULL
            );
            CREATE INDEX invoice_receipts_client ON invoice_receipts ("invoiceId", "cartClientId", "receivedDate");

            CREATE TABLE pdf_settings (
                "userId" VARCHAR(255) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                settings JSON NOT NULL,
                "createdAt" TIMESTAMPTZ NOT NULL,
                "updatedAt" TIMESTAMPTZ NOT NULL
            );

            CREATE INDEX users_username_search ON users (LOWER(username));
            CREATE INDEX users_email_search ON users (LOWER(email));
            CREATE INDEX cart_cards_name_search ON cart_cards ("userId", LOWER(name));
            CREATE INDEX cart_clients_name_search ON cart_clients ("userId", LOWER(name));
        `, { transaction });
    }
};

module.exports = [migration, {
    version: '002-installment-planning',
    async up(sequelize, transaction) {
        await sequelize.query(`
            ALTER TABLE card_invoices ADD COLUMN "isProjected" BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE invoice_entries ADD COLUMN "purchaseTotalCents" INTEGER;
        `, { transaction });
    }
}];
