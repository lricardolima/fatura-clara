import api from '../api';
import { isAccessPath } from './accessPath';

export const fetchCurrentUser = async () => {
    const token = getToken();
    if (!token) return null;
    try {
        const response = await api.get('/users/me', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return response.data;
    } catch (error) {
        if ([401, 403].includes(error.response?.status)) {
            localStorage.removeItem('token');
            if (!isAccessPath(window.location.pathname)) window.location.replace('/login');
        }
        throw error;
    }
};

export const loginUser = async (credentials) => {
    const response = await api.post('/login', credentials);
    if (response.data.token) {
        localStorage.setItem('token', response.data.token);
    }
    return response;
};

export const registerUser = async (userData) => {
    const response = await api.post('/register', userData);
    return response;
};

export const logoutUser = async () => {
    localStorage.removeItem('token');
};

const getToken = () => {
    return localStorage.getItem('token');
};

export const requestPasswordReset = async (email) => {
    const response = await api.post('/forgot-password', { email });
    return response.data;
};

export const resetPassword = async (token, newPassword) => {
    const response = await api.post('/reset-password', { token, newPassword });
    return response.data;
};
