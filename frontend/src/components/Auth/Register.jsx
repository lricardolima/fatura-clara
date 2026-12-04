import { Link } from 'react-router-dom';
import useRegister from '../../services/Auth/useRegister';
import AccessLayout from './AccessLayout';
import PasswordField from './PasswordField';

export default function Register() {
    const { username, setUsername, email, setEmail, password, setPassword, confirmPassword, setConfirmPassword,
        phonenumber, setPhonenumber, handleSubmit, error, passwordMismatch, busy } = useRegister();

    return (
        <AccessLayout title="Criar conta" description="Cadastre seus dados para começar a organizar suas faturas."
            footer={<>Já tem conta? <Link to="/login">Entrar</Link></>}>
            <form className="fc-access-form" onSubmit={handleSubmit}>
                <fieldset disabled={busy}>
                    <div className="fc-access-field">
                        <label htmlFor="username">Nome de usuário</label>
                        <input id="username" name="username" minLength={2} maxLength={255} autoComplete="username" autoCapitalize="none"
                            value={username} onChange={event => setUsername(event.target.value)} required />
                    </div>
                    <div className="fc-access-contact">
                        <div className="fc-access-field">
                            <label htmlFor="email">E-mail</label>
                            <input id="email" type="email" name="email" autoComplete="email" maxLength={255}
                                value={email} onChange={event => setEmail(event.target.value)} required />
                        </div>
                        <div className="fc-access-field">
                            <label htmlFor="phonenumber">Telefone com DDD</label>
                            <input id="phonenumber" type="tel" name="phonenumber" autoComplete="tel" placeholder="(85) 99999-9999"
                                value={phonenumber} onChange={event => setPhonenumber(event.target.value)} required />
                        </div>
                    </div>
                    <PasswordField name="password" label="Senha" autoComplete="new-password" value={password}
                        onChange={event => setPassword(event.target.value)}
                        hint="Use de 8 a 100 caracteres, com maiúscula, minúscula, número e símbolo." />
                    <PasswordField name="confirmPassword" label="Confirme a senha" autoComplete="new-password"
                        value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} invalid={passwordMismatch} />
                    {passwordMismatch && <p className="fc-access-error" role="alert">As senhas precisam ser iguais.</p>}
                    {error && <p className="fc-access-error" role="alert">{error}</p>}
                    <button className="fc-button fc-access-submit" type="submit">{busy ? 'Criando conta…' : 'Criar conta'}</button>
                </fieldset>
            </form>
        </AccessLayout>
    );
}
