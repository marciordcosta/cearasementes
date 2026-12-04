import { deISO, diaDoFuncionario, paraISO } from './calculations';
import type { ContextoEscala, Funcionario, Solicitacao } from './types';

export interface Compensatorias {
  /** Feriados compensatórios já trabalhados. */
  ganhas: number;
  /** Folgas compensatórias aprovadas (passadas ou marcadas). */
  usadas: number;
  saldo: number;
}

export function compensatorias(f: Funcionario, ctx: ContextoEscala, solicitacoes: Solicitacao[]): Compensatorias {
  const hoje = paraISO(new Date());
  const ganhas = ctx.feriados.filter((x) => x.tratamento === 'compensatoria' && x.data <= hoje && diaDoFuncionario(f, deISO(x.data), ctx).trabalha).length;
  const usadas = solicitacoes.filter((s) => s.funcionarioId === f.id && s.tipo === 'folga' && s.compensatoria && s.horas === null && s.status === 'aprovada').length;
  return { ganhas, usadas, saldo: ganhas - usadas };
}

export interface SaldoMes {
  dias: number;
  horas: number;
  /** Horas dos dias até hoje (já cumpridas). */
  horasCumpridas: number;
  folgas: number;
  faltas: number;
  afastado: number;
  domingos: number;
  /** Há dias do mês sem escala gerada — os números ficam incompletos. */
  incompleto: boolean;
}

/** Números do mês do calendário (dia 1 ao último). */
export function saldoDoMes(f: Funcionario, ano: number, mes0: number, ctx: ContextoEscala): SaldoMes {
  const hoje = paraISO(new Date());
  const r: SaldoMes = { dias: 0, horas: 0, horasCumpridas: 0, folgas: 0, faltas: 0, afastado: 0, domingos: 0, incompleto: false };
  const ultimo = new Date(ano, mes0 + 1, 0).getDate();
  for (let n = 1; n <= ultimo; n++) {
    const d = diaDoFuncionario(f, new Date(ano, mes0, n), ctx);
    if (d.trabalha) {
      r.dias++;
      r.horas += d.horas;
      if (d.data <= hoje) r.horasCumpridas += d.horas;
      if (d.diaSemana === 0) r.domingos++;
    } else if (d.status === 'folga') r.folgas++;
    else if (d.status === 'falta') r.faltas++;
    else if (d.status === 'afastamento') r.afastado++;
    else if (d.status === 'sem_escala') r.incompleto = true;
  }
  return r;
}
