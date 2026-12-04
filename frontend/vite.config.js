import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const frontend = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, frontend, 'FATURA_');
    return {
        plugins: [react()],
        server: {
            fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
            proxy: { '/api': process.env.FATURA_API_PROXY || env.FATURA_API_PROXY || 'http://127.0.0.1:8080' }
        }
    };
});
