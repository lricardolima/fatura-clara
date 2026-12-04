const nodemailer = require('nodemailer');

function passwordResetMailer(env = process.env) {
    const user = env.EMAIL_USER?.trim();
    const pass = env.EMAIL_PASS;
    const host = env.SMTP_HOST?.trim() || (user && 'mail.gmx.com');
    const from = env.SMTP_FROM?.trim() || user;
    const port = Number(env.SMTP_PORT?.trim() || 587);
    const secureSetting = env.SMTP_SECURE?.trim().toLowerCase();
    const secure = secureSetting ? secureSetting === 'true' : port === 465;
    const issues = [];
    if (!host) issues.push('Informe SMTP_HOST com o servidor do provedor de e-mail.');
    else if (!/^[a-z0-9.-]+$/i.test(host)) issues.push('Informe somente o nome do servidor em SMTP_HOST, sem protocolo nem porta.');
    if (host?.toLowerCase() === 'smtp-relay.brevo.com' && !env.SMTP_FROM?.trim()) {
        issues.push('Para Brevo, informe o remetente autorizado em SMTP_FROM. EMAIL_USER é o login SMTP.');
    } else if (!from) issues.push('Informe SMTP_FROM ou EMAIL_USER com o e-mail remetente.');
    if (Boolean(user) !== Boolean(pass)) issues.push('Preencha EMAIL_USER e EMAIL_PASS juntos para autenticar no SMTP.');
    if (!Number.isInteger(port) || port < 1 || port > 65535) issues.push('Informe uma porta válida em SMTP_PORT.');
    if (secureSetting && !['true', 'false'].includes(secureSetting)) issues.push('Use true, false ou deixe SMTP_SECURE em branco.');
    if (port === 465 && !secure) issues.push('A porta 465 usa TLS desde a conexão. Use SMTP_SECURE=true ou deixe em branco.');

    let url;
    try {
        const link = env.LINK_RESET?.trim();
        url = link ? new URL(link) : new URL('/reset-password', env.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173');
        url.pathname = url.pathname.replace(/\/+$/, '');
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
            !url.pathname.endsWith('/reset-password') || url.search || url.hash) {
            throw new Error();
        }
    } catch {
        issues.push('Informe em LINK_RESET uma URL completa terminada em /reset-password. Se usar FRONTEND_ORIGIN, confira a URL de origem.');
    }

    if (issues.length) return { issues };

    const transport = nodemailer.createTransport({
        host, port, secure,
        requireTLS: !secure && (Boolean(user) || env.NODE_ENV === 'production'),
        auth: user ? { user, pass } : undefined,
        connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000
    });

    return {
        issues,
        verify: () => transport.verify(),
        sendReset: (to, token) => transport.sendMail({
            from, to, subject: 'Redefina sua senha do Fatura Clara',
            text: `Use este link para redefinir sua senha. Ele expira em 1 hora e pode ser usado uma vez.\n\n${url.href}/${token}\n\nSe você não solicitou a redefinição, ignore este e-mail.`
        })
    };
}

module.exports = { passwordResetMailer };
