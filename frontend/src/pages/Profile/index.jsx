import { useState } from 'react';
import { FiEdit2, FiMail, FiPhone, FiShield, FiUser } from 'react-icons/fi';
import PasswordField from '../../components/Auth/PasswordField';
import useProfile from '../../services/Profile/useProfile';
import './profile.css';

const emptyPasswords = { currentPassword: '', newPassword: '', confirmPassword: '' };

function initials(name) {
    return name.trim().split(/[.\s]+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('pt-BR');
}

export default function Profile() {
    const { user, busy, error, notice, save, clearFeedback } = useProfile();
    const [mode, setMode] = useState(null);
    const [contact, setContact] = useState(null);
    const [passwords, setPasswords] = useState(emptyPasswords);
    const [checkPassword, setCheckPassword] = useState(false);
    const mismatch = checkPassword && passwords.newPassword !== passwords.confirmPassword;

    function editContact() {
        clearFeedback();
        setContact({ username: user.username, email: user.email, phonenumber: user.phonenumber ?? '' });
        setMode('contact');
    }

    function editPassword() {
        clearFeedback();
        setPasswords(emptyPasswords);
        setCheckPassword(false);
        setMode('password');
    }

    function cancel() {
        clearFeedback();
        setPasswords(emptyPasswords);
        setMode(null);
    }

    async function submitContact(event) {
        event.preventDefault();
        if (await save({
            username: contact.username.trim(), email: contact.email.trim(),
            phonenumber: contact.phonenumber.replace(/[()\s-]/g, '')
        }, 'Dados pessoais atualizados.')) {
            setMode(null);
        }
    }

    async function submitPassword(event) {
        event.preventDefault();
        setCheckPassword(true);
        if (passwords.newPassword !== passwords.confirmPassword) return;

        if (await save({
            currentPassword: passwords.currentPassword, newPassword: passwords.newPassword
        }, 'Senha atualizada.')) {
            setPasswords(emptyPasswords);
            setMode(null);
        }
    }

    if (!user) return <main className="fc-profile"><p role="status">Carregando perfil…</p></main>;

    const contactFields = [
        ['username', 'Nome de usuário', FiUser, 'text', 'username'],
        ['email', 'E-mail', FiMail, 'email', 'email'],
        ['phonenumber', 'Telefone com DDD', FiPhone, 'tel', 'tel']
    ];

    return (
        <main className="fc-profile">
            <header className="fc-page-title">
                <div><h1>Meu perfil</h1><p>Gerencie seus dados pessoais e sua senha.</p></div>
            </header>

            <section className="fc-profile-identity" aria-label="Sua conta">
                <span className="fc-profile-avatar" aria-hidden="true">{initials(user.username)}</span>
                <div><h2>{user.username}</h2><p>{user.email}</p></div>
            </section>

            {notice && <p role="status" className="fc-access-success">{notice}</p>}
            <div className="fc-profile-grid">
                <section className="fc-profile-card">
                    <header><h2>Dados pessoais</h2>
                        {mode !== 'contact' && <button className="fc-profile-secondary" type="button" onClick={editContact} disabled={busy}>
                            <FiEdit2 aria-hidden="true" /> Editar dados
                        </button>}
                    </header>
                    {mode === 'contact' ? (
                        <form onSubmit={submitContact}>
                            <fieldset disabled={busy}>
                                {contactFields.map(([key, label, , type, autoComplete]) => (
                                    <div className="fc-access-field" key={key}>
                                        <label htmlFor={key}>{label}</label>
                                        <input id={key} type={type} autoComplete={autoComplete} required
                                            value={contact[key]} onChange={event => setContact({ ...contact, [key]: event.target.value })} />
                                    </div>
                                ))}
                                {error && <p className="fc-access-error" role="alert">{error}</p>}
                                <div className="fc-profile-actions">
                                    <button className="fc-button" type="submit">{busy ? 'Salvando…' : 'Salvar dados'}</button>
                                    <button className="fc-profile-secondary" type="button" onClick={cancel}>Cancelar</button>
                                </div>
                            </fieldset>
                        </form>
                    ) : (
                        <dl className="fc-profile-details">
                            {contactFields.map(([key, label, Icon]) => (
                                <div key={key}>
                                    <dt><span className="fc-profile-icon" aria-hidden="true"><Icon /></span>{label}</dt>
                                    <dd>{user[key] || 'Não informado'}</dd>
                                </div>
                            ))}
                        </dl>
                    )}
                </section>

                <section className="fc-profile-card">
                    <header><h2>Segurança</h2><span className="fc-profile-icon"><FiShield aria-hidden="true" /></span></header>
                    {mode === 'password' ? (
                        <form onSubmit={submitPassword}>
                            <fieldset disabled={busy}>
                                <PasswordField name="currentPassword" label="Senha atual" autoComplete="current-password"
                                    value={passwords.currentPassword}
                                    onChange={event => setPasswords({ ...passwords, currentPassword: event.target.value })} />
                                <PasswordField name="newPassword" label="Nova senha" autoComplete="new-password"
                                    value={passwords.newPassword}
                                    onChange={event => setPasswords({ ...passwords, newPassword: event.target.value })}
                                    hint="Use de 8 a 100 caracteres, com maiúscula, minúscula, número e símbolo." />
                                <PasswordField name="confirmPassword" label="Confirme a nova senha" autoComplete="new-password"
                                    value={passwords.confirmPassword} invalid={mismatch}
                                    onChange={event => setPasswords({ ...passwords, confirmPassword: event.target.value })} />
                                {mismatch && <p className="fc-access-error" role="alert">As senhas precisam ser iguais.</p>}
                                {error && <p className="fc-access-error" role="alert">{error}</p>}
                                <div className="fc-profile-actions">
                                    <button className="fc-button" type="submit">{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
                                    <button className="fc-profile-secondary" type="button" onClick={cancel}>Cancelar</button>
                                </div>
                            </fieldset>
                        </form>
                    ) : (
                        <>
                            <p>Para alterar sua senha, tenha a senha atual em mãos.</p>
                            <button className="fc-profile-secondary" type="button" onClick={editPassword} disabled={busy}>Alterar senha</button>
                        </>
                    )}
                </section>
            </div>
        </main>
    );
}
