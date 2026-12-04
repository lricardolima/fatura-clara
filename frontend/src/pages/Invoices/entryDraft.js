export const entryTypes = { purchase: 'Compra', fee: 'Tarifa', refund: 'Estorno' };

export function makeDraft(entry = {}) {
    return {
        key: crypto.randomUUID(), type: entry.type || 'purchase', description: entry.description || '',
        amount: entry.amountCents == null ? null : Math.abs(entry.amountCents),
        cartClientId: entry.cartClientId || '', transactionDate: entry.transactionDate || '',
        installmentNumber: entry.installmentNumber ?? '', installmentQuantity: entry.installmentQuantity ?? '',
        sourceEntryId: entry.sourceEntryId, legacyPurchaseId: entry.legacyPurchaseId
    };
}
