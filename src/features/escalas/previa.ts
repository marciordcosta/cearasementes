/** Prévia do sorteio: aplica os ajustes feitos à mão antes de gravar e confere o resultado. */
import type { ExcecaoInput } from './api';
import { deISO, diaDoFuncionario, diasDaSemana, NOMES_DIA_CURTO, paraISO, resumirSemana, somarDias } from './calculations';
import type { ResultadoGeracao } from './gerador';
import type { ContextoEscala, Excecao, Funcionario, Setor } from './types';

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

export interface MediaDoSetor {
  setor: string;
  pessoas: { nome: string; media: number; diasAfastado: number }[];
  /** Maior média semanal − menor. */
  diferenca: number;
}

export interface Conferencia {
  /** Erros de regra e de mínimo/máximo do setor. */
  erros: string[];
  avisos: string[];
  medias: MediaDoSetor[];
}

/** Diferença de média semanal entre colegas do mesmo setor a partir da qual a prévia chama atenção. */
export const DIFERENCA_DE_HORAS = 1;

const diaMes = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function conferirPrevia(r: ResultadoGeracao, ctx: ContextoEscala, funcionarios: Funcionario[], setores: Setor[]): Conferencia {
  const erros: string[] = [];
  const avisos: string[] = [];
  const datas = r.semanas.flatMap(diasDaSemana);

  for (const setor of setores) {
    const membros = funcionarios.filter((f) => f.setorId === setor.id);
    if (membros.length === 0) continue;
    for (const d of datas) {
      const dias = membros.map((f) => diaDoFuncionario(f, d, ctx));
      if (dias.every((x) => x.status === 'fechado' || x.status === 'feriado')) continue;
      const n = dias.filter((x) => x.trabalha).length;
      const quando = `${NOMES_DIA_CURTO[d.getDay()]} ${diaMes(d)}`;
      if (n < setor.minimo) erros.push(`${setor.nome} — ${quando}: ${n} presente(s), mínimo ${setor.minimo}.`);
      else if (setor.maximo !== null && n > setor.maximo) erros.push(`${setor.nome} — ${quando}: ${n} presentes, máximo ${setor.maximo}.`);
    }
  }

  for (const f of funcionarios) {
    for (const segunda of r.semanas) {
      for (const a of resumirSemana(f, segunda, ctx).alertas) (a.tipo === 'erro' ? erros : avisos).push(`${f.nome} — semana de ${diaMes(segunda)}: ${a.texto}`);
    }
  }

  const medias = setores.flatMap((setor) => {
    const pessoas = funcionarios
      .filter((f) => f.setorId === setor.id)
      .map((f) => {
        const dias = datas.map((d) => diaDoFuncionario(f, d, ctx));
        return { nome: f.nome, media: dias.reduce((s, x) => s + x.horas, 0) / r.semanas.length, diasAfastado: dias.filter((x) => x.status === 'afastamento').length };
      });
    if (pessoas.length < 2) return [];
    const valores = pessoas.map((p) => p.media);
    return [{ setor: setor.nome, pessoas, diferenca: Math.max(...valores) - Math.min(...valores) }];
  });

  return { erros, avisos, medias };
}
