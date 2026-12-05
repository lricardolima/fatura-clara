const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');

test('registra e confere faturas, preserva o histórico e isola as contas', {
    skip: process.env.FATURA_TEST_DATABASE !== '1' && process.env.CARDPLAN_TEST_MYSQL !== '1'
}, async t => {
    assert.equal(process.env.DB_NAME, 'cardplan_test');
    assert.ok(!process.env.DATABASE_URL, 'Use as variáveis do banco descartável nos testes.');
    process.env.NODE_ENV = 'production';

    const { start } = require('../server');
    const { sequelize, User, CartCheck, CartCard, CartClient, CardInvoice, InvoiceEntry, InvoiceReceipt } = require('../app/models');
    const suffix = randomUUID().replace(/[0-9]/g, digit => 'abcdefghij'[Number(digit)]);
    const usernames = [`Fatura Alfa ${suffix}`, `Fatura Beta ${suffix}`];
    const password = 'Fatura@Teste24';

    t.after(async () => {
        try {
            const users = await User.findAll({ where: { username: usernames }, attributes: ['id'] });
            const userId = users.map(user => user.id);
            const invoices = await CardInvoice.findAll({ where: { userId }, attributes: ['id'] });
            const invoiceId = invoices.map(invoice => invoice.id);
            await InvoiceReceipt.destroy({ where: { invoiceId } });
            await InvoiceEntry.destroy({ where: { invoiceId } });
            await CardInvoice.destroy({ where: { userId } });
            await CartCheck.destroy({ where: { userId } });
            await CartClient.destroy({ where: { userId } });
            await CartCard.destroy({ where: { userId } });
            await User.destroy({ where: { id: userId } });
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

    const origin = `http://127.0.0.1:${server.address().port}/api`;
    async function request(path, { token, method = 'GET', body, status = 200 } = {}) {
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const response = await fetch(origin + path, {
            method, headers, body: body === undefined ? undefined : JSON.stringify(body)
        });
        const content = await response.text();
        assert.equal(response.status, status, `${method} ${path}: ${content}`);
        return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(content) : content;
    }

    async function login(username, index) {
        await request('/register', {
            method: 'POST',
            body: { username, password, email: `${suffix}-invoice-${index}@example.invalid`, phonenumber: '85999999999' },
            status: 201
        });
        return (await request('/login', { method: 'POST', body: { username, password } })).token;
    }

    async function create(path, token, body, status = 201) {
        return request(path, { token, method: 'POST', body, status });
    }

    const token = await login(usernames[0], 0);
    const other = await login(usernames[1], 1);
    const client = await create('/cart-client/add', token, { name: 'Cliente Alfa' });
    const otherClient = await create('/cart-client/add', other, { name: 'Cliente Beta' });
    const card = await create('/cart-card/add', token, { name: 'Cartão Alfa', closingDay: 20, dueDay: 25 });
    const otherCard = await create('/cart-card/add', other, { name: 'Cartão Beta' });
    const legacy = await CartCheck.create({
        id: randomUUID(),
        userId: card.userId,
        cartClientId: client.id,
        cartCardId: card.id,
        establishment: 'Compra antiga',
        purchaseDate: '2026-11-30',
        installmentNumber: 1,
        installmentQuantity: 3,
        installmentValue: '100.00',
        amountDue: '200.00',
        totalDue: '300.00',
        lastInstallmentDate: '2027-01-30'
    });

    assert.deepEqual((await request(`/invoices/unlinked-purchases?cartCardId=${card.id}`, { token })).map(item => item.id), [legacy.id]);
    assert.deepEqual(await request('/invoices/unlinked-purchases', { token: other }), []);
    await request('/invoices', { status: 401 });

    const cycle = date => request(`/invoices/cycle?cartCardId=${card.id}&date=${date}`, { token });
    assert.deepEqual(await cycle('2026-12-20'), { closingDate: '2026-12-20', dueDate: '2026-12-25' });
    assert.deepEqual(await cycle('2026-12-21'), { closingDate: '2027-01-20', dueDate: '2027-01-25' });

    const invoiceInput = { cartCardId: card.id, dueDate: '2026-12-10', reportedTotalCents: 24000 };
    await create('/invoices', token, { ...invoiceInput, cartCardId: otherCard.id }, 404);
    await create('/invoices', token, { ...invoiceInput, dueDate: '2026-02-30' }, 400);
    const invoice = await create('/invoices', token, invoiceInput);
    await create('/invoices', token, invoiceInput, 409);
    assert.deepEqual(await request('/invoices', { token: other }), []);

    const path = `/invoices/${invoice.id}`;
    const entries = `${path}/entries`;
    await request(path, { token: other, status: 404 });
    const purchase = { type: 'purchase', description: 'Parcela confirmada na fatura', amountCents: 10000 };
    await create(entries, other, { ...purchase, cartClientId: otherClient.id }, 404);
    await create(entries, token, { ...purchase, cartClientId: otherClient.id }, 400);
    await create(entries, token, { ...purchase, installmentNumber: 4, installmentQuantity: 3 }, 400);
    await create(entries, token, { type: 'refund', description: 'Estorno incorreto', amountCents: 500 }, 400);

    const linked = await create(entries, token, {
        ...purchase,
        transactionDate: '2026-11-30',
        cartClientId: client.id,
        legacyPurchaseId: legacy.id,
        installmentNumber: 2,
        installmentQuantity: 3
    });
    await create(entries, token, { ...purchase, legacyPurchaseId: legacy.id, cartClientId: client.id }, 409);
    await create(entries, token, { type: 'purchase', description: 'Compra à vista', amountCents: 12500, cartClientId: client.id });
    const feeData = { type: 'fee', description: 'Tarifa', amountCents: 2000 };
    await create(entries, token, feeData, 400);
    await create(`${entries}/batch`, token, { entries: [feeData] }, 400);
    const fee = await InvoiceEntry.create({ ...feeData, invoiceId: invoice.id }); // Registro da versão anterior
    await create(entries, token, { type: 'refund', description: 'Estorno', amountCents: -500, cartClientId: client.id });
    assert.deepEqual((await request(path, { token })).summary, {
        recordedTotalCents: 24000, unassignedTotalCents: 2000, unassignedCount: 1, differenceCents: 0
    });
    assert.deepEqual(await request('/invoices/unlinked-purchases', { token }), []);
    assert.equal((await legacy.reload()).establishment, 'Compra antiga');

    await request(`${path}/review`, { token, method: 'PUT', body: { reviewed: true }, status: 409 });
    const nextInvoice = await create('/invoices', token, {
        cartCardId: card.id, closingDate: '2027-01-20', dueDate: '2027-01-25', reportedTotalCents: 10000
    });
    assert.equal((await cycle('2026-12-21')).invoiceId, nextInvoice.id);
    const nextPath = `/invoices/${nextInvoice.id}`;
    const [suggestion] = await request(`${nextPath}/installment-suggestions`, { token });
    assert.equal(suggestion.sourceEntryId, linked.id);
    assert.equal(suggestion.installmentNumber, 3);
    assert.equal(suggestion.cartClientId, client.id);
    assert.equal(suggestion.amountCents, 10000);
    await request(`${nextPath}/installment-suggestions`, { token: other, status: 404 });

    await create(`${nextPath}/entries/batch`, token, { entries: [suggestion, { type: 'refund', amountCents: 100 }] }, 400);
    assert.equal((await request(nextPath, { token })).entries.length, 0);
    const batch = { entries: [{ ...suggestion, clientEntryId: randomUUID() }] };
    const attempts = await Promise.all([
        create(`${nextPath}/entries/batch`, token, batch),
        create(`${nextPath}/entries/batch`, token, batch)
    ]);
    assert.equal(attempts[0][0].id, attempts[1][0].id);
    assert.equal((await request(nextPath, { token })).entries.length, 1);
    assert.deepEqual(await request(`${nextPath}/installment-suggestions`, { token }), []);
    const reviewed = await request(`${nextPath}/review`, { token, method: 'PUT', body: { reviewed: true } });
    assert.ok(reviewed.reviewedAt);
    await create(`${nextPath}/entries`, token, purchase, 409);

    const receiptsPath = `${nextPath}/receipts`;
    const receivablesPath = `${nextPath}/receivables`;
    const initial = await request(receivablesPath, { token });
    assert.equal(initial.people[0].status, 'pending');
    assert.equal(initial.people[0].balanceCents, 10000);
    await request(receivablesPath, { token: other, status: 404 });

    const receipt = { id: randomUUID(), cartClientId: client.id, amountCents: 4500, receivedDate: '2027-01-12' };
    await create(receiptsPath, other, receipt, 404);
    await create(receiptsPath, token, { ...receipt, cartClientId: otherClient.id }, 404);
    await create(receiptsPath, token, { ...receipt, amountCents: 10001 }, 409);
    await create(receiptsPath, token, { ...receipt, amountCents: -5 }, 400);

    const retry = await Promise.all([
        create(receiptsPath, token, receipt),
        create(receiptsPath, token, receipt)
    ]);
    assert.equal(retry[0].id, retry[1].id);
    const partial = await request(receivablesPath, { token });
    assert.equal(partial.people[0].status, 'partial');
    assert.equal(partial.people[0].receivedCents, 4500);
    assert.equal(partial.people[0].balanceCents, 5500);
    assert.equal(partial.people[0].receipts.length, 1);

    const secondReceipt = { ...receipt, id: randomUUID(), amountCents: 5500 };
    await create(receiptsPath, token, secondReceipt);
    const paid = await request(receivablesPath, { token });
    assert.equal(paid.people[0].status, 'paid');
    assert.deepEqual(paid.totals, { assignedCents: 10000, receivedCents: 10000, outstandingCents: 0, creditCents: 0 });

    const cancelPath = `${receiptsPath}/${secondReceipt.id}/cancel`;
    await request(cancelPath, { token: other, method: 'PUT', status: 404 });
    await request(`${path}/receipts/${secondReceipt.id}/cancel`, { token, method: 'PUT', status: 404 });
    const canceled = await request(cancelPath, { token, method: 'PUT' });
    assert.ok(canceled.canceledAt);
    assert.equal((await request(cancelPath, { token, method: 'PUT' })).canceledAt, canceled.canceledAt);
    const reversed = await request(receivablesPath, { token });
    assert.equal(reversed.people[0].receipts.length, 2);
    assert.equal(reversed.people[0].balanceCents, 5500);

    const reopened = await request(`${nextPath}/review`, { token, method: 'PUT', body: { reviewed: false } });
    assert.equal(reopened.reviewedAt, null);
    await create(`${nextPath}/entries`, token, {
        type: 'refund', description: 'Estorno depois de receber', amountCents: -7000, cartClientId: client.id
    });
    const additionalClient = await create('/cart-client/add', token, { name: 'Cliente Gama' });
    await create(`${nextPath}/entries`, token, {
        type: 'purchase', description: 'Compra de outro responsável', amountCents: 1000, cartClientId: additionalClient.id
    });
    const adjusted = await request(receivablesPath, { token });
    assert.equal(adjusted.people.find(person => person.cartClientId === client.id).status, 'credit');
    assert.equal(adjusted.people.find(person => person.cartClientId === client.id).balanceCents, -1500);
    assert.deepEqual(adjusted.totals, { assignedCents: 4000, receivedCents: 4500, outstandingCents: 1000, creditCents: 1500 });
    const januaryOverview = await request('/invoices/overview?month=2027-01', { token });
    assert.deepEqual(januaryOverview.totals, { reportedTotalCents: 10000, receivedCents: 4500, outstandingCents: 1000 });
    assert.deepEqual(januaryOverview.invoices.map(item => item.id), [nextInvoice.id]);
    assert.equal(januaryOverview.invoices[0].cardName, 'Cartão Alfa');
    assert.deepEqual((await request('/invoices/overview?month=2027-01', { token: other })).invoices, []);
    await request('/invoices/overview?month=2027-13', { token, status: 400 });
    await request(`/cart-card/remove/${card.id}`, { token, method: 'DELETE', status: 409 });
    await request(`/cart-client/remove/${client.id}`, { token, method: 'DELETE', status: 409 });


    await request(`${entries}/${fee.id}`, { token, method: 'PUT', body: {
        type: 'fee', description: 'Tarifa', amountCents: 2000, cartClientId: client.id
    } });
    assert.equal((await request(path, { token })).summary.unassignedCount, 0);
    await request(path, { token, method: 'PUT', body: { dueDate: '2026-12-15', reportedTotalCents: 24000 } });
    assert.equal((await request(path, { token })).dueDate, '2026-12-15');
    await request(`${entries}/${linked.id}`, { token, method: 'DELETE', status: 204 });
    assert.deepEqual(await request('/invoices/unlinked-purchases', { token }), []);
    assert.equal((await request(path, { token })).summary.differenceCents, 10000);

    const planCard = await create('/cart-card/add', token, { name: 'Cartão Parcelado', closingDay: 26, dueDay: 31 });
    const firstPlannedInvoice = await create('/invoices', token, { cartCardId: planCard.id, dueDate: '2027-01-31', reportedTotalCents: 200000 });
    const existingFuture = await create('/invoices', token, {
        cartCardId: planCard.id, dueDate: '2027-02-26', reportedTotalCents: 75000
    });
    const plan = (description, purchaseTotalCents, installmentQuantity) => ({
        clientEntryId: randomUUID(), type: 'purchase', description, cartClientId: client.id, purchaseTotalCents, installmentQuantity
    });
    const ten = plan('Compra de dez parcelas', 200000, 10);
    const three = plan('Compra de três parcelas', 33000, 3);
    const rounding = plan('Compra com arredondamento', 1000, 3);
    const plannedEntries = `/invoices/${firstPlannedInvoice.id}/entries/batch`;
    await create(plannedEntries, token, { entries: [{ ...ten, cartClientId: null }] }, 400);
    await create(plannedEntries, token, { entries: [plan('Abaixo de um centavo', 2, 3)] }, 400);
    await create(plannedEntries, token, { entries: [ten, { ...three, cartClientId: otherClient.id }] }, 400);
    assert.equal((await request('/invoices', { token })).filter(item => item.cartCardId === planCard.id).length, 2);

    const planBatch = { entries: [ten, three, rounding] };
    const [createdPlan, replayedPlan] = await Promise.all([
        create(plannedEntries, token, planBatch),
        create(plannedEntries, token, planBatch)
    ]);
    assert.equal(createdPlan[0].id, replayedPlan[0].id);
    assert.deepEqual(createdPlan.map(row => row.amountCents), [20000, 11000, 334]);
    const schedule = (await request('/invoices', { token })).filter(item => item.cartCardId === planCard.id).reverse();
    assert.equal(schedule.length, 10);
    assert.equal(schedule[1].id, existingFuture.id);
    assert.equal(schedule[1].reportedTotalCents, 75000);
    assert.equal(schedule[2].dueDate, '2027-03-31');
    assert.equal(schedule[2].isProjected, true);
    assert.equal(schedule[3].dueDate, '2027-04-30');
    assert.equal(schedule.at(-1).dueDate, '2027-10-31');

    const details = await Promise.all(schedule.map(item => request(`/invoices/${item.id}`, { token })));
    assert.equal(details[0].summary.recordedTotalCents, 31334);
    assert.equal(details[1].summary.recordedTotalCents, 31333);
    assert.equal(details[2].summary.recordedTotalCents, 31333);
    assert.equal(details[2].summary.differenceCents, null);
    assert.equal(details.at(-1).summary.recordedTotalCents, 20000);
    assert.equal(details.flatMap(item => item.entries).reduce((sum, row) => sum + row.amountCents, 0), 234000);
    assert.ok(details.every(item => item.entries.every(row => row.cartClientId === client.id)));
    await request(`/invoices/${schedule[2].id}/review`, { token, method: 'PUT', body: { reviewed: true }, status: 409 });

    await request('/invoices', { token, method: 'POST', status: 200, body: {
        cartCardId: planCard.id, dueDate: '2027-03-28', reportedTotalCents: 31333
    } });
    const promoted = await request(`/invoices/${schedule[2].id}`, { token });
    assert.equal(promoted.isProjected, false);
    assert.equal(promoted.dueDate, '2027-03-28');
    assert.equal(promoted.entries.length, 3);
    await request(`/invoices/${promoted.id}/review`, { token, method: 'PUT', body: { reviewed: true } });
    await create(plannedEntries, token, { entries: [plan('Lote com mês fechado', 20000, 12)] }, 409);
    assert.equal((await request('/invoices', { token })).filter(item => item.cartCardId === planCard.id).length, 10);
    assert.equal((await request(`/invoices/${firstPlannedInvoice.id}`, { token })).entries.length, 3);

});
