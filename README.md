# Fatura Clara

O Fatura Clara organiza compras de cartão e associa cada lançamento à pessoa responsável pelo pagamento. O frontend usa React com Vite. O backend usa Express e Sequelize com MySQL ou PostgreSQL.

Para publicar com Cloudflare, Render, Neon e Brevo, siga o [guia de publicação](PUBLICACAO.md).

## Fluxo principal

Use **Visão geral** para conferir as faturas do mês escolhido, os pagamentos registrados e o saldo dos lançamentos atribuídos. **Cartões** concentra os dias de corte e vencimento, e **Responsáveis** reúne as pessoas que pagam as compras. Em **Faturas**, você registra as compras, confere a fatura, acompanha recebimentos e gera o demonstrativo. Os endereços da antiga tela de compras redirecionam para Faturas.

Compras históricas continuam no banco. Para revisar as que ainda não foram vinculadas, abra a fatura do cartão e use **Revisar compras antigas deste cartão**.

Em **A receber**, selecione um responsável e o mês de vencimento. A tela reúne as faturas com saldo positivo para essa pessoa. Marque **Incluir pendências de meses anteriores** para ampliar o período até o fim do mês selecionado. O saldo de cada fatura desconta seus recebimentos ativos, e faturas quitadas ficam fora do PDF. Escolha **Baixar PDF consolidado** para gerar um demonstrativo com os subtotais por fatura e um único Pix sobre o saldo total, conforme **Configuração do PDF**.

Ao preencher valores em **Faturas**, digite os centavos e deixe o campo aplicar a máscara. Por exemplo, digite `123456` para obter **R$ 1.234,56**. Também é possível colar um valor já formatado.

## Rodar localmente

Use o Node.js 24 LTS e um servidor MySQL ou PostgreSQL. Crie um banco vazio e configure um usuário com acesso a esse banco. No Windows, os comandos abaixo podem ser executados no PowerShell, a partir da pasta do projeto.

1. Entre em `backend`, rode `npm ci` e copie `.env.example` para `.env` se você ainda não tiver um arquivo de configuração. Preencha os dados de conexão e use uma chave forte em `JWT_SECRET`. Para PostgreSQL, configure `DATABASE_URL` (TLS verificado por padrão) ou use `DB_DIALECT=postgres` e as variáveis individuais de conexão. As variáveis de e-mail são necessárias para a recuperação de senha.
2. Para um banco novo, rode `npm run db:init` no backend. Para um banco existente, rode `npm run db:migrate` antes de iniciar esta versão. Use `npm start` para iniciar a API. O processo verifica a conexão com o banco antes de abrir a porta.
3. Em outro terminal, entre em `frontend`, rode `npm ci` e depois `npm run dev`. Abra `http://localhost:5173` e cadastre uma conta pela interface.

Por padrão, o frontend chama `/api` no mesmo endereço. No desenvolvimento, o proxy do Vite envia as chamadas a `http://127.0.0.1:8080`. Se a API usar outra porta, defina `FATURA_API_PROXY` no terminal do frontend ou em `frontend/.env.local`. Em produção, encaminhe `/api` ao backend ou compile com uma URL específica em `VITE_API_BASE_URL`. Configure `DB_PORT` se o MySQL usar uma porta diferente de 3306.

## Recuperação de senha

No arquivo `backend/.env`, configure `SMTP_HOST`, `SMTP_PORT`, `EMAIL_USER` e `EMAIL_PASS` conforme o provedor da conta **remetente**. O e-mail digitado na tela de recuperação é o destinatário. Para Gmail, ative a verificação em duas etapas e gere uma senha de app. Use este exemplo com os dados da sua conta remetente.

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
EMAIL_USER=seu-remetente@gmail.com
EMAIL_PASS="SENHA_DE_APP_SEM_ESPACOS"
LINK_RESET=https://SEU-ENDERECO/reset-password
```

Se usar a porta 587, configure `SMTP_SECURE=false` para STARTTLS. Com `SMTP_SECURE` vazio, a aplicação usa TLS desde a abertura da conexão na porta 465 e negocia STARTTLS nas demais portas. `SMTP_FROM` é opcional e pode ser usado se o provedor autorizar um remetente diferente de `EMAIL_USER`. Configurações anteriores de GMX continuam usando `mail.gmx.com` quando `SMTP_HOST` estiver vazio.

Para uso local, use `http://localhost:5173/reset-password` em `LINK_RESET`. Para uso por um túnel, use o endereço HTTPS do túnel terminado em `/reset-password`. Se `LINK_RESET` estiver vazio, o backend usa a origem em `FRONTEND_ORIGIN`.

Da raiz do projeto no PowerShell, execute `npm.cmd --prefix backend run mail:check`. Esse comando lê o mesmo arquivo do backend e verifica a configuração e a conexão SMTP, sem enviar e-mail. Após a verificação, reinicie o backend e solicite um link pelo login. O link expira após uma hora e funciona uma única vez.

## Onde procurar no código

- `backend/app.js` configura a aplicação HTTP e conecta os grupos de rotas.
- `backend/server.js` inicia o servidor depois de verificar a conexão com o banco.
- `backend/scripts/init-db.js` prepara um banco vazio. `backend/scripts/migrate-db.js` aplica e registra as alterações versionadas em `backend/migrations`.
- `backend/app/routes`, `controllers` e `models` concentram, respectivamente, os caminhos da API, o processamento das requisições e o acesso aos dados.
- `frontend/src/pages` reúne as telas. Os arquivos em `frontend/src/services` contêm os hooks e as chamadas HTTP usados por elas.

## Verificações

Rode `npm test` no backend para validar a inicialização e as rotas de criação em um servidor HTTP local com conexão ao banco simulada. Rode `npm run build` no frontend para gerar a distribuição.

### Testes com MySQL

O teste com MySQL usa um banco dedicado chamado `cardplan_test`. Depois de criar esse banco, configure `DB_NAME=cardplan_test` e as credenciais dele nas variáveis de ambiente do terminal. Em `backend`, rode `npm run db:init`, defina `CARDPLAN_TEST_MYSQL=1` e rode `npm test`. Os testes usam contas temporárias para verificar o isolamento e o fluxo de faturas. Os registros de teste são removidos ao final.


## Faturas na API

Uma fatura pertence a um cartão e tem um vencimento e o valor informado pelo usuário. Cada linha guarda o valor efetivamente cobrado naquela fatura, com um responsável obrigatório nos lançamentos novos. Use números inteiros em centavos. Uma compra à vista pode omitir os campos de parcelamento. Em uma compra parcelada, informe o número da parcela e a quantidade total conforme constam na fatura. Os tipos são `purchase` e `fee` com valores positivos e `refund` com valor negativo.

| Rota autenticada | Operação |
| --- | --- |
| `GET /api/invoices` | Lista as faturas da conta. |
| `POST /api/invoices` | Cria a fatura com `cartCardId`, `dueDate` no formato `AAAA-MM-DD` e `reportedTotalCents`. |
| `GET /api/invoices/:invoiceId` | Traz os lançamentos e os totais. A diferença é o valor informado menos o valor registrado. |
| `PUT /api/invoices/:invoiceId` | Atualiza `dueDate` e `reportedTotalCents`. |
| `POST /api/invoices/:invoiceId/entries` | Adiciona uma linha com `type`, `description` e `amountCents`. `cartClientId` é obrigatório. Campos opcionais são `transactionDate`, `legacyPurchaseId`, `installmentNumber` e `installmentQuantity`. |
| `PUT /api/invoices/:invoiceId/entries/:entryId` | Substitui os dados da linha. Omita `legacyPurchaseId` para preservar o vínculo existente ou envie `null` para removê-lo. |
| `DELETE /api/invoices/:invoiceId/entries/:entryId` | Remove a linha da fatura. |
| `GET /api/invoices/unlinked-purchases` | Lista compras do histórico sem vínculo com uma fatura. Aceita o filtro `cartCardId`. |

As compras antigas continuam nos registros originais do banco. Na revisão, vincule uma linha ao histórico usando `legacyPurchaseId` e confirme o valor e a parcela daquela fatura. O vínculo vale apenas para a linha criada e preserva os dados da compra original. Cada compra histórica pode ter uma linha vinculada por fatura. A tela de faturas será acrescentada na próxima etapa.

### Corte, vencimento e parcelas previstas

Em **Cartões**, informe o dia de corte e o dia de vencimento. Em **Faturas → Nova fatura**, selecione o cartão, informe a data da compra e use **Localizar pela data**. Com corte no dia 20 e vencimento no dia 25, uma compra do dia 20 entra na fatura do mês e uma do dia 21 entra na próxima. Se o mês não tiver o dia configurado, vale o último dia do mês. Quando o dia de vencimento é anterior ao dia de corte, o vencimento fica no mês seguinte ao corte. Você pode ajustar as datas para refletir a fatura emitida pelo banco.

No formulário **Nova linha**, selecione o **Responsável**. Para uma compra nova em **Compra inteira**, informe o valor total e o número de parcelas. Em uma compra de R$ 2.000,00 em 10 vezes, são lançados R$ 200,00 na fatura aberta e nas nove faturas seguintes do cartão. As parcelas reaproveitam faturas já existentes no mês. Quando não existe fatura, a aplicação cria uma **fatura prevista**. Somas que têm centavos indivisíveis distribuem um centavo extra pelas primeiras parcelas. O agendamento admite até 120 parcelas por compra.

A fatura prevista mostra o total dos lançamentos e deixa o valor informado em branco. Quando receber a fatura oficial, selecione **Informar total da fatura**, registre o valor do banco e faça a conferência. O agendamento preserva faturas já conferidas. Se uma delas estiver no período das parcelas, reabra-a antes de tentar gravar o lote. Ao editar ou excluir um lançamento salvo, a alteração se aplica à parcela selecionada.

Para digitar uma cobrança que já veio numerada na fatura, use **Parcela já informada na fatura** e digite apenas o valor daquela parcela. O histórico de lançamentos anteriores continua usando **Parcelas previstas** como sugestões enquanto não houver parcelas registradas. Faturas antigas sem responsável podem ser corrigidas pela edição do lançamento.

Para programar pela API, envie `purchaseTotalCents`, `installmentQuantity`, `cartClientId` e um UUID v4 em `clientEntryId`, junto com `type: "purchase"` e a descrição. Use `amountCents` para informar o valor de uma linha que já consta na fatura. O lote e as novas faturas são gravados na mesma transação.

A API expõe a previsão em `GET /api/invoices/cycle?cartCardId=…&date=AAAA-MM-DD` e as parcelas previstas em `GET /api/invoices/:invoiceId/installment-suggestions`. `POST /api/invoices/:invoiceId/entries/batch` salva as linhas em uma transação. Para repetir o envio com segurança após uma falha de conexão, envie o mesmo UUID v4 em `clientEntryId` em cada linha. `PUT /api/invoices/:invoiceId/review` recebe `{ "reviewed": true }` para concluir a conferência ou `false` para reabrir.

Para usar o frontend com outro endereço de API, configure `VITE_API_BASE_URL` antes de iniciar o Vite ou compilar. O backend deve aceitar a origem do frontend em `FRONTEND_ORIGIN`.

### Recebimentos e demonstrativos

Abra uma fatura e expanda a pessoa em **Recebimentos por pessoa**. Registre a data e o valor recebido. O painel soma apenas recebimentos ativos e atualiza o saldo individual, inclusive quando a fatura já está conferida. Se precisar corrigir um recebimento, cancele-o e registre o valor correto. O histórico conserva o cancelamento. Um ajuste posterior nos lançamentos pode gerar crédito para aquela pessoa. Créditos individuais não compensam a dívida de outra pessoa.

**Baixar demonstrativo** gera um PDF com os lançamentos daquela pessoa, os recebimentos ativos e os mesmos totais exibidos na tela. O demonstrativo registra o estado da fatura no momento da exportação.

A API usa `GET /api/invoices/:invoiceId/receivables` para os saldos e o histórico, `POST /api/invoices/:invoiceId/receipts` para gravar `id` (UUID v4), `cartClientId`, `receivedDate` e `amountCents`, e `PUT /api/invoices/:invoiceId/receipts/:receiptId/cancel` para cancelar. Reenvie o mesmo `id` para repetir a mesma operação.

## Verificação antes de publicar

Na raiz do projeto, instale as dependências com `npm ci --prefix backend` e `npm ci --prefix frontend`. Execute `npm run verify` para rodar os testes do backend, o lint do frontend e o build. Para incluir os testes de integração na execução local, prepare o banco `cardplan_test` conforme a seção de testes com MySQL e defina `CARDPLAN_TEST_MYSQL=1` no mesmo terminal.

O fluxo `.github/workflows/verify.yml` executa essas verificações automaticamente em pushes e pull requests no GitHub. Ele sobe um MySQL 8.4 temporário e inclui os testes de integração.

## Personalizar o demonstrativo e receber via Pix

Abra **Configuração do PDF** no menu lateral. Defina o título, uma mensagem opcional e se os lançamentos e recebimentos devem aparecer. Ative **Incluir Pix no PDF** e informe o tipo da chave, a chave, o nome e a cidade do recebedor. As configurações são salvas por conta.

Em **Faturas**, abra a pessoa em **Recebimentos por pessoa** e selecione **Baixar demonstrativo**. Quando houver saldo a receber, o PDF inclui um QR Code Pix estático e imprime a chave logo abaixo. A opção **Incluir o saldo no QR Code** define se o valor aparece preenchido no aplicativo do banco. O QR Code usa a chave fornecida. O registro de recebimentos continua manual.

Para telefone, informe o código do país, por exemplo `+55`. O formato da chave é validado na configuração. O cadastro da chave na instituição financeira é necessário para que o pagamento funcione.

## Publicação

Ao atualizar a partir de uma versão anterior à revisão de segurança, entre novamente para iniciar uma sessão. Preserve o arquivo `backend/.env` existente e instale as versões de dependências registradas nos arquivos `package-lock.json` com `npm ci` em cada pasta.

1. Configure o MySQL e as variáveis do backend no ambiente de produção. Use `NODE_ENV=production`, o domínio HTTPS do frontend em `FRONTEND_ORIGIN`, uma chave própria em `JWT_SECRET` e a URL pública terminada em `/reset-password` em `LINK_RESET`. Configure o SMTP para habilitar a recuperação de senha. Guarde o arquivo `.env` fora do diretório servido pela web, com acesso restrito.
2. Prepare um banco novo com `npm --prefix backend run db:init`. Ao atualizar uma instalação existente, faça o backup e execute `npm --prefix backend run db:migrate` antes de iniciar a nova API.
3. Inicie a API com `npm --prefix backend start` sob um supervisor de processos, com reinício automático e logs persistentes. Mantenha a porta da API acessível apenas ao proxy ou à rede interna.
4. Para servir o site e a API pelo mesmo domínio, compile com `VITE_API_BASE_URL=/api`. Em PowerShell, defina `$env:VITE_API_BASE_URL = '/api'` e rode `npm --prefix frontend run build`. Sirva o conteúdo de `frontend/dist` e encaminhe `/api/` para a API. Se usar Nginx na mesma máquina, defina `TRUST_PROXY=loopback` no backend e encaminhe o IP conforme o exemplo abaixo. Configure o fallback para `index.html` para que rotas como `/invoices` funcionem ao serem abertas diretamente.

Exemplo de configuração dentro do bloco de um servidor Nginx HTTPS, com a API na mesma máquina:

```nginx
root /srv/cardplan/frontend/dist;
index index.html;

location /api/ {
    client_max_body_size 6m;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_pass http://127.0.0.1:8080;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

Depois de publicar, abra `/invoices` diretamente no navegador, entre com uma conta de teste e confirme que a fatura e os recebimentos carregam. Se a recuperação de senha estiver habilitada, verifique o envio e o link com uma conta de teste. Preserve `backend/uploads` entre versões, pois ele contém as imagens de perfil usadas pela API.

## Backup e restauração

O backup precisa incluir **o MySQL e `backend/uploads`**. O banco guarda o caminho da imagem de perfil e os dados de compras, faturas e recebimentos. Use a mesma versão do MySQL para o teste de restauração.

No exemplo abaixo, execute os comandos na raiz do projeto. Substitua o banco, o usuário e o host pelos de sua instalação. Pause as operações de gravação enquanto gera os dois arquivos, para manter banco e imagens em um mesmo ponto. A opção `-p` solicita a senha no terminal.

```powershell
New-Item -ItemType Directory -Force backups/cardplan
mysqldump -h 127.0.0.1 -u cardplan -p --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --result-file=backups/cardplan/cardplan.sql cardplan
tar -czf backups/cardplan/uploads.tar.gz -C backend uploads
```

Confirme que ambos os comandos terminaram sem erro e guarde o par de arquivos em armazenamento protegido, com controle de acesso. Em backups sucessivos, use uma pasta própria para cada data.

Para verificar a restauração, prepare um banco vazio chamado `cardplan_recovery` e uma cópia isolada do backend. Aponte o arquivo `.env` dessa cópia para o banco de recuperação. Importe o SQL pelo terminal a partir da raiz do projeto e extraia as imagens para a pasta do backend isolado:

```powershell
cmd.exe /d /c 'mysql.exe -h 127.0.0.1 -u cardplan_recovery -p --batch cardplan_recovery < "backups\cardplan\cardplan.sql"'
tar -xzf backups/cardplan/uploads.tar.gz -C caminho/do/backend-isolado
```

Inicie a cópia isolada e confira o login, o total de uma fatura, o saldo após um recebimento e a imagem do perfil. Para recuperar um backup de uma versão anterior, valide primeiro com a versão que o gerou e depois aplique as migrações na cópia restaurada. Use o resultado da restauração de teste para decidir se o backup pode ser usado na recuperação real.
