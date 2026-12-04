/** A pergunta feita antes de gerar: quando a equipe do setor não se divide igual na semana, em quais dias fica a sobra. */
import { ORDEM_DIAS } from './calculations';
import { equipeNaSemana, type Reforco } from './gerador';
import type { ContextoEscala, Funcionario, Setor } from './types';

export interface DivisaoDoSetor {
  setor: Setor;
  pessoas: number;
  /** Quantos dias da semana ficam com mais gente (0 = todos iguais). */
  quantos: number;
  /** Dias escolhidos, na ordem em que foram marcados. */
  escolhidos: number[];
  /** Semana típica do mês com a escolha atual. */
  dias: { dia: number; pessoas: number }[];
  /** Semanas em que a conta sai diferente (férias, feriado). */
  outras: { segunda: Date; dias: { dia: number; pessoas: number }[] }[];
}

const sobras = (dias: { pessoas: number }[]) => dias.filter((d) => d.pessoas > Math.min(...dias.map((x) => x.pessoas))).length;
const total = (dias: { pessoas: number }[]) => dias.reduce((s, d) => s + d.pessoas, 0);

export function dividirEquipe(semanas: Date[], funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala, reforco: Reforco): DivisaoDoSetor[] {
  return setores.flatMap((setor) => {
    const membros = funcionarios.filter((f) => f.ativo && f.setorId === setor.id);
    if (membros.length === 0 || semanas.length === 0) return [];
    // A semana típica é a mais completa do mês (sem férias nem feriado).
    const base = semanas.map((s) => equipeNaSemana(s, membros, ctx, []));
    const peso = (i: number) => base[i].length * 1000 + total(base[i]) + base.filter((x) => JSON.stringify(x) === JSON.stringify(base[i])).length / 100;
    const tipica = base.reduce((m, _, i) => (peso(i) > peso(m) ? i : m), 0);
    const quantos = base[tipica].length ? sobras(base[tipica]) : 0;
    const abertos = ORDEM_DIAS.filter((d) => base[tipica].some((x) => x.dia === d));
    const salvos = reforco.get(setor.id)?.filter((d) => abertos.includes(d)).slice(-quantos);
    const escolhidos = quantos === 0 ? [] : (salvos ?? abertos.slice(0, quantos));
    const dias = equipeNaSemana(semanas[tipica], membros, ctx, escolhidos);
    const outras = semanas.map((segunda) => ({ segunda, dias: equipeNaSemana(segunda, membros, ctx, escolhidos) })).filter((x) => JSON.stringify(x.dias) !== JSON.stringify(dias));
    return [{ setor, pessoas: membros.length, quantos, escolhidos, dias, outras }];
  });
}
