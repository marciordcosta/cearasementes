/** Regras dos pedidos de troca e de folga: o que muda na escala ao aprovar e o que isso causa. */
import type { ExcecaoInput } from './apiBanco';
import { chaveMesDaSemana, deISO, diaDoFuncionario, diasDaSemana, formatarHoras, NOMES_DIA_CURTO, paraISO, resumirSemana, segundaDaSemana } from './calculations';
import type { ContextoEscala, DiaEscala, Excecao, Funcionario, Setor, Solicitacao } from './types';

export function dataCurta(iso: string): string {
  const d = deISO(iso);
  return `${NOMES_DIA_CURTO[d.getDay()]} ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
}

export function descricaoDoPedido(s: Solicitacao, nome: (id: string | null) => string): string {
  if (s.tipo === 'troca') return `${nome(s.funcionarioId)} passa a folga de ${dataCurta(s.dataA)} para ${nome(s.colegaId)} e folga em ${dataCurta(s.dataB!)}.`;
  if (s.horas !== null) return `${nome(s.funcionarioId)}: folga em ${dataCurta(s.dataA)} trocada por ${formatarHoras(s.horas)} extras.`;
  return `${nome(s.funcionarioId)} pede folga em ${dataCurta(s.dataA)}${s.compensatoria ? ' (compensatória)' : ''}.`;
}

/** Os dias que o pedido muda, pra desenhar na agenda. `reposicao` é o dia trabalhado em troca de um pedido de folga. */
export function mudancasDoPedido(s: Solicitacao, reposicao?: string | null): { funcionarioId: string; data: string; vira: 'folga' | 'trabalho' }[] {
  if (s.tipo === 'troca' && s.colegaId && s.dataB)
    return [
      { funcionarioId: s.funcionarioId, data: s.dataA, vira: 'trabalho' },
      { funcionarioId: s.colegaId, data: s.dataA, vira: 'folga' },
      { funcionarioId: s.funcionarioId, data: s.dataB, vira: 'folga' },
      { funcionarioId: s.colegaId, data: s.dataB, vira: 'trabalho' },
    ];
  const folga = { funcionarioId: s.funcionarioId, data: s.dataA, vira: 'folga' as const };
  return reposicao ? [folga, { funcionarioId: s.funcionarioId, data: reposicao, vira: 'trabalho' }] : [folga];
}

/** Pedidos ainda pendentes que mexem no dia de uma pessoa (como quem pediu ou como colega). */
export function pedidosDoDia(solicitacoes: Solicitacao[], funcionarioId: string, data: string): Solicitacao[] {
  return solicitacoes.filter((s) => s.status === 'pendente' && (s.funcionarioId === funcionarioId || s.colegaId === funcionarioId) && (s.dataA === data || s.dataB === data));
}

/** Contexto derivado dos pedidos aprovados (o que o cálculo da escala e o sorteio precisam saber). */
export function folgasDosPedidos(solicitacoes: Solicitacao[]) {
  const aprovadas = solicitacoes.filter((s) => s.tipo === 'folga' && s.status === 'aprovada');
  const chave = (s: Solicitacao) => `${s.funcionarioId}|${s.dataA}`;
  return {
    folgasCompensatorias: new Set(aprovadas.filter((s) => s.compensatoria).map(chave)),
    folgasPedidas: new Set(aprovadas.filter((s) => !s.compensatoria).map(chave)),
  };
}

/** Os 4 ajustes de uma troca: A passa a folgar no dia de folga do colega e vice-versa. */
export function ajustesDaTroca(a: Funcionario, b: Funcionario, dataA: string, dataB: string): ExcecaoInput[] {
  const ajuste = (f: Funcionario, outro: Funcionario, data: string, tipo: 'folga' | 'trabalho'): ExcecaoInput => ({
    funcionarioId: f.id,
    data,
    tipo,
    horarioInicio: null,
    horarioFim: null,
    observacao: `Troca de folga com ${outro.nome}`,
  });
  return [ajuste(a, b, dataA, 'trabalho'), ajuste(b, a, dataA, 'folga'), ajuste(b, a, dataB, 'trabalho'), ajuste(a, b, dataB, 'folga')];
}

export const PREFIXO_SUBSTITUICAO = 'Folga substituída';

/** Folga do próprio funcionário que muda de dia: folga em `novaFolga` e trabalho na folga que ele tinha. */
export function ajustesDaSubstituicao(f: Funcionario, novaFolga: string, folgaAntiga: string): ExcecaoInput[] {
  const base = { funcionarioId: f.id, horarioInicio: null, horarioFim: null };
  return [
    { ...base, data: novaFolga, tipo: 'folga', observacao: `${PREFIXO_SUBSTITUICAO}: antes era ${dataCurta(folgaAntiga)}` },
    { ...base, data: folgaAntiga, tipo: 'trabalho', observacao: `${PREFIXO_SUBSTITUICAO}: passou para ${dataCurta(novaFolga)}` },
  ];
}

/** Só folga comum, de hoje em diante, entra em troca (compensatória é saldo de quem pediu). */
export function folgaTrocavel(d: DiaEscala): boolean {
  return d.status === 'folga' && !d.compensatoria && d.data >= paraISO(new Date());
}

/** Dias sem trabalhar por folga na semana (folga e dia fechado; compensatória, afastamento e falta não contam). */
function folgasNaSemana(f: Funcionario, segunda: Date, ctx: ContextoEscala): number {
  return diasDaSemana(segunda)
    .map((d) => diaDoFuncionario(f, d, ctx))
    .filter((d) => (d.status === 'folga' && !d.compensatoria) || d.status === 'fechado' || d.status === 'feriado').length;
}

/** A troca deixaria alguém com mais folgas numa semana que o limite das regras? Devolve a explicação. */
export function excessoDeFolgas(a: Funcionario, b: Funcionario, dataA: string, dataB: string, ctx: ContextoEscala): string | null {
  const depois = simular(ctx, ajustesDaTroca(a, b, dataA, dataB));
  const excessos = new Set<string>();
  for (const data of [dataA, dataB]) {
    const segunda = segundaDaSemana(deISO(data));
    for (const f of [a, b]) {
      const n = folgasNaSemana(f, segunda, depois);
      if (n > ctx.parametros.maxFolgasSemana && n > folgasNaSemana(f, segunda, ctx))
        excessos.add(`${f.nome} ficaria com ${n} folgas na semana de ${dataCurta(paraISO(segunda)).slice(4)} (máximo ${ctx.parametros.maxFolgasSemana}).`);
    }
  }
  return excessos.size ? [...excessos].join(' ') : null;
}

/** Contexto como se as trocas ainda pendentes (e possíveis) já valessem, pra um pedido novo não somar com elas e estourar o limite. */
export function comTrocasPendentes(ctx: ContextoEscala, solicitacoes: Solicitacao[], funcionarios: Funcionario[]): ContextoEscala {
  return solicitacoes
    .filter((s) => s.tipo === 'troca' && s.status === 'pendente')
    .reduce((atual, s) => {
      const a = funcionarios.find((f) => f.id === s.funcionarioId);
      const b = funcionarios.find((f) => f.id === s.colegaId);
      return a && b && s.dataB && !problemaDaTroca(a, b, s.dataA, s.dataB, atual) ? simular(atual, ajustesDaTroca(a, b, s.dataA, s.dataB)) : atual;
    }, ctx);
}

/** A troca ainda faz sentido? (a escala pode ter mudado depois do pedido) */
export function problemaDaTroca(a: Funcionario, b: Funcionario, dataA: string, dataB: string, ctx: ContextoEscala): string | null {
  const hoje = paraISO(new Date());
  if (dataA < hoje || dataB < hoje) return 'Um dos dias já passou.';
  if (dataA.slice(0, 7) !== dataB.slice(0, 7)) return 'A troca precisa ser entre folgas do mesmo mês.';
  const em = (f: Funcionario, data: string) => diaDoFuncionario(f, deISO(data), ctx).status;
  if (em(a, dataA) !== 'folga' || em(b, dataA) !== 'trabalho') return `A escala mudou: em ${dataCurta(dataA)} ${a.nome} precisa estar de folga e ${b.nome} trabalhando.`;
  if (em(b, dataB) !== 'folga' || em(a, dataB) !== 'trabalho') return `A escala mudou: em ${dataCurta(dataB)} ${b.nome} precisa estar de folga e ${a.nome} trabalhando.`;
  return excessoDeFolgas(a, b, dataA, dataB, ctx);
}

/** Contexto como ficaria depois de gravar os ajustes. */
export function simular(ctx: ContextoEscala, ajustes: ExcecaoInput[], extraCompensatoria?: string): ContextoEscala {
  const chaves = new Set(ajustes.map((a) => `${a.funcionarioId}|${a.data}`));
  const novas: Excecao[] = ajustes.map((a, i) => ({ ...a, id: `simulado-${i}` }));
  return {
    ...ctx,
    excecoes: [...ctx.excecoes.filter((e) => !chaves.has(`${e.funcionarioId}|${e.data}`)), ...novas],
    folgasCompensatorias: extraCompensatoria ? new Set([...ctx.folgasCompensatorias, extraCompensatoria]) : ctx.folgasCompensatorias,
  };
}

/** Infrações (não os avisos) que passam a existir por causa da mudança: regras de cada pessoa e mínimo/máximo do setor. */
export function impacto(antes: ContextoEscala, depois: ContextoEscala, envolvidos: Funcionario[], datas: string[], todos: Funcionario[], setores: Setor[]): string[] {
  const avisos: string[] = [];
  const semanas = [...new Set(datas.map((d) => paraISO(segundaDaSemana(deISO(d)))))].sort();
  for (const f of envolvidos) {
    for (const s of semanas) {
      const jaTinha = new Set(resumirSemana(f, deISO(s), antes).alertas.map((a) => a.texto));
      for (const a of resumirSemana(f, deISO(s), depois).alertas) if (a.tipo === 'erro' && !jaTinha.has(a.texto)) avisos.push(`${f.nome}, semana de ${dataCurta(s).slice(4)}: ${a.texto}`);
    }
  }
  const afetados = new Set(envolvidos.map((f) => f.setorId));
  for (const setor of setores.filter((s) => afetados.has(s.id))) {
    const membros = todos.filter((f) => f.ativo && f.setorId === setor.id);
    for (const data of datas) {
      const conta = (ctx: ContextoEscala) => membros.filter((f) => diaDoFuncionario(f, deISO(data), ctx).trabalha).length;
      const n = conta(depois);
      const era = conta(antes);
      if (n < setor.minimo && n < era) avisos.push(`${setor.nome}, ${dataCurta(data)}: ficam ${n} (mínimo ${setor.minimo}).`);
      if (setor.maximo !== null && n > setor.maximo && n > era) avisos.push(`${setor.nome}, ${dataCurta(data)}: ficam ${n} (máximo ${setor.maximo}).`);
    }
  }
  return avisos;
}

export interface PlanoFolga {
  /** Não dá pra aprovar assim; explica o motivo. */
  problema: string | null;
  /** Mês ainda sem escala: só guarda o pedido e o sorteio atende. */
  aguardaGeracao: boolean;
  /** Dias de folga da mesma semana que podem virar trabalho pra compensar. O primeiro é o sugerido. */
  reposicoes: string[];
}

/** Como atender um pedido de folga (sem saldo de compensatória o número de folgas da semana não muda). */
export function planejarFolga(f: Funcionario, data: string, compensatoria: boolean, ctx: ContextoEscala, todos: Funcionario[]): PlanoFolga {
  const plano = (problema: string | null, aguardaGeracao = false, reposicoes: string[] = []): PlanoFolga => ({ problema, aguardaGeracao, reposicoes });
  const hoje = paraISO(new Date());
  if (data < hoje) return plano('O dia pedido já passou.');
  const dia = diaDoFuncionario(f, deISO(data), ctx);
  if (dia.status === 'sem_escala') return plano(null, !compensatoria);
  if (!dia.trabalha) return plano(`${f.nome} já não trabalha em ${dataCurta(data)}.`);
  if (compensatoria) return plano(null);

  const colegas = todos.filter((c) => c.ativo && c.id !== f.id && c.setorId === f.setorId);
  const presentes = (d: Date) => colegas.filter((c) => diaDoFuncionario(c, d, ctx).trabalha).length;
  const reposicoes = diasDaSemana(segundaDaSemana(deISO(data)))
    .filter((d) => paraISO(d) >= hoje && paraISO(d) !== data && diaDoFuncionario(f, d, ctx).status === 'folga' && !diaDoFuncionario(f, d, ctx).compensatoria)
    // Repõe primeiro no dia com menos gente do setor.
    .sort((a, b) => presentes(a) - presentes(b))
    .map(paraISO);
  if (reposicoes.length === 0) return plano('Não há outra folga nesta semana pra compensar. Use saldo de compensatória ou faça o ajuste manual.');
  return plano(null, false, reposicoes);
}

/** Ajustes de uma folga aprovada em mês já gerado: folga no dia pedido e trabalho no dia de reposição. */
export function ajustesDaFolga(f: Funcionario, data: string, reposicao: string): ExcecaoInput[] {
  const base = { funcionarioId: f.id, horarioInicio: null, horarioFim: null };
  return [
    { ...base, data, tipo: 'folga', observacao: 'Folga a pedido' },
    { ...base, data: reposicao, tipo: 'trabalho', observacao: `Repõe a folga de ${dataCurta(data)}` },
  ];
}

/** O pedido (folga em mês sem escala) ainda é só preferência pro sorteio. */
export function aguardandoSorteio(s: Solicitacao, f: Funcionario | undefined, ctx: ContextoEscala): boolean {
  return s.tipo === 'folga' && s.status === 'aprovada' && !s.compensatoria && !!f && !f.folgaTravada && !ctx.mesesGerados.has(chaveMesDaSemana(deISO(s.dataA)));
}
