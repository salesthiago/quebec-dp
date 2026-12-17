import { CategoriaFuncional } from './models';

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const DECIMAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function reais(valor: number): string {
  return REAIS.format(valor);
}

/** 1.234,50 */
export function decimal(valor: number): string {
  return DECIMAL.format(valor);
}

/** Salário com a unidade: o do horista é por hora. */
export function salario(valor: number, categoria: CategoriaFuncional): string {
  const unidade = categoria === 'H' ? 'por hora' : categoria === 'D' ? 'por dia' : 'por mês';
  return valor > 0 ? `${reais(valor)} ${unidade}` : 'Não informado';
}
