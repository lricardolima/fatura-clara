export const entryTypes = { purchase: 'Compra', fee: 'Tarifa', refund: 'Estorno' };

export const maxPlannedInstallments = 120;

export function plansInstallments(draft) {
    return draft.type === 'purchase' && draft.parcelMode === 'automatic' && Number(draft.installmentQuantity) > 1;
}

export function makeDraft(entry = {}) {
    return {
        key: crypto.randomUUID(), type: entry.type || 'purchase', description: entry.description || '',
        amount: entry.amountCents == null ? null : Math.abs(entry.amountCents),
        cartClientId: entry.cartClientId || '', transactionDate: entry.transactionDate || '',
        installmentNumber: entry.installmentNumber ?? '', installmentQuantity: entry.installmentQuantity ?? '',
        parcelMode: entry.id || entry.sourceEntryId || entry.legacyPurchaseId ? 'manual' : 'automatic',
        purchaseTotalCents: entry.purchaseTotalCents,
        sourceEntryId: entry.sourceEntryId, legacyPurchaseId: entry.legacyPurchaseId
    };
}
