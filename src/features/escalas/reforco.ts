/** A pergunta feita antes de gerar: quando a equipe do setor não se divide igual na semana, quais dias ficam com menos gente. */
import { ORDEM_DIAS } from './calculations';
import { equipeNaSemana, podeFolgar, type Reforco } from './gerador';
import type { ContextoEscala, Funcionario, Setor } from './types';

export interface DivisaoDoSetor {
  setor: Setor;
  pessoas: number;
  /** Quantos dias da semana ficam com menos gente (0 = todos iguais). */
  quantos: number;
  /** Dias escolhidos, na ordem em que foram marcados. */
  escolhidos: number[];
  /** Semana típica do mês com a escolha atual. */
  dias: { dia: number; pessoas: number }[];
  /** Semanas em que a conta sai diferente (férias, feriado). */
  outras: { segunda: Date; dias: { dia: number; pessoas: number }[] }[];
}

const comMenos = (dias: { pessoas: number }[]) => dias.filter((d) => d.pessoas < Math.max(...dias.map((x) => x.pessoas))).length;
const total = (dias: { pessoas: number }[]) => dias.reduce((s, d) => s + d.pessoas, 0);

export function dividirEquipe(semanas: Date[], funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala, reforco: Reforco): DivisaoDoSetor[] {
  return setores.flatMap((setor) => {
    const membros = funcionarios.filter((f) => f.ativo && f.setorId === setor.id);
    if (membros.length === 0 || semanas.length === 0) return [];
    // A semana típica é a mais completa do mês (sem férias nem feriado).
    const base = semanas.map((s) => equipeNaSemana(s, membros, ctx, [], setor.diasFolga));
    const peso = (i: number) => base[i].length * 1000 + total(base[i]) + base.filter((x) => JSON.stringify(x) === JSON.stringify(base[i])).length / 100;
    const tipica = base.reduce((m, _, i) => (peso(i) > peso(m) ? i : m), 0);
    // Só se escolhe entre os dias em que o setor folga: nos outros a equipe está sempre completa.
    const comFolga = base[tipica].filter((x) => podeFolgar(setor.diasFolga, x.dia));
    const quantos = comFolga.length ? comMenos(comFolga) : 0;
    const abertos = ORDEM_DIAS.filter((d) => comFolga.some((x) => x.dia === d));
    const salvos = reforco.get(setor.id)?.filter((d) => abertos.includes(d)).slice(-quantos);
    const escolhidos = quantos === 0 ? [] : (salvos ?? abertos.slice(-quantos));
    const dias = equipeNaSemana(semanas[tipica], membros, ctx, escolhidos, setor.diasFolga);
    const outras = semanas.map((segunda) => ({ segunda, dias: equipeNaSemana(segunda, membros, ctx, escolhidos, setor.diasFolga) })).filter((x) => JSON.stringify(x.dias) !== JSON.stringify(dias));
    return [{ setor, pessoas: membros.length, quantos, escolhidos, dias, outras }];
  });
}
