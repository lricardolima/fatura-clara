const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');

test('isola perfis, imagens, responsáveis e cartões entre duas contas', {
    skip: process.env.FATURA_TEST_DATABASE !== '1' && process.env.CARDPLAN_TEST_MYSQL !== '1'
}, async t => {
    assert.equal(process.env.DB_NAME, 'cardplan_test');
    assert.ok(!process.env.DATABASE_URL, 'Use as variáveis do banco descartável nos testes.');
    process.env.NODE_ENV = 'production';

    const { start } = require('../server');
    const { sequelize, User, CartClient, CartCard } = require('../app/models');
    const { removeStoredImage } = require('../app/services/profileImage');
    const qr = require('qrcode');
    const suffix = randomUUID().replace(/[0-9]/g, digit => 'abcdefghij'[Number(digit)]);
    const usernames = [`Pessoa Alfa ${suffix}`, `Pessoa Beta ${suffix}`];
    const password = 'Conta@Teste24';

    t.after(async () => {
        try {
            const users = await User.findAll({ where: { username: usernames } });
            const ids = users.map(user => user.id);
            await CartClient.destroy({ where: { userId: ids } });
            await CartCard.destroy({ where: { userId: ids } });
            await User.destroy({ where: { id: ids } });
            await Promise.all(users.map(user => removeStoredImage(user.qrcode)));
        } finally {
            await sequelize.close();
        }
    });

    const server = await start(0);
    t.after(async () => {
        const closed = once(server, 'close');
        server.close();
        await closed;
    });
    const base = `http://127.0.0.1:${server.address().port}`;

    async function request(path, { token, method = 'GET', body, status = 200 } = {}) {
        const headers = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        if (body && !(body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        const response = await fetch(base + path, { method, body, headers });
        assert.equal(response.status, status, `${method} ${path}`);
        return response;
    }

    async function createAccount(username, index) {
        await request('/api/register', {
            method: 'POST',
            body: { username, password, email: `${suffix}-${index}@example.invalid`, phonenumber: '85999999999' },
            status: 201
        });
        const login = await request('/api/login', { method: 'POST', body: { username, password } });
        return (await login.json()).token;
    }

    async function add(token, resource, data) {
        return (await request(`/api/${resource}/add`, {
            token, method: 'POST', body: data, status: 201
        })).json();
    }

    const tokenA = await createAccount(usernames[0], 0);
    const tokenB = await createAccount(usernames[1], 1);
    const profileResponse = await request('/api/users/me', { token: tokenA });
    assert.equal(profileResponse.headers.get('cache-control'), 'no-store');
    assert.equal(profileResponse.headers.get('x-content-type-options'), 'nosniff');
    const profile = await profileResponse.json();
    assert.equal(profile.username, usernames[0]);

    const image = await qr.toBuffer('QR code usado no teste');
    const form = new FormData();
    form.append('qrcode', new Blob([image], { type: 'image/png' }), 'qr.png');
    const updatedProfile = await (await request('/api/users/me', { token: tokenA, method: 'PUT', body: form })).json();
    assert.deepEqual(Object.keys(updatedProfile).sort(), ['email', 'id', 'phonenumber', 'qrcode', 'username']);
    assert.equal(updatedProfile.qrcode, '/users/me/qrcode');

    const pdfA = await (await request('/api/pdf-settings', { token: tokenA })).json();
    const savedPdf = await (await request('/api/pdf-settings', {
        token: tokenA, method: 'PUT', body: { ...pdfA, title: 'Cobrança de dezembro', pixEnabled: true,
            pixKeyType: 'email', pixKey: 'pagamento@example.com', receiverName: 'Pessoa Teste', receiverCity: 'Fortaleza' }
    })).json();
    assert.equal(savedPdf.pixKey, 'pagamento@example.com');
    assert.equal((await (await request('/api/pdf-settings', { token: tokenA })).json()).title, 'Cobrança de dezembro');
    assert.equal((await (await request('/api/pdf-settings', { token: tokenB })).json()).pixKey, '');
    await request('/api/pdf-settings', { status: 401 });
    await request('/api/users', { token: tokenB, status: 404 });
    await request(`/api/users/${profile.id}`, { token: tokenB, status: 404 });
    await request(`/api/users/remove/${profile.id}`, { token: tokenB, method: 'DELETE', status: 404 });
    await request('/api/users/me/qrcode', { status: 401 });
    await request('/api/users/me/qrcode', { token: tokenB, status: 404 });
    const qrResponse = await request('/api/users/me/qrcode', { token: tokenA });
    assert.deepEqual(Buffer.from(await qrResponse.arrayBuffer()), image);
    assert.equal(qrResponse.headers.get('cache-control'), 'private, no-store');

    const storedProfile = await User.findByPk(profile.id, { attributes: ['qrcode'] });
    await request(`/uploads/${storedProfile.qrcode}`, { status: 404 });

    const clientA = await add(tokenA, 'cart-client', { name: 'Cliente Alfa' });
    const clientB = await add(tokenB, 'cart-client', { name: 'Cliente Beta' });
    const cardA = await add(tokenA, 'cart-card', { name: 'Cartão Alfa' });
    const cardB = await add(tokenB, 'cart-card', { name: 'Cartão Beta' });
    await request(`/api/cart-client/${clientA.id}`, { token: tokenB, status: 404 });
    await request(`/api/cart-card/${cardA.id}`, { token: tokenB, status: 404 });
    await request(`/api/cart-client/remove/${clientA.id}`, { token: tokenB, method: 'DELETE', status: 404 });
    await request(`/api/cart-card/edit/${cardA.id}`, { token: tokenB, method: 'PUT', body: { name: 'Tentativa Beta' }, status: 404 });
    const ownClients = await (await request('/api/cart-client', { token: tokenB })).json();
    const ownCards = await (await request('/api/cart-card', { token: tokenB })).json();
    assert.deepEqual(ownClients.map(client => client.id), [clientB.id]);
    assert.deepEqual(ownCards.map(card => card.id), [cardB.id]);

    const wrongPassword = await request('/api/login', {
        method: 'POST', status: 401, body: { username: usernames[0], password: 'SenhaErrada' }
    });
    const unknownUser = await request('/api/login', {
        method: 'POST', status: 401, body: { username: `Inexistente ${suffix}`, password: 'SenhaErrada' }
    });
    assert.deepEqual(await wrongPassword.json(), await unknownUser.json());
    assert.ok(wrongPassword.headers.get('ratelimit'));

    const { token: refreshed } = await (await request('/api/users/me', {
        token: tokenA, method: 'PUT', body: { currentPassword: password, newPassword: 'Senha@Teste2026' }
    })).json();
    await request('/api/users/me', { token: tokenA, status: 401 });
    await request('/api/users/me', { token: refreshed });
    await request('/api/users/me', { token: tokenB });
});
