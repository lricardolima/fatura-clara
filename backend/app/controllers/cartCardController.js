const { matchingText } = require('../services/databaseText');
const { ForeignKeyConstraintError } = require('sequelize');
const CartCard = require('../models/cartCardModel');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { validateCardName } = require('./validation');
const { isBillingDay } = require('../services/billingCycle');

function validBillingDays(closingDay, dueDay) {
    return (closingDay === null && dueDay === null) || (isBillingDay(closingDay) && isBillingDay(dueDay));
}

const createCartCard = async (req, res) => {
    try {
        const { name, closingDay = null, dueDay = null } = req.body;
        if (!validBillingDays(closingDay, dueDay)) {
            return res.status(400).json({ message: 'Informe os dias de corte e vencimento entre 1 e 31.' });
        }
        const userId = req.user.id;

        const validationMessage = await validateCardName(name, userId);
        if (validationMessage) {
            return res.status(400).json({ message: validationMessage });
        }

        const id = crypto.createHash('sha256').update(uuidv4()).digest('hex');
        const cartCard = await CartCard.create({ id, name, userId, closingDay, dueDay });

        res.status(201).json(cartCard);
    } catch (error) {
        console.error("Erro ao criar Cartão do carrinho:", error);
        res.status(500).json({ message: "Falha ao criar Cartão do carrinho", error: error.message });
    }
};


const getCartCardById = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const cartCard = await CartCard.findOne({ where: { id, userId }, attributes: ['id', 'name', 'closingDay', 'dueDay'] });

        if (!cartCard) {
            return res.status(404).json({ message: `Cartão do carrinho com ID ${id} não encontrado`, error: "Não encontrado" });
        }

        res.status(200).json(cartCard);
    } catch (error) {
        console.error("Erro ao buscar Cartão do carrinho por ID:", error);
        res.status(500).json({ message: "Falha ao buscar Cartão do carrinho por ID", error: error.message });
    }
}

const getAllCartCards = async (req, res) => {
    try {
        const userId = req.user.id;

        const cartCards = await CartCard.findAll({ where: { userId }, attributes: ['id', 'name', 'closingDay', 'dueDay'] });

        res.status(200).json(cartCards);
    } catch (error) {
        console.error("Erro ao buscar todos os Cartões do carrinho:", error);
        res.status(500).json({ message: "Falha ao buscar todos os Cartões do carrinho", error: error.message });
    }
}

const deleteCartCardById = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const cartCard = await CartCard.findOne({ where: { id, userId } });

        if (!cartCard) {
            return res.status(404).json({ message: `Cartão do carrinho com ID ${id} não encontrado`, error: "Não encontrado" });
        }

        await cartCard.destroy();

        res.status(200).json({ message: `Cartão com ID ${id} do carrinho deletado com sucesso` });
    } catch (error) {
        if (error instanceof ForeignKeyConstraintError) {
            return res.status(409).json({ message: 'Este cartão está vinculado a faturas ou compras.' });
        }
        console.error("Erro ao deletar Cartão do carrinho por ID:", error);
        res.status(500).json({ message: `Falha ao deletar Cartão do carrinho com ID ${id}`, error: error.message });
    }
}

const updateCartCardById = async (req, res) => {
    try {
        const userId = req.user.id;
        const cardId = req.params.id;

        let cartCard = await CartCard.findOne({ where: { id: cardId, userId } });

        if (!cartCard) {
            return res.status(404).json({ message: `Cartão do carrinho com ID ${cardId} não encontrado`, error: "Não encontrado" });
        }

        const { name, closingDay = cartCard.closingDay, dueDay = cartCard.dueDay } = req.body;
        if (!validBillingDays(closingDay, dueDay)) {
            return res.status(400).json({ message: 'Informe os dias de corte e vencimento entre 1 e 31.' });
        }

        // Verifique se já existe um carde com o mesmo nome
        const existingCard = await CartCard.findOne({ where: matchingText('name', name, { userId }) });
        if (existingCard && existingCard.id !== cardId) {
            return res.status(400).json({ message: 'Já existe um carde com esse nome' });
        }

        const updatedCartCard = await cartCard.update({ name, closingDay, dueDay });

        res.status(200).json(updatedCartCard);
    } catch (error) {
        console.error("Erro ao atualizar cartão do carrinho por ID:", error);
        res.status(500).json({ message: `Falha ao atualizar cartão do carrinho com ID ${cardId}`, error: error.message });
    }
};

module.exports = {
    createCartCard,
    getCartCardById,
    getAllCartCards,
    deleteCartCardById,
    updateCartCardById
};
