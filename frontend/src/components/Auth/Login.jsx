import { Link, useLocation } from 'react-router-dom';
import useLogin from '../../services/Auth/useLogin';
import AccessLayout from './AccessLayout';
import PasswordField from './PasswordField';

export default function Login() {
    const { username, setUsername, password, setPassword, error, busy, handleSubmit } = useLogin();
    const { state } = useLocation();

    return (
        <AccessLayout title="Entrar" description="Acesse suas faturas e seus recebimentos."
            footer={<>Ainda não tem conta? <Link to="/register">Criar conta</Link></>}>
            {state?.registered && !error && <p className="fc-access-success" role="status">Conta criada. Entre para continuar.</p>}
            <form className="fc-access-form" onSubmit={handleSubmit}>
                <fieldset disabled={busy}>
                    <div className="fc-access-field">
                        <label htmlFor="username">Nome de usuário</label>
                        <input id="username" name="username" autoComplete="username" autoCapitalize="none"
                            value={username} onChange={event => setUsername(event.target.value)} required />
                    </div>
                    <PasswordField name="password" label="Senha" autoComplete="current-password"
                        value={password} onChange={event => setPassword(event.target.value)} />
                    <Link className="fc-access-recovery" to="/forgot-password">Esqueci minha senha</Link>
                    {error && <p className="fc-access-error" role="alert">{error}</p>}
                    <button className="fc-button fc-access-submit" type="submit">{busy ? 'Entrando…' : 'Entrar'}</button>
                </fieldset>
            </form>
        </AccessLayout>
    );
}
