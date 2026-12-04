const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const { sessionMatches } = require('../services/session');

async function authenticateToken(req, res, next) {
    const token = req.header('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!token) return res.status(401).json({ message: 'Entre para continuar.' });

    let session;
    try {
        session = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (error) {
        if (error.name === 'TokenExpiredError') return res.status(401).json({ message: 'Sua sessão expirou.' });
        return res.status(403).json({ message: 'Sessão inválida.' });
    }

    if (typeof session?.id !== 'string' || !session.version) return res.status(401).json({ message: 'Entre novamente para continuar.' });
    try {
        const user = await User.findByPk(session.id, { attributes: ['password'] });
        if (!user || !sessionMatches(session.version, user.password)) {
            return res.status(401).json({ message: 'Entre novamente para continuar.' });
        }
        req.user = { id: session.id };
        return next();
    } catch (error) {
        console.error('Falha ao verificar sessão:', error.name);
        return res.status(500).json({ message: 'Não foi possível verificar sua sessão.' });
    }
}

module.exports = authenticateToken;
