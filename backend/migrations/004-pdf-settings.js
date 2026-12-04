async function up(connection) {
    await connection.query(`
        CREATE TABLE IF NOT EXISTS pdf_settings (
            userId VARCHAR(255) NOT NULL PRIMARY KEY,
            settings JSON NOT NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
    `);
}

module.exports = { version: '004-pdf-settings', up };
