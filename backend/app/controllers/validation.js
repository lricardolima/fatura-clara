const { matchingText } = require('../services/databaseText');
const User = require('../models/userModel');
const CartClient = require('../models/cartClientModel');
const CartCard = require('../models/cartCardModel');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

// Função para validar o formato do número de telefone
const validatePhoneNumber = (phonenumber) => {
    const phoneNumberRegex = /^\+?\d{11,}$/;
    return phoneNumberRegex.test(phonenumber) ? '' : 'Invalid phone number format';
};

// Função para validar o formato do e-mail
const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email) ? '' : 'Invalid email format';
};

// Função para validar a senha
const validatePassword = (password) => {
    const minLength = 8;
    const maxLength = 100;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSpecialChar = /[$&+,:;=?@#|'<>.^*()%!-]/.test(password);

    if (password.length < minLength) {
        return `Password must be at least ${minLength} characters`;
    }
    if (password.length > maxLength) {
        return `Password must be no more than ${maxLength} characters`;
    }
    if (!hasUpperCase) return 'Password must contain at least one uppercase letter';
    if (!hasLowerCase) return 'Password must contain at least one lowercase letter';
    if (!hasNumber) return 'Password must contain at least one number';
    if (!hasSpecialChar) return 'Password must contain at least one special character';

    return '';  // Retorna string vazia se não houver erro
};

// Função para validar o nome de usuário
const validateUsername = async (username, userId) => {
    if (username.length < 2) return 'Username must be at least 2 characters';
    if (/\d/.test(username)) return 'Username must not contain numbers';

    const existingUser = await User.findOne({ where: matchingText('username', username) });
    if (existingUser && existingUser.id !== userId) return 'Username already exists';

    return '';  // Retorna string vazia se não houver erro
};

// Função para validar o nome do cliente
const validateClientName = async (name, userId) => {
    if (name.length < 2) return 'Client name must be at least 2 characters';
    if (/\d/.test(name)) return 'Client name must not contain numbers';

    const existingClient = await CartClient.findOne({ where: matchingText('name', name, { userId }) });
    if (existingClient) return 'Client name already exists';

    return '';  // Retorna string vazia se não houver erro
};

// Função para validar o nome do cartão
const validateCardName = async (name, userId) => {
    if (name.length < 2) return 'Card name must be at least 2 characters';
    if (/\d/.test(name)) return 'Card name must not contain numbers';

    const existingCard = await CartCard.findOne({ where: matchingText('name', name, { userId }) });
    if (existingCard) return 'Card name already exists';

    return '';  // Retorna string vazia se não houver erro
};

module.exports = {
    validatePhoneNumber,
    validateEmail,
    validatePassword,
    validateUsername,
    validateClientName,
    validateCardName
};
