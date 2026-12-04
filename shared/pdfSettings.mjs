import { normalizePixKey, pixKeyLabels, pixText } from './pix.mjs';

export const defaultPdfSettings = Object.freeze({
    title: 'Demonstrativo da fatura',
    message: '',
    showEntries: true,
    showReceipts: true,
    pixEnabled: false,
    pixIncludeAmount: true,
    pixKeyType: 'email',
    pixKey: '',
    receiverName: '',
    receiverCity: ''
});

export function validatePdfSettings(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'Informe as configurações do demonstrativo.' };

    const settings = {};
    for (const [key, fallback] of Object.entries(defaultPdfSettings)) {
        if (typeof data[key] !== typeof fallback) return { error: 'Confira os campos do demonstrativo.' };
        settings[key] = typeof data[key] === 'string' ? data[key].trim() : data[key];
    }

    if (!settings.title || settings.title.length > 80 || settings.message.length > 400) {
        return { error: 'Informe um título com até 80 caracteres e uma mensagem com até 400.' };
    }
    if (!Object.hasOwn(pixKeyLabels, settings.pixKeyType) || settings.pixKey.length > 100 ||
        settings.receiverName.length > 25 || settings.receiverCity.length > 15) {
        return { error: 'Confira o tipo de chave, o nome do recebedor e a cidade.' };
    }

    if (settings.pixEnabled) {
        const key = normalizePixKey(settings.pixKeyType, settings.pixKey);
        if (!key) return { error: 'Informe uma chave Pix válida para o tipo selecionado.' };
        if (!pixText(settings.receiverName) || !pixText(settings.receiverCity)) {
            return { error: 'Informe o nome e a cidade do recebedor.' };
        }
        settings.pixKey = key;
    }

    return { settings };
}
