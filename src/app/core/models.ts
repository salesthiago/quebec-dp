/** Permissões devolvidas pela API (ver xPerfis() em PORTALDP.PRW). */
export type Permissao =
  | 'FUNC_VER'
  | 'DOC_VER'
  | 'DOC_SENS'
  | 'DOC_ANEXAR'
  | 'DOC_EXCLUIR'
  | 'PENDENCIAS'
  | 'ADM_USUARIOS';

export interface Usuario {
  login: string;
  nome: string;
  email: string;
  perfil: string;
  perfilDescricao: string;
  todasFiliais: boolean;
  filiais: string[];
  ativo: boolean;
  bloqueado: boolean;
  trocarSenha: boolean;
  ultimoAcesso: string;
  permissoes: Permissao[];
}

export interface LoginResponse {
  token: string;
  expiraEm: string;
  usuario: Usuario;
}

export interface Perfil {
  codigo: string;
  descricao: string;
  permissoes: Permissao[];
}

export interface Filial {
  codigo: string;
  nome: string;
}

export interface CodigoDescricao {
  codigo: string;
  descricao: string;
}

export interface Funcionario {
  filial: string;
  nomeFilial: string;
  matricula: string;
  nome: string;
  cpf: string;
  admissao: string;
  demissao: string;
  situacao: CodigoDescricao;
  centroCusto: CodigoDescricao;
  funcao: CodigoDescricao;
  departamento: CodigoDescricao;
}

/** Formato de lista da API (padrão PO UI). */
export interface Pagina<T> {
  items: T[];
  hasNext: boolean;
  total?: number;
  page?: number;
  pageSize?: number;
}

/** Corpo de inclusão/alteração de usuário. */
export interface UsuarioForm {
  login: string;
  nome: string;
  email: string;
  perfil: string;
  todasFiliais: boolean;
  filiais: string[];
  ativo: boolean;
  senha?: string;
  desbloquear?: boolean;
}

export const NOMES_PERMISSAO: Record<Permissao, string> = {
  FUNC_VER: 'Ver funcionários',
  DOC_VER: 'Ver documentos',
  DOC_SENS: 'Ver documentos sensíveis',
  DOC_ANEXAR: 'Anexar documentos',
  DOC_EXCLUIR: 'Excluir documentos',
  PENDENCIAS: 'Painel de pendências',
  ADM_USUARIOS: 'Administrar usuários',
};
