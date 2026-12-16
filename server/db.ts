import { Pool, type QueryResultRow } from 'pg';

import { SCHEMA_SQL } from './schema.js';

/**
 * Conexão com o banco do portal (PostgreSQL), pela variável DATABASE_URL.
 * Na Vercel: Postgres do Marketplace (ex.: Neon). Local: docker compose.
 */
let pool: Pool | null = null;
let schemaPronto: Promise<void> | null = null;

function obterPool(): Pool {
  if (!pool) {
    const url = process.env['DATABASE_URL'];
    if (!url) throw new Error('DATABASE_URL não configurada');
    pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

/** Cria as tabelas se ainda não existirem (uma vez por instância). */
function garantirSchema(): Promise<void> {
  schemaPronto ??= obterPool()
    .query(SCHEMA_SQL)
    .then(() => undefined)
    .catch((e: unknown) => {
      schemaPronto = null;
      throw e;
    });
  return schemaPronto;
}

export async function sql<T extends QueryResultRow = QueryResultRow>(
  texto: string,
  params: unknown[] = [],
): Promise<T[]> {
  await garantirSchema();
  const r = await obterPool().query<T>(texto, params);
  return r.rows;
}

export async function fecharBanco(): Promise<void> {
  await pool?.end();
  pool = null;
  schemaPronto = null;
}
