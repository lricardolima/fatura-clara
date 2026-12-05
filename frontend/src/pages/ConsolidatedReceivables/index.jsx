import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCreditCard, FiDownload } from 'react-icons/fi';
import api from '../../services/api';
import { entryTypes } from '../Invoices/entryDraft';
import { errorMessage, formatAmount, formatDate, isBillingMonth, localMonth } from '../Invoices/format';
import './receivables.css';

export default function ConsolidatedReceivables() {
    const [people, setPeople] = useState(null);
    const [cartClientId, setCartClientId] = useState('');
    const [month, setMonth] = useState(localMonth);
    const [includeOverdue, setIncludeOverdue] = useState(false);
    const [statement, setStatement] = useState(null);
    const [peopleError, setPeopleError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [pdfError, setPdfError] = useState('');
    const [exporting, setExporting] = useState(false);
    const periodKey = `${cartClientId}:${month}:${includeOverdue}`;

    useEffect(() => {
        const controller = new AbortController();
        api.get('/cart-client', { signal: controller.signal })
            .then(({ data }) => {
                if (!controller.signal.aborted) setPeople(data.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
            })
            .catch(error => { if (!controller.signal.aborted) setPeopleError(errorMessage(error)); });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        setStatement(null);
        setLoadError('');
        setPdfError('');
        if (!cartClientId) return;
        const controller = new AbortController();
        api.get(`/invoices/receivables/consolidated/${encodeURIComponent(cartClientId)}`, {
            params: { month, includeOverdue: includeOverdue ? true : undefined }, signal: controller.signal
        })
            .then(({ data }) => { if (!controller.signal.aborted) setStatement({ key: periodKey, data }); })
            .catch(error => { if (!controller.signal.aborted) setLoadError(errorMessage(error)); });
        return () => controller.abort();
    }, [cartClientId, includeOverdue, month, periodKey]);

    const data = statement?.key === periodKey ? statement.data : null;

    async function exportPdf() {
        if (!data || exporting) return;
        setExporting(true);
        setPdfError('');
        try {
            const [{ downloadReceivablePdf }, { data: settings }] = await Promise.all([
                import('../Invoices/receivablePdf'), api.get('/pdf-settings')
            ]);
            await downloadReceivablePdf({
                person: { ...data.person, ...data.totals, status: data.totals.receivedCents ? 'partial' : 'pending' },
                consolidation: { month, includeOverdue, invoices: data.invoices }, settings, entryTypes
            });
        } catch {
            setPdfError('Não foi possível gerar o demonstrativo. Tente novamente.');
        } finally {
            setExporting(false);
        }
    }

    return (
        <main className="fc-dashboard fc-consolidated">
            <header className="fc-page-title">
                <div><h1>A receber</h1><p>Reúna os lançamentos em aberto de um responsável em um único demonstrativo.</p></div>
                {data?.invoices.length > 0 && (
                    <button className="fc-button" type="button" onClick={exportPdf} disabled={exporting}>
                        <FiDownload aria-hidden="true" /> {exporting ? 'Gerando PDF…' : 'Baixar PDF consolidado'}
                    </button>
                )}
            </header>

            <fieldset className="fc-consolidated-filters" aria-label="Filtros do demonstrativo" disabled={exporting}>
                <label>Responsável
                    <select value={cartClientId} onChange={event => setCartClientId(event.target.value)} disabled={!people?.length}>
                        <option value="">Selecione um responsável</option>
                        {people?.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
                    </select>
                </label>
                <label>Mês de vencimento
                    <input type="month" value={month} onChange={event => {
                        if (isBillingMonth(event.target.value)) setMonth(event.target.value);
                    }} />
                </label>
                <label className="fc-consolidated-overdue">
                    <input type="checkbox" checked={includeOverdue} onChange={event => setIncludeOverdue(event.target.checked)} />
                    Incluir pendências de meses anteriores
                </label>
            </fieldset>

            {(peopleError || loadError || pdfError) && <p className="fc-form-error" role="alert">{peopleError || loadError || pdfError}</p>}
            {!people && !peopleError && <p role="status">Carregando responsáveis…</p>}
            {people?.length === 0 && <p className="fc-consolidated-empty">Cadastre um <Link to="/cart-client">responsável</Link> para consultar seus lançamentos.</p>}
            {people?.length > 0 && !cartClientId && <p className="fc-consolidated-empty">Selecione um responsável para ver o saldo e os lançamentos por fatura.</p>}
            {cartClientId && !data && !loadError && <p role="status">Consultando lançamentos…</p>}
            {data?.invoices.length === 0 && <p className="fc-consolidated-empty">Nenhuma fatura com saldo em aberto para {data.person.name} no período.</p>}

            {data?.invoices.length > 0 && (
                <>
                    <section className="fc-consolidated-summary" aria-labelledby="fc-consolidated-person">
                        <div><h2 id="fc-consolidated-person">{data.person.name}</h2>
                            <p>{data.invoices.length} {data.invoices.length === 1 ? 'fatura em aberto' : 'faturas em aberto'}</p></div>
                        <dl>
                            <div><dt>Total dos lançamentos</dt><dd>{formatAmount(data.totals.totalCents)}</dd></div>
                            <div><dt>Já recebido</dt><dd>{formatAmount(data.totals.receivedCents)}</dd></div>
                            <div><dt>Saldo a receber</dt><dd>{formatAmount(data.totals.balanceCents)}</dd></div>
                        </dl>
                    </section>
                    <div className="fc-consolidated-list">
                        {data.invoices.map(invoice => (
                            <section key={invoice.id} className="fc-dash-section">
                                <header>
                                    <div className="fc-consolidated-card">
                                        <FiCreditCard aria-hidden="true" />
                                        <div><h2>{invoice.cardName}</h2><p>Vencimento {formatDate(invoice.dueDate)}{invoice.isProjected ? ' · Fatura prevista' : ''}</p></div>
                                    </div>
                                    <Link to={`/invoices/${invoice.id}`}>Abrir fatura</Link>
                                </header>
                                <dl className="fc-consolidated-subtotal">
                                    <div><dt>Já recebido</dt><dd>{formatAmount(invoice.receivedCents)}</dd></div>
                                    <div><dt>Saldo da fatura para esta pessoa</dt><dd>{formatAmount(invoice.balanceCents)}</dd></div>
                                </dl>
                                <ul className="fc-consolidated-entries" aria-label="Lançamentos da fatura">
                                    {invoice.entries.map(entry => (
                                        <li key={entry.id}>
                                            <div><strong>{entry.description}</strong>
                                                <small>{[formatDate(entry.transactionDate), entryTypes[entry.type],
                                                    entry.installmentQuantity && `${entry.installmentNumber}/${entry.installmentQuantity}`].filter(Boolean).join(' · ')}</small>
                                            </div>
                                            <strong>{formatAmount(entry.amountCents)}</strong>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                    </div>
                </>
            )}
        </main>
    );
}
