# CONNECTION MOZAMBIQUE, LDA — Website e Painel Administrativo

Projecto reorganizado a partir do arquivo original fornecido. O website público e o painel administrativo partilham a API, mas mantêm páginas e acessos separados.

## Estrutura

- `frontend/site/` — website público e recursos estáticos.
- `frontend/site/admin/` — painel administrativo e login.
- `backend/` — API Node.js/Express, autenticação JWT e acesso MySQL.
- `database/schema.sql` — estrutura da base de dados.
- `vercel.json` — publicação estática e encaminhamento do subdomínio administrativo.

## 1. Preparar MySQL

1. Crie uma cópia de segurança da base de dados actual antes de qualquer alteração.
2. Importe `database/schema.sql` no MySQL. O script usa `CREATE TABLE IF NOT EXISTS` e não apaga tabelas.
3. Confirme que a base de dados chama-se `connection_mozambique`.

## 2. Configurar e iniciar API

No PowerShell:

```powershell
Set-Location "CAMINHO\CONNECTION_MOZAMBIQUE_COMPLETO\backend"
Copy-Item .env.example .env
notepad .env
npm install
npm run dev
```

Preencha no `.env` os dados MySQL e um `JWT_SECRET` aleatório com pelo menos 32 caracteres. Não publique o `.env`. A API usa a porta 3001 por defeito. Verifique `http://localhost:3001/api/health`.

### Criar o primeiro administrador

Acrescente temporariamente ao `.env`: `ADMIN_NOME`, `ADMIN_USERNAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` (mínimo 12 caracteres). Depois execute:

```powershell
npm run admin:init
```

O script só cria a primeira conta quando a tabela ainda não tem administradores. Retire as variáveis `ADMIN_*` do `.env` depois da criação. Não existe palavra-passe padrão no código.

## 3. Testar website local

Abra `frontend/site/index.html` com Live Server (porta 5500) e o painel em `frontend/site/admin/login.html`. A API local é detectada automaticamente quando o site é aberto em `localhost` ou `127.0.0.1`.

## 4. Publicar no Vercel

- Root Directory do projecto: raiz deste pacote.
- O `vercel.json` publica `frontend/site`.
- Associe `connectionmozambique.com` e `www.connectionmozambique.com` ao projecto.
- Associe também `admin.connectionmozambique.com` ao mesmo projecto. A regra de host em `vercel.json` encaminha o subdomínio para `/admin/`. Confirme o comportamento no deployment de preview antes de alterar o domínio de produção.
- A API Node/Express deve ser publicada num serviço que execute Node e tenha ligação ao MySQL (não é publicada pelo output estático do website). Configure `api.connectionmozambique.com` para esse serviço.
- Defina `CORS_ORIGINS` com os três domínios HTTPS e o URL de desenvolvimento que realmente utilizar.

## 5. Endpoints principais

Públicos: `POST /api/public/orcamentos`, `POST /api/public/contactos`, `GET /api/public/servicos`, `GET /api/public/conteudos`.

Administrativos (JWT Bearer): `POST /api/admin/login`, `GET /api/admin/me`, gestão de orçamentos/contactos, notificações, utilizadores, actividades e visitas.

## Observações importantes

- O ficheiro SQL original continha nomes de colunas diferentes dos usados pelo backend recolhido (`password_hash`/`activo`/`ultimo_acesso` versus `senha_hash`/`ativo`/`ultimo_login`). Esta versão alinha a API com o schema fornecido.
- Pedidos de orçamento e mensagens de contacto são gravados no MySQL e geram notificações administrativas.
- O painel de utilizadores foi alterado para usar a API/MySQL; removida a conta de demonstração e a palavra-passe fixa guardada no navegador.
- Os módulos antigos de edição de textos, slider, serviços e parte dos indicadores ainda incluem rotinas legadas de `localStorage`. Não trate esses módulos como persistência MySQL até concluir a migração desses formulários para a API. Os dados de negócio (orçamentos/contactos) não usam armazenamento local como substituto do MySQL.
- O domínio e a API não ficam online automaticamente ao gerar este pacote. É necessário configurar DNS, variáveis de ambiente, servidor Node e base de dados.

## Segurança

Não partilhe credenciais por mensagens ou screenshots. Use HTTPS, segredos fortes, backups regulares e contas MySQL com permissões mínimas.
