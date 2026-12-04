import { useState } from 'react';
import { requestPasswordReset } from './loginRequests';

export default function useForgotPassword() {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        setMessage('');

        try {
            const result = await requestPasswordReset(email.trim());
            setMessage(result.message);
        } catch (err) {
            setError(err.response?.data?.message || 'Não foi possível solicitar a recuperação. Tente novamente.');
        } finally {
            setBusy(false);
        }
    }

    return { email, setEmail, message, error, busy, handleSubmit };
}
