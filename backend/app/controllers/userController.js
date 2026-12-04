const { matchingText } = require('../services/databaseText');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Op } = require('sequelize');
const {
    uploadsDirectory,
    storedImageName,
    removeStoredImage
} = require('../services/profileImage');

// Modelos e serviços
const User = require('../models/userModel');
const { passwordResetMailer } = require('../../services/emailService');
const { sessionVersion } = require('../services/session');
const {
    validatePhoneNumber,
    validateEmail,
    validatePassword,
    validateUsername
} = require('./validation');

function profileResponse(user) {
    return {
        id: user.id,
        username: user.username,
        email: user.email,
        phonenumber: user.phonenumber,
        qrcode: storedImageName(user.qrcode) ? '/users/me/qrcode' : null
    };
}

const register = async (req, res) => {
    let saved = false;
    try {
        const { username, email, password, phonenumber } = req.body;

        // Validações
        const phoneNumberError = validatePhoneNumber(phonenumber);
        if (phoneNumberError) return res.status(400).json({ message: phoneNumberError });

        const emailError = validateEmail(email);
        if (emailError) return res.status(400).json({ message: emailError });

        const passwordError = validatePassword(password);
        if (passwordError) return res.status(400).json({ message: passwordError });

        const usernameError = await validateUsername(username);
        if (usernameError) return res.status(400).json({ message: usernameError });

        // Criação do novo usuário
        const id = uuidv4();
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            id,
            username,
            email,
            password: hashedPassword,
            phonenumber,
            qrcode: req.file ? req.file.filename : null
        });

        saved = true;
        res.status(201).json(profileResponse(newUser));
    } catch (err) {
        console.error('Falha no cadastro:', err.name);
        res.status(500).json({ message: 'Não foi possível cadastrar a conta.' });
    } finally {
        if (req.file && !saved) await removeStoredImage(req.file.filename);
    }
};

// Mantém o custo de verificação semelhante para nomes cadastrados e inexistentes.
const placeholderPasswordHash = '$2b$10$L5nGXUK.f.mOJTKLYveUquSRiZcPQyEBjKrUyU0HpWDpFLU4E1GvC';

function signSession(user) {
    return jwt.sign({ id: user.id, version: sessionVersion(user.password) }, process.env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '5h' });
}

const loginUser = async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || !username.trim() || username.length > 255 ||
        typeof password !== 'string' || !password || password.length > 100) {
        return res.status(400).json({ message: 'Informe um nome de usuário e uma senha válidos.' });
    }

    try {
        const user = await User.findOne({ where: matchingText('username', username.trim()) });
        const match = await bcrypt.compare(password, user?.password || placeholderPasswordHash);
        if (!user || !match) {
            return res.status(401).json({ message: 'Nome de usuário ou senha incorretos.' });
        }

        return res.json({ token: signSession(user) });
    } catch (error) {
        console.error('Falha no login:', error.name);
        return res.status(500).json({ message: 'Não foi possível entrar agora. Tente novamente.' });
    }
};

const updateCurrentUser = async (req, res) => {
    let saved = false;
    try {
        const { username, email, currentPassword, newPassword, phonenumber } = req.body;

        const user = await User.findByPk(req.user.id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (newPassword) {
            if (typeof currentPassword !== 'string' || !currentPassword) {
                return res.status(400).json({ message: 'Informe a senha atual.' });
            }
            const isMatch = await bcrypt.compare(currentPassword, user.password);
            if (!isMatch) return res.status(400).json({ message: 'Current password is incorrect' });

            const passwordError = validatePassword(newPassword);
            if (passwordError) return res.status(400).json({ message: passwordError });

            user.password = await bcrypt.hash(newPassword, 10);
        }

        if (username) {
            const usernameError = await validateUsername(username, user.id);
            if (usernameError) return res.status(400).json({ message: usernameError });
            user.username = username;
        }

        if (email) {
            const emailError = validateEmail(email);
            if (emailError) return res.status(400).json({ message: emailError });
            user.email = email;
        }

        if (phonenumber) {
            const phoneNumberError = validatePhoneNumber(phonenumber);
            if (phoneNumberError) return res.status(400).json({ message: phoneNumberError });
            user.phonenumber = phonenumber;
        }

        if (user.changed('email') || user.changed('password')) {
            user.resetPasswordToken = null;
            user.resetPasswordExpires = null;
        }

        const previousQRCode = user.qrcode;
        if (req.file) user.qrcode = req.file.filename;
        await user.save();
        saved = true;

        if (req.file) await removeStoredImage(previousQRCode);
        const profile = profileResponse(user);
        if (newPassword) profile.token = signSession(user);
        res.json(profile);
    } catch (err) {
        console.error('Falha na atualização do perfil:', err.name);
        res.status(500).json({ message: 'Não foi possível atualizar o perfil.' });
    } finally {
        if (req.file && !saved) await removeStoredImage(req.file.filename);
    }
};

const recoveryInstructions = 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.';
const invalidResetLink = 'Este link é inválido, expirou ou já foi usado. Solicite um novo link.';
const resetTokenDigest = token => crypto.createHash('sha256').update(token).digest('hex');

const requestPasswordReset = async (req, res) => {
    const { email } = req.body ?? {};
    if (typeof email !== 'string' || email.length > 255 || validateEmail(email.trim())) {
        return res.status(400).json({ message: 'Informe um e-mail válido.' });
    }

    const { sendReset, issues } = passwordResetMailer();
    if (issues.length) {
        console.error('Recuperação de senha indisponível. Execute npm run mail:check no backend.', ...issues);
        return res.status(503).json({ message: 'A recuperação por e-mail está indisponível no momento.' });
    }

    try {
        const user = await User.findOne({ where: matchingText('email', email.trim()) });
        if (user) {
            const token = crypto.randomBytes(32).toString('hex');
            const digest = resetTokenDigest(token);
            await user.update({
                resetPasswordToken: digest,
                resetPasswordExpires: new Date(Date.now() + 60 * 60 * 1000)
            });

            try {
                await sendReset(user.email, token);
            } catch (error) {
                console.error('Falha no envio do e-mail de recuperação:', error.code || error.name);
                await User.update({ resetPasswordToken: null, resetPasswordExpires: null },
                    { where: { id: user.id, resetPasswordToken: digest } });
            }
        }
        return res.json({ message: recoveryInstructions });
    } catch (error) {
        console.error('Falha na solicitação de recuperação:', error.name);
        return res.status(500).json({ message: 'Não foi possível solicitar a recuperação. Tente novamente.' });
    }
};

const resetPassword = async (req, res) => {
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== 'string' || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(token)) {
        return res.status(400).json({ message: invalidResetLink, code: 'RESET_LINK_INVALID' });
    }
    if (typeof newPassword !== 'string' || validatePassword(newPassword)) {
        return res.status(400).json({ message: 'Use de 8 a 100 caracteres, com maiúscula, minúscula, número e símbolo.' });
    }

    try {
        // Links emitidos pela versão anterior usavam tokens de 40 caracteres armazenados em texto.
        const storedToken = token.length === 40 ? token : resetTokenDigest(token);
        const user = await User.findOne({
            where: { resetPasswordToken: storedToken, resetPasswordExpires: { [Op.gt]: new Date() } },
            attributes: ['id']
        });
        if (!user) return res.status(400).json({ message: invalidResetLink, code: 'RESET_LINK_INVALID' });

        const password = await bcrypt.hash(newPassword, 10);
        const [changed] = await User.update({ password, resetPasswordToken: null, resetPasswordExpires: null }, {
            where: { id: user.id, resetPasswordToken: storedToken, resetPasswordExpires: { [Op.gt]: new Date() } }
        });
        if (!changed) return res.status(400).json({ message: invalidResetLink, code: 'RESET_LINK_INVALID' });

        return res.json({ message: 'Senha redefinida. Você já pode entrar com a nova senha.' });
    } catch (error) {
        console.error('Falha na redefinição de senha:', error.name);
        return res.status(500).json({ message: 'Não foi possível redefinir a senha. Tente novamente.' });
    }
};

const getCurrentUser = async (req, res) => {
    try {
        const user = await User.findByPk(req.user.id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        res.json(profileResponse(user));
    } catch (err) {
        console.error('Falha na consulta do perfil:', err.name);
        res.status(500).json({ message: 'Não foi possível consultar o perfil.' });
    }
};

const getCurrentUserQRCode = async (req, res, next) => {
    try {
        const user = await User.findByPk(req.user.id, { attributes: ['qrcode'] });
        const name = storedImageName(user?.qrcode);
        if (!name) {
            return res.status(404).json({ message: 'QR code não encontrado.' });
        }

        res.sendFile(name, {
            root: uploadsDirectory,
            headers: {
                'Cache-Control': 'private, no-store',
                'X-Content-Type-Options': 'nosniff'
            }
        }, error => {
            if (!error) return;
            if (res.headersSent) return next(error);
            if (error.status === 404) {
                return res.status(404).json({ message: 'QR code não encontrado.' });
            }

            console.error('Falha no envio do QR code:', error.code || error.name);
            res.status(500).json({ message: 'Não foi possível carregar o QR code.' });
        });
    } catch (err) {
        console.error('Falha na consulta do QR code:', err.name);
        res.status(500).json({ message: 'Não foi possível carregar o QR code.' });
    }
};

module.exports = {
    register,
    loginUser,
    updateCurrentUser,
    requestPasswordReset,
    resetPassword,
    getCurrentUser,
    getCurrentUserQRCode
};
