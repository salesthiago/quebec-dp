/**
 * Chamada ao REST do Protheus no mesmo modelo do APIAterro: Basic Auth do
 * usuário técnico + header tenantId. O navegador nunca chega aqui direto.
 * O login do usuário do portal vai em X-Portal-User, só para a auditoria (ZDL/ZDP).
 *
 * Variáveis: PROTHEUS_REST_URL (ex.: http://servidor:8086/rest), PROTHEUS_USER,
 * PROTHEUS_PASSWORD, PROTHEUS_TENANT (padrão 01).
 */
const TIMEOUT_MS = 25_000;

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
  opcoes: { query?: URLSearchParams; corpo?: string; usuario: string; ip: string },
): Promise<RespostaProtheus> {
  const base = (process.env['PROTHEUS_REST_URL'] ?? '').replace(/\/+$/, '');
  const usuario = process.env['PROTHEUS_USER'] ?? '';
  const senha = process.env['PROTHEUS_PASSWORD'] ?? '';
  if (!base || !usuario || !senha) {
    throw new ProtheusIndisponivel(500, 'Integração com o Protheus sem configuração (PROTHEUS_*)');
  }

  const qs = opcoes.query?.toString();
  const url = `${base}/PortalDP/${rota}${qs ? `?${qs}` : ''}`;
  const headers: Record<string, string> = {
    Authorization: `Basic ${Buffer.from(`${usuario}:${senha}`).toString('base64')}`,
    tenantId: process.env['PROTHEUS_TENANT'] || '01',
    Accept: 'application/json',
    'X-Portal-User': opcoes.usuario,
  };
  if (opcoes.ip) headers['X-Forwarded-For'] = opcoes.ip;
  if (opcoes.corpo !== undefined) headers['Content-Type'] = 'application/json';

  try {
    const resp = await fetch(url, {
      method: metodo,
      headers,
      body: opcoes.corpo,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (resp.status === 401) {
      // Basic recusado: problema de configuração, não do usuário do portal
      console.error('[protheus] 401 do AppServer: confira PROTHEUS_USER/PROTHEUS_PASSWORD');
      throw new ProtheusIndisponivel(502, 'O Protheus recusou o usuário de integração');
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
