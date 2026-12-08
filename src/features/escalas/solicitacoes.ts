/** Regras dos pedidos de troca e de folga: o que muda na escala ao aprovar e o que isso causa. */
import type { ExcecaoInput } from './apiBanco';
import { chaveMesDaSemana, deISO, diaDoFuncionario, diasDaSemana, formatarHoras, NOMES_DIA_CURTO, paraISO, resumirSemana, segundaDaSemana } from './calculations';
import type { ContextoEscala, DiaEscala, Excecao, Funcionario, Solicitacao } from './types';

export function dataCurta(iso: string): string {
  const d = deISO(iso);
  return `${NOMES_DIA_CURTO[d.getDay()]} ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
}

/** Folga pelo banco de horas em que o saldo que sobraria foi zerado. */
export const MOTIVO_BANCO_ZERADO = 'Folga com o banco de horas zerado';

export function descricaoDoPedido(s: Solicitacao, nome: (id: string | null) => string): string {
  if (s.tipo === 'troca') return `${nome(s.funcionarioId)} passa a folga de ${dataCurta(s.dataA)} para ${nome(s.colegaId)} e folga em ${dataCurta(s.dataB!)}.`;
  if (s.horas !== null) return `${nome(s.funcionarioId)}: folga em ${dataCurta(s.dataA)} pelo banco de horas (${s.motivo === MOTIVO_BANCO_ZERADO ? 'saldo zerado' : formatarHoras(s.horas)}).`;
  return `${nome(s.funcionarioId)} pede folga em ${dataCurta(s.dataA)}${s.compensatoria ? ' (compensatória)' : ''}.`;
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
    observacao: `${PREFIXO_TROCA} ${outro.nome}`,
  });
  return [ajuste(a, b, dataA, 'trabalho'), ajuste(b, a, dataA, 'folga'), ajuste(b, a, dataB, 'trabalho'), ajuste(a, b, dataB, 'folga')];
}

export const PREFIXO_SUBSTITUICAO = 'Folga substituída';
const PREFIXO_TROCA = 'Troca de folga com';

/** Anotação do dia que deixou de ser folga porque ela passou pra `novaFolga`. */
export const obsDaFolgaQueSaiu = (novaFolga: string) => `${PREFIXO_SUBSTITUICAO}: passou para ${dataCurta(novaFolga)}`;
const ERA_FALTA = `${PREFIXO_SUBSTITUICAO}: era falta`;
/** A folga desse dia está no lugar de uma falta. */
export const folgaNoLugarDeFalta = (d: DiaEscala) => d.status === 'folga' && !!d.excecao?.observacao.startsWith(ERA_FALTA);

/** Contorno e explicação do dia que foi trocado: azul entre colegas, vermelho quando cobriu uma falta. */
export function marcaDaTroca(d: DiaEscala, funcionarioId: string, ctx: ContextoEscala, solicitacoes: Solicitacao[]): { classe: string; texto: string } | null {
  const ajuste = d.excecao;
  if (!ajuste || !((ajuste.tipo === 'folga' && d.status === 'folga') || (ajuste.tipo === 'trabalho' && d.trabalha))) return null;
  const contorno = (cor: string, texto: string) => ({ classe: `outline outline-2 outline-offset-1 ${cor}`, texto });
  const porFalta = (falta: string, folga: string) => contorno('outline-bad', `Falta de ${dataCurta(falta)} trocada pela folga de ${folga}`);

  if (ajuste.observacao.startsWith(PREFIXO_TROCA)) {
    const pedido = solicitacoes.find((s) => s.tipo === 'troca' && s.status === 'aprovada' && (s.funcionarioId === funcionarioId || s.colegaId === funcionarioId) && (s.dataA === d.data || s.dataB === d.data));
    if (!pedido?.dataB) return contorno('outline-[#2563eb]', ajuste.observacao);
    // Quem pediu folgava em `dataA` e passa a folgar em `dataB`; o colega, o contrário.
    const [saiu, entrou] = pedido.funcionarioId === funcionarioId ? [pedido.dataA, pedido.dataB] : [pedido.dataB, pedido.dataA];
    return contorno('outline-[#2563eb]', `${ajuste.observacao}: folga de ${dataCurta(saiu)} passou para ${dataCurta(entrou)}`);
  }
  if (ajuste.observacao.startsWith(ERA_FALTA)) return porFalta(d.data, ajuste.observacao.split('folga de ')[1] ?? '');
  // O outro lado da falta: o dia que era folga e virou trabalho.
  const falta = ctx.excecoes.find((e) => e.funcionarioId === funcionarioId && e.observacao === `${ERA_FALTA}, trocada pela folga de ${dataCurta(d.data)}`);
  return falta && ajuste.observacao === obsDaFolgaQueSaiu(falta.data) ? porFalta(falta.data, dataCurta(d.data)) : null;
}

/** A folga desse dia veio de uma troca com um colega. */
export const folgaDeTroca = (d: DiaEscala) => d.status === 'folga' && !!d.excecao?.observacao.startsWith(PREFIXO_TROCA);

/** Folga do próprio funcionário que muda de dia: folga em `novaFolga` e trabalho na folga que ele tinha. */
export function ajustesDaSubstituicao(f: Funcionario, novaFolga: string, folgaAntiga: string, eraFalta = false): ExcecaoInput[] {
  const base = { funcionarioId: f.id, horarioInicio: null, horarioFim: null };
  return [
    { ...base, data: novaFolga, tipo: 'folga', observacao: eraFalta ? `${ERA_FALTA}, trocada pela folga de ${dataCurta(folgaAntiga)}` : `${PREFIXO_SUBSTITUICAO}: antes era ${dataCurta(folgaAntiga)}` },
    { ...base, data: folgaAntiga, tipo: 'trabalho', observacao: obsDaFolgaQueSaiu(novaFolga) },
  ];
}

/** Só folga comum, de hoje em diante, entra em troca (compensatória é saldo de quem pediu). */
export function folgaTrocavel(d: DiaEscala): boolean {
  return d.status === 'folga' && !d.compensatoria && d.data >= paraISO(new Date());
}

/** Dias sem trabalhar por folga na semana (folga e dia sem expediente; feriado, compensatória, afastamento e falta não contam). */
function folgasNaSemana(f: Funcionario, segunda: Date, ctx: ContextoEscala): number {
  return diasDaSemana(segunda)
    .map((d) => diaDoFuncionario(f, d, ctx))
    .filter((d) => (d.status === 'folga' && !d.compensatoria) || d.status === 'fechado').length;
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

/** O setor tem sênior, tem gente trabalhando no dia e nenhum deles é sênior? */
function semSeniorNoDia(ctx: ContextoEscala, setorId: string, data: string): boolean {
  const membros = ctx.equipe?.funcionarios.filter((f) => f.ativo && f.setorId === setorId) ?? [];
  if (!membros.some((f) => f.nivel === 'senior')) return false;
  const dias = membros.map((f) => ({ f, dia: diaDoFuncionario(f, deISO(data), ctx) }));
  // Mês sem escala ou setor sem ninguém no dia (fechado, feriado) não é falta de sênior.
  if (dias.some((x) => x.dia.status === 'sem_escala') || !dias.some((x) => x.dia.trabalha)) return false;
  return !dias.some((x) => x.f.nivel === 'senior' && x.dia.trabalha);
}

/** Dias em que um setor que tem sênior fica trabalhando sem nenhum deles. Setor sem sênior cadastrado não conta. */
export function diasSemSenior(ctx: ContextoEscala, datas: string[]): string[] {
  return [...new Set(datas)].sort().flatMap((data) => (ctx.equipe?.setores ?? []).filter((s) => semSeniorNoDia(ctx, s.id, data)).map((s) => `${dataCurta(data)}: ${s.nome} sem nenhum sênior.`));
}

/** Advertência no cartão do sênior que está fora num dia em que o setor fica sem nenhum (de hoje em diante). */
export function avisoDeSenior(ctx: ContextoEscala, f: Funcionario, data: string): string | null {
  if (f.nivel !== 'senior' || !f.setorId || data < paraISO(new Date()) || !semSeniorNoDia(ctx, f.setorId, data)) return null;
  return `${ctx.equipe?.setores.find((s) => s.id === f.setorId)?.nome ?? 'Setor'} sem nenhum sênior neste dia.`;
}

/** Dica da contagem do dia: quantos de cada nível estão trabalhando. */
export function niveisDoDia(trabalhando: Funcionario[]): string {
  const partes = ([['senior', 'sênior'], ['padrao', 'padrão'], ['junior', 'júnior']] as const)
    .map(([nivel, nome]) => [trabalhando.filter((f) => (f.nivel ?? 'padrao') === nivel).length, nome] as const)
    .filter(([n]) => n > 0)
    .map(([n, nome]) => `${n} ${nome}`);
  return partes.length ? `Trabalhando: ${partes.join(', ')}` : 'Ninguém trabalhando';
}

/** Infrações (não os avisos) que passam a existir por causa da mudança: regras de cada pessoa e dia sem sênior. */
export function impacto(antes: ContextoEscala, depois: ContextoEscala, envolvidos: Funcionario[], datas: string[]): string[] {
  const avisos: string[] = [];
  const semanas = [...new Set(datas.map((d) => paraISO(segundaDaSemana(deISO(d)))))].sort();
  for (const f of envolvidos) {
    for (const s of semanas) {
      const jaTinha = new Set(resumirSemana(f, deISO(s), antes).alertas.map((a) => a.texto));
      for (const a of resumirSemana(f, deISO(s), depois).alertas) if (a.tipo === 'erro' && !jaTinha.has(a.texto)) avisos.push(`${f.nome}, semana de ${dataCurta(s).slice(4)}: ${a.texto}`);
    }
  }
  const jaSem = new Set(diasSemSenior(antes, datas));
  return [...avisos, ...diasSemSenior(depois, datas).filter((a) => !jaSem.has(a))];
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
