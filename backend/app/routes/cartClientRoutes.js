const express = require('express');
const router = express.Router();
const cartClientController = require('../controllers/cartClientController');
const authenticateToken = require('../middleware/authMiddleware');

// Aplicando o middleware às rotas
router.post('/add', authenticateToken, cartClientController.createCartClient);
router.get('/:id', authenticateToken, cartClientController.getCartClientById);
router.get('/', authenticateToken, cartClientController.getAllCartClients);
router.put('/edit/:id', authenticateToken, cartClientController.updateCartClientById);
router.delete('/remove/:id', authenticateToken, cartClientController.deleteCartClientById);

module.exports = router;
