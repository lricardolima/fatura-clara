const { createHmac, timingSafeEqual } = require('node:crypto');

function sessionVersion(passwordHash) {
    return createHmac('sha256', process.env.JWT_SECRET).update('session:').update(passwordHash).digest('hex');
}

function sessionMatches(version, passwordHash) {
    if (typeof version !== 'string' || !/^[0-9a-f]{64}$/.test(version)) return false;
    return timingSafeEqual(Buffer.from(version, 'hex'), Buffer.from(sessionVersion(passwordHash), 'hex'));
}

module.exports = { sessionVersion, sessionMatches };
