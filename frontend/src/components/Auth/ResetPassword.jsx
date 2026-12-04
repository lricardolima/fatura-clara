import { Link } from 'react-router-dom';
import useResetPassword from '../../services/Auth/useResetPassword';
import AccessLayout from './AccessLayout';
import PasswordField from './PasswordField';

export default function ResetPassword() {
    const { password, setPassword, confirmPassword, setConfirmPassword, message, error, invalidLink,
        passwordMismatch, busy, handleSubmit } = useResetPassword();

    return (
        <AccessLayout title="Redefinir senha" description="Crie uma nova senha para acessar sua conta."
            footer={<Link to="/login">Voltar para o login</Link>}>
            {invalidLink ? (
                <>
                    <p role="alert" className="fc-access-error">Este link é inválido, expirou ou já foi usado.</p>
                    <Link className="fc-button fc-access-submit" to="/forgot-password">Solicitar novo link</Link>
                </>
            ) : message ? (
                <>
                    <p role="status" className="fc-access-success">{message}</p>
                    <Link className="fc-button fc-access-submit" to="/login">Entrar com a nova senha</Link>
                </>
            ) : (
                <form className="fc-access-form" onSubmit={handleSubmit}>
                    <fieldset disabled={busy}>
                        <PasswordField name="new-password" label="Nova senha" value={password}
                            onChange={event => setPassword(event.target.value)} autoComplete="new-password"
                            hint="Use de 8 a 100 caracteres, com maiúscula, minúscula, número e símbolo." />
                        <PasswordField name="confirm-new-password" label="Confirme a nova senha" visibilityLabel="confirmação da nova senha"
                            value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)}
                            autoComplete="new-password" invalid={passwordMismatch} />
                        {passwordMismatch && <p role="alert" className="fc-access-error">As senhas precisam ser iguais.</p>}
                        {error && <p role="alert" className="fc-access-error">{error}</p>}
                        <button className="fc-button fc-access-submit" type="submit">
                            {busy ? 'Salvando…' : 'Salvar nova senha'}
                        </button>
                    </fieldset>
                </form>
            )}
        </AccessLayout>
    );
}
