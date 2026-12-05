import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import { FiCheckCircle, FiEdit2, FiPlus, FiRepeat, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import EntryFields from './EntryFields';
import { entryTypes, makeDraft, plansInstallments } from './entryDraft';
import InvoiceReceivables from './InvoiceReceivables';
import { errorMessage, formatAmount, formatDate } from './format';
import MoneyInput from './MoneyInput';

const maxBatchSize = 100;

function draftData(draft) {
    const cents = draft.amount;
    if (cents === null || cents <= 0) throw new Error('Informe o valor de cada lançamento, por exemplo 89,90.');
    if (!draft.cartClientId) throw new Error('Selecione um responsável para cada lançamento.');
    const purchase = draft.type === 'purchase';
    const planned = plansInstallments(draft);
    const quantity = Number(draft.installmentQuantity);
    if (planned && cents < quantity) throw new Error('O valor total deve ter pelo menos um centavo por parcela.');

    return {
        clientEntryId: draft.key, type: draft.type, description: draft.description,
        amountCents: planned ? undefined : draft.type === 'refund' ? -cents : cents,
        purchaseTotalCents: planned ? cents : undefined,
        transactionDate: draft.transactionDate || null, cartClientId: draft.cartClientId,
        installmentNumber: purchase && draft.parcelMode === 'manual' && draft.installmentNumber ? Number(draft.installmentNumber) : null,
        installmentQuantity: purchase && (planned || (draft.parcelMode === 'manual' && quantity)) ? quantity : null,
        legacyPurchaseId: draft.legacyPurchaseId, sourceEntryId: draft.sourceEntryId
    };
}

function InvoiceSummary({ invoice }) {
    const { differenceCents, recordedTotalCents, unassignedTotalCents, unassignedCount } = invoice.summary;
    return (
        <dl className="invoice-summary" aria-label="Totais da fatura">
            <div><dt>Total informado</dt><dd>{invoice.isProjected ? 'A informar' : formatAmount(invoice.reportedTotalCents)}</dd></div>
            <div><dt>Total lançado</dt><dd>{formatAmount(recordedTotalCents)}</dd></div>
            <div className={differenceCents ? 'invoice-pending' : 'invoice-balanced'}>
                <dt>Diferença</dt><dd>{invoice.isProjected ? '—' : formatAmount(differenceCents)}</dd>
            </div>
            <div className={unassignedCount ? 'invoice-pending' : ''}>
                <dt>Sem responsável</dt>
                <dd>{formatAmount(unassignedTotalCents)}</dd>
                <dd className="invoice-summary-count">{unassignedCount} {unassignedCount === 1 ? 'lançamento' : 'lançamentos'}</dd>
            </div>
        </dl>
    );
}

export default function InvoiceWorkspace({ id, cards, clients, onRefresh }) {
    const [invoice, setInvoice] = useState(null);
    const [suggestions, setSuggestions] = useState([]);
    const [receivables, setReceivables] = useState(null);
    const [history, setHistory] = useState(null);
    const [drafts, setDrafts] = useState([]);
    const [editing, setEditing] = useState(null);
    const [header, setHeader] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const path = `/invoices/${id}`;

    const load = useCallback(async signal => {
        const [{ data }, { data: installments }, { data: payments }] = await Promise.all([
            api.get(path, { signal }), api.get(`${path}/installment-suggestions`, { signal }),
            api.get(`${path}/receivables`, { signal })
        ]);
        if (!signal?.aborted) {
            setInvoice(data);
            setSuggestions(installments);
            setReceivables(payments);
        }
    }, [path]);

    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal).catch(err => {
            if (!controller.signal.aborted) setError(errorMessage(err));
        });
        return () => controller.abort();
    }, [load]);

    async function save(action, message, { reload = true } = {}) {
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await action();
            setNotice(message);
            if (reload) {
                await load();
                await onRefresh();
            }
        } catch (err) {
            setError(err.response ? errorMessage(err) : err.message);
        } finally {
            setBusy(false);
        }
    }

    if (!invoice) return <section className="invoice-panel" role={error ? 'alert' : 'status'}>{error || 'Carregando fatura…'}</section>;

    const card = cards.find(item => item.id === invoice.cartCardId);
    const clientNames = new Map(clients.map(client => [client.id, client.name]));
    const closed = Boolean(invoice.reviewedAt);
    const balanced = !invoice.isProjected && !invoice.summary.differenceCents && !invoice.summary.unassignedCount;
    const pendingSuggestions = suggestions.filter(row => !drafts.some(draft => draft.sourceEntryId === row.sourceEntryId));

    function addDraft(entry) {
        const draft = makeDraft(entry);
        setDrafts(items => items.length < maxBatchSize ? [...items, draft] : items);
    }

    function addSuggestions() {
        const newDrafts = pendingSuggestions.map(makeDraft);
        setDrafts(items => [...items, ...newDrafts.slice(0, maxBatchSize - items.length)]);
    }

    async function loadHistory() {
        try {
            const { data } = await api.get('/invoices/unlinked-purchases', { params: { cartCardId: invoice.cartCardId } });
            setHistory(data);
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    function saveDrafts(event) {
        event.preventDefault();
        save(async () => {
            await api.post(`${path}/entries/batch`, { entries: drafts.map(draftData) });
            setDrafts([]);
            setHistory(null);
        }, drafts.some(plansInstallments) ? 'Lançamentos e parcelas futuras salvos.' : 'Lançamentos salvos.');
    }

    function saveEdit(event) {
        event.preventDefault();
        save(async () => {
            await api.put(`${path}/entries/${editing.id}`, draftData(editing));
            setEditing(null);
        }, 'Lançamento atualizado.');
    }

    function saveHeader(event) {
        event.preventDefault();
        save(async () => {
            const reportedTotalCents = header.total;
            if (reportedTotalCents === null) throw new Error('Informe o total da fatura, por exemplo 890,50.');
            await api.put(path, { dueDate: header.dueDate, closingDate: header.closingDate || null, reportedTotalCents });
            setHeader(null);
        }, 'Fatura atualizada.');
    }

    return (
        <section className="invoice-workspace" aria-label="Detalhes da fatura">
            <div className="invoice-panel invoice-overview">
                <div className="invoice-section-heading">
                    <div>
                        <p className="invoice-caption">{card?.name || 'Cartão'}</p>
                        <h2>Vencimento em {formatDate(invoice.dueDate)}</h2>
                        <p className="invoice-muted">Corte em {invoice.closingDate ? formatDate(invoice.closingDate) : 'data não informada'}</p>
                    </div>
                    <span className={`invoice-tag ${closed ? 'invoice-balanced' : ''}`}>{closed ? 'Conferida' : invoice.isProjected ? 'Prevista' : 'Em conferência'}</span>
                </div>
                <InvoiceSummary invoice={invoice} />
                <div className="invoice-actions">
                    {!closed && <button type="button" disabled={busy} onClick={() => setHeader({
                        dueDate: invoice.dueDate, closingDate: invoice.closingDate || '',
                        total: invoice.isProjected ? null : invoice.reportedTotalCents
                    })}><FiEdit2 /> {invoice.isProjected ? 'Informar total da fatura' : 'Editar fatura'}</button>}
                    <button type="button" className="invoice-primary" disabled={busy || (!closed && (!balanced || drafts.length > 0 || editing || header))}
                        onClick={() => save(() => api.put(`${path}/review`, { reviewed: !closed }), closed ? 'Fatura reaberta.' : 'Fatura conferida.')}>
                        <FiCheckCircle /> {closed ? 'Reabrir fatura' : 'Concluir conferência'}
                    </button>
                    {card && <Link to={`/cart-card/edit/${card.id}`}>Configurar cartão</Link>}
                </div>
                {invoice.isProjected && <p className="invoice-muted">As parcelas já estão lançadas. Informe o total do banco quando receber a fatura.</p>}
                {!invoice.isProjected && !closed && !balanced && <p className="invoice-muted">Para concluir, zere a diferença e atribua todos os lançamentos.</p>}
                {header && (
                    <form className="invoice-form invoice-inline-form" onSubmit={saveHeader}>
                        <label>Corte<input type="date" value={header.closingDate}
                            onChange={event => setHeader({ ...header, closingDate: event.target.value })} /></label>
                        <label>Vencimento<input required type="date" value={header.dueDate}
                            onChange={event => setHeader({ ...header, dueDate: event.target.value })} /></label>
                        <label>Total (R$)<MoneyInput required allowNegative value={header.total}
                            onChange={total => setHeader(current => ({ ...current, total }))} /></label>
                        <div className="invoice-actions">
                            <button type="submit" disabled={busy} className="invoice-primary">Salvar fatura</button>
                            <button type="button" disabled={busy} onClick={() => setHeader(null)}>Cancelar</button>
                        </div>
                    </form>
                )}
            </div>

            {error && <p role="alert" className="invoice-error">{error}</p>}
            {notice && <p role="status" className="invoice-notice">{notice}</p>}
            {receivables && <InvoiceReceivables receivables={receivables} invoice={invoice}
                cardName={card?.name || 'Cartão'} busy={busy} save={save} />}

            {!closed && pendingSuggestions.length > 0 && (
                <div className="invoice-panel invoice-suggestions">
                    <div className="invoice-section-heading">
                        <div><h2><FiRepeat /> Parcelas previstas</h2><p className="invoice-muted">Confira os valores na fatura antes de salvar.</p></div>
                        <button type="button" disabled={busy || drafts.length >= maxBatchSize} onClick={addSuggestions}>Adicionar
                            {pendingSuggestions.length <= maxBatchSize - drafts.length ? ' todas' : ' em lote'}</button>
                    </div>
                    <ul>
                        {pendingSuggestions.map(row => (
                            <li key={row.sourceEntryId}>
                                <span>{row.description} <small>{row.installmentNumber}/{row.installmentQuantity} · {clientNames.get(row.cartClientId) || 'Sem responsável'}</small></span>
                                <strong>{formatAmount(row.amountCents)}</strong>
                                <button type="button" disabled={busy || drafts.length >= maxBatchSize} onClick={() => addDraft(row)} aria-label={`Adicionar parcela de ${row.description}`}><FiPlus /></button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {!closed && (
                <section className="invoice-panel">
                    <div className="invoice-section-heading">
                        <div><h2>Lançar compras</h2><p className="invoice-muted">Salve várias linhas de uma vez.</p></div>
                        <button type="button" disabled={busy || !clients.length || drafts.length >= maxBatchSize} onClick={() => addDraft()}><FiPlus /> Nova linha</button>
                    </div>
                    {clients.length === 0 && <p className="invoice-muted"><Link to="/cart-client/add">Cadastre um responsável</Link> para lançar compras.</p>}
                    {drafts.length > 0 && (
                        <form className="invoice-form" onSubmit={saveDrafts}>
                            {drafts.map((draft, index) => (
                                <fieldset className="invoice-entry-draft" key={draft.key} disabled={busy}>
                                    <legend>{draft.sourceEntryId ? 'Parcela prevista' : `Lançamento ${index + 1}`}</legend>
                                    <EntryFields draft={draft} clients={clients} onChange={(field, value) => setDrafts(items =>
                                        items.map(item => item.key === draft.key ? { ...item, [field]: value } : item))} />
                                    <button type="button" onClick={() => setDrafts(items => items.filter(item => item.key !== draft.key))}>
                                        <FiTrash2 /> Remover linha
                                    </button>
                                </fieldset>
                            ))}
                            <button type="submit" className="invoice-primary" disabled={busy}>Salvar lançamentos</button>
                        </form>
                    )}
                    <div className="invoice-history">
                        <button type="button" onClick={history === null ? loadHistory : () => setHistory(null)}>
                            {history === null ? 'Revisar compras antigas deste cartão' : 'Ocultar compras antigas'}
                        </button>
                        {history?.length === 0 && <p className="invoice-muted">Nenhuma compra antiga sem vínculo neste cartão.</p>}
                        {history?.length > 0 && <ul>{history.map(row => (
                            <li key={row.id}>
                                <span>{row.establishment} <small>{formatDate(row.purchaseDate.slice(0, 10))}</small></span>
                                <button type="button" disabled={busy || drafts.length >= maxBatchSize || drafts.some(draft => draft.legacyPurchaseId === row.id)}
                                    onClick={() => addDraft({
                                        description: row.establishment, legacyPurchaseId: row.id,
                                        cartClientId: row.cartClientId, transactionDate: row.purchaseDate.slice(0, 10)
                                    })}>
                                    Usar na fatura
                                </button>
                            </li>
                        ))}</ul>}
                    </div>
                </section>
            )}

            <section className="invoice-panel">
                <div className="invoice-section-heading"><h2>Lançamentos salvos</h2></div>
                {editing && (
                    <form className="invoice-form" onSubmit={saveEdit}>
                        <EntryFields draft={editing} clients={clients} onChange={(field, value) => setEditing({ ...editing, [field]: value })} />
                        <div className="invoice-actions">
                            <button type="submit" disabled={busy} className="invoice-primary">Salvar alteração</button>
                            <button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancelar</button>
                        </div>
                    </form>
                )}
                {invoice.entries.length ? (
                    <div className="invoice-table-scroll">
                        <table className="invoice-table">
                            <thead><tr><th scope="col">Descrição</th><th scope="col">Responsável</th><th scope="col">Valor</th>
                                {!closed && <th scope="col">Ações</th>}</tr></thead>
                            <tbody>{invoice.entries.map(entry => (
                                <tr key={entry.id}>
                                    <td>{entry.description}<small>{entryTypes[entry.type]}{entry.installmentQuantity ? ` · ${entry.installmentNumber}/${entry.installmentQuantity}` : ''}</small></td>
                                    <td>{clientNames.get(entry.cartClientId) || 'Sem responsável'}</td>
                                    <td>{formatAmount(entry.amountCents)}</td>
                                    {!closed && <td><div className="invoice-actions invoice-row-actions">
                                        <button type="button" aria-label={`Editar ${entry.description}`} disabled={busy}
                                            onClick={() => setEditing({ ...makeDraft(entry), id: entry.id })}><FiEdit2 /></button>
                                        <button type="button" aria-label={`Excluir ${entry.description}`} disabled={busy}
                                            onClick={() => {
                                                if (window.confirm(`Excluir o lançamento “${entry.description}”?`)) save(async () => {
                                                    await api.delete(`${path}/entries/${entry.id}`);
                                                    setEditing(null);
                                                    setHistory(null);
                                                }, 'Lançamento excluído.');
                                            }}><FiTrash2 /></button>
                                    </div></td>}
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                ) : <p className="invoice-muted">Nenhum lançamento nesta fatura.</p>}
            </section>
        </section>
    );
}

InvoiceSummary.propTypes = { invoice: PropTypes.object.isRequired };
InvoiceWorkspace.propTypes = {
    id: PropTypes.string.isRequired, cards: PropTypes.array.isRequired, clients: PropTypes.array.isRequired,
    onRefresh: PropTypes.func.isRequired
};
