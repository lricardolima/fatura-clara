import { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginUser, fetchCurrentUser } from './loginRequests';
import { UserContext } from '../UserContext';

export default function useLogin() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const navigate = useNavigate();
    const { setUser } = useContext(UserContext);

    async function handleSubmit(event) {
        event.preventDefault();
        if (busy) return;
        if (!username.trim() || !password) {
            setError('Informe o nome de usuário e a senha.');
            return;
        }

        setError('');
        setBusy(true);
        try {
            await loginUser({ username: username.trim(), password });
            setUser(await fetchCurrentUser());
            navigate('/', { replace: true });
        } catch (err) {
            if ([401, 404].includes(err.response?.status)) {
                setError('Nome de usuário ou senha incorretos.');
            } else if ([400, 429].includes(err.response?.status)) {
                setError(err.response.data.message);
            } else {
                setError('Não foi possível entrar agora. Tente novamente.');
            }
        } finally {
            setBusy(false);
        }
    }

    return { username, setUsername, password, setPassword, error, busy, handleSubmit };
}
