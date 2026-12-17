# Portal Quebec — front-end e backend

Angular 22 com PO UI 22 no front, e um backend em Node (TypeScript) com o banco do portal em PostgreSQL.

```
Navegador ──(X-Portal-Token)──▶ backend do portal ──(Basic usuário técnico + tenantId + X-Portal-User)──▶ REST Protheus (PortalDP, PortalCompras)
                                      │
                                      └── PostgreSQL do portal: usuários, senhas, sessões, auditoria
```

- **Os usuários do portal não existem no Protheus.** O cadastro, o login, os perfis e as filiais de cada usuário ficam no banco do portal.
- O Protheus só recebe as chamadas do DP (funcionários, tipos de documento, upload e filiais), sempre com o usuário técnico, no mesmo modelo do `APIAterro`.
- O backend confere a sessão, o perfil e as filiais antes de repassar a chamada ao Protheus. O login do usuário vai no header `X-Portal-User`, só para o `console.log` do AppServer.

## Estrutura

| Pasta                   | O que é                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `src/`                  | Angular (telas)                                                    |
| `server/app.ts`         | Backend: rotas, login, usuários e repasse ao Protheus              |
| `server/perfis.ts`      | Permissões, perfil ADM (fixo) e leitura dos perfis criados na tela |
| `server/schema.ts`      | Tabelas do banco. São criadas sozinhas na primeira chamada         |
| `server/protheus.ts`    | Chamada ao REST do Protheus com o usuário técnico                  |
| `server/dev.ts`         | Servidor local do backend (`npm run api`)                          |
| `server/criar-admin.ts` | Cria o primeiro administrador (`npm run criar-admin`)              |
| `api/portal.ts`         | Entrada do backend na Vercel                                       |

## Rotas do backend (`/api/v1/...`)

| Método           | Rota                                                           | Quem pode                     | Vai ao Protheus?                                                                                     |
| ---------------- | -------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| POST             | `auth/login`                                                   | todos                         | não                                                                                                  |
| POST             | `auth/logout`                                                  | logado                        | não                                                                                                  |
| GET              | `auth/me`                                                      | logado                        | não                                                                                                  |
| POST             | `auth/senha`                                                   | logado                        | não                                                                                                  |
| GET / POST / PUT | `perfis`                                                       | `ADM_USUARIOS`                | não                                                                                                  |
| GET / POST / PUT | `usuarios`                                                     | `ADM_USUARIOS`                | não                                                                                                  |
| GET              | `filiais`                                                      | logado                        | sim; o backend filtra as filiais do usuário                                                          |
| GET              | `funcionarios`                                                 | `FUNC_VER` ou `DOC_VER`       | sim; restringe o filtro `filial`. Sem `FUNC_VER`, devolve só filial, matrícula, nome e situação      |
| GET              | `funcionario` (CPF, endereço e salário)                        | `FUNC_DADOS`                  | sim; confere a filial                                                                                |
| GET              | `holerites`, `holerite`                                        | `FUNC_HOLERITE`               | sim; confere a filial                                                                                |
| GET              | `tiposDocumento`                                               | logado                        | sim                                                                                                  |
| GET              | `documentos`                                                   | `DOC_VER`                     | sim; confere a filial e, sem `DOC_SENS`, tira os sensíveis                                           |
| GET              | `arquivo`                                                      | `DOC_VER`                     | sim; idem, e devolve o arquivo em bytes                                                              |
| POST             | `documentos`                                                   | `DOC_ANEXAR`                  | sim; o backend confere a filial do corpo                                                             |
| GET              | `compras/produtos`, `compras/armazens`, `compras/centrosCusto` | `SC_INCLUIR`                  | sim (`PortalCompras`); confere a filial                                                              |
| GET              | `compras/solicitacoes`, `compras/solicitacao`                  | `SC_VER` ou `SC_VER_PROPRIAS` | sim (`PortalCompras`); restringe às filiais do usuário e, com `SC_VER_PROPRIAS`, às SC que ele criou |
| POST             | `compras/solicitacoes`                                         | `SC_INCLUIR`                  | sim (`PortalCompras`); confere a filial e põe o nome do usuário logado como solicitante              |

Regras de segurança:

- a senha é guardada com hash scrypt e precisa ter 8 caracteres ou mais, com letras e números;
- o token vale 8 horas, e no banco fica só o SHA-256 dele;
- 5 senhas erradas seguidas bloqueiam o usuário até um administrador desbloquear;
- a senha criada pelo administrador é provisória, e a troca é obrigatória no primeiro acesso;
- inativar ou resetar a senha derruba as sessões abertas do usuário;
- o administrador não consegue inativar a si mesmo nem tirar o próprio perfil de administrador;
- os perfis ficam na tabela `portal_perfil`, e só o ADM cria ou altera. O perfil ADM é fixo no código. Uma mudança de permissão vale na chamada seguinte do usuário; o menu dele se atualiza ao recarregar a página.

A tabela `portal_auditoria` registra os logins, as trocas de senha, as mudanças no cadastro de usuários e quem listou, abriu ou anexou documentos de cada funcionário (`DOC_LISTOU`, `DOC_ABRIU`, `DOC_ANEXOU`), quem viu o cadastro (`FUNC_DADOS`), quem listou ou abriu holerites (`HOL_LISTOU`, `HOL_ABRIU`) e as solicitações de compra (`SC_INCLUIU`).

A tabela `portal_solicitacao` guarda quem criou cada SC pelo portal. É ela que define o que aparece para quem tem só `SC_VER_PROPRIAS` (as 200 mais novas).

## Telas

| Rota                                            | Quem vê                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| `/login`, `/trocar-senha`                       | todos / logado                                                              |
| `/` (início)                                    | logado                                                                      |
| `/funcionarios`                                 | `FUNC_VER` ou `DOC_VER` (lista reduzida); "Ver cadastro" exige `FUNC_DADOS` |
| `/funcionarios/:filial/:matricula` (documentos) | `DOC_VER`; anexar exige `DOC_ANEXAR`                                        |
| `/funcionarios/:filial/:matricula/holerites`    | `FUNC_HOLERITE`                                                             |
| `/solicitacao-compra`                           | `SC_INCLUIR`                                                                |
| `/solicitacoes-compra` (acompanhamento)         | `SC_VER` ou `SC_VER_PROPRIAS`                                               |
| `/usuarios` (cadastro de usuários)              | `ADM_USUARIOS`                                                              |
| `/usuarios/perfis`                              | `ADM_USUARIOS`                                                              |

O menu esconde o que o perfil não pode acessar, mas quem barra de verdade é o backend.
Para incluir um módulo novo, a rota vai em `src/app/app.routes.ts` (com `permissaoGuard`), o item de menu em `src/app/layout/shell.ts`, e a rota do backend em `server/app.ts`.

## Rodar local

```bash
cp .env.example .env.local     # preencher o Protheus (usuário técnico)
docker compose up -d           # PostgreSQL local na porta 5433
npm install
npm run criar-admin            # mostra a senha provisória do "admin"
npm run api                    # backend em http://localhost:3001 (deixe rodando)
npm start                      # em outro terminal: http://localhost:4200
```

## Subir na Vercel

1. Crie o projeto a partir do repositório. Se for este monorepo, use **Root Directory = `Portal Quebec/frontend`**. O `vercel.json` já define o build, a saída, o rewrite `/api/v1/*` → `api/portal.ts` e o fallback do SPA.
2. Crie o banco: na Vercel, **Storage → Marketplace → Neon (Postgres)**, ligado ao projeto. Isso cria a variável `DATABASE_URL`.
3. Em **Settings → Environment Variables**, cadastre `PROTHEUS_REST_URL`, `PROTHEUS_USER`, `PROTHEUS_PASSWORD` e `PROTHEUS_TENANT`.
   Cadastre também `ADMIN_SENHA_INICIAL` (Sensitive, só em Production), com 8 caracteres ou mais, letras e números.
4. Faça o deploy. Variáveis criadas ou alteradas depois dele só valem após um **Redeploy**.
5. Entre com `admin` e a senha de `ADMIN_SENHA_INICIAL`. Como o banco ainda não tem usuários, o portal cria o administrador nessa hora e pede a troca de senha.
6. Apague a variável `ADMIN_SENHA_INICIAL`. Depois do primeiro usuário ela não tem mais efeito. Cadastre os demais em **Usuários do portal**.

### Atenção no teste na Vercel

- A chamada Vercel → Protheus é **HTTP puro**: a senha do usuário técnico e os dados do DP trafegam sem criptografia até a AWS. Use o ambiente de teste do Protheus.
- A Vercel sai por IPs variáveis, então a porta 8086 precisa continuar aberta para a internet.
- O corpo de uma requisição a uma função da Vercel vai até **4,5 MB**: o portal aceita arquivos de até 3 MB (`MAX_ARQUIVO` em `src/app/pages/documentos/arquivo.ts`) e reduz as fotos antes de enviar. A resposta tem o mesmo limite: anexo maior que 4,4 MB incluído pelo Protheus não abre no portal.

## Identidade visual

- `src/styles/_tokens.scss`: cores, raios, sombra e fonte da marca (variáveis `--pq-*`). Mude aqui primeiro.
- `src/styles/_po-ui.scss`: aplica os tokens na PO UI e define `.pq-cartao`, `.pq-erro` e `.pq-botao-campo`.
- `public/marca/`: logo e símbolo. O logo tem só 150x50 px; não amplie. Se a empresa tiver o vetor (SVG), substitua.
- O limão `--pq-limao` é para fundo e destaque. Não use em texto sobre branco (contraste baixo).
