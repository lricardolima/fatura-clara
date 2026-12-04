const express = require('express');
const authenticateToken = require('../middleware/authMiddleware');
const PdfSettings = require('../models/pdfSettingsModel');
const { defaultPdfSettings, validatePdfSettings } = require('../../../shared/pdfSettings.mjs');

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
});

router.get('/', async (req, res, next) => {
    try {
        const record = await PdfSettings.findByPk(req.user.id);
        res.json({ ...defaultPdfSettings, ...record?.settings });
    } catch (error) {
        next(error);
    }
});

router.put('/', async (req, res, next) => {
    const { settings, error } = validatePdfSettings(req.body);
    if (error) return res.status(400).json({ message: error });

    try {
        await PdfSettings.upsert({ userId: req.user.id, settings });
        res.json(settings);
    } catch (error) {
        next(error);
    }
});

router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Falha nas configurações do demonstrativo:', error.name);
    res.status(500).json({ message: 'Não foi possível acessar as configurações do PDF.' });
});

module.exports = router;
