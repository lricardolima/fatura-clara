const { User, CartCard, CartClient, CartCheck } = require('../app/models');
const { runDatabaseCommand } = require('./migrate-db');

runDatabaseCommand(async transaction => {
    for (const model of [User, CartCard, CartClient, CartCheck]) {
        await model.sync({ transaction });
    }
});
