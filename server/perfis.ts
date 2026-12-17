/**
 * Perfis do portal. O administrador cria e altera os perfis na tela (tabela
 * portal_perfil). O ADM é fixo, aqui no código: tem tudo e não pode ser alterado,
 * para ninguém perder o acesso à administração.
 *
 * Para criar uma permissão: inclua o código aqui e em src/app/core/models.ts
 * (nome e grupo na tela) e exija-o na rota, em server/app.ts.
 */
import { sql } from './db.js';

/** Permissões que a tela de perfis oferece. */
const PERMISSOES_DE_PERFIL = [
  'FUNC_VER',
  'FUNC_DADOS',
  'FUNC_INCLUIR',
  'FUNC_ALTERAR',
  'FUNC_HOLERITE',
  'DOC_VER',
  'DOC_SENS',
  'DOC_ANEXAR',
  'SC_INCLUIR',
  'SC_VER',
  'SC_VER_PROPRIAS',
  'SC_ALTERAR',
  'SC_EXCLUIR',
] as const;

/** ADM_USUARIOS (usuários e perfis) é só do ADM: não entra em outro perfil. */
export type Permissao = (typeof PERMISSOES_DE_PERFIL)[number] | 'ADM_USUARIOS';

export interface Perfil {
  codigo: string;
  descricao: string;
  permissoes: Permissao[];
}

export const PERFIL_ADM: Perfil = {
  codigo: 'ADM',
  descricao: 'Administrador do portal',
  // "só as próprias" é restrição, não acesso: o ADM vê todas
  permissoes: [...PERMISSOES_DE_PERFIL.filter((p) => p !== 'SC_VER_PROPRIAS'), 'ADM_USUARIOS'],
};

/** O que cada permissão precisa para funcionar (a tela marca junto). */
const REQUER: Partial<Record<Permissao, Permissao[]>> = {
  FUNC_DADOS: ['FUNC_VER'],
  FUNC_INCLUIR: ['FUNC_VER'],
  FUNC_ALTERAR: ['FUNC_VER'],
  FUNC_HOLERITE: ['FUNC_VER'],
  DOC_VER: ['FUNC_VER'],
  DOC_SENS: ['FUNC_VER', 'DOC_VER'],
  DOC_ANEXAR: ['FUNC_VER', 'DOC_VER'],
};

/** Todos os perfis, com o ADM na frente. */
export async function listarPerfis(): Promise<Perfil[]> {
  const perfis = await sql<Perfil>(
    'SELECT codigo, descricao, permissoes FROM portal_perfil ORDER BY LOWER(descricao)',
  );
  return [PERFIL_ADM, ...perfis];
}

export async function buscarPerfil(codigo: string): Promise<Perfil | undefined> {
  if (codigo === PERFIL_ADM.codigo) return PERFIL_ADM;
  const [p] = await sql<Perfil>(
    'SELECT codigo, descricao, permissoes FROM portal_perfil WHERE codigo = $1',
    [codigo],
  );
  return p;
}

/** Confere as permissões pedidas para um perfil. Devolve a lista ou o problema. */
export function validarPermissoes(bruto: unknown): { lista: Permissao[] } | { problema: string } {
  const pedidas = new Set(Array.isArray(bruto) ? bruto.map(String) : []);
  const validas = PERMISSOES_DE_PERFIL.filter((p) => pedidas.has(p));
  if (validas.length !== pedidas.size) return { problema: 'Permissão inválida' };
  if (!validas.length) return { problema: 'Marque ao menos uma permissão' };

  for (const p of validas) {
    const falta = REQUER[p]?.find((r) => !pedidas.has(r));
    if (falta) return { problema: `A permissão ${p} exige também ${falta}` };
  }
  if (pedidas.has('SC_VER') && pedidas.has('SC_VER_PROPRIAS')) {
    return { problema: 'Escolha entre ver todas as SC ou só as que o usuário criou' };
  }
  const mexe = pedidas.has('SC_ALTERAR') || pedidas.has('SC_EXCLUIR');
  if (mexe && !pedidas.has('SC_VER') && !pedidas.has('SC_VER_PROPRIAS')) {
    return { problema: 'Para alterar ou excluir SC, o perfil precisa poder ver SC' };
  }
  return { lista: validas };
}
