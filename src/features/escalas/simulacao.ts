/** Ensaio do sorteio com a equipe e as regras: quantos sábados de folga e que média de horas cada setor tende a ter. */
import { chaveMesDaSemana, diaDoFuncionario, diasDaSemana, paraISO } from './calculations';
import { feriadoDaData } from './feriados';
import { gerarEscalaMes, podeFolgar } from './gerador';
import type { ContextoEscala, EscalaParametros, Funcionario, Setor } from './types';

export const MESES_SIMULADOS = 12;

export interface SetorSimulado {
  nome: string;
  minimo: number;
  pessoas: number;
  /** O setor só folga no sábado: a semana dele é sempre a mesma. */
  sabadoFixo: boolean;
  /** Sábados de folga em um mês: o menor e o maior que alguém teve. */
  sabadosNoMes: [number, number];
  /** Sábados de folga no período todo: quem teve menos e quem teve mais. */
  sabadosNoPeriodo: [number, number];
  /** Meses (`mm/aaaa`) em que alguém ficou sem sábado de folga. */
  mesesSemSabado: string[];
  /** Média de horas das pessoas do setor numa semana sem feriado. */
  media: number;
}

export interface Simulacao {
  setores: SetorSimulado[];
  /** Média de horas por semana da equipe toda. */
  media: number;
}

const faixa = (v: number[]): [number, number] => [Math.min(...v), Math.max(...v)];

/** `null` quando não há ninguém com folga sorteada. Não considera afastamentos, ajustes, trocas nem pedidos. */
export function simularEquipe(p: EscalaParametros, funcionarios: Funcionario[], setores: Setor[], feriados: ContextoEscala['feriados']): Simulacao | null {
  const equipe = funcionarios.filter((f) => f.ativo);
  const livres = equipe.filter((f) => !f.folgaTravada);
  if (livres.length === 0) return null;
  let ctx: ContextoEscala = {
    parametros: p,
    excecoes: [],
    feriados,
    afastamentos: [],
    folgasGeradas: new Set(),
    mesesGerados: new Set(),
    folgasCompensatorias: new Set(),
    folgasPedidas: new Set(),
    pontos: new Map(),
    justificativas: new Map(),
    intervalos: new Map(),
  };
  const hoje = new Date();
  const horas = new Map<string, number>();
  const sabados = new Map<string, number[]>(livres.map((f) => [f.id, []]));
  let semanas = 0;
  const meses: string[] = [];
  for (let m = 1; m <= MESES_SIMULADOS; m++) {
    const mes = new Date(hoje.getFullYear(), hoje.getMonth() + m, 1);
    const r = gerarEscalaMes(mes.getFullYear(), mes.getMonth(), equipe, setores, ctx, null, 30);
    ctx = {
      ...ctx,
      folgasGeradas: new Set([...ctx.folgasGeradas, ...r.folgas.map((f) => `${f.funcionarioId}|${f.data}`)]),
      mesesGerados: new Set([...ctx.mesesGerados, chaveMesDaSemana(r.semanas[0])]),
    };
    // Semana com feriado fechado fica fora da média: ela puxaria o número pra baixo.
    const normais = r.semanas.filter((s) => !diasDaSemana(s).some((d) => feriadoDaData(paraISO(d), feriados)?.tratamento === 'fechado'));
    semanas += normais.length;
    meses.push(`${String(r.mes0 + 1).padStart(2, '0')}/${r.ano}`);
    const datas = r.semanas.flatMap(diasDaSemana);
    for (const f of equipe) {
      const dias = datas.map((d) => diaDoFuncionario(f, d, ctx));
      horas.set(f.id, (horas.get(f.id) ?? 0) + normais.flatMap(diasDaSemana).reduce((s, d) => s + diaDoFuncionario(f, d, ctx).horas, 0));
      sabados.get(f.id)?.push(datas.filter((d, i) => d.getDay() === 6 && dias[i].status === 'folga' && ctx.folgasGeradas.has(`${f.id}|${paraISO(d)}`)).length);
    }
  }
  const media = (f: Funcionario) => horas.get(f.id)! / semanas;
  const grupo = (nome: string, minimo: number, doGrupo: (f: Funcionario) => boolean) => ({ nome, minimo, pessoas: equipe.filter(doGrupo).length, membros: livres.filter(doGrupo) });
  const soSabado = (dias: number[] | undefined) => dias?.length === 1 && dias[0] === 6;
  const grupos = [...setores.map((s) => grupo(s.nome, s.minimo, (f) => f.setorId === s.id)), grupo('Sem setor', 0, (f) => !setores.some((s) => s.id === f.setorId))];
  return {
    setores: grupos
      .filter((g) => g.membros.length > 0)
      .map((g) => ({
        nome: g.nome,
        minimo: g.minimo,
        pessoas: g.pessoas,
        sabadoFixo: soSabado(setores.find((s) => s.nome === g.nome)?.diasFolga),
        sabadosNoMes: faixa(g.membros.flatMap((f) => sabados.get(f.id)!)),
        sabadosNoPeriodo: faixa(g.membros.map((f) => sabados.get(f.id)!.reduce((a, b) => a + b, 0))),
        mesesSemSabado: podeFolgar(setores.find((s) => s.nome === g.nome)?.diasFolga, 6) ? meses.filter((_, i) => g.membros.some((f) => sabados.get(f.id)![i] === 0)) : [],
        media: g.membros.reduce((s, f) => s + media(f), 0) / g.membros.length,
      })),
    media: livres.reduce((s, f) => s + media(f), 0) / livres.length,
  };
}
