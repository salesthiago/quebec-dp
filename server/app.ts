/**
 * Backend do Portal Quebec. Uma única entrada, `tratar(request)`, usada:
 *  - na Vercel, pela função api/portal.ts (rewrite /api/v1/* no vercel.json);
 *  - local, pelo server/dev.ts.
 *
 * Usuários, senhas, sessões e perfis ficam no banco do portal (PostgreSQL).
 * O Protheus só recebe as chamadas do DP, com o usuário técnico (modelo APIAterro).
 */
import { sql } from './db.js';
import {
  PERFIL_ADM,
  Perfil,
  Permissao,
  buscarPerfil,
  listarPerfis,
  validarPermissoes,
} from './perfis.js';
import { ProtheusIndisponivel, RespostaProtheus, chamarProtheus } from './protheus.js';
import {
  conferirSenha,
  hashParaLoginInexistente,
  hashSenha,
  novoToken,
  sha256,
  validarSenha,
} from './senha.js';

const MAX_TENTATIVAS = 5;
const HORAS_SESSAO = 8;
const MAX_CORPO = 15 * 1024 * 1024; // upload de até 10 MB em Base64
const LOGIN_VALIDO = /^[a-z0-9._-]{3,25}$/;
/** A Vercel recusa respostas de função acima de 4,5 MB. */
const MAX_RESPOSTA_VERCEL = 4_400_000;
/** Só estes abrem no navegador; o resto baixa (um HTML anexado não pode executar no portal). */
const TIPOS_VISUALIZAVEIS: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};
/** "Ver somente as próprias": quantas, das mais novas, vão no filtro do Protheus (tamanho da URL). */
const MAX_SC_PROPRIAS = 200;
const FILIAL_VALIDA = /^[A-Za-z0-9]{1,12}$/;

interface UsuarioDb {
  login: string;
  nome: string;
  email: string;
  perfil: string;
  todas_filiais: boolean;
  filiais: string[];
  senha_hash: string;
  ativo: boolean;
  trocar_senha: boolean;
  tentativas: number;
  ultimo_acesso: Date | null;
}

/** Usuário da sessão, já com as permissões do perfil. */
interface UsuarioLogado extends UsuarioDb {
  permissoes: Permissao[];
}

interface Contexto {
  request: Request;
  url: URL;
  ip: string;
}

class ErroHttp extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

export async function tratar(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rota = (url.searchParams.get('rota') ?? url.pathname.replace(/^\/api\/v1\/?/, '')).replace(
    /\/+$/,
    '',
  );
  url.searchParams.delete('rota');
  const ctx: Contexto = { request, url, ip: ipDe(request) };

  try {
    switch (`${request.method} ${rota}`) {
      case 'POST auth/login':
        return await login(ctx);
      case 'POST auth/logout':
        return await logout(ctx);
      case 'GET auth/me':
        return json(200, await publico(await sessao(ctx, true)));
      case 'POST auth/senha':
        return await trocarSenha(ctx);

      case 'GET perfis':
        return await perfis(ctx);
      case 'POST perfis':
        return await incluirPerfil(ctx);
      case 'PUT perfis':
        return await alterarPerfil(ctx);
      case 'GET usuarios':
        return await listarUsuarios(ctx);
      case 'POST usuarios':
        return await incluirUsuario(ctx);
      case 'PUT usuarios':
        return await alterarUsuario(ctx);

      case 'GET filiais':
        return await filiais(ctx);
      case 'GET funcionarios':
        return await funcionarios(ctx);
      case 'GET funcionario':
        return await cadastro(ctx);
      case 'GET holerites':
        return await holerites(ctx);
      case 'GET holerite':
        return await holerite(ctx);
      case 'GET tiposDocumento':
        return await tiposDocumento(ctx);
      case 'GET documentos':
        return await documentos(ctx);
      case 'GET arquivo':
        return await arquivo(ctx);
      case 'POST documentos':
        return await incluirDocumento(ctx);

      case 'GET compras/produtos':
        return await consultaCompras(ctx, 'produtos');
      case 'GET compras/armazens':
        return await consultaCompras(ctx, 'armazens');
      case 'GET compras/centrosCusto':
        return await consultaCompras(ctx, 'centrosCusto');
      case 'GET compras/solicitacoes':
        return await listarSolicitacoes(ctx);
      case 'GET compras/solicitacao':
        return await detalharSolicitacao(ctx);
      case 'POST compras/solicitacoes':
        return await incluirSolicitacao(ctx);
    }
    return falha(404, 'Rota não encontrada');
  } catch (e) {
    if (e instanceof ErroHttp || e instanceof ProtheusIndisponivel) {
      return falha(e.status, e.message);
    }
    console.error('[portal] erro em', request.method, rota, e);
    return falha(500, 'Erro interno do portal');
  }
}

// ---------------------------------------------------------------------------
// Autenticação
// ---------------------------------------------------------------------------

async function login(ctx: Contexto): Promise<Response> {
  const corpo = await lerJson(ctx.request);
  const login = texto(corpo['login']).toLowerCase();
  const senha = typeof corpo['senha'] === 'string' ? corpo['senha'] : '';
  if (!login || !senha) throw new ErroHttp(400, 'Informe login e senha');

  const achados = await sql<UsuarioDb>('SELECT * FROM portal_usuario WHERE login = $1', [login]);
  const u: UsuarioDb | undefined = achados[0] ?? (await criarPrimeiroAdmin(login, senha, ctx.ip));
  const invalido = 'Login ou senha inválidos';

  if (!u) {
    await conferirSenha(senha, await hashParaLoginInexistente()); // mesmo tempo de resposta
    await auditar(login.slice(0, 25), 'LOGIN_ERRO', '', ctx.ip, 'login inexistente');
    throw new ErroHttp(401, invalido);
  }
  if (!u.ativo) {
    await auditar(u.login, 'LOGIN_ERRO', '', ctx.ip, 'usuário inativo');
    throw new ErroHttp(401, 'Usuário inativo. Procure o administrador do portal');
  }
  if (u.tentativas >= MAX_TENTATIVAS) {
    await auditar(u.login, 'LOGIN_ERRO', '', ctx.ip, 'usuário bloqueado');
    throw new ErroHttp(
      401,
      'Usuário bloqueado por excesso de tentativas. Procure o administrador do portal',
    );
  }
  if (!(await conferirSenha(senha, u.senha_hash))) {
    const [r] = await sql<{ tentativas: number }>(
      'UPDATE portal_usuario SET tentativas = tentativas + 1 WHERE login = $1 RETURNING tentativas',
      [u.login],
    );
    await auditar(u.login, 'LOGIN_ERRO', '', ctx.ip, `senha incorreta (${r.tentativas})`);
    throw new ErroHttp(
      401,
      r.tentativas >= MAX_TENTATIVAS
        ? 'Senha incorreta. O usuário foi bloqueado; procure o administrador do portal'
        : invalido,
    );
  }

  const token = novoToken();
  const [{ expira_em }] = await sql<{ expira_em: Date }>(
    `INSERT INTO portal_sessao (token_hash, login, expira_em, ip)
     VALUES ($1, $2, NOW() + make_interval(hours => $3), $4) RETURNING expira_em`,
    [sha256(token), u.login, HORAS_SESSAO, ctx.ip],
  );
  const [atual] = await sql<UsuarioDb>(
    'UPDATE portal_usuario SET tentativas = 0, ultimo_acesso = NOW() WHERE login = $1 RETURNING *',
    [u.login],
  );
  // limpeza das sessões vencidas desse usuário
  await sql('DELETE FROM portal_sessao WHERE login = $1 AND expira_em < NOW()', [u.login]);
  await auditar(u.login, 'LOGIN', '', ctx.ip, '');

  return json(200, { token, expiraEm: expira_em.toISOString(), usuario: await publico(atual) });
}

/**
 * Cria o primeiro administrador sem acesso direto ao banco: com a variável
 * ADMIN_SENHA_INICIAL definida e NENHUM usuário cadastrado, o login "admin" com
 * essa senha cria o usuário. A senha é provisória (troca obrigatória). Depois do
 * primeiro usuário, a variável não tem mais efeito e deve ser apagada.
 */
async function criarPrimeiroAdmin(
  login: string,
  senha: string,
  ip: string,
): Promise<UsuarioDb | undefined> {
  const inicial = process.env['ADMIN_SENHA_INICIAL'] ?? '';
  if (login !== 'admin' || !inicial) return undefined;
  const problema = validarSenha(inicial, login);
  if (problema) {
    console.error('[portal] ADMIN_SENHA_INICIAL ignorada:', problema);
    return undefined;
  }
  if (sha256(senha) !== sha256(inicial)) return undefined;

  const [criado] = await sql<UsuarioDb>(
    `INSERT INTO portal_usuario (login, nome, perfil, todas_filiais, senha_hash, trocar_senha, criado_por)
     SELECT 'admin', 'Administrador do Portal', 'ADM', TRUE, $1, TRUE, 'ADMIN_SENHA_INICIAL'
      WHERE NOT EXISTS (SELECT 1 FROM portal_usuario)
     ON CONFLICT (login) DO NOTHING RETURNING *`,
    [await hashSenha(inicial)],
  );
  if (criado) await auditar('admin', 'USR_INCLUIU', 'admin', ip, 'primeiro administrador');
  return criado;
}

async function logout(ctx: Contexto): Promise<Response> {
  const token = ctx.request.headers.get('x-portal-token');
  if (token) {
    const apagadas = await sql<{ login: string }>(
      'DELETE FROM portal_sessao WHERE token_hash = $1 RETURNING login',
      [sha256(token)],
    );
    if (apagadas[0]) await auditar(apagadas[0].login, 'LOGOUT', '', ctx.ip, '');
  }
  return json(200, { message: 'Sessão encerrada' });
}

/**
 * Confere o token (header X-Portal-Token) e devolve o usuário.
 * permitirTroca: liberado mesmo com a senha provisória pendente (rotas /auth).
 */
async function sessao(
  ctx: Contexto,
  permitirTroca: boolean,
  permissao?: Permissao,
): Promise<UsuarioLogado> {
  const token = ctx.request.headers.get('x-portal-token');
  if (!token || token.length > 100) throw new ErroHttp(401, 'Faça login no portal');

  const [u] = await sql<UsuarioDb>(
    `SELECT u.* FROM portal_sessao s JOIN portal_usuario u ON u.login = s.login
      WHERE s.token_hash = $1 AND s.expira_em > NOW()`,
    [sha256(token)],
  );
  if (!u) throw new ErroHttp(401, 'Sessão expirada ou inválida. Faça login novamente');
  if (!u.ativo || u.tentativas >= MAX_TENTATIVAS) {
    throw new ErroHttp(401, 'Usuário inativo ou bloqueado');
  }
  if (u.trocar_senha && !permitirTroca) {
    throw new ErroHttp(403, 'Troque a senha provisória antes de continuar');
  }
  const permissoes = (await buscarPerfil(u.perfil))?.permissoes ?? [];
  if (permissao && !permissoes.includes(permissao)) {
    throw new ErroHttp(403, 'Seu perfil não tem permissão para esta operação');
  }
  return { ...u, permissoes };
}

async function trocarSenha(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, true);
  const corpo = await lerJson(ctx.request);
  const atual = typeof corpo['senhaAtual'] === 'string' ? corpo['senhaAtual'] : '';
  const nova = typeof corpo['novaSenha'] === 'string' ? corpo['novaSenha'] : '';

  if (!(await conferirSenha(atual, u.senha_hash))) throw new ErroHttp(400, 'Senha atual incorreta');
  const problema = validarSenha(nova, u.login);
  if (problema) throw new ErroHttp(400, problema);
  if (nova === atual) throw new ErroHttp(400, 'A nova senha deve ser diferente da atual');

  const [atualizado] = await sql<UsuarioDb>(
    'UPDATE portal_usuario SET senha_hash = $2, trocar_senha = FALSE WHERE login = $1 RETURNING *',
    [u.login, await hashSenha(nova)],
  );
  // derruba as outras sessões do usuário (fica só a atual)
  await sql('DELETE FROM portal_sessao WHERE login = $1 AND token_hash <> $2', [
    u.login,
    sha256(ctx.request.headers.get('x-portal-token') ?? ''),
  ]);
  await auditar(u.login, 'SENHA', u.login, ctx.ip, 'troca da própria senha');

  return json(200, { message: 'Senha alterada com sucesso', usuario: await publico(atualizado) });
}

// ---------------------------------------------------------------------------
// Usuários do portal (ADM_USUARIOS)
// ---------------------------------------------------------------------------

async function listarUsuarios(ctx: Contexto): Promise<Response> {
  await sessao(ctx, false, 'ADM_USUARIOS');
  const lista = await sql<UsuarioDb>('SELECT * FROM portal_usuario ORDER BY login');
  const todos = await listarPerfis();
  const items = lista.map((u) =>
    paraFront(
      u,
      todos.find((p) => p.codigo === u.perfil),
    ),
  );
  return json(200, { items, hasNext: false });
}

async function incluirUsuario(ctx: Contexto): Promise<Response> {
  const adm = await sessao(ctx, false, 'ADM_USUARIOS');
  const c = await lerJson(ctx.request);

  const login = texto(c['login']).toLowerCase();
  const nome = texto(c['nome']);
  const email = texto(c['email']).toLowerCase();
  const codPerfil = texto(c['perfil']).toUpperCase();
  const senha = typeof c['senha'] === 'string' ? c['senha'] : '';
  const { todas, lista } = lerFiliais(c);

  if (!LOGIN_VALIDO.test(login)) {
    throw new ErroHttp(
      400,
      'Login inválido: use de 3 a 25 caracteres (letras minúsculas, números, ponto, hífen ou sublinhado)',
    );
  }
  await validarDados(nome, email, codPerfil);
  const problemaSenha = validarSenha(senha, login);
  if (problemaSenha) throw new ErroHttp(400, problemaSenha);

  const inseridos = await sql<UsuarioDb>(
    `INSERT INTO portal_usuario
       (login, nome, email, perfil, todas_filiais, filiais, senha_hash, ativo, trocar_senha, criado_por)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9)
     ON CONFLICT (login) DO NOTHING
     RETURNING *`,
    [
      login,
      nome,
      email,
      codPerfil,
      todas,
      lista,
      await hashSenha(senha),
      c['ativo'] !== false,
      adm.login,
    ],
  );
  if (!inseridos[0]) throw new ErroHttp(409, `Já existe um usuário com o login ${login}`);

  await auditar(
    adm.login,
    'USR_INCLUIU',
    login,
    ctx.ip,
    `perfil=${codPerfil} filiais=${todas ? '*' : lista.join(',')}`,
  );
  return json(200, await publico(inseridos[0]));
}

async function alterarUsuario(ctx: Contexto): Promise<Response> {
  const adm = await sessao(ctx, false, 'ADM_USUARIOS');
  const c = await lerJson(ctx.request);
  const login = texto(c['login']).toLowerCase();

  const [u] = await sql<UsuarioDb>('SELECT * FROM portal_usuario WHERE login = $1', [login]);
  if (!u) throw new ErroHttp(404, `Usuário não encontrado: ${login}`);

  const nome = typeof c['nome'] === 'string' ? c['nome'].trim() : u.nome;
  const email = typeof c['email'] === 'string' ? c['email'].trim().toLowerCase() : u.email;
  const codPerfil = typeof c['perfil'] === 'string' ? c['perfil'].trim().toUpperCase() : u.perfil;
  const ativo = typeof c['ativo'] === 'boolean' ? c['ativo'] : u.ativo;
  const senha = typeof c['senha'] === 'string' ? c['senha'] : '';
  const mudaFiliais = typeof c['todasFiliais'] === 'boolean' || Array.isArray(c['filiais']);
  const filiaisNovas = mudaFiliais ? lerFiliais(c) : { todas: u.todas_filiais, lista: u.filiais };

  await validarDados(nome, email, codPerfil);
  if (senha) {
    const problema = validarSenha(senha, login);
    if (problema) throw new ErroHttp(400, problema);
  }
  // o administrador não pode se trancar fora do portal
  if (login === adm.login) {
    if (!ativo) throw new ErroHttp(400, 'Você não pode inativar o seu próprio usuário');
    if (codPerfil !== PERFIL_ADM.codigo) {
      throw new ErroHttp(
        400,
        'Você não pode tirar do seu próprio usuário o perfil de administrador',
      );
    }
  }

  const desbloquear = c['desbloquear'] === true;
  const novoHash = senha ? await hashSenha(senha) : null;
  const [atualizado] = await sql<UsuarioDb>(
    `UPDATE portal_usuario SET
       nome = $2, email = $3, perfil = $4, todas_filiais = $5, filiais = $6, ativo = $7,
       senha_hash   = COALESCE($8, senha_hash),
       trocar_senha = CASE WHEN $8::text IS NULL THEN trocar_senha ELSE TRUE END,
       tentativas   = CASE WHEN $8::text IS NOT NULL OR $9 THEN 0 ELSE tentativas END
     WHERE login = $1 RETURNING *`,
    [
      login,
      nome,
      email,
      codPerfil,
      filiaisNovas.todas,
      filiaisNovas.lista,
      ativo,
      novoHash,
      desbloquear,
    ],
  );

  // inativar ou resetar a senha derruba as sessões abertas
  if (!ativo || novoHash) {
    await sql('DELETE FROM portal_sessao WHERE login = $1', [login]);
  }

  const mudancas = [
    codPerfil !== u.perfil ? `perfil=${codPerfil}` : '',
    mudaFiliais ? `filiais=${filiaisNovas.todas ? '*' : filiaisNovas.lista.join(',')}` : '',
    ativo !== u.ativo ? (ativo ? 'ativou' : 'inativou') : '',
    novoHash ? 'resetou senha' : '',
    desbloquear && u.tentativas > 0 ? 'desbloqueou' : '',
  ].filter(Boolean);
  await auditar(adm.login, 'USR_ALTEROU', login, ctx.ip, mudancas.join(' '));

  return json(200, await publico(atualizado));
}

async function validarDados(nome: string, email: string, codPerfil: string): Promise<void> {
  if (!nome) throw new ErroHttp(400, 'Informe o nome');
  if (nome.length > 60) throw new ErroHttp(400, 'O nome pode ter no máximo 60 caracteres');
  if (email && (email.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new ErroHttp(400, 'E-mail inválido');
  }
  if (!(await buscarPerfil(codPerfil))) throw new ErroHttp(400, `Perfil inválido: ${codPerfil}`);
}

function lerFiliais(c: Record<string, unknown>): { todas: boolean; lista: string[] } {
  if (c['todasFiliais'] === true) return { todas: true, lista: [] };
  const bruto = Array.isArray(c['filiais']) ? c['filiais'] : [];
  const lista = [...new Set(bruto.map((f) => String(f).trim()))].filter(Boolean);
  if (!lista.length) throw new ErroHttp(400, 'Escolha as filiais ou marque acesso a todas');
  const invalida = lista.find((f) => !FILIAL_VALIDA.test(f));
  if (invalida) throw new ErroHttp(400, `Filial inválida: ${invalida}`);
  return { todas: false, lista };
}

// ---------------------------------------------------------------------------
// Perfis (só o ADM cria e altera)
// ---------------------------------------------------------------------------

async function perfis(ctx: Contexto): Promise<Response> {
  await sessao(ctx, false, 'ADM_USUARIOS');
  const contagem = await sql<{ perfil: string; total: number }>(
    'SELECT perfil, COUNT(*)::int AS total FROM portal_usuario GROUP BY perfil',
  );
  const items = (await listarPerfis()).map((p) => ({
    ...p,
    fixo: p.codigo === PERFIL_ADM.codigo,
    usuarios: contagem.find((c) => c.perfil === p.codigo)?.total ?? 0,
  }));
  return json(200, { items, hasNext: false });
}

async function incluirPerfil(ctx: Contexto): Promise<Response> {
  const adm = await sessao(ctx, false, 'ADM_USUARIOS');
  const { descricao, permissoes } = lerPerfil(await lerJson(ctx.request));
  const [criado] = await comNomeUnico(
    sql<Perfil>(
      `INSERT INTO portal_perfil (codigo, descricao, permissoes, alterado_por)
       VALUES ('P' || nextval('portal_perfil_seq'), $1, $2, $3)
       RETURNING codigo, descricao, permissoes`,
      [descricao, permissoes, adm.login],
    ),
  );
  await auditar(
    adm.login,
    'PRF_INCLUIU',
    criado.codigo,
    ctx.ip,
    `${descricao}: ${permissoes.join(',')}`,
  );
  return json(200, criado);
}

/** Vale na hora: as permissões são lidas do banco a cada chamada. */
async function alterarPerfil(ctx: Contexto): Promise<Response> {
  const adm = await sessao(ctx, false, 'ADM_USUARIOS');
  const c = await lerJson(ctx.request);
  const codigo = texto(c['codigo']);
  if (codigo === PERFIL_ADM.codigo) {
    throw new ErroHttp(400, 'O perfil de administrador não pode ser alterado');
  }
  const { descricao, permissoes } = lerPerfil(c);
  const [alterado] = await comNomeUnico(
    sql<Perfil>(
      `UPDATE portal_perfil
          SET descricao = $2, permissoes = $3, alterado_em = NOW(), alterado_por = $4
        WHERE codigo = $1 RETURNING codigo, descricao, permissoes`,
      [codigo, descricao, permissoes, adm.login],
    ),
  );
  if (!alterado) throw new ErroHttp(404, 'Perfil não encontrado');
  await auditar(adm.login, 'PRF_ALTEROU', codigo, ctx.ip, `${descricao}: ${permissoes.join(',')}`);
  return json(200, alterado);
}

function lerPerfil(c: Record<string, unknown>): { descricao: string; permissoes: Permissao[] } {
  const descricao = texto(c['descricao']);
  if (!descricao) throw new ErroHttp(400, 'Informe o nome do perfil');
  if (descricao.length > 60) throw new ErroHttp(400, 'O nome pode ter no máximo 60 caracteres');
  if (descricao.toLowerCase() === PERFIL_ADM.descricao.toLowerCase()) {
    throw new ErroHttp(409, 'Já existe um perfil com esse nome');
  }
  const r = validarPermissoes(c['permissoes']);
  if ('problema' in r) throw new ErroHttp(400, r.problema);
  return { descricao, permissoes: r.lista };
}

/** Troca o erro de chave duplicada do Postgres (23505) por uma mensagem clara. */
async function comNomeUnico<T>(gravacao: Promise<T>): Promise<T> {
  try {
    return await gravacao;
  } catch (e) {
    if ((e as { code?: string }).code === '23505') {
      throw new ErroHttp(409, 'Já existe um perfil com esse nome');
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Departamento Pessoal: repassa ao Protheus conferindo perfil e filiais
// ---------------------------------------------------------------------------

async function filiais(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false);
  const r = await chamarProtheus('GET', 'filiais', { usuario: u.login, ip: ctx.ip });
  if (r.status !== 200 || u.todas_filiais) return repassar(r);

  const dados = JSON.parse(new TextDecoder().decode(r.corpo)) as { items: { codigo: string }[] };
  const items = dados.items.filter((f) => u.filiais.includes(f.codigo));
  return json(200, { items, hasNext: false });
}

/**
 * Lista de funcionários. Quem só cuida dos anexos (DOC_VER sem FUNC_VER) recebe o
 * mínimo para achar a pessoa: filial, matrícula, nome e situação.
 */
async function funcionarios(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false);
  const completo = u.permissoes.includes('FUNC_VER');
  if (!completo && !u.permissoes.includes('DOC_VER')) {
    throw new ErroHttp(403, 'Seu perfil não tem permissão para esta operação');
  }
  const query = new URLSearchParams(ctx.url.searchParams);
  // filtrar por um dado que a pessoa não vê também o revelaria
  if (!completo) {
    for (const p of [...query.keys()]) {
      if (!['filial', 'busca', 'situacao', 'page', 'pageSize'].includes(p)) query.delete(p);
    }
  }

  if (!u.todas_filiais) {
    const pedidas = (query.get('filial') ?? '')
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean);
    const liberadas = pedidas.length ? pedidas.filter((f) => u.filiais.includes(f)) : u.filiais;
    if (!liberadas.length) {
      return json(200, { items: [], hasNext: false, total: 0, page: 1, pageSize: 0 });
    }
    query.set('filial', liberadas.join(','));
  }

  const r = await chamarProtheus('GET', 'funcionarios', { query, usuario: u.login, ip: ctx.ip });
  if (completo || r.status !== 200) return repassar(r);

  const dados = JSON.parse(new TextDecoder().decode(r.corpo)) as {
    items: Record<string, unknown>[];
  };
  const items = dados.items.map(({ filial, nomeFilial, matricula, nome, situacao }) => ({
    filial,
    nomeFilial,
    matricula,
    nome,
    situacao,
  }));
  return json(200, { ...dados, items });
}

/** CPF, endereço e salário. Quem viu o cadastro de quem fica na auditoria (LGPD). */
async function cadastro(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'FUNC_DADOS');
  const query = queryFuncionario(ctx, u);
  const r = await chamarProtheus('GET', 'funcionario', { query, usuario: u.login, ip: ctx.ip });
  if (r.status === 200) await auditar(u.login, 'FUNC_DADOS', alvoDe(query), ctx.ip, '');
  return repassar(r);
}

async function holerites(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'FUNC_HOLERITE');
  const query = queryFuncionario(ctx, u);
  const r = await chamarProtheus('GET', 'holerites', { query, usuario: u.login, ip: ctx.ip });
  if (r.status === 200) await auditar(u.login, 'HOL_LISTOU', alvoDe(query), ctx.ip, '');
  return repassar(r);
}

async function holerite(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'FUNC_HOLERITE');
  const query = queryFuncionario(ctx, u);
  const competencia = texto(ctx.url.searchParams.get('competencia'));
  const roteiro = texto(ctx.url.searchParams.get('roteiro'));
  const semana = texto(ctx.url.searchParams.get('semana'));
  if (!/^\d{6}$/.test(competencia) || !roteiro) {
    throw new ErroHttp(400, 'Informe a competência e o roteiro');
  }
  query.set('compet', competencia);
  query.set('roteiro', roteiro);
  if (semana) query.set('semana', semana);
  const r = await chamarProtheus('GET', 'holerite', { query, usuario: u.login, ip: ctx.ip });
  if (r.status === 200) {
    const detalhe = [competencia, roteiro, semana].filter(Boolean).join(' ');
    await auditar(u.login, 'HOL_ABRIU', alvoDe(query), ctx.ip, detalhe);
  }
  return repassar(r);
}

async function tiposDocumento(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false);
  return repassar(await chamarProtheus('GET', 'tiposDocumento', { usuario: u.login, ip: ctx.ip }));
}

/** Parâmetros do funcionário, já conferidos com as filiais do usuário. */
function queryFuncionario(ctx: Contexto, u: UsuarioLogado): URLSearchParams {
  const filial = texto(ctx.url.searchParams.get('filial'));
  const matricula = texto(ctx.url.searchParams.get('matricula'));
  if (!filial || !matricula) throw new ErroHttp(400, 'Informe filial e matrícula');
  exigirFilial(u, filial);
  const query = new URLSearchParams({ filial, matricula });
  if (!u.permissoes.includes('DOC_SENS')) query.set('sensivel', 'N');
  return query;
}

/** Funcionário, na auditoria: filial/matrícula. */
function alvoDe(query: URLSearchParams): string {
  return `${query.get('filial')}/${query.get('matricula')}`;
}

function exigirFilial(u: UsuarioDb, filial: string): void {
  if (!u.todas_filiais && !u.filiais.includes(filial)) {
    throw new ErroHttp(403, `Seu usuário não tem acesso à filial ${filial}`);
  }
}

async function documentos(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'DOC_VER');
  const query = queryFuncionario(ctx, u);
  const r = await chamarProtheus('GET', 'documentos', { query, usuario: u.login, ip: ctx.ip });
  if (r.status === 200) await auditar(u.login, 'DOC_LISTOU', alvoDe(query), ctx.ip, '');
  return repassar(r);
}

/** O Protheus devolve o arquivo em Base64; o navegador recebe os bytes. */
async function arquivo(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'DOC_VER');
  const query = queryFuncionario(ctx, u);
  const objeto = texto(ctx.url.searchParams.get('objeto'));
  if (!objeto) throw new ErroHttp(400, 'Informe o documento');
  query.set('objeto', objeto);

  const r = await chamarProtheus('GET', 'arquivo', { query, usuario: u.login, ip: ctx.ip });
  if (r.status !== 200) return repassar(r);

  const dados = JSON.parse(new TextDecoder().decode(r.corpo)) as {
    nomeArquivo: string;
    conteudo: string;
  };
  const bytes = Buffer.from(dados.conteudo, 'base64');
  if (process.env['VERCEL'] && bytes.length > MAX_RESPOSTA_VERCEL) {
    throw new ErroHttp(413, 'Arquivo grande demais para abrir pelo portal. Abra pelo Protheus');
  }
  await auditar(
    u.login,
    'DOC_ABRIU',
    alvoDe(query),
    ctx.ip,
    `objeto ${objeto} ${dados.nomeArquivo}`,
  );
  const tipo = TIPOS_VISUALIZAVEIS[dados.nomeArquivo.split('.').pop()?.toLowerCase() ?? ''];
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': tipo ?? 'application/octet-stream',
      'Content-Disposition': `${tipo ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(dados.nomeArquivo)}`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function incluirDocumento(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'DOC_ANEXAR');
  const bruto = await lerTexto(ctx.request);
  let corpo: Record<string, unknown>;
  try {
    corpo = JSON.parse(bruto) as Record<string, unknown>;
  } catch {
    throw new ErroHttp(400, 'JSON inválido');
  }
  const filial = texto(corpo?.['filial']);
  exigirFilial(u, filial);
  const r = await chamarProtheus('POST', 'documentos', {
    corpo: bruto,
    usuario: u.login,
    ip: ctx.ip,
  });
  if (r.status === 200) {
    const { codigoObjeto } = JSON.parse(new TextDecoder().decode(r.corpo)) as {
      codigoObjeto?: string;
    };
    await auditar(
      u.login,
      'DOC_ANEXOU',
      `${filial}/${texto(corpo['matricula'])}`,
      ctx.ip,
      `objeto ${codigoObjeto ?? '?'} ${texto(corpo['tipo'])} ${texto(corpo['nomeArquivo'])}`,
    );
  }
  return repassar(r);
}

// ---------------------------------------------------------------------------
// Compras
// ---------------------------------------------------------------------------

/** Produtos, armazéns e centros de custo, sempre na filial da solicitação. */
async function consultaCompras(ctx: Contexto, rota: string): Promise<Response> {
  const u = await sessao(ctx, false, 'SC_INCLUIR');
  const filial = texto(ctx.url.searchParams.get('filial'));
  if (!filial) throw new ErroHttp(400, 'Informe a filial');
  exigirFilial(u, filial);
  const query = new URLSearchParams({ filial });
  const busca = texto(ctx.url.searchParams.get('busca'));
  if (busca) query.set('busca', busca);
  return repassar(
    await chamarProtheus('GET', rota, {
      servico: 'PortalCompras',
      query,
      usuario: u.login,
      ip: ctx.ip,
    }),
  );
}

async function incluirSolicitacao(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, false, 'SC_INCLUIR');
  const corpo = await lerJson(ctx.request);
  const filial = texto(corpo['filial']);
  if (!filial) throw new ErroHttp(400, 'Informe a filial');
  exigirFilial(u, filial);

  const r = await chamarProtheus('POST', 'solicitacoes', {
    servico: 'PortalCompras',
    // O solicitante vem da sessão; o que o navegador mandar é ignorado
    corpo: JSON.stringify({ filial, solicitante: u.nome, itens: corpo['itens'] }),
    usuario: u.login,
    ip: ctx.ip,
  });
  if (r.status === 200) {
    const { numero, itens } = JSON.parse(new TextDecoder().decode(r.corpo)) as {
      numero: string;
      itens: number;
    };
    await auditar(u.login, 'SC_INCLUIU', `${filial}/${numero}`, ctx.ip, `${itens} item(ns)`);
    try {
      // O Protheus reaproveita o número da última SC excluída: vale quem criou por último
      await sql(
        `INSERT INTO portal_solicitacao (filial, numero, login) VALUES ($1, $2, $3)
         ON CONFLICT (filial, numero) DO UPDATE SET login = EXCLUDED.login, criado_em = NOW()`,
        [filial, numero, u.login],
      );
    } catch (e) {
      // a SC já existe no Protheus: erro aqui não pode parecer que ela falhou
      console.error('[portal] falha ao registrar o autor da SC', `${filial}/${numero}`, e);
    }
  }
  return repassar(r);
}

/** Sessão de quem pode ver SC: todas das suas filiais ou só as que criou. */
async function sessaoVerSC(ctx: Contexto): Promise<{ u: UsuarioLogado; soProprias: boolean }> {
  const u = await sessao(ctx, false);
  const todas = u.permissoes.includes('SC_VER');
  if (!todas && !u.permissoes.includes('SC_VER_PROPRIAS')) {
    throw new ErroHttp(403, 'Seu perfil não tem permissão para esta operação');
  }
  return { u, soProprias: !todas };
}

async function listarSolicitacoes(ctx: Contexto): Promise<Response> {
  const { u, soProprias } = await sessaoVerSC(ctx);
  const query = new URLSearchParams();
  for (const p of ['busca', 'situacao', 'desde', 'page', 'pageSize']) {
    const valor = texto(ctx.url.searchParams.get(p));
    if (valor) query.set(p, valor);
  }
  const desde = query.get('desde') ?? '';
  if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde)) throw new ErroHttp(400, 'Data inválida');

  const filial = texto(ctx.url.searchParams.get('filial'));
  if (filial) {
    if (!FILIAL_VALIDA.test(filial)) throw new ErroHttp(400, 'Filial inválida');
    exigirFilial(u, filial);
  }
  const filiais = filial ? [filial] : u.todas_filiais ? [] : u.filiais;
  const vazia = () => json(200, { items: [], hasNext: false, total: 0, page: 1, pageSize: 0 });
  if (!filiais.length && !u.todas_filiais) return vazia();
  if (filiais.length) query.set('filial', filiais.join(','));

  if (soProprias) {
    const proprias = await sql<{ filial: string; numero: string }>(
      `SELECT filial, numero FROM portal_solicitacao
        WHERE login = $1 AND (cardinality($2::text[]) = 0 OR filial = ANY ($2::text[]))
        ORDER BY criado_em DESC LIMIT $3`,
      [u.login, filiais, MAX_SC_PROPRIAS],
    );
    // sem o filtro o Protheus devolveria as de todos
    if (!proprias.length) return vazia();
    query.set('numeros', proprias.map((s) => s.filial + s.numero).join(','));
  }

  return repassar(
    await chamarProtheus('GET', 'solicitacoes', {
      servico: 'PortalCompras',
      query,
      usuario: u.login,
      ip: ctx.ip,
    }),
  );
}

async function detalharSolicitacao(ctx: Contexto): Promise<Response> {
  const { u, soProprias } = await sessaoVerSC(ctx);
  const filial = texto(ctx.url.searchParams.get('filial'));
  const numero = texto(ctx.url.searchParams.get('numero'));
  if (!filial || !numero) throw new ErroHttp(400, 'Informe filial e número');
  exigirFilial(u, filial);
  if (soProprias) {
    const [propria] = await sql(
      'SELECT 1 FROM portal_solicitacao WHERE filial = $1 AND numero = $2 AND login = $3',
      [filial, numero, u.login],
    );
    if (!propria) throw new ErroHttp(403, 'Seu perfil só permite ver as SC que você criou');
  }
  return repassar(
    await chamarProtheus('GET', 'solicitacao', {
      servico: 'PortalCompras',
      query: new URLSearchParams({ filial, numero }),
      usuario: u.login,
      ip: ctx.ip,
    }),
  );
}

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

/** Usuário como o front recebe (nunca o hash da senha). */
async function publico(u: UsuarioDb) {
  return paraFront(u, await buscarPerfil(u.perfil));
}

function paraFront(u: UsuarioDb, p: Perfil | undefined) {
  return {
    login: u.login,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil,
    perfilDescricao: p?.descricao ?? u.perfil,
    todasFiliais: u.todas_filiais,
    filiais: u.filiais,
    ativo: u.ativo,
    bloqueado: u.tentativas >= MAX_TENTATIVAS,
    trocarSenha: u.trocar_senha,
    ultimoAcesso: u.ultimo_acesso ? u.ultimo_acesso.toISOString() : '',
    permissoes: p?.permissoes ?? [],
  };
}

async function auditar(usuario: string, acao: string, alvo: string, ip: string, detalhe: string) {
  try {
    await sql(
      'INSERT INTO portal_auditoria (usuario, acao, alvo, ip, detalhe) VALUES ($1, $2, $3, $4, $5)',
      [usuario.slice(0, 25), acao, alvo.slice(0, 25), ip.slice(0, 45), detalhe.slice(0, 500)],
    );
  } catch (e) {
    console.error('[portal] falha ao gravar auditoria', e);
  }
}

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function falha(status: number, mensagem: string): Response {
  return json(status, { errorCode: status, errorMessage: mensagem });
}

/** Devolve a resposta do Protheus como veio (status e corpo), sem os headers dele. */
function repassar(r: RespostaProtheus): Response {
  return new Response(r.corpo, {
    status: r.status,
    headers: { 'Content-Type': r.contentType, 'Cache-Control': 'no-store' },
  });
}

async function lerTexto(request: Request): Promise<string> {
  const tamanho = Number(request.headers.get('content-length') ?? 0);
  if (tamanho > MAX_CORPO) throw new ErroHttp(413, 'Requisição grande demais');
  const corpo = await request.text();
  if (corpo.length > MAX_CORPO) throw new ErroHttp(413, 'Requisição grande demais');
  return corpo;
}

async function lerJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const dados: unknown = JSON.parse(await lerTexto(request));
    if (dados && typeof dados === 'object' && !Array.isArray(dados)) {
      return dados as Record<string, unknown>;
    }
  } catch (e) {
    if (e instanceof ErroHttp) throw e;
  }
  throw new ErroHttp(400, 'JSON inválido');
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
}

function ipDe(request: Request): string {
  return (
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    ''
  );
}
