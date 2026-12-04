const express = require('express');
const router = express.Router();
const cartCardController = require('../controllers/cartCardController.js');
const authenticateToken = require('../middleware/authMiddleware');

// Routes for manipulating cart cards
router.post('/add', authenticateToken, cartCardController.createCartCard);
router.get('/:id', authenticateToken, cartCardController.getCartCardById);
router.get('/', authenticateToken, cartCardController.getAllCartCards);
router.put('/edit/:id', authenticateToken, cartCardController.updateCartCardById);
router.delete('/remove/:id', authenticateToken, cartCardController.deleteCartCardById);

module.exports = router;
