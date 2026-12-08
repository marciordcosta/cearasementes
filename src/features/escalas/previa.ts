/** Prévia do sorteio: aplica os ajustes feitos à mão antes de gravar e confere o resultado. */
import type { ExcecaoInput } from './api';
import { deISO, diaDoFuncionario, paraISO, resumirSemana, somarDias } from './calculations';
import type { ResultadoGeracao } from './gerador';
import { diasSemSenior } from './solicitacoes';
import type { ContextoEscala, Excecao, Funcionario } from './types';

export interface Previa {
  /** Como a escala fica se for aplicada agora. */
  ctx: ContextoEscala;
  folgas: ResultadoGeracao['folgas'];
  /** Ajustes que não cabem na lista de folgas (horário próprio, folga fixa, dia fechado…): viram ajuste de dia. */
  excecoes: ExcecaoInput[];
}

export const periodoDaGeracao = (r: ResultadoGeracao) => ({ inicio: paraISO(r.semanas[0]), fim: paraISO(somarDias(r.semanas[r.semanas.length - 1], 6)) });

export function montarPrevia(r: ResultadoGeracao, ajustes: ExcecaoInput[], funcionarios: Funcionario[], ctx: ContextoEscala, iniciado: boolean): Previa {
  const { inicio, fim } = periodoDaGeracao(r);
  const fora = (data: string) => data < inicio || data > fim;
  const mes = `${r.ano}-${String(r.mes0 + 1).padStart(2, '0')}`;
  // Antes do mês começar, aplicar apaga os ajustes do período; depois, eles permanecem.
  let excecoes: Excecao[] = iniciado ? ctx.excecoes : ctx.excecoes.filter((e) => fora(e.data));
  let folgas = r.folgas;
  const anteriores = [...ctx.folgasGeradas].filter((k) => fora(k.split('|')[1]));
  const contexto = (): ContextoEscala => ({
    ...ctx,
    excecoes,
    folgasGeradas: new Set([...anteriores, ...folgas.map((f) => `${f.funcionarioId}|${f.data}`)]),
    mesesGerados: new Set([...ctx.mesesGerados, mes]),
  });
  const novas: ExcecaoInput[] = [];

  for (const a of ajustes) {
    const f = funcionarios.find((x) => x.id === a.funcionarioId);
    if (!f) continue;
    const mesmoDia = (x: { funcionarioId: string; data: string }) => x.funcionarioId === a.funcionarioId && x.data === a.data;
    const jaTinha = excecoes.some(mesmoDia);
    excecoes = excecoes.filter((e) => !mesmoDia(e));
    folgas = folgas.filter((x) => !mesmoDia(x));
    if (a.tipo === 'folga' && !f.folgaTravada) folgas = [...folgas, { funcionarioId: a.funcionarioId, data: a.data }];
    const dia = diaDoFuncionario(f, deISO(a.data), contexto());
    const bastaAFolga = !jaTinha && !a.horarioInicio && !a.horarioFim && (a.tipo === 'folga' ? dia.status === 'folga' && !dia.compensatoria : dia.trabalha);
    if (!bastaAFolga) {
      excecoes = [...excecoes, { ...a, id: `previa-${a.funcionarioId}-${a.data}` }];
      novas.push(a);
    }
  }
  return { ctx: contexto(), folgas, excecoes: novas };
}

export interface Conferencia {
  /** Erros de regra. */
  erros: string[];
  avisos: string[];
}

const diaMes = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function conferirPrevia(r: ResultadoGeracao, ctx: ContextoEscala, funcionarios: Funcionario[]): Conferencia {
  const erros: string[] = [];
  const avisos: string[] = [];

  for (const f of funcionarios) {
    for (const segunda of r.semanas) {
      for (const a of resumirSemana(f, segunda, ctx).alertas) (a.tipo === 'erro' ? erros : avisos).push(`${f.nome} — semana de ${diaMes(segunda)}: ${a.texto}`);
    }
  }

  const { inicio, fim } = periodoDaGeracao(r);
  const hoje = paraISO(new Date());
  const datas: string[] = [];
  for (let d = deISO(inicio); paraISO(d) <= fim; d = somarDias(d, 1)) if (paraISO(d) >= hoje) datas.push(paraISO(d));
  erros.push(...diasSemSenior(ctx, datas));

  return { erros, avisos };
}
