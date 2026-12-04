# Fatura Clara na nuvem

A interface React roda no Cloudflare Workers Static Assets. O Render executa a API Express, o Neon mantém os dados em PostgreSQL e o Brevo envia as mensagens de recuperação. Sua instalação local pode continuar usando MySQL e GMX enquanto você valida a instalação nova.

## 1. Prepare as contas e a homologação

- Envie o projeto para uma branch de homologação em um repositório privado no GitHub. Revise os arquivos do primeiro commit e mantenha os arquivos .env, credenciais e backups fora do Git.
- Crie um projeto Neon de homologação com PostgreSQL 17, na região mais próxima que o Render e o Neon oferecerem em comum. Abra **Connect** e copie a URL de conexão **direta** do banco. Use uma URL por ambiente. A aplicação verifica o certificado TLS quando usa DATABASE_URL.
- No Brevo, cadastre um remetente e obtenha o **login SMTP** e uma **chave SMTP**. O login SMTP e o e-mail do remetente são campos diferentes. Se tiver um domínio próprio, autentique-o no Brevo para manter o endereço no campo de remetente.
- No Cloudflare, habilite seu subdomínio workers.dev na seção **Workers & Pages**. Com o nome padrão deste projeto, o endereço será semelhante a https://fatura-clara.SEUSUBDOMINIO.workers.dev. Guarde o endereço para configurar o Render. Se escolher outro nome para o Worker, altere o campo name no wrangler.jsonc.

## 2. Publique a API no Render

Crie um **Blueprint** apontando para o repositório e a branch de homologação. O render.yaml define um serviço web Free a partir da raiz do repositório, com acesso ao diretório shared. O começo da inicialização roda db:init para preparar o banco se necessário, aplica as migrações registradas e inicia a API. O Render fornece a porta em PORT.

Preencha os campos solicitados no painel.

| Variável | Valor |
| --- | --- |
| DATABASE_URL | URL direta do Neon, colada como segredo |
| FRONTEND_ORIGIN | Origem HTTPS do Cloudflare, sem barra final |
| LINK_RESET | O endereço do frontend com /reset-password no final |
| EMAIL_USER | Login SMTP mostrado no Brevo |
| EMAIL_PASS | Chave SMTP do Brevo |
| SMTP_FROM | E-mail autorizado em **Remetentes** no Brevo |

O Blueprint gera JWT_SECRET e define smtp-relay.brevo.com na porta 2525 com STARTTLS. Use o endereço HTTPS fornecido pelo Render e confirme que /api/health retorna {"status":"ok"}. A API deixa de aceitar solicitações de autenticação por um intervalo quando atinge seus limites configurados. Na homologação, confirme os limites com acessos normais de origens distintas atrás do proxy.

O plano gratuito do Render pode suspender o serviço após inatividade. O primeiro acesso seguinte pode demorar. O disco local do Render é temporário. Caso tenha imagens antigas em backend/uploads, preserve-as em um backup. Para disponibilizar essas imagens na nuvem, será necessário armazenamento persistente. Os PDFs e o Pix usam as configurações salvas no banco.

## 3. Publique a interface no Cloudflare

Conecte o mesmo repositório e a mesma branch no **Workers & Pages**. Use a raiz do repositório no Cloudflare, pois o frontend importa o diretório shared.

| Campo | Valor |
| --- | --- |
| Build command | npm ci --prefix frontend && npm --prefix frontend run build |
| Deploy command | npx wrangler@4 deploy |
| NODE_VERSION | 24 |
| VITE_API_BASE_URL | URL HTTPS do Render com /api no final |

Configure NODE_VERSION e VITE_API_BASE_URL como variáveis **de build**. VITE_API_BASE_URL é pública e não contém credenciais. O wrangler.jsonc publica frontend/dist e permite abrir diretamente rotas como /receivables e /reset-password. Se trocar o endereço da API, gere e publique o build novamente.

Abra o endereço do Cloudflare e crie uma conta fictícia. Teste login, recuperação de senha, duas faturas com um recebimento e o PDF consolidado com Pix. Confira se o link de recuperação abre no endereço do Cloudflare. O comando local mail:check testa a conexão SMTP. Somente o pedido pelo site confirma o envio a partir do Render.

## 4. Transfira o banco antigo

Para uma instalação nova, pule a transferência. Se já houver dados no MySQL, faça o primeiro teste em um banco PostgreSQL separado e vazio. Execute os comandos em uma máquina que alcance o MySQL antigo e o Neon, como o seu Windows.

1. Faça o backup do MySQL e de backend/uploads. Use como fonte um banco com as migrações do Fatura Clara aplicadas. Durante a transferência final, pause gravações na instalação antiga para evitar que existam compras lançadas depois da cópia.
2. Configure, localmente, DATABASE_URL do **destino PostgreSQL vazio**, JWT_SECRET e MIGRATION_MYSQL_URL. Exemplo do formato da origem, usando um usuário autorizado a ler o banco.

   ```dotenv
   MIGRATION_MYSQL_URL="mysql://usuario_leitura:senha_codificada@127.0.0.1:3306/fatura_clara"
   ```

   Codifique caracteres reservados da senha na URL, por exemplo @ como %40. Use ?ssl=true ao final da URL da origem se o MySQL estiver em outro servidor e oferecer TLS com certificado confiável.

3. A partir da raiz da cópia atualizada do projeto, rode no PowerShell.

   ```powershell
   npm.cmd ci --prefix backend
   npm.cmd --prefix backend run db:init
   npm.cmd --prefix backend run db:import:mysql -- --execute
   ```

4. Compare a contagem por tabela exibida no terminal. Abra faturas conhecidas na homologação e confira datas, parcelas, recebimentos, saldos em centavos e o PDF. Verifique se uma conta migrada consegue entrar com sua senha existente.

O importador lê uma única visão consistente da origem e grava o destino em uma transação. Ele preserva IDs e hashes de senha, invalida links de recuperação antigos e recusa um destino que já contém dados. As imagens antigas continuam no backup de uploads. Se o teste passar, use um destino vazio para a cópia final e só então troque a DATABASE_URL da API de produção.

## Documentação dos provedores

- [Cloudflare Workers e arquivos estáticos](https://developers.cloudflare.com/workers/static-assets/)
- [Render e serviços gratuitos](https://render.com/docs/free)
- [Configuração de conexão Neon](https://neon.com/docs/connect/connect-from-any-app)
- [SMTP do Brevo](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP)
