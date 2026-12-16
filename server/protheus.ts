/**
 * Chamada ao REST do Protheus no mesmo modelo do APIAterro: Basic Auth do
 * usuário técnico + header tenantId. O navegador nunca chega aqui direto.
 * O login do usuário do portal vai em X-Portal-User, só para o console.log do AppServer.
 *
 * Variáveis: PROTHEUS_REST_URL (ex.: http://servidor:8086/rest), PROTHEUS_USER,
 * PROTHEUS_PASSWORD, PROTHEUS_TENANT (padrão 01).
 */
/** Prazo total, com as novas tentativas (a função da Vercel morre em 30 s). */
const PRAZO_MS = 25_000;
/**
 * 5xx e o 403 "sem acesso a empresa/filial" são intermitentes neste REST (thread
 * que não montou o ambiente); o cliente do BI no Databricks também tenta de novo.
 */
const ESPERAS_MS = [500, 1_500, 3_000];

export interface RespostaProtheus {
  status: number;
  contentType: string;
  corpo: ArrayBuffer;
}

export class ProtheusIndisponivel extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export async function chamarProtheus(
  metodo: 'GET' | 'POST',
  rota: string,
  opcoes: {
    /** Serviço WSRESTFUL do Protheus. Padrão: PortalDP. */
    servico?: 'PortalDP' | 'PortalCompras';
    query?: URLSearchParams;
    corpo?: string;
    usuario: string;
    ip: string;
  },
): Promise<RespostaProtheus> {
  const base = (process.env['PROTHEUS_REST_URL'] ?? '').replace(/\/+$/, '');
  const usuario = process.env['PROTHEUS_USER'] ?? '';
  const senha = process.env['PROTHEUS_PASSWORD'] ?? '';
  if (!base || !usuario || !senha) {
    throw new ProtheusIndisponivel(500, 'Integração com o Protheus sem configuração (PROTHEUS_*)');
  }

  const servico = opcoes.servico ?? 'PortalDP';
  const qs = opcoes.query?.toString();
  const url = `${base}/${servico}/${rota}${qs ? `?${qs}` : ''}`;
  const headers: Record<string, string> = {
    Authorization: `Basic ${Buffer.from(`${usuario}:${senha}`).toString('base64')}`,
    tenantId: process.env['PROTHEUS_TENANT'] || '01',
    Accept: 'application/json',
    'X-Portal-User': opcoes.usuario,
  };
  if (opcoes.ip) headers['X-Forwarded-For'] = opcoes.ip;
  if (opcoes.corpo !== undefined) headers['Content-Type'] = 'application/json';

  const prazo = AbortSignal.timeout(PRAZO_MS);
  const inicio = Date.now();
  const chamar = () => fetch(url, { method: metodo, headers, body: opcoes.corpo, signal: prazo });

  try {
    let resp = await chamar();
    // Só GET: repetir um POST poderia gravar o documento duas vezes
    for (const espera of metodo === 'GET' ? ESPERAS_MS : []) {
      if (!(await transitorio(resp)) || Date.now() - inicio + espera > PRAZO_MS / 2) break;
      await new Promise((r) => setTimeout(r, espera));
      resp = await chamar();
    }
    if (resp.status >= 500) {
      const motivo = (await resp.clone().text()).slice(0, 500);
      console.error('[protheus]', resp.status, 'em', rota, motivo);
    }
    if (resp.status === 401) {
      // Basic recusado: problema de configuração, não do usuário do portal
      console.error('[protheus] 401 do AppServer: confira PROTHEUS_USER/PROTHEUS_PASSWORD');
      throw new ProtheusIndisponivel(502, 'O Protheus recusou o usuário de integração');
    }
    if (resp.status === 404 && !resp.headers.get('content-type')?.includes('json')) {
      // 404 do próprio AppServer (página HTML), não do serviço: o fonte está fora do
      // RPO deste ambiente ou PROTHEUS_REST_URL errada
      console.error('[protheus] 404 do AppServer em', rota, `- ${servico} não está publicado`);
      throw new ProtheusIndisponivel(502, `O serviço ${servico} não está publicado no Protheus`);
    }
    return {
      status: resp.status,
      contentType: resp.headers.get('content-type') ?? 'application/json; charset=utf-8',
      corpo: await resp.arrayBuffer(),
    };
  } catch (e) {
    if (e instanceof ProtheusIndisponivel) throw e;
    const timeout = e instanceof Error && e.name === 'TimeoutError';
    console.error('[protheus] falha em', rota, e);
    throw new ProtheusIndisponivel(
      timeout ? 504 : 502,
      timeout ? 'O Protheus demorou para responder' : 'Protheus indisponível',
    );
  }
}

async function transitorio(resp: Response): Promise<boolean> {
  if (resp.status >= 500) return true;
  return resp.status === 403 && /empresa/i.test(await resp.clone().text());
}
