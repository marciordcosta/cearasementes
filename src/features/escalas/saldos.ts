import { chaveMesDaSemana, diaDoFuncionario, empresaFechada, ORDEM_DIAS, paraISO, trocadaPorColetiva } from './calculations';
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

/** Folgas como saíram na escala gerada, por dia da semana: trocas, ajustes, faltas e afastamentos posteriores não mexem. */
export function folgasEscaladas(f: Funcionario, datas: Date[], ctx: ContextoEscala): number[] {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const d of datas) {
    if (!ctx.mesesGerados.has(chaveMesDaSemana(d)) || empresaFechada(d, ctx)) continue;
    const folgou = f.folgaTravada ? f.folgas.includes(d.getDay()) : ctx.folgasGeradas.has(`${f.id}|${paraISO(d)}`) && !trocadaPorColetiva(d, ctx);
    if (folgou) n[d.getDay()]++;
  }
  return n;
}
