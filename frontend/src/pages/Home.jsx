import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCalendar, FiCheckCircle, FiCreditCard, FiFileText, FiPlus } from 'react-icons/fi';
import api from '../services/api';
import { formatAmount, formatDate, isBillingMonth, localMonth, monthLabel } from './Invoices/format';
import './dashboard.css';

export default function Home() {
    const authenticated = Boolean(localStorage.getItem('token'));
    const [month, setMonth] = useState(localMonth);
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!authenticated) return;
        const controller = new AbortController();
        setData(null);
        setError(false);
        api.get('/invoices/overview', { params: { month }, signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setData(data); })
            .catch(() => { if (!controller.signal.aborted) setError(true); });
        return () => controller.abort();
    }, [authenticated, month]);

    if (!authenticated) return (
        <main className="fc-dashboard">
            <div className="fc-hero">
                <p className="fc-kicker">Faturas e recebimentos</p><h1>Saiba quem paga cada compra.</h1>
                <p>Organize suas faturas, acompanhe os recebimentos e compartilhe demonstrativos com Pix.</p>
                <Link className="fc-button" to="/login">Entrar</Link>
            </div>
        </main>
    );

    const totals = data?.totals;
    const totalFlow = totals ? totals.receivedCents + totals.outstandingCents : 0;
    const receivedPercent = totalFlow ? Math.round(totals.receivedCents * 100 / totalFlow) : 0;

    return (
        <main className="fc-dashboard">
            <header className="fc-page-title"><div><h1>Visão geral</h1><p>Acompanhe o valor das faturas e quanto falta receber em cada mês.</p></div>
                <Link className="fc-button" to="/invoices?nova=1"><FiPlus /> Nova fatura</Link>
            </header>
            <div className="fc-period">
                <label><FiCalendar aria-hidden="true" /> Mês de vencimento
                    <input type="month" value={month} onChange={event => {
                        if (isBillingMonth(event.target.value)) setMonth(event.target.value);
                    }} />
                </label>
                <span>{monthLabel(month)}</span>
            </div>
            {error && <p role="alert" className="fc-form-error">Não foi possível carregar o resumo deste mês.</p>}
            {!data && !error && <p role="status">Carregando resumo…</p>}
            {data && <>
                <section className="fc-dash-totals" aria-label="Resumo financeiro">
                    <article><div><FiFileText aria-hidden="true" /><p>Total das faturas</p></div><strong>{formatAmount(totals.reportedTotalCents)}</strong>
                        <small>{data.invoices.length} {data.invoices.length === 1 ? 'fatura no mês' : 'faturas no mês'}</small></article>
                    <article><div><FiCheckCircle aria-hidden="true" /><p>Recebido</p></div><strong>{formatAmount(totals.receivedCents)}</strong>
                        <small>Pagamentos registrados</small></article>
                    <article><div><FiCalendar aria-hidden="true" /><p>A receber</p></div><strong>{formatAmount(totals.outstandingCents)}</strong>
                        <small>Saldo dos lançamentos atribuídos</small></article>
                </section>
                <div className="fc-dash-content">
                    <section className="fc-dash-section">
                        <header><h2>Faturas do mês</h2><Link to="/invoices">Ver faturas</Link></header>
                        {data.invoices.length ? data.invoices.map(item => (
                            <Link className="fc-dash-row" to={`/invoices/${item.id}`} key={item.id}>
                                <span className="fc-dash-icon"><FiCreditCard aria-hidden="true" /></span>
                                <span><strong>{item.cardName}</strong><small>Vencimento {formatDate(item.dueDate)}</small></span>
                                <span className={`fc-dash-status${item.reviewedAt ? ' fc-reviewed' : ''}`}>{item.reviewedAt ? 'Conferida' : item.isProjected ? 'Prevista' : 'Em conferência'}</span>
                                <strong>{item.isProjected ? 'A informar' : formatAmount(item.reportedTotalCents)}</strong>
                            </Link>
                        )) : <p className="fc-dash-empty">Nenhuma fatura com vencimento neste mês.</p>}
                    </section>
                    <section className="fc-dash-section fc-flow">
                        <header><h2>Recebimentos</h2></header>
                        {totalFlow ? <>
                            <div className="fc-flow-ring" role="img" aria-label={`${receivedPercent}% do total entre recebido e a receber`}
                                style={{ '--fc-share': `${receivedPercent}%` }}>
                                <div><strong>{receivedPercent}%</strong><small>recebido</small></div>
                            </div>
                            <dl>
                                <div><dt>Recebido</dt><dd>{formatAmount(totals.receivedCents)}</dd></div>
                                <div><dt>A receber</dt><dd>{formatAmount(totals.outstandingCents)}</dd></div>
                            </dl>
                        </> : <p className="fc-dash-empty">Os recebimentos e os saldos atribuídos deste mês aparecerão aqui.</p>}
                    </section>
                </div>
            </>}
        </main>
    );
}
