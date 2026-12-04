const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');

delete process.env.DATABASE_URL;

Object.assign(process.env, {
    NODE_ENV: 'test',
    DB_NAME: 'cardplan_test',
    DB_USER: 'cardplan_test',
    DB_PASSWORD: 'test-only',
    DB_HOST: '127.0.0.1',
    DB_DIALECT: 'mysql',
    JWT_SECRET: 'test-only',
    EMAIL_USER: '',
    EMAIL_PASS: '',
    FRONTEND_ORIGIN: 'http://localhost:5173',
});

const { start } = require('../server');
const sequelize = require('../app/config/db.config');

test('propaga uma falha de conexão antes de abrir o servidor', async t => {
    const failure = new Error('Banco indisponível');
    const authenticate = t.mock.method(sequelize, 'authenticate', async () => { throw failure; });

    await assert.rejects(start(0), error => error === failure);
    assert.equal(authenticate.mock.callCount(), 1);
});

test('serve as rotas oficiais sem criar ou alterar tabelas na inicialização', async t => {
    const authenticate = t.mock.method(sequelize, 'authenticate', async () => {});
    const sync = t.mock.method(sequelize, 'sync', async () => {});
    const server = await start(0);
    t.after(async () => {
        const closed = once(server, 'close');
        server.close();
        await closed;
    });

    const origin = `http://127.0.0.1:${server.address().port}`;
    const health = await fetch(`${origin}/api/health`);
    assert.deepEqual(await health.json(), { status: 'ok' });
    const preflight = await fetch(`${origin}/api/invoices`, { method: 'OPTIONS', headers: {
        Origin: process.env.FRONTEND_ORIGIN,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization'
    } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), process.env.FRONTEND_ORIGIN);

    for (const resource of ['cart-card', 'cart-client']) {
        const response = await fetch(`${origin}/api/${resource}/add`, { method: 'POST' });
        assert.equal(response.status, 401, `A criação de ${resource} exige autenticação`);
        await response.arrayBuffer();

        const legacyResponse = await fetch(`${origin}/api/${resource}`, { method: 'POST' });
        assert.equal(legacyResponse.status, 404, `O POST antigo de ${resource} foi removido`);
        await legacyResponse.arrayBuffer();
    }

    const retiredPurchases = await fetch(`${origin}/api/cart-check/add`, { method: 'POST' });
    assert.equal(retiredPurchases.status, 404);
    await retiredPurchases.arrayBuffer();

    assert.equal(authenticate.mock.callCount(), 1);
    assert.equal(sync.mock.callCount(), 0);
});
