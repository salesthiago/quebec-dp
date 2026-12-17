/** As mesmas de server/perfis.ts. */
export type Permissao =
  | 'FUNC_VER'
  | 'FUNC_DADOS'
  | 'FUNC_INCLUIR'
  | 'FUNC_ALTERAR'
  | 'FUNC_HOLERITE'
  | 'DOC_VER'
  | 'DOC_SENS'
  | 'DOC_ANEXAR'
  | 'SC_INCLUIR'
  | 'SC_VER'
  | 'SC_VER_PROPRIAS'
  | 'SC_ALTERAR'
  | 'SC_EXCLUIR'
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
  /** O ADM: não pode ser alterado. */
  fixo: boolean;
  /** Quantos usuários estão no perfil. */
  usuarios: number;
}

/** Corpo de inclusão (sem código) ou alteração de perfil. */
export interface PerfilForm {
  codigo?: string;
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

/** Sem FUNC_VER (só anexos), vêm apenas filial, matrícula, nome e situação. */
export interface Funcionario {
  filial: string;
  nomeFilial: string;
  matricula: string;
  nome: string;
  situacao: CodigoDescricao;
  cpf?: string;
  admissao?: string;
  demissao?: string;
  centroCusto?: CodigoDescricao;
  funcao?: CodigoDescricao;
  departamento?: CodigoDescricao;
}

/** Mensalista (M), horista (H), diarista (D)...: diz a que o salário se refere. */
export type CategoriaFuncional = string;

export interface CadastroFuncionario {
  filial: string;
  matricula: string;
  nome: string;
  cpf: string;
  endereco: {
    logradouro: string;
    numero: string;
    complemento: string;
    bairro: string;
    municipio: string;
    uf: string;
    cep: string;
  };
  salario: number;
  categoria: CategoriaFuncional;
  turno?: CodigoDescricao;
}

/** Um pagamento da folha fechada. */
export interface ResumoHolerite {
  /** AAAAMM */
  competencia: string;
  semana: string;
  /** Roteiro de cálculo: FOL, ADI, 131... */
  roteiro: CodigoDescricao;
  pagamento: string;
  proventos: number;
  descontos: number;
  liquido: number;
}

export interface VerbaHolerite extends CodigoDescricao {
  referencia: number;
  valor: number;
}

export interface Holerite {
  empresa: string;
  cnpj: string;
  filial: string;
  matricula: string;
  nome: string;
  admissao: string;
  centroCusto: CodigoDescricao;
  funcao: string;
  salario: number;
  categoria: CategoriaFuncional;
  banco: string;
  conta: string;
  /** AAAAMM */
  competencia: string;
  semana: string;
  roteiro: CodigoDescricao;
  pagamento: string;
  proventos: VerbaHolerite[];
  descontos: VerbaHolerite[];
  bases: VerbaHolerite[];
  totalProventos: number;
  totalDescontos: number;
  liquido: number;
}

export interface TipoDocumento {
  codigo: string;
  descricao: string;
  categoria: string;
  exigeValidade: boolean;
  sensivel: boolean;
  extensoes: string[];
}

export interface Documento {
  /** Código no Banco de Conhecimento do Protheus (ACB_CODOBJ). */
  objeto: string;
  /** PROTHEUS: incluído pelo Conhecimento do GPEA010; vem sem tipo e sem datas. */
  origem: 'PORTAL' | 'PROTHEUS';
  tipo: CodigoDescricao;
  sensivel: boolean;
  descricao: string;
  nomeArquivo: string;
  dataDocumento: string;
  dataValidade: string;
}

/** Corpo do upload. Datas em AAAA-MM-DD; conteúdo em Base64. */
export interface DocumentoForm {
  filial: string;
  matricula: string;
  tipo: string;
  descricao: string;
  dataDocumento: string;
  dataValidade: string;
  nomeArquivo: string;
  conteudo: string;
}

export interface Produto extends CodigoDescricao {
  unidade: string;
  armazemPadrao: string;
}

export interface ItemSolicitacao {
  produto: string;
  quantidade: number;
  armazem: string;
  /** AAAA-MM-DD */
  necessidade: string;
  centroCusto: string;
}

/** Resposta da inclusão. O solicitante é o usuário logado, posto pelo backend. */
export interface SolicitacaoIncluida {
  numero: string;
  filial: string;
  emissao: string;
  solicitante: string;
  liberada: boolean;
  itens: number;
}

/** Situação do item (PORTALSC.PRW, xSqlSit). ANDAMENTO: itens da SC em situações diferentes. */
export type SituacaoSC =
  | 'BLOQUEADA'
  | 'REJEITADA'
  | 'LIBERADA'
  | 'COTACAO'
  | 'PARCIAL'
  | 'PEDIDO_APROVACAO'
  | 'PEDIDO'
  | 'RECEBIDA'
  | 'ELIMINADA'
  | 'ANDAMENTO';

/** Linha do acompanhamento: uma por solicitação. */
export interface Solicitacao {
  filial: string;
  numero: string;
  emissao: string;
  /** A mais próxima entre os itens. */
  necessidade: string;
  solicitante: string;
  itens: number;
  /** Descrição do primeiro item. */
  produto: string;
  situacao: SituacaoSC;
}

export interface SolicitacaoDetalhe {
  filial: string;
  numero: string;
  emissao: string;
  solicitante: string;
  itens: ItemDetalhe[];
}

export interface ItemDetalhe extends CodigoDescricao {
  item: string;
  unidade: string;
  quantidade: number;
  armazem: string;
  necessidade: string;
  centroCusto: CodigoDescricao;
  situacao: SituacaoSC;
  comprador: string;
  /** Número do pedido de compra; vazio se ainda não virou pedido. */
  pedido: string;
  previsao: string;
  recebido: number;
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
  FUNC_VER: 'Ver dados funcionais (função, centro de custo, admissão)',
  FUNC_DADOS: 'Ver cadastro (CPF, endereço e salário)',
  FUNC_INCLUIR: 'Incluir funcionário',
  FUNC_ALTERAR: 'Alterar funcionário',
  FUNC_HOLERITE: 'Ver e imprimir holerite',
  DOC_VER: 'Ver anexos',
  DOC_SENS: 'Ver anexos sensíveis (saúde, advertências)',
  DOC_ANEXAR: 'Incluir anexo',
  SC_INCLUIR: 'Criar SC',
  SC_VER: 'Ver SC',
  SC_VER_PROPRIAS: 'Ver somente as SC que o usuário criou',
  SC_ALTERAR: 'Alterar SC',
  SC_EXCLUIR: 'Excluir SC',
  ADM_USUARIOS: 'Administrar usuários e perfis',
};
