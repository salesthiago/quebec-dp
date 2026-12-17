/**
 * Banco do Portal Quebec (PostgreSQL). Os usuários do portal ficam aqui, fora do Protheus.
 * O backend aplica este script sozinho na primeira chamada (tudo é IF NOT EXISTS).
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS portal_usuario (
  login          VARCHAR(25)  PRIMARY KEY,
  nome           VARCHAR(60)  NOT NULL,
  email          VARCHAR(80)  NOT NULL DEFAULT '',
  perfil         VARCHAR(10)  NOT NULL,
  todas_filiais  BOOLEAN      NOT NULL DEFAULT FALSE,
  filiais        TEXT[]       NOT NULL DEFAULT '{}',
  senha_hash     TEXT         NOT NULL,
  ativo          BOOLEAN      NOT NULL DEFAULT TRUE,
  trocar_senha   BOOLEAN      NOT NULL DEFAULT TRUE,
  tentativas     SMALLINT     NOT NULL DEFAULT 0,
  ultimo_acesso  TIMESTAMPTZ,
  criado_em      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  criado_por     VARCHAR(25)  NOT NULL DEFAULT ''
);

-- Só o SHA-256 do token fica gravado: quem lê a tabela não consegue usar as sessões.
CREATE TABLE IF NOT EXISTS portal_sessao (
  token_hash  CHAR(64)     PRIMARY KEY,
  login       VARCHAR(25)  NOT NULL REFERENCES portal_usuario (login) ON DELETE CASCADE,
  expira_em   TIMESTAMPTZ  NOT NULL,
  ip          VARCHAR(45)  NOT NULL DEFAULT '',
  criado_em   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS portal_sessao_login ON portal_sessao (login);

-- Perfis criados na tela. O ADM é fixo no código (server/perfis.ts).
CREATE SEQUENCE IF NOT EXISTS portal_perfil_seq;
CREATE TABLE IF NOT EXISTS portal_perfil (
  codigo        VARCHAR(10)  PRIMARY KEY,
  descricao     VARCHAR(60)  NOT NULL,
  permissoes    TEXT[]       NOT NULL DEFAULT '{}',
  alterado_em   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  alterado_por  VARCHAR(25)  NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS portal_perfil_descricao ON portal_perfil (LOWER(descricao));
-- O DP existia antes da tela de perfis, e há usuários nele
INSERT INTO portal_perfil (codigo, descricao, permissoes)
VALUES ('DP', 'Departamento Pessoal', '{FUNC_VER,DOC_VER,DOC_SENS,DOC_ANEXAR,SC_INCLUIR}')
ON CONFLICT DO NOTHING;

-- Auditoria do portal: login, senha, cadastro de usuários e de perfis, documentos
-- (DOC_LISTOU, DOC_ABRIU, DOC_ANEXOU), cadastro (FUNC_DADOS) e holerites
-- (HOL_LISTOU, HOL_ABRIU) de funcionários, com alvo = filial/matrícula, e
-- solicitações de compra (SC_INCLUIU, com alvo = filial/número).
CREATE TABLE IF NOT EXISTS portal_auditoria (
  id       BIGSERIAL    PRIMARY KEY,
  data     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  usuario  VARCHAR(25)  NOT NULL,
  acao     VARCHAR(20)  NOT NULL,
  alvo     VARCHAR(25)  NOT NULL DEFAULT '',
  ip       VARCHAR(45)  NOT NULL DEFAULT '',
  detalhe  TEXT         NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS portal_auditoria_data ON portal_auditoria (data);

-- Quem criou cada solicitação de compra pelo portal: no Protheus fica só o nome, que
-- pode se repetir ou mudar. É o que vale para a permissão SC_VER_PROPRIAS.
CREATE TABLE IF NOT EXISTS portal_solicitacao (
  filial     VARCHAR(12)  NOT NULL,
  numero     VARCHAR(12)  NOT NULL,
  login      VARCHAR(25)  NOT NULL,
  criado_em  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  PRIMARY KEY (filial, numero)
);
CREATE INDEX IF NOT EXISTS portal_solicitacao_login ON portal_solicitacao (login, criado_em);
-- As incluídas antes desta tabela só estão na auditoria
INSERT INTO portal_solicitacao (filial, numero, login, criado_em)
SELECT DISTINCT ON (alvo) split_part(alvo, '/', 1), split_part(alvo, '/', 2), usuario, data
  FROM portal_auditoria WHERE acao = 'SC_INCLUIU' ORDER BY alvo, id DESC
ON CONFLICT DO NOTHING;
`;
