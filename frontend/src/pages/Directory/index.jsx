import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { FiCreditCard, FiEdit2, FiPlus, FiSearch, FiTrash2, FiUsers } from 'react-icons/fi';
import PropTypes from 'prop-types';
import api from '../../services/api';
import { errorMessage } from '../Invoices/format';
import './directory.css';

const directories = {
    cards: {
        path: '/cart-card', title: 'Cartões', singular: 'cartão', add: 'Novo cartão', icon: FiCreditCard,
        description: 'Gerencie os cartões e as datas que definem o ciclo de cada fatura.',
        empty: 'Cadastre um cartão para começar a organizar suas faturas.'
    },
    clients: {
        path: '/cart-client', title: 'Responsáveis', singular: 'responsável', add: 'Novo responsável', icon: FiUsers,
        description: 'Cadastre as pessoas a quem você atribui compras e recebimentos.',
        empty: 'Cadastre a primeira pessoa para atribuir compras nas faturas.'
    }
};

const sortable = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('pt-BR');

function DirectoryForm({ config, onSave, busy, record, showBilling }) {
    const [name, setName] = useState(record?.name ?? '');
    const [closingDay, setClosingDay] = useState(record?.closingDay ?? '');
    const [dueDay, setDueDay] = useState(record?.dueDay ?? '');

    function submit(event) {
        event.preventDefault();
        onSave({
            name: name.trim(),
            ...(showBilling && { closingDay: closingDay === '' ? null : Number(closingDay),
                dueDay: dueDay === '' ? null : Number(dueDay) })
        });
    }

    return <form className="fc-directory-form" onSubmit={submit}>
        <h2>{record ? `Editar ${config.singular}` : config.add}</h2>
        <fieldset disabled={busy}>
            <label>Nome do {config.singular}
                <input required minLength={2} maxLength={255} value={name} onChange={event => setName(event.target.value)}
                    placeholder={showBilling ? 'Ex.: Cartão principal' : 'Ex.: Ana Silva'} />
            </label>
            {showBilling && <>
                <div className="fc-billing-fields">
                    <label>Dia do corte<input type="number" min="1" max="31" step="1" value={closingDay}
                        required={dueDay !== ''} onChange={event => setClosingDay(event.target.value)} placeholder="20" /></label>
                    <label>Dia do vencimento<input type="number" min="1" max="31" step="1" value={dueDay}
                        required={closingDay !== ''} onChange={event => setDueDay(event.target.value)} placeholder="25" /></label>
                </div>
                <p>Informe os dois dias para o Fatura Clara localizar a fatura pela data da compra.</p>
            </>}
            <div className="fc-directory-actions">
                <button type="submit" className="fc-button" disabled={name.trim().length < 2}>Salvar {config.singular}</button>
                <Link to={`${config.path}/home`}>Cancelar</Link>
            </div>
        </fieldset>
    </form>;
}

function DirectoryItem({ record, config, showBilling, busy, onDelete }) {
    const actions = <>
        <Link to={`${config.path}/edit/${record.id}`} aria-label={`Editar ${record.name}`}><FiEdit2 />Editar</Link>
        <button type="button" disabled={busy} onClick={() => onDelete(record)} aria-label={`Excluir ${record.name}`}><FiTrash2 /></button>
    </>;
    if (!showBilling) return <li className="fc-client-row">
        <span className="fc-client-avatar" aria-hidden="true">{initials(record.name)}</span>
        <strong>{record.name}</strong>
        <div className="fc-item-actions">{actions}</div>
    </li>;

    return <li className="fc-directory-card">
        <div className="fc-card-face"><FiCreditCard aria-hidden="true" /><strong>{record.name}</strong></div>
        <dl>
            <div><dt>Corte</dt><dd>{record.closingDay ? `Dia ${record.closingDay}` : 'Não definido'}</dd></div>
            <div><dt>Vencimento</dt><dd>{record.dueDay ? `Dia ${record.dueDay}` : 'Não definido'}</dd></div>
        </dl>
        <div className="fc-item-actions">{actions}</div>
    </li>;
}

export default function Directory({ kind }) {
    const config = directories[kind];
    const showBilling = kind === 'cards';
    const Icon = config.icon;
    const { mode, id } = useParams();
    const navigate = useNavigate();
    const [records, setRecords] = useState(null);
    const [filter, setFilter] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setError('');
        api.get(config.path, { signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setRecords(data); })
            .catch(err => { if (!controller.signal.aborted) setError(errorMessage(err)); });
        return () => controller.abort();
    }, [config.path, reload]);

    async function save(body) {
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const { data } = id ? await api.put(`${config.path}/edit/${id}`, body) : await api.post(`${config.path}/add`, body);
            setRecords(items => id ? items.map(item => item.id === id ? data : item) : [...items, data]);
            setFilter('');
            setNotice('Cadastro salvo.');
            navigate(`${config.path}/home`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }

    async function remove() {
        if (!pendingDelete || busy) return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await api.delete(`${config.path}/remove/${pendingDelete.id}`);
            setRecords(items => items.filter(item => item.id !== pendingDelete.id));
            if (id === pendingDelete.id) navigate(`${config.path}/home`);
            setNotice('Cadastro excluído.');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
            setPendingDelete(null);
        }
    }

    if ((mode && !['home', 'add', 'edit'].includes(mode)) || (mode === 'edit') !== Boolean(id)) {
        return <Navigate replace to={`${config.path}/home`} />;
    }
    const editing = id && records?.find(item => item.id === id);
    const visible = records?.filter(item => sortable(item.name).includes(sortable(filter.trim())))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const showForm = mode === 'add' || Boolean(editing);

    return <main className="fc-directory">
        <header className="fc-page-title">
            <div><h1>{config.title}</h1><p>{config.description}</p></div>
            <Link className="fc-button" to={`${config.path}/add`} onClick={() => { setError(''); setNotice(''); }}><FiPlus />{config.add}</Link>
        </header>
        {notice && <p role="status" className="invoice-notice">{notice}</p>}
        {error && <div role="alert" className="fc-form-error">{error} {!records &&
            <button type="button" onClick={() => setReload(current => current + 1)}>Tentar novamente</button>}</div>}
        {records && id && !editing && <p role="alert" className="fc-form-error">Cadastro não encontrado.</p>}
        {!records && !error && <p role="status">Carregando cadastros…</p>}
        {records && <div className={`fc-directory-layout ${showForm ? 'fc-directory-with-form' : ''}`}>
            {showForm && <DirectoryForm key={id || 'new'} config={config} record={editing || undefined}
                onSave={save} busy={busy} showBilling={showBilling} />}
            <section aria-label={config.title} className="fc-directory-list">
                {records.length > 0 && <label className="fc-directory-search"><FiSearch aria-hidden="true" />
                    <input aria-label={`Buscar ${config.singular}`} value={filter} onChange={event => setFilter(event.target.value)}
                        placeholder={`Buscar ${config.singular}`} />
                </label>}
                {pendingDelete && <div className="fc-delete-prompt" role="alert">
                    <p>Excluir <strong>{pendingDelete.name}</strong>?</p>
                    <button type="button" onClick={remove} disabled={busy}>Confirmar exclusão</button>
                    <button type="button" onClick={() => setPendingDelete(null)} disabled={busy}>Cancelar</button>
                </div>}
                {visible.length ? <ul className={showBilling ? 'fc-card-grid' : 'fc-client-list'}>
                    {visible.map(record => <DirectoryItem key={record.id} record={record} config={config}
                        showBilling={showBilling} busy={busy} onDelete={setPendingDelete} />)}
                </ul> : <div className="fc-directory-empty"><Icon /><p>{records.length ? 'Nenhum resultado para essa busca.' : config.empty}</p></div>}
            </section>
        </div>}
    </main>;
}

Directory.propTypes = { kind: PropTypes.oneOf(Object.keys(directories)).isRequired };
DirectoryForm.propTypes = {
    config: PropTypes.object.isRequired, onSave: PropTypes.func.isRequired, busy: PropTypes.bool.isRequired,
    record: PropTypes.object, showBilling: PropTypes.bool.isRequired
};
DirectoryItem.propTypes = {
    config: PropTypes.object.isRequired, record: PropTypes.object.isRequired, showBilling: PropTypes.bool.isRequired,
    busy: PropTypes.bool.isRequired, onDelete: PropTypes.func.isRequired
};
