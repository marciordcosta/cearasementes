/** Adiantamento em dinheiro, descontado de uma vez ou em parcelas. */
import { deISO, paraISO, somarDias } from './calculations';
import type { Adiantamento } from './types';

export interface Parcela {
  data: string;
  valor: number;
  numero: number;
  total: number;
}

/** As datas e valores de cada parcela; a última acerta os centavos. */
export function parcelasDe(a: Pick<Adiantamento, 'valor' | 'parcelas' | 'periodo' | 'primeira'>): Parcela[] {
  const total = Math.max(1, Math.floor(a.parcelas));
  const base = Math.floor((a.valor * 100) / total + 1e-6) / 100;
  const inicio = deISO(a.primeira);
  return Array.from({ length: total }, (_, i) => {
    // Mensal no mesmo dia do mês (ou no último, quando o mês é mais curto); quinzenal de 15 em 15 dias.
    const ultimo = new Date(inicio.getFullYear(), inicio.getMonth() + i + 1, 0).getDate();
    const data = a.periodo === 'quinzenal' ? somarDias(inicio, 15 * i) : new Date(inicio.getFullYear(), inicio.getMonth() + i, Math.min(inicio.getDate(), ultimo));
    return { data: paraISO(data), valor: i === total - 1 ? Math.round((a.valor - base * (total - 1)) * 100) / 100 : base, numero: i + 1, total };
  });
}

/** Parcelas de um funcionário, de todos os adiantamentos, em ordem de data. */
export const parcelasDoFuncionario = (lista: Adiantamento[] | undefined, funcionarioId: string) =>
  (lista ?? [])
    .filter((a) => a.funcionarioId === funcionarioId)
    .flatMap((a) => parcelasDe(a).map((p) => ({ ...p, adiantamento: a })))
    .sort((x, y) => x.data.localeCompare(y.data));
