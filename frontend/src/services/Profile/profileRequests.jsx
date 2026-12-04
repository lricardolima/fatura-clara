import api from '../api';

export async function updateUserProfile(data, qrcodeFile) {
    const token = localStorage.getItem('token');
    const formData = new FormData();

    // Append the profile data
    for (const key in data) {
        formData.append(key, data[key]);
    }

    // Append the QR code file if it exists
    if (qrcodeFile) {
        formData.append('qrcode', qrcodeFile);
    }

    try {
        const response = await api.put('/users/me', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
                Authorization: `Bearer ${token}`
            }
        });
        return response.data;
    } catch (error) {
        if (error.response && error.response.status === 401) {
            window.location.href = '/login';
        } else if (error.response && error.response.status === 403) {
            window.location.href = '/forbidden';  // Ou outra página de tratamento
        }
        throw error;
    }
}


export async function getUserQRCode({ signal } = {}) {
    const response = await api.get('/users/me/qrcode', { responseType: 'blob', signal });
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(response.data);
    });
}
