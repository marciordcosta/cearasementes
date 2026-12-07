import { diaDoFuncionario, ORDEM_DIAS } from './calculations';
import type { ContextoEscala, Funcionario } from './types';

/** Dias da semana (segunda → domingo) em que a empresa abre: os que podem receber folga. */
export const diasComFolga = (ctx: ContextoEscala) => ORDEM_DIAS.filter((d) => !ctx.parametros.diasSemExpediente.includes(d));

/** Folgas de `f` nas datas, por dia da semana (índice 0 = domingo). Fechado, feriado, compensatória e afastamento não contam. */
export function folgasPorDia(f: Funcionario, datas: Date[], ctx: ContextoEscala): number[] {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const d of datas) {
    const dia = diaDoFuncionario(f, d, ctx);
    if (dia.status === 'folga' && !dia.compensatoria) n[dia.diaSemana]++;
  }
  return n;
}
