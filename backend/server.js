const { once } = require('node:events');
const sequelize = require('./app/config/db.config');
const { createApp } = require('./app');

async function start(port = process.env.PORT || '8080') {
    const portNumber = Number(port);
    if (!Number.isInteger(portNumber) || portNumber < 0 || portNumber > 65535) {
        throw new Error('PORT deve ser um número inteiro entre 0 e 65535.');
    }

    await sequelize.authenticate();
    const server = createApp().listen(portNumber);
    await once(server, 'listening');
    return server;
}

if (require.main === module) {
    start()
        .then(server => console.log(`CardPlan disponível na porta ${server.address().port}.`))
        .catch(async error => {
            console.error('Falha ao iniciar o CardPlan:', error.code || error.name);
            process.exitCode = 1;
            await sequelize.close();
        });
}

module.exports = { start };
