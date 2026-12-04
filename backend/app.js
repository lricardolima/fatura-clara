const express = require('express');
const cors = require('cors');
const userRoutes = require('./app/routes/userRoutes');
const cartClientRoutes = require('./app/routes/cartClientRoutes');
const cartCardRoutes = require('./app/routes/cartCardRoutes');
const pdfSettingsRoutes = require('./app/routes/pdfSettingsRoutes');
const cardInvoiceRoutes = require('./app/routes/cardInvoiceRoutes');

function createApp() {
    const app = express();
    if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY);
    app.disable('x-powered-by');

    app.use('/api', (_req, res, next) => {
        res.set({
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer'
        });
        next();
    });

    app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }));
    app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
    app.use(express.json());
    app.use('/api', userRoutes);
    app.use('/api/cart-client', cartClientRoutes);
    app.use('/api/cart-card', cartCardRoutes);
    app.use('/api/pdf-settings', pdfSettingsRoutes);
    app.use('/api/invoices', cardInvoiceRoutes);

    return app;
}

module.exports = { createApp };
