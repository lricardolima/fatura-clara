const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { passwordResetMailer } = require('../services/emailService');

const hints = {
    EAUTH: 'O provedor recusou a autenticação. Confira EMAIL_USER e EMAIL_PASS. Para Gmail, use uma senha de app.',
    EDNS: 'Não foi possível localizar o servidor. Confira SMTP_HOST e o DNS da máquina.',
    ETIMEDOUT: 'O SMTP não respondeu a tempo. Confira o host, a porta e a conexão de saída da máquina.',
    ECONNECTION: 'Falha de conexão com o SMTP. Confira o host, a porta e a conexão de saída da máquina.',
    ESOCKET: 'A conexão SMTP foi encerrada. Confira SMTP_PORT e SMTP_SECURE.',
    ETLS: 'O servidor recusou a negociação TLS. Confira SMTP_PORT e SMTP_SECURE.'
};

async function checkMail() {
    const { verify, issues } = passwordResetMailer();
    if (issues.length) {
        console.error('Confira a configuração em backend/.env.');
        for (const issue of issues) console.error(`- ${issue}`);
        process.exitCode = 1;
        return;
    }

    try {
        await verify();
        console.log('Conexão SMTP verificada. Agora solicite um link pela tela Recuperar senha.');
    } catch (error) {
        console.error(hints[error.code] || 'Falha ao verificar o SMTP. Confira o serviço e as configurações do provedor.');
        process.exitCode = 1;
    }
}

checkMail();
