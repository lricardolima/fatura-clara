const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const maxAmountCents = 2147483647;

export const formatAmount = cents => brl.format(cents / 100);

export function formatDate(value) {
    return value ? value.split('-').reverse().join('/') : '—';
}

export function errorMessage(error) {
    return error.response?.data?.message || 'Não foi possível concluir a operação. Tente novamente.';
}

export const receivableStatuses = {
    pending: 'Pendente',
    partial: 'Parcial',
    paid: 'Quitado',
    credit: 'Crédito',
    zero: 'Sem saldo'
};


const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const monthLabel = month => monthFormatter.format(new Date(`${month}-01T00:00:00Z`));
export const isBillingMonth = value => /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);

export function localMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
