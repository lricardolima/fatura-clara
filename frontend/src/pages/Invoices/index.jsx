import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FiCalendar, FiCreditCard, FiPlus } from 'react-icons/fi';
import api from '../../services/api';
import InvoiceWorkspace from './InvoiceWorkspace';
import { errorMessage, formatAmount, formatDate } from './format';
import MoneyInput from './MoneyInput';
import './invoices.css';

const emptyForm = { cartCardId: '', date: '', closingDate: '', dueDate: '', total: null };

export default function Invoices() {
    const { invoiceId } = useParams();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const openNew = searchParams.get('nova') === '1';
    const [cards, setCards] = useState([]);
    const [clients, setClients] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState('');
    const [form, setForm] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        Promise.all([api.get('/cart-card', { signal }), api.get('/cart-client', { signal }), api.get('/invoices', { signal })])
            .then(([cardResponse, clientResponse, invoiceResponse]) => {
                if (signal.aborted) return;
                const list = cardResponse.data;
                setCards(list);
                if (openNew && list.length) setForm({ ...emptyForm, cartCardId: list.length === 1 ? list[0].id : '' });
                setClients(clientResponse.data);
                setInvoices(invoiceResponse.data);
                setLoaded(true);
            })
            .catch(err => {
                if (!signal.aborted) setError(errorMessage(err));
            });
        return () => controller.abort();
    }, [openNew]);

    const refresh = useCallback(async () => {
        const { data } = await api.get('/invoices');
        setInvoices(data);
    }, []);

    function changeForm(event) {
        const { name, value } = event.target;
        setForm(current => ({
            ...current, ...(name === 'cartCardId' ? { closingDate: '', dueDate: '' } : {}), [name]: value
        }));
    }

    async function locateInvoice() {
        setBusy(true);
        setError('');
        try {
            const { data } = await api.get('/invoices/cycle', { params: { cartCardId: form.cartCardId, date: form.date } });
            if (data.invoiceId) {
                setForm(null);
                navigate(`/invoices/${data.invoiceId}`);
            } else {
                setForm(current => ({ ...current, closingDate: data.closingDate, dueDate: data.dueDate }));
            }
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }

    async function createInvoice(event) {
        event.preventDefault();
        setError('');
        const reportedTotalCents = form.total;
        if (reportedTotalCents === null) {
            setError('Informe o valor da fatura, por exemplo 890,50.');
            return;
        }

        setBusy(true);
        try {
            const { data } = await api.post('/invoices', {
                cartCardId: form.cartCardId, closingDate: form.closingDate || null,
                dueDate: form.dueDate, reportedTotalCents
            });
            setInvoices(items => [data, ...items.filter(item => item.id !== data.id)].sort((a, b) => b.dueDate.localeCompare(a.dueDate)));
            setForm(null);
            navigate(`/invoices/${data.id}`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }

    const card = cards.find(item => item.id === form?.cartCardId);
    return (
        <main className="invoice-page">
            <header className="invoice-page-heading">
                <div><div className="fc-kicker">Gestão de cartões</div><h1>Faturas</h1><p>Registre as compras do cartão e confira quanto cabe a cada pessoa.</p></div>
                <button type="button" className="invoice-primary" disabled={!loaded || busy || !cards.length}
                    onClick={() => { setError(''); setForm({ ...emptyForm, cartCardId: cards.length === 1 ? cards[0].id : '' }); }}>
                    <FiPlus /> Nova fatura
                </button>
            </header>
            {error && <p role="alert" className="invoice-error">{error}</p>}
            {form && (
                <section className="invoice-panel invoice-create">
                    <div className="invoice-section-heading"><h2>Nova fatura</h2></div>
                    <form className="invoice-form" onSubmit={createInvoice}>
                        <fieldset disabled={busy}>
                            <div className="invoice-create-fields">
                                <label><span id="invoice-card-label">Cartão</span><select aria-labelledby="invoice-card-label" name="cartCardId" value={form.cartCardId} onChange={changeForm} required>
                                    <option value="">Selecionar cartão</option>
                                    {cards.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
                                </select></label>
                                <label>Data da compra para buscar a fatura
                                    <input type="date" name="date" value={form.date} onChange={changeForm} />
                                </label>
                                <button type="button" disabled={!form.cartCardId || !form.date} onClick={locateInvoice}>
                                    <FiCalendar /> Localizar pela data
                                </button>
                            </div>
                            {card && <p className="invoice-muted">{card.closingDay && card.dueDay
                                ? `Corte no dia ${card.closingDay} · Vencimento no dia ${card.dueDay}`
                                : <Link to={`/cart-card/edit/${card.id}`}>Configurar dias de corte e vencimento</Link>}</p>}
                            <div className="invoice-create-fields">
                                <label>Corte<input name="closingDate" type="date" value={form.closingDate} onChange={changeForm} /></label>
                                <label>Vencimento<input name="dueDate" type="date" value={form.dueDate} onChange={changeForm} required /></label>
                                <label>Total da fatura (R$)<MoneyInput name="total" value={form.total} allowNegative
                                    onChange={total => setForm(current => ({ ...current, total }))} required /></label>
                            </div>
                            <div className="invoice-actions">
                                <button className="invoice-primary" type="submit">Criar fatura</button>
                                <button type="button" onClick={() => {
                                    setForm(null);
                                    if (openNew) setSearchParams({}, { replace: true });
                                }}>Cancelar</button>
                            </div>
                        </fieldset>
                    </form>
                </section>
            )}
            {!loaded && !error && <p role="status">Carregando faturas…</p>}
            {loaded && (
                <div className="invoice-layout">
                    <aside className="invoice-panel invoice-list" aria-label="Lista de faturas">
                        <h2>Suas faturas</h2>
                        {!cards.length && <p className="invoice-muted"><Link to="/cart-card/add">Cadastre um cartão</Link> para começar.</p>}
                        {cards.length > 0 && !invoices.length && <p className="invoice-muted">Nenhuma fatura cadastrada.</p>}
                        {invoices.map(item => (
                            <NavLink to={`/invoices/${item.id}`} key={item.id}>
                                <FiCreditCard />
                                <span><strong>{cards.find(current => current.id === item.cartCardId)?.name || 'Cartão'}</strong>
                                    <small>{formatDate(item.dueDate)} {item.reviewedAt ? '· Conferida' : item.isProjected ? '· Prevista' : ''}</small></span>
                                <strong>{item.isProjected ? 'A informar' : formatAmount(item.reportedTotalCents)}</strong>
                            </NavLink>
                        ))}
                    </aside>
                    {invoiceId ? <InvoiceWorkspace key={invoiceId} id={invoiceId} cards={cards} clients={clients} onRefresh={refresh} /> :
                        <section className="invoice-panel invoice-empty"><FiCalendar /><h2>Abra uma fatura</h2>
                            <p>Escolha uma fatura na lista ou cadastre uma nova.</p></section>}
                </div>
            )}
        </main>
    );
}
