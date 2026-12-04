import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerUser } from './loginRequests';

const validationMessages = {
    'Username already exists': 'Esse nome de usuário já está em uso.',
    'Username must not contain numbers': 'O nome de usuário deve ser cadastrado sem números.',
    'Username must be at least 2 characters': 'Informe um nome de usuário com pelo menos 2 caracteres.',
    'Invalid email format': 'Informe um e-mail válido.',
    'Invalid phone number format': 'Informe um telefone válido com DDD.'
};

export default function useRegister() {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [phonenumber, setPhonenumber] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const passwordMismatch = submitted && password !== confirmPassword;

    async function handleSubmit(event) {
        event.preventDefault();
        if (busy) return;

        setSubmitted(true);
        setError('');
        if (password !== confirmPassword) return;

        setBusy(true);
        try {
            await registerUser({
                username: username.trim(), email: email.trim(), password,
                phonenumber: phonenumber.replace(/[()\s-]/g, '')
            });
            navigate('/login', { replace: true, state: { registered: true } });
        } catch (err) {
            const message = err.response?.data?.message;
            setError(validationMessages[message] ||
                (message?.startsWith('Password ') ? 'Confira os requisitos de senha indicados no formulário.' :
                    'Não foi possível criar a conta. Tente novamente.'));
        } finally {
            setBusy(false);
        }
    }

    return { username, setUsername, email, setEmail, password, setPassword, confirmPassword, setConfirmPassword,
        phonenumber, setPhonenumber, handleSubmit, error, passwordMismatch, busy };
}
