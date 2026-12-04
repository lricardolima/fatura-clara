import { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { UserContext } from '../UserContext';

const profileErrors = {
    'Username already exists': 'Esse nome de usuário já está em uso.',
    'Username must not contain numbers': 'O nome de usuário deve ser cadastrado sem números.',
    'Username must be at least 2 characters': 'Informe um nome de usuário com pelo menos 2 caracteres.',
    'Invalid phone number format': 'Informe um telefone válido com DDD.',
    'Invalid email format': 'Informe um e-mail válido.',
    'Current password is incorrect': 'A senha atual está incorreta.'
};

export default function useProfile() {
    const { user, setUser } = useContext(UserContext);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const navigate = useNavigate();

    function clearFeedback() {
        setError('');
        setNotice('');
    }

    async function save(changes, success) {
        if (busy) return false;

        clearFeedback();
        setBusy(true);
        try {
            const { data: { token, ...profile } } = await api.put('/users/me', changes);
            if (token) localStorage.setItem('token', token);
            setUser(profile);
            setNotice(success);
            return true;
        } catch (err) {
            if ([401, 403].includes(err.response?.status)) {
                localStorage.removeItem('token');
                setUser(null);
                navigate('/login', { replace: true });
                return false;
            }

            const message = err.response?.data?.message;
            setError(profileErrors[message] || (message?.startsWith('Password ') ?
                'Confira os requisitos da nova senha.' : 'Não foi possível salvar as alterações.'));
            return false;
        } finally {
            setBusy(false);
        }
    }

    return { user, busy, error, notice, save, clearFeedback };
}
