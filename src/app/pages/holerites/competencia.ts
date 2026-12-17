const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** 202612 vira Dezembro/2026. */
export function mesAno(competencia: string): string {
  const mes = MESES[Number(competencia.slice(4)) - 1];
  return mes ? `${mes}/${competencia.slice(0, 4)}` : competencia;
}
