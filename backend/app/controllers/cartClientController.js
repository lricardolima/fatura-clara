const { matchingText } = require('../services/databaseText');
const { ForeignKeyConstraintError } = require('sequelize');
const CartClient = require('../models/cartClientModel');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const {validateClientName} = require("./validation");

const createCartClient = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name } = req.body;

        const validationMessage = await validateClientName(name, userId);
        if (validationMessage) {
            return res.status(400).json({ message: validationMessage });
        }

        const id = crypto.createHash('sha256').update(uuidv4()).digest('hex');
        const cartClient = await CartClient.create({ id, name, userId });

        res.status(201).json(cartClient);
    } catch (error) {
        console.error("Erro ao criar cliente do carrinho:", error);
        res.status(500).json({ message: "Falha ao criar cliente do carrinho", error: error.message });
    }
};

const getCartClientById = async (req, res) => {
    try {
        const userId = req.user.id;
        const clientId = req.params.id;

        const cartClient = await CartClient.findOne({ where: { id: clientId, userId }, attributes: ['id', 'name'] });

        if (!cartClient) {
            return res.status(404).json({ message: `Cliente do carrinho com ID ${clientId} não encontrado`, error: "Não encontrado" });
        }

        res.status(200).json(cartClient);
    } catch (error) {
        console.error("Erro ao buscar cliente do carrinho por ID:", error);
        res.status(500).json({ message: "Falha ao buscar cliente do carrinho por ID", error: error.message });
    }
};

const getAllCartClients = async (req, res) => {
    try {
        const userId = req.user.id;

        const cartClients = await CartClient.findAll({ where: { userId }, attributes: ['id', 'name'] });

        res.status(200).json(cartClients);
    } catch (error) {
        console.error("Erro ao buscar todos os clientes do carrinho:", error);
        res.status(500).json({ message: "Falha ao buscar todos os clientes do carrinho", error: error.message });
    }
};

const deleteCartClientById = async (req, res) => {
    try {
        const userId = req.user.id;
        const clientId = req.params.id;

        const cartClient = await CartClient.findOne({ where: { id: clientId, userId } });

        if (!cartClient) {
            return res.status(404).json({ message: `Cliente do carrinho com ID ${clientId} não encontrado`, error: "Não encontrado" });
        }

        await cartClient.destroy();

        res.status(200).json({ message: "Cliente do carrinho deletado com sucesso" });
    } catch (error) {
        if (error instanceof ForeignKeyConstraintError) {
            return res.status(409).json({ message: 'Este responsável está vinculado a lançamentos, recebimentos ou compras.' });
        }
        console.error("Erro ao deletar cliente do carrinho por ID:", error);
        res.status(500).json({ message: `Falha ao deletar cliente do carrinho com ID ${clientId}`, error: error.message });
    }
};

const updateCartClientById = async (req, res) => {
    try {
        const userId = req.user.id;
        const clientId = req.params.id;

        let cartClient = await CartClient.findOne({ where: { id: clientId, userId } });

        if (!cartClient) {
            return res.status(404).json({ message: `Cliente do carrinho com ID ${clientId} não encontrado`, error: "Não encontrado" });
        }

        const { name } = req.body;

        // Verifique se já existe um cliente com o mesmo nome
        const existingClient = await CartClient.findOne({ where: matchingText('name', name, { userId }) });
        if (existingClient && existingClient.id !== clientId) {
            return res.status(400).json({ message: 'Já existe um cliente com esse nome' });
        }

        const updatedCartClient = await cartClient.update({ name });

        res.status(200).json(updatedCartClient);
    } catch (error) {
        console.error("Erro ao atualizar cliente do carrinho por ID:", error);
        res.status(500).json({ message: `Falha ao atualizar cliente do carrinho com ID ${clientId}`, error: error.message });
    }
};

module.exports = {
    createCartClient,
    getCartClientById,
    getAllCartClients,
    deleteCartClientById,
    updateCartClientById
};
