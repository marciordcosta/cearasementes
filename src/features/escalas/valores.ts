/** Contas dos valores em dinheiro do fechamento, usadas nos extratos e no resumo do funcionário. */
import { parcelasDoFuncionario } from './adiantamento';
import { emReais, precos, type Acerto } from './acerto';
import { formatarHoras } from './calculations';
import { movimentosAnteriores } from './ocorrencias';
import { formatarReais, taxasDoMes } from './ponto';
import { dataCurta } from './solicitacoes';
import type { ContextoEscala, EscalaParametros, Funcionario, Quitacao, Solicitacao } from './types';

export type ColunaDeValor = 'salario' | 'extrasEmReais' | 'desconto' | 'acertar';

export const TITULO_DO_VALOR: Record<ColunaDeValor, string> = { salario: 'Salário', extrasEmReais: 'Extras a pagar', desconto: 'Desconto', acertar: 'A acertar' };

const dias = (n: number) => `${Number(n.toFixed(2)).toLocaleString('pt-BR')} ${n === 1 ? 'diária' : 'diárias'}`;
export const comSinal = (v: number) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : ''}${formatarReais(Math.abs(v))}`;

export interface Linha {
  rotulo: string;
  /** Como o valor foi calculado. */
  conta?: string;
  valor: number;
  /** Mostra embaixo os dias dos meses anteriores que formaram a linha. */
  origem?: boolean;
  /** Pagamento ou desconto já feito: em cinza. */
  quitacao?: boolean;
}

export interface ExtratoValoresProps {
  coluna: ColunaDeValor;
  mes: string;
  acerto: Acerto;
  salario: number;
  parametros: EscalaParametros;
  f: Funcionario;
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  quitacoes: Quitacao[];
}

/** A folga pelo banco entra na mesma conta dos atrasos: só é citada no mês que tem uma. */
export const rotuloDosAtrasos = (folgas: number) => (folgas > 0.001 ? 'Atrasos, saídas e folgas pelo banco' : 'Atrasos e saídas do mês');

/** De onde vem um valor em dinheiro do fechamento: as linhas, o total e, no saldo anterior, os dias de origem. */
export function montarExtrato({ coluna, mes, acerto, salario, parametros, f, ctx, solicitacoes, quitacoes }: ExtratoValoresProps) {
  const preco = precos(salario, parametros, mes);
  const taxas = taxasDoMes(parametros, mes);
  const antes = emReais(acerto.antes, salario, parametros, mes);
  const depois = emReais(acerto.depois, salario, parametros, mes);
  const s = acerto.antes;

  let linhas: Linha[] = [];
  let total = { rotulo: 'Total', valor: 0 };
  if (coluna === 'salario') {
    linhas = [
      { rotulo: 'Hora', conta: `salário ÷ ${taxas.divisorHoras}`, valor: preco.debito },
      { rotulo: 'Hora extra', conta: `com ${taxas.adicionalExtra}%`, valor: preco.extra },
      { rotulo: 'Hora extra em domingo/feriado', conta: `com ${taxas.adicionalDomingo}%`, valor: preco.cheio },
      { rotulo: 'Diária', conta: 'salário ÷ 30', valor: preco.diaria },
    ];
    total = { rotulo: 'Salário', valor: salario };
  } else if (coluna === 'extrasEmReais') {
    const { r, anterior: veio } = acerto;
    // O que se deve em horas abate as extras comuns, hora por hora; as de domingo/feriado só saem por folga pelo banco.
    let comuns = veio.extra + r.extra;
    let cheias = veio.cheio + r.extraCheio;
    const abater = (devidas: number, folga = false) => {
      const c = Math.min(comuns, Math.max(0, devidas));
      comuns -= c;
      const d = folga ? Math.min(cheias, Math.max(0, devidas) - c) : 0;
      cheias -= d;
      return { horas: c + d, valor: c * preco.extra + d * preco.cheio };
    };
    const antiga = abater(veio.debito);
    const atrasos = abater(r.debito);
    const folgas = abater(r.folgas, true);
    const doMes = { horas: atrasos.horas + folgas.horas, valor: atrasos.valor + folgas.valor };
    linhas = [
      { rotulo: 'Horas extras do mês', conta: `${formatarHoras(r.extra)} × ${formatarReais(preco.extra)} (${taxas.adicionalExtra}%)`, valor: r.extra * preco.extra },
      { rotulo: 'Domingo/feriado do mês', conta: `${formatarHoras(r.extraCheio)} × ${formatarReais(preco.cheio)} (${taxas.adicionalDomingo}%)`, valor: r.extraCheio * preco.cheio },
      { rotulo: 'Saldo anterior', conta: `${formatarHoras(veio.extra + veio.cheio)} extras a receber`, valor: veio.extra * preco.extra + veio.cheio * preco.cheio, origem: true },
      { rotulo: 'Saldo anterior', conta: `${formatarHoras(antiga.horas)} devida(s), abatida(s) destas extras`, valor: -antiga.valor, origem: true },
      { rotulo: rotuloDosAtrasos(r.folgas), conta: `${formatarHoras(doMes.horas)} abatida(s) destas extras`, valor: -doMes.valor },
      { rotulo: 'Crédito de diárias', conta: `${dias(-s.diarias)} × ${formatarReais(preco.diaria)}`, valor: Math.max(0, -s.diarias) * preco.diaria },
      { rotulo: 'Crédito de adiantamento', valor: Math.max(0, -s.reais) },
    ].filter((l) => Math.abs(l.valor) > 0.004);
    const resto = antes.extras - linhas.reduce((t, l) => t + l.valor, 0);
    if (Math.abs(resto) > 0.01) linhas.push({ rotulo: 'Ajuste do banco de horas', valor: resto });
    total = { rotulo: 'Extras a pagar', valor: antes.extras };
  } else if (coluna === 'desconto') {
    const { r, anterior: veio } = acerto;
    const diariasAntes = Math.min(Math.max(0, veio.diarias), Math.max(0, s.diarias));
    const diariasMes = Math.max(0, s.diarias) - diariasAntes;
    // Das horas que continuam devidas, as mais antigas vêm primeiro. O que as extras já abateram aparece lá, não aqui.
    const horasAntes = Math.min(veio.debito, s.debito);
    const faltas = r.faltas - r.faltasAbonadas;
    const reaisAntes = Math.min(Math.max(0, veio.reais), Math.max(0, s.reais));
    const doMes = parcelasDoFuncionario(ctx.adiantamentos, f.id).filter((p) => p.data.startsWith(mes));
    const ajuste = Math.max(0, s.reais) - reaisAntes - doMes.reduce((t, p) => t + p.valor, 0);
    const doSaldo = [
      reaisAntes > 0.001 ? `${formatarReais(reaisAntes)} de adiantamentos` : '',
      diariasAntes > 0.001 ? `${dias(diariasAntes)} de faltas` : '',
      horasAntes > 0.001 ? `${formatarHoras(horasAntes)} devida(s)` : '',
    ].filter(Boolean);
    linhas = [
      ...(doSaldo.length ? [{ rotulo: 'Saldo anterior', conta: doSaldo.join(' · '), valor: diariasAntes * preco.diaria + horasAntes * preco.debito + reaisAntes, origem: true }] : []),
      ...(s.debito - horasAntes > 0.001 ? [{ rotulo: 'Horas devidas do mês', conta: `${formatarHoras(s.debito - horasAntes)} × ${formatarReais(preco.debito)}`, valor: (s.debito - horasAntes) * preco.debito }] : []),
      ...(diariasMes > 0.001 ? [{ rotulo: 'Faltas e DSR do mês', conta: `${dias(diariasMes)} × ${formatarReais(preco.diaria)}${faltas > 0 ? ` (${faltas} ${faltas === 1 ? 'falta' : 'faltas'} e ${r.dsr} DSR)` : ''}`, valor: diariasMes * preco.diaria }] : []),
      ...doMes.map((p) => ({ rotulo: 'Adiantamento', conta: `${dataCurta(p.data)}${p.total > 1 ? ` · parcela ${p.numero}/${p.total}` : ''}${p.adiantamento.observacao ? ` · ${p.adiantamento.observacao}` : ''}`, valor: p.valor })),
      ...(Math.abs(ajuste) > 0.004 ? [{ rotulo: 'Ajuste de adiantamento', valor: ajuste }] : []),
    ];
    total = { rotulo: 'Desconto', valor: antes.desconto };
  } else {
    const quitado = depois.saldo - antes.saldo;
    linhas = [
      // Os mesmos valores das colunas; o que veio de antes está explicado no extrato de cada uma.
      { rotulo: 'Extras a pagar', valor: antes.extras },
      { rotulo: 'Desconto', valor: -antes.desconto },
      ...acerto.quitacoes.map((q, i) => ({
        quitacao: true,
        // Só a quitação que zerou o saldo não é parcial.
        rotulo: `${!q.valor ? 'Compensado' : depois.saldo === 0 && i === acerto.quitacoes.length - 1 ? 'Quitação' : 'Pagamento parcial'} em ${new Date(q.quando).toLocaleDateString('pt-BR')}`,
        // A última linha fecha a diferença, caso o salário tenha mudado depois da quitação.
        valor: i === acerto.quitacoes.length - 1 ? quitado + acerto.quitacoes.slice(0, -1).reduce((t, x) => t + x.valor, 0) : -q.valor,
      })),
    ].filter((l) => Math.abs(l.valor) > 0.004);
    total = { rotulo: depois.saldo > 0 ? 'A pagar' : depois.saldo < 0 ? 'A descontar' : 'Saldo', valor: depois.saldo };
  }
  const movimentos = linhas.some((l) => l.origem) ? movimentosAnteriores(f, mes, ctx, solicitacoes, quitacoes) : [];
  // Nas extras a hora vale o que ela paga (ou deixa de pagar); no desconto, a hora normal. Assim a lista fecha com a linha.
  const emDinheiro = (m: (typeof movimentos)[number]) =>
    m.horas * (coluna === 'desconto' ? preco.debito : m.cheio ? preco.cheio : preco.extra) - (coluna === 'desconto' ? m.diarias * preco.diaria + (m.reais ?? 0) : 0);
  return {
    linhas,
    total,
    movimentos: movimentos.map((m) => ({ ...m, emReais: emDinheiro(m) })).filter((m) => Math.abs(m.emReais) > 0.004),
  };
}
