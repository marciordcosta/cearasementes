/** Saldo que atravessa os meses: o que não é quitado (pago ou descontado) continua somando no mês seguinte. */
import { parcelasDoFuncionario } from './adiantamento';
import { paraISO } from './calculations';
import { fecharMes, taxasDoMes, type Fechamento } from './ponto';
import type { ContextoEscala, EscalaParametros, Funcionario, Quitacao, Solicitacao } from './types';

export interface Saldos {
  /** Horas extras comuns e de domingo/feriado a receber. */
  extra: number;
  cheio: number;
  /** Horas a descontar. */
  debito: number;
  /** Faltas e DSR a descontar, em dias de salário (fração depois de uma quitação parcial). */
  diarias: number;
  /** Adiantamentos a descontar, em reais. */
  reais: number;
}

const ZERO: Saldos = { extra: 0, cheio: 0, debito: 0, diarias: 0, reais: 0 };

/**
 * Horas devidas abatem só as extras comuns. As de domingo/feriado não somem com atraso: são pagas a 100% ou viram folga
 * (Lei 605/49, art. 9º).
 */
function normalizar(s: Saldos): Saldos {
  let { extra, cheio, debito } = s;
  if (extra < 0) [debito, extra] = [debito - extra, 0];
  if (cheio < 0) [debito, cheio] = [debito - cheio, 0];
  if (debito < 0) [extra, debito] = [extra - debito, 0];
  const comum = Math.min(extra, debito);
  [extra, debito] = [extra - comum, debito - comum];
  const limpa = (v: number) => (Math.abs(v) < 1e-6 ? 0 : v);
  return { extra: limpa(extra), cheio: limpa(cheio), debito: limpa(debito), diarias: limpa(s.diarias), reais: Math.round(s.reais * 100) / 100 || 0 };
}

export const horasDoSaldo = (s: Saldos) => s.extra + s.cheio - s.debito;

export const temSaldo = (s: Saldos) => s.extra !== 0 || s.cheio !== 0 || s.debito !== 0 || s.diarias !== 0 || s.reais !== 0;

/** Sem salário cadastrado só o que já é dinheiro (adiantamento) pode ser quitado: horas e faltas não têm valor. */
export const temOQueQuitar = (s: Saldos, salario: number | null) => (salario ? temSaldo(s) : s.reais !== 0);

export interface Acerto {
  /** O mês sozinho. */
  r: Fechamento;
  /** O que veio dos meses anteriores. */
  anterior: Saldos;
  /** Anterior + mês, antes e depois das quitações feitas neste mês. */
  antes: Saldos;
  depois: Saldos;
  quitacoes: Quitacao[];
}

export function acertoDoMes(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[], quitacoes: Quitacao[]): Acerto {
  const minhas = quitacoes.filter((q) => q.funcionarioId === f.id).sort((a, b) => a.quando.localeCompare(b.quando));
  const parcelas = parcelasDoFuncionario(ctx.adiantamentos, f.id);
  // A conta começa no primeiro mês que tem algo lançado.
  const datas = [
    ...[...ctx.pontos.values()].filter((p) => p.funcionarioId === f.id).map((p) => p.data),
    ...ctx.excecoes.filter((e) => e.funcionarioId === f.id && (e.tipo === 'falta' || e.tipo === 'extra')).map((e) => e.data),
    ...solicitacoes.filter((s) => s.funcionarioId === f.id && s.status === 'aprovada' && s.horas !== null).map((s) => s.dataA),
    ...minhas.map((q) => q.mes),
    ...parcelas.map((p) => p.data),
    // E na primeira escala: o que a própria escala passa do limite também é saldo, mesmo sem nenhum lançamento.
    ...ctx.mesesGerados,
  ];
  const primeiro = datas.reduce((menor, d) => (d.slice(0, 7) < menor ? d.slice(0, 7) : menor), mes);

  let saldo = ZERO;
  for (let atual = primeiro; ; ) {
    const [ano, mes1] = atual.split('-').map(Number);
    const r = fecharMes(f, ano, mes1 - 1, ctx, solicitacoes);
    const anterior = saldo;
    const semFolgas = normalizar({
      extra: anterior.extra + r.extra,
      cheio: anterior.cheio + r.extraCheio,
      debito: anterior.debito + r.debito,
      diarias: anterior.diarias + (f.calculaPonto ? r.faltas - r.faltasAbonadas + r.dsr : 0),
      reais: anterior.reais + parcelas.filter((p) => p.data.startsWith(atual)).reduce((s, p) => s + p.valor, 0),
    });
    // A folga pelo banco é a compensação: usa as extras comuns e, faltando, as de domingo/feriado.
    const daComum = Math.min(semFolgas.extra, r.folgas);
    const doCheio = Math.min(semFolgas.cheio, r.folgas - daComum);
    const antes = normalizar({ ...semFolgas, extra: semFolgas.extra - daComum, cheio: semFolgas.cheio - doCheio, debito: semFolgas.debito + r.folgas - daComum - doCheio });
    const doMes = minhas.filter((q) => q.mes === atual);
    saldo = doMes.reduce((s, q) => normalizar({ extra: s.extra - q.extra, cheio: s.cheio - q.cheio, debito: s.debito - q.debito, diarias: s.diarias - q.diarias, reais: s.reais - (q.reais ?? 0) }), antes);
    if (atual >= mes) return { r, anterior, antes, depois: saldo, quitacoes: doMes };
    atual = mes1 === 12 ? `${ano + 1}-01` : `${ano}-${String(mes1 + 1).padStart(2, '0')}`;
  }
}

/**
 * Banco de horas atualizado: o saldo do painel Horas no mês mais adiante entre hoje, o do dia aberto e os que já têm folga
 * pelo banco ou quitação, pra uma folga marcada lá na frente já aparecer descontada.
 */
export function bancoDeHoras(f: Funcionario, data: string, ctx: ContextoEscala, solicitacoes: Solicitacao[], quitacoes: Quitacao[]) {
  return horasDoSaldo(acertoDoMes(f, mesDoBanco(f, data, solicitacoes, quitacoes), ctx, solicitacoes, quitacoes).depois);
}

/** Até que mês o saldo do banco é apurado: o da data, o de hoje ou o do último lançamento, o que for mais à frente. */
export function mesDoBanco(f: Funcionario, data: string, solicitacoes: Solicitacao[], quitacoes: Quitacao[]) {
  const meses = [
    data,
    ...solicitacoes.filter((s) => s.funcionarioId === f.id && s.status === 'aprovada' && s.horas !== null).map((s) => s.dataA),
    ...quitacoes.filter((q) => q.funcionarioId === f.id).map((q) => q.mes),
  ];
  return meses.reduce((maior, d) => (d.slice(0, 7) > maior ? d.slice(0, 7) : maior), paraISO(new Date()).slice(0, 7));
}

/** Prazo pra compensar o banco de horas por acordo individual (CLT art. 59 §5º). */
export const MESES_DO_BANCO = 6;

/**
 * Horas do banco com mais de 6 meses, que precisam ser pagas. As folgas e quitações consomem primeiro as mais antigas:
 * venceu o que passa do que foi creditado nos últimos 6 meses.
 */
export function horasVencidas(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[], quitacoes: Quitacao[]): number {
  const { depois } = acertoDoMes(f, mes, ctx, solicitacoes, quitacoes);
  const saldo = horasDoSaldo(depois);
  if (saldo <= 0) return 0;
  const [ano, mes1] = mes.split('-').map(Number);
  let recentes = 0;
  for (let i = 0; i < MESES_DO_BANCO; i++) {
    const r = fecharMes(f, ano, mes1 - 1 - i, ctx, solicitacoes);
    recentes += r.extra + r.extraCheio;
  }
  return saldo - recentes > 0.001 ? saldo - recentes : 0;
}

/** Valor da hora, das extras e da diária no mês. */
export function precos(salario: number, p: EscalaParametros, mes: string) {
  const t = taxasDoMes(p, mes);
  const hora = t.divisorHoras > 0 ? salario / t.divisorHoras : 0;
  return { extra: hora * (1 + t.adicionalExtra / 100), cheio: hora * (1 + t.adicionalDomingo / 100), debito: hora, diaria: salario / 30 };
}

const centavos = (v: number) => Math.round(v * 100) / 100;

/** O saldo em dinheiro, com o salário e os adicionais do mês. `saldo` positivo = a pagar; negativo = a descontar. */
export function emReais(s: Saldos, salario: number, p: EscalaParametros, mes: string) {
  const preco = precos(salario, p, mes);
  const faltas = Math.max(0, s.diarias) * preco.diaria;
  const horas = s.debito * preco.debito;
  // Arredonda cada lado antes de subtrair, pra conta fechar com o que aparece na tela.
  const adiantamentos = Math.max(0, s.reais);
  const extras = centavos(s.extra * preco.extra + s.cheio * preco.cheio + Math.max(0, -s.diarias) * preco.diaria + Math.max(0, -s.reais));
  const desconto = centavos(faltas + horas + adiantamentos);
  return { extras, faltas, horas, adiantamentos, desconto, saldo: centavos(extras - desconto) || 0 };
}

/**
 * O que uma quitação de `quanto` reais consome. O lado menor (extras ou descontos) se compensa inteiro contra o maior, e o
 * valor pago ou descontado abate o maior; a diferença continua no saldo. Descontando, as faltas saem antes das horas.
 */
export function quitar(s: Saldos, quanto: number, salario: number, p: EscalaParametros, mes: string): Saldos & { valor: number } {
  const v = emReais(s, salario, p, mes);
  if (salario <= 0) {
    const usa = Math.min(Math.abs(s.reais), quanto);
    return { ...ZERO, reais: Math.sign(s.reais) * usa, valor: s.reais > 0 ? -usa : usa };
  }
  if (quanto >= Math.abs(v.saldo) - 0.005) return { ...s, valor: v.saldo };
  const preco = precos(salario, p, mes);
  const consumo = { ...ZERO };
  type Item = [chave: keyof Saldos, sinal: 1 | -1, preco: number];
  const consumir = (itens: Item[], dinheiro: number) => {
    for (const [chave, sinal, unidade] of itens) {
      if (unidade <= 0) continue;
      const usa = Math.min(Math.max(0, sinal * s[chave]), dinheiro / unidade);
      consumo[chave] += sinal * usa;
      dinheiro -= usa * unidade;
    }
  };
  const ganhos: Item[] = [['reais', -1, 1], ['diarias', -1, preco.diaria], ['extra', 1, preco.extra], ['cheio', 1, preco.cheio]];
  const dividas: Item[] = [['reais', 1, 1], ['diarias', 1, preco.diaria], ['debito', 1, preco.debito]];
  const aPagar = v.saldo > 0;
  consumir(aPagar ? dividas : ganhos, aPagar ? v.desconto : v.extras);
  consumir(aPagar ? ganhos : dividas, (aPagar ? v.desconto : v.extras) + quanto);
  return { ...consumo, valor: aPagar ? quanto : -quanto };
}

/** Salário que valia no mês; antes do primeiro registro vale o primeiro. Nulo = não cadastrado. */
export function salarioNoMes(salarios: { funcionarioId: string; valor: number; desde?: string }[], funcionarioId: string, mes: string): number | null {
  const dele = salarios.filter((s) => s.funcionarioId === funcionarioId).sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? ''));
  return (dele.filter((s) => (s.desde ?? '') <= mes).at(-1) ?? dele[0])?.valor ?? null;
}
