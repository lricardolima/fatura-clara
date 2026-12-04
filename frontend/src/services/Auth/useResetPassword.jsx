import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { resetPassword } from './loginRequests';

export default function useResetPassword() {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [rejectedLink, setRejectedLink] = useState(false);
    const [busy, setBusy] = useState(false);
    const { token } = useParams();
    const invalidLink = !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(token || '') || rejectedLink;
    const passwordMismatch = submitted && password !== confirmPassword;

    async function handleSubmit(event) {
        event.preventDefault();
        if (busy || invalidLink) return;
        setSubmitted(true);
        setError('');
        if (password !== confirmPassword) return;

        setBusy(true);
        try {
            const result = await resetPassword(token, password);
            setMessage(result.message);
            setPassword('');
            setConfirmPassword('');
        } catch (err) {
            if (err.response?.data?.code === 'RESET_LINK_INVALID') setRejectedLink(true);
            else setError(err.response?.data?.message || 'Não foi possível redefinir a senha. Tente novamente.');
        } finally {
            setBusy(false);
        }
    }

    return { password, setPassword, confirmPassword, setConfirmPassword, message, error, invalidLink, passwordMismatch, busy, handleSubmit };
}
