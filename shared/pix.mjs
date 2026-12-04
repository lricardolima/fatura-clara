export const pixKeyLabels = { cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', phone: 'Celular', evp: 'Chave aleatória' };

function validDocument(digits, type) {
    const length = type === 'cpf' ? 11 : 14;
    if (!new RegExp(`^\\d{${length}}$`).test(digits) || /^(\d)\1+$/.test(digits)) return false;
    const base = digits.slice(0, -2);
    const weights = type === 'cpf' ? [10, 9, 8, 7, 6, 5, 4, 3, 2] : [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const check = (number, factors) => {
        const sum = [...number].reduce((total, digit, index) => total + Number(digit) * factors[index], 0);
        const remainder = sum % 11;
        return remainder < 2 ? 0 : 11 - remainder;
    };
    const first = check(base, weights);
    const second = check(base + first, [weights[0] + 1, ...weights]);
    return digits.endsWith(`${first}${second}`);
}

export function normalizePixKey(type, value) {
    if (typeof value !== 'string' || !Object.hasOwn(pixKeyLabels, type)) return null;
    const text = value.trim();

    if (type === 'cpf' || type === 'cnpj') {
        const digits = text.replace(/[.\/\s-]/g, '');
        return validDocument(digits, type) ? digits : null;
    }
    if (type === 'phone') {
        const number = text.replace(/[()\s-]/g, '');
        return /^\+[1-9]\d{7,14}$/.test(number) ? number : null;
    }
    if (type === 'evp') {
        return /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(text) ? text.toLowerCase() : null;
    }
    const email = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
    return text.length <= 77 && email.test(text) ? text.toLowerCase() : null;
}

export function pixText(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
        .replace(/[^A-Z0-9 .-]/g, ' ').replace(/\s+/g, ' ').trim();
}

function field(id, value) {
    return id + String(value.length).padStart(2, '0') + value;
}

export function pixChecksum(input) {
    let crc = 0xffff;
    for (const char of input) {
        crc ^= char.charCodeAt(0) << 8;
        for (let bit = 0; bit < 8; bit++) {
            crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function createPixCode(settings, balanceCents) {
    if (!settings.pixEnabled || balanceCents <= 0) return null;

    const key = normalizePixKey(settings.pixKeyType, settings.pixKey);
    const name = pixText(settings.receiverName);
    const city = pixText(settings.receiverCity);
    if (!key || !name || !city || name.length > 25 || city.length > 15) return null;

    const amount = settings.pixIncludeAmount && Number.isSafeInteger(balanceCents) && balanceCents <= 999999999999 ?
        field('54', (balanceCents / 100).toFixed(2)) : '';
    const payload = field('00', '01') + field('26', field('00', 'br.gov.bcb.pix') + field('01', key)) +
        field('52', '0000') + field('53', '986') + amount + field('58', 'BR') +
        field('59', name) + field('60', city) + field('62', field('05', '***')) + '6304';

    return { key, payload: payload + pixChecksum(payload) };
}
