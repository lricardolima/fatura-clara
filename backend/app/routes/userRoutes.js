const express = require('express');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const userController = require('../controllers/userController');
const authenticateToken = require('../middleware/authMiddleware');
const multer = require('multer');
const { randomUUID } = require('node:crypto');
const path = require('path');
const fs = require('fs');
const { uploadsDirectory, imageTypes } = require('../services/profileImage');

// Configuração do armazenamento de arquivos com Multer
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        fs.mkdir(uploadsDirectory, { recursive: true }, error => cb(error, uploadsDirectory));
    },
    filename: (req, file, cb) => {
        cb(null, `qrcode-${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    }
});

// Função de filtro de arquivo para aceitar apenas imagens
const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (imageTypes.has(ext) && imageTypes.get(ext) === file.mimetype) {
        return cb(null, true);
    }

    const error = new Error('Envie uma imagem PNG, JPEG ou GIF.');
    error.status = 400;
    cb(error);
};

// Configuração do Multer com limites de tamanho de arquivo e filtro de arquivo
const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // Limite de 5MB para o tamanho do arquivo
    fileFilter: fileFilter
});

function limitAuthRequests(limit, skipSuccessfulRequests = false) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        skipSuccessfulRequests,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
    });
}

const loginLimit = limitAuthRequests(15, true);
const recoveryLimit = limitAuthRequests(10);
const signupLimit = limitAuthRequests(20);

// Definição das rotas
router.post('/register', signupLimit, upload.single('qrcode'), userController.register);
router.post('/login', loginLimit, userController.loginUser);
router.post('/forgot-password', recoveryLimit, userController.requestPasswordReset);
router.post('/reset-password', recoveryLimit, userController.resetPassword);
router.get('/users/me', authenticateToken, userController.getCurrentUser);
router.put('/users/me', authenticateToken, upload.single('qrcode'), userController.updateCurrentUser);
router.get('/users/me/qrcode', authenticateToken, userController.getCurrentUserQRCode);

module.exports = router;
