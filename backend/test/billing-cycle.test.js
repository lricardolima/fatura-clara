const assert = require('node:assert/strict');
const test = require('node:test');
const { billingCycle } = require('../app/services/billingCycle');

test('inclui a data do corte e move o dia seguinte para o ciclo seguinte', () => {
    assert.deepEqual(billingCycle('2026-12-20', 20, 25), { closingDate: '2026-12-20', dueDate: '2026-12-25' });
    assert.deepEqual(billingCycle('2026-12-21', 20, 25), { closingDate: '2027-01-20', dueDate: '2027-01-25' });
});

test('trata fevereiro e vencimento no mês seguinte ao corte', () => {
    assert.deepEqual(billingCycle('2027-02-28', 29, 31), { closingDate: '2027-02-28', dueDate: '2027-02-28' });
    assert.deepEqual(billingCycle('2028-02-29', 31, 5), { closingDate: '2028-02-29', dueDate: '2028-03-05' });
    assert.deepEqual(billingCycle('2026-12-21', 20, 5), { closingDate: '2027-01-20', dueDate: '2027-02-05' });
});
