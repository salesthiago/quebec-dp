/**
 * Perfis do portal. Para criar um perfil, inclua uma linha aqui.
 * Quando houver muitos, eles podem ir para uma tabela no banco do portal.
 */
export type Permissao =
  | 'FUNC_VER'
  | 'DOC_VER'
  | 'DOC_SENS'
  | 'DOC_ANEXAR'
  | 'DOC_EXCLUIR'
  | 'PENDENCIAS'
  | 'ADM_USUARIOS';

export interface Perfil {
  codigo: string;
  descricao: string;
  permissoes: Permissao[];
}

const DP: Permissao[] = [
  'FUNC_VER',
  'DOC_VER',
  'DOC_SENS',
  'DOC_ANEXAR',
  'DOC_EXCLUIR',
  'PENDENCIAS',
];

export const PERFIS: Perfil[] = [
  { codigo: 'ADM', descricao: 'Administrador do portal', permissoes: [...DP, 'ADM_USUARIOS'] },
  { codigo: 'DP', descricao: 'Departamento Pessoal', permissoes: DP },
];

export function perfil(codigo: string): Perfil | undefined {
  return PERFIS.find((p) => p.codigo === codigo);
}

export function temPermissao(codigoPerfil: string, permissao: Permissao): boolean {
  return !!perfil(codigoPerfil)?.permissoes.includes(permissao);
}
