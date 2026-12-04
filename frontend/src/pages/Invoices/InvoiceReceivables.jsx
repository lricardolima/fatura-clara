import { useState } from 'react';
import PropTypes from 'prop-types';
import { FiChevronDown, FiDownload, FiPlus } from 'react-icons/fi';
import api from '../../services/api';
import { entryTypes } from './entryDraft';
import { formatAmount, formatDate, maxAmountCents, receivableStatuses } from './format';
import MoneyInput from './MoneyInput';

function ReceivablePerson({ person, invoice, cardName, busy, save }) {
    const [draft, setDraft] = useState(null);
    const path = `/invoices/${invoice.id}/receipts`;
    const credit = person.balanceCents < 0;

    function openReceipt() {
        const today = new Date();
        const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        setDraft({
            id: crypto.randomUUID(), receivedDate: localDate,
            amount: Math.min(person.balanceCents, maxAmountCents)
        });
    }

    function submitReceipt(event) {
        event.preventDefault();
        save(async () => {
            const amountCents = draft.amount;
            if (amountCents === null || amountCents <= 0) throw new Error('Informe um valor de recebimento maior que zero.');
            await api.post(path, { id: draft.id, cartClientId: person.cartClientId, amountCents, receivedDate: draft.receivedDate });
            setDraft(null);
        }, 'Recebimento registrado.');
    }

    function exportPdf() {
        save(async () => {
            const { downloadReceivablePdf } = await import('./receivablePdf');
            const { data: settings } = await api.get('/pdf-settings');
            await downloadReceivablePdf({ invoice, person, cardName, entryTypes, settings });
        }, 'Demonstrativo gerado.', { reload: false });
    }

    function cancelReceipt(receipt) {
        if (window.confirm(`Cancelar o recebimento de ${formatAmount(receipt.amountCents)}?`)) {
            save(() => api.put(`${path}/${receipt.id}/cancel`), 'Recebimento cancelado.');
        }
    }

    return (
        <details className="invoice-receivable-person">
            <summary>
                <div className="invoice-person-label">
                    <FiChevronDown aria-hidden="true" />
                    <strong>{person.name}</strong>
                    <span className={`invoice-tag ${person.status === 'paid' ? 'invoice-balanced' : ''}`}>
                        {receivableStatuses[person.status]}
                    </span>
                </div>
                <div className="invoice-person-amount">
                    <small>{credit ? 'Crédito' : 'Saldo a receber'}</small>
                    <strong>{formatAmount(Math.abs(person.balanceCents))}</strong>
                </div>
            </summary>
            <div className="invoice-receivable-body">
                <dl className="invoice-receivable-totals">
                    <div><dt>Total da pessoa</dt><dd>{formatAmount(person.totalCents)}</dd></div>
                    <div><dt>Recebido</dt><dd>{formatAmount(person.receivedCents)}</dd></div>
                </dl>
                <div className="invoice-actions">
                    {person.balanceCents > 0 && !draft && <button type="button" disabled={busy}
                        className="invoice-primary" onClick={openReceipt}><FiPlus /> Registrar recebimento</button>}
                    <button type="button" disabled={busy} onClick={exportPdf}><FiDownload /> Baixar demonstrativo</button>
                </div>
                {draft && (
                    <form className="invoice-form invoice-inline-form" onSubmit={submitReceipt}>
                        <label>Data do recebimento<input type="date" value={draft.receivedDate} required
                            onChange={event => setDraft({ ...draft, receivedDate: event.target.value })} /></label>
                        <label>Valor recebido (R$)<MoneyInput value={draft.amount} required
                            onChange={amount => setDraft(current => ({ ...current, amount }))} /></label>
                        <div className="invoice-actions">
                            <button type="submit" className="invoice-primary" disabled={busy}>Salvar recebimento</button>
                            <button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancelar</button>
                        </div>
                    </form>
                )}
                <div className="invoice-receivable-history">
                    <h3>Lançamentos da pessoa</h3>
                    {person.entries.length ? <ul>{person.entries.map(entry => (
                        <li key={entry.id}>
                            <span>{entry.description}<small>{entryTypes[entry.type]}{entry.installmentQuantity ?
                                ` · ${entry.installmentNumber}/${entry.installmentQuantity}` : ''}</small></span>
                            <strong>{formatAmount(entry.amountCents)}</strong>
                        </li>
                    ))}</ul> : <p className="invoice-muted">Nenhum lançamento atribuído.</p>}
                </div>
                <div className="invoice-receivable-history">
                    <h3>Histórico de recebimentos</h3>
                    {person.receipts.length ? <ul>{person.receipts.map(receipt => (
                        <li key={receipt.id}>
                            <span>{formatDate(receipt.receivedDate)}{receipt.canceledAt && <small>Cancelado</small>}</span>
                            <strong>{formatAmount(receipt.amountCents)}</strong>
                            {!receipt.canceledAt && <button type="button" disabled={busy} onClick={() => cancelReceipt(receipt)}
                                aria-label={`Cancelar recebimento de ${formatAmount(receipt.amountCents)} em ${formatDate(receipt.receivedDate)}`}>
                                Cancelar recebimento
                            </button>}
                        </li>
                    ))}</ul> : <p className="invoice-muted">Nenhum recebimento registrado.</p>}
                </div>
            </div>
        </details>
    );
}

export default function InvoiceReceivables({ receivables, invoice, cardName, busy, save }) {
    const { people, totals } = receivables;
    return (
        <section className="invoice-panel" aria-label="Recebimentos por pessoa">
            <div className="invoice-section-heading"><h2>Recebimentos por pessoa</h2></div>
            {people.length ? (
                <>
                    <dl className="invoice-summary invoice-receivable-summary" aria-label="Totais de recebimentos">
                        <div><dt>Total atribuído</dt><dd>{formatAmount(totals.assignedCents)}</dd></div>
                        <div><dt>Recebido</dt><dd>{formatAmount(totals.receivedCents)}</dd></div>
                        <div><dt>A receber</dt><dd>{formatAmount(totals.outstandingCents)}</dd></div>
                        {totals.creditCents > 0 && <div><dt>Créditos</dt><dd>{formatAmount(totals.creditCents)}</dd></div>}
                    </dl>
                    {people.map(person => <ReceivablePerson key={person.cartClientId} person={person} invoice={invoice}
                        cardName={cardName} busy={busy} save={save} />)}
                </>
            ) : <p className="invoice-muted">Atribua um lançamento para acompanhar o saldo de uma pessoa.</p>}
        </section>
    );
}

InvoiceReceivables.propTypes = {
    receivables: PropTypes.object.isRequired, invoice: PropTypes.object.isRequired, cardName: PropTypes.string.isRequired,
    busy: PropTypes.bool.isRequired, save: PropTypes.func.isRequired
};

ReceivablePerson.propTypes = {
    person: PropTypes.object.isRequired, invoice: PropTypes.object.isRequired, cardName: PropTypes.string.isRequired,
    busy: PropTypes.bool.isRequired, save: PropTypes.func.isRequired
};
