const assert = require('node:assert/strict');
const { test } = require('node:test');
const { defaultPdfSettings, validatePdfSettings } = require('../../shared/pdfSettings.mjs');
const { createPixCode, normalizePixKey, pixChecksum } = require('../../shared/pix.mjs');

const settings = {
    ...defaultPdfSettings,
    pixEnabled: true,
    pixKey: 'PAGAMENTO@example.com',
    receiverName: 'João Silva',
    receiverCity: 'São Paulo'
};

test('normaliza chaves Pix e rejeita documentos inválidos', () => {
    assert.equal(normalizePixKey('cpf', '529.982.247-25'), '52998224725');
    assert.equal(normalizePixKey('cnpj', '04.252.011/0001-10'), '04252011000110');
    assert.equal(normalizePixKey('cpf', '111.111.111-11'), null);
    assert.equal(normalizePixKey('cnpj', '04.252.011/0001-11'), null);
    assert.equal(normalizePixKey('phone', '+55 (85) 99999-9999'), '+5585999999999');
    assert.equal(normalizePixKey('evp', '07a92f40-549c-48e1-8eb5-b5aa8c37d321'), '07a92f40-549c-48e1-8eb5-b5aa8c37d321');
    assert.equal(normalizePixKey('email', ' PAGAMENTO@example.com '), 'pagamento@example.com');
    assert.match(validatePdfSettings({ ...settings, receiverCity: '' }).error, /cidade/);
});

function parseFields(payload) {
    const fields = {};
    for (let offset = 0; offset < payload.length;) {
        const tag = payload.slice(offset, offset + 2);
        const len = Number(payload.slice(offset + 2, offset + 4));
        offset += 4;
        fields[tag] = payload.slice(offset, offset + len);
        offset += len;
    }
    return fields;
}

test('gera BR Code com chave, saldo exato e CRC-16', () => {
    assert.equal(pixChecksum('123456789'), '29B1');
    const { key, payload } = createPixCode(settings, 7001);
    const tags = parseFields(payload);
    assert.equal(key, 'pagamento@example.com');
    assert.equal(tags['00'], '01');
    assert.deepEqual(parseFields(tags[26]), { '00': 'br.gov.bcb.pix', '01': key });
    assert.equal(tags[53], '986');
    assert.equal(tags[54], '70.01');
    assert.equal(tags[58], 'BR');
    assert.equal(tags[59], 'JOAO SILVA');
    assert.equal(tags[60], 'SAO PAULO');
    assert.equal(tags[63], pixChecksum(payload.slice(0, -4)));
    assert.equal(parseFields(createPixCode({ ...settings, pixIncludeAmount: false }, 7001).payload)[54], undefined);
    assert.equal(createPixCode(settings, 0), null);
    assert.equal(createPixCode(settings, -100), null);
});
