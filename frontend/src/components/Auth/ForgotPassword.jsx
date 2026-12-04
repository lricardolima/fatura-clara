import { Link } from 'react-router-dom';
import useForgotPassword from '../../services/Auth/useForgotPassword';
import AccessLayout from './AccessLayout';

export default function ForgotPassword() {
    const { email, setEmail, message, error, busy, handleSubmit } = useForgotPassword();

    return (
        <AccessLayout title="Recuperar senha" description="Informe o e-mail cadastrado para receber um link de redefinição."
            footer={<Link to="/login">Voltar para o login</Link>}>
            {message && <p role="status" className="fc-access-success">{message} Confira também a pasta de spam.</p>}
            <form className="fc-access-form" onSubmit={handleSubmit}>
                <fieldset disabled={busy}>
                    <div className="fc-access-field">
                        <label htmlFor="recovery-email">E-mail</label>
                        <input id="recovery-email" name="email" type="email" autoComplete="email" maxLength={255}
                            value={email} onChange={event => setEmail(event.target.value)} required />
                    </div>
                    {error && <p role="alert" className="fc-access-error">{error}</p>}
                    <button className="fc-button fc-access-submit" type="submit">
                        {busy ? 'Enviando…' : message ? 'Solicitar outro link' : 'Enviar link'}
                    </button>
                </fieldset>
            </form>
        </AccessLayout>
    );
}
