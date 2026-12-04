/** O que compõe as horas de um dia, e o que veio dos meses anteriores no saldo. */
import { acertoDoMes, horasDoSaldo, temSaldo } from './acerto';
import { parcelasDoFuncionario } from './adiantamento';
import { paraISO, pausaDoDia } from './calculations';
import { apurarDia, folgasDoBanco, perdeDsr, type Apuracao } from './ponto';
import type { ContextoEscala, Funcionario, Quitacao, Solicitacao } from './types';

/** O que faltou na jornada do dia, marcação por marcação. */
export function ocorrencias(f: Funcionario, a: Apuracao, ctx: ContextoEscala) {
  const { dia, registro: r } = a;
  if (!r?.entrada || !r.saida || !dia.inicio || !dia.fim) return [];
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const pausa = pausaDoDia(f, ctx.parametros, dia.diaSemana);
  return [
    { texto: `${dia.inicio} às ${r.entrada}`, rotulo: 'Atraso na entrada', minutos: min(r.entrada) - min(dia.inicio) },
    { texto: `${r.saida} às ${dia.fim}`, rotulo: 'Saída antecipada', minutos: min(dia.fim) - min(r.saida) },
    { texto: `${r.pausaMinutos} min · previsto ${pausa} min`, rotulo: 'Intervalo maior', minutos: r.pausaMinutos - pausa },
    ...r.saidas.map((x) => ({ texto: `${x.inicio} às ${x.fim}${x.motivo && ` · ${x.motivo}`}`, rotulo: 'Saída durante o dia', minutos: min(x.fim) - min(x.inicio) })),
  ].filter((o) => o.minutos > 0);
}

/**
 * Os atrasos e saídas do dia como aparecem nos extratos: o que não desconta vem marcado. Quando a tolerância cobre só
 * parte do atraso, ele aparece em duas linhas (a coberta e a que desconta).
 */
export function marcacoes(f: Funcionario, a: Apuracao, ctx: ContextoEscala) {
  const achadas = ocorrencias(f, a, ctx);
  const todas = achadas.length ? achadas : [{ rotulo: 'Jornada menor que a prevista', texto: '', minutos: (a.debito + a.abonado + a.tolerado) * 60 }];
  let tolerar = Math.round(a.tolerado * 60);
  return todas.flatMap((o) => {
    if (a.abonado > 0.001) return [{ ...o, livre: 'abonado' }];
    const coberto = o.rotulo === 'Atraso na entrada' || !achadas.length ? Math.min(tolerar, Math.round(o.minutos)) : 0;
    tolerar -= coberto;
    const resto = Math.round(o.minutos) - coberto;
    return [...(coberto ? [{ ...o, minutos: coberto, livre: 'tolerância' }] : []), ...(resto > 0 ? [{ ...o, minutos: resto, livre: '' }] : [])];
  });
}

/** O que conta como extra no dia: o que passou da jornada e o que a própria escala passa do limite da semana. */
export function sobras(a: Apuracao): { rotulo: string; texto: string; minutos: number }[] {
  const daSemana = a.semana > 0.001 ? [{ rotulo: 'Acima do limite semanal', texto: '', minutos: a.semana * 60 }] : [];
  const doDia = a.extra - a.semana;
  return doDia * 60 < 0.5 ? daSemana : [...sobrasDaJornada({ ...a, extra: doDia }), ...daSemana];
}

function sobrasDaJornada(a: Apuracao) {
  const { dia, registro: r } = a;
  const cheio = a.adicionalCheio ? ' (domingo/feriado)' : '';
  // Dia sem jornada prevista (extra, folga, fechado): tudo o que foi trabalhado conta.
  if (dia.extra || a.previstas === 0 || !r?.entrada || !r.saida || !dia.inicio || !dia.fim) {
    const de = r?.entrada ?? dia.inicio;
    const ate = r?.saida ?? dia.fim;
    // Escalado num feriado: o dia todo é do feriado.
    const rotulo = dia.feriado && dia.trabalha && !dia.extra && a.adicionalCheio ? 'Feriado trabalhado' : `Dia extra${cheio}`;
    return [{ rotulo, texto: de && ate ? `${de} às ${ate}` : '', minutos: a.extra * 60 }];
  }
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const antes = min(dia.inicio) - min(r.entrada);
  const depois = min(r.saida) - min(dia.fim);
  const lista = [
    { rotulo: `Banco de horas${cheio}`, texto: `${r.entrada} às ${dia.inicio}`, minutos: antes },
    { rotulo: `Banco de horas${cheio}`, texto: `${dia.fim} às ${r.saida}`, minutos: depois },
  ].filter((o) => o.minutos > 0);
  // O resto vem de intervalo menor que o previsto.
  const resto = Math.round(a.extra * 60) - lista.reduce((s, o) => s + o.minutos, 0);
  if (resto > 0) lista.push({ rotulo: `Banco de horas${cheio}`, texto: `Intervalo de ${r.pausaMinutos} min`, minutos: resto });
  return lista;
}

export interface Movimento {
  data: string;
  texto: string;
  /** Horas a favor (+) ou a dever (−). */
  horas: number;
  /** Diárias a descontar (falta e DSR). */
  diarias: number;
  /** Extra com adicional de domingo/feriado. */
  cheio?: boolean;
  /** Adiantamento a descontar, em reais. */
  reais?: number;
}

const anteriorA = (mes: string) => {
  const [ano, m] = mes.split('-').map(Number);
  return m === 1 ? `${ano - 1}-12` : `${ano}-${String(m - 1).padStart(2, '0')}`;
};

/** Dia a dia, o que formou o saldo trazido pro mês: volta até o último mês que começou zerado. */
export function movimentosAnteriores(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[], quitacoes: Quitacao[]): Movimento[] {
  const lista: Movimento[] = [];
  let atual = mes;
  for (let i = 0; i < 36; i++) {
    const veio = acertoDoMes(f, atual, ctx, solicitacoes, quitacoes).anterior;
    if (!temSaldo(veio)) break;
    atual = anteriorA(atual);
    const [ano, m] = atual.split('-').map(Number);
    for (let d = 1; d <= new Date(ano, m, 0).getDate(); d++) {
      const data = `${atual}-${String(d).padStart(2, '0')}`;
      const a = apurarDia(f, data, ctx);
      if (a.dia.status === 'falta') {
        const dsr = perdeDsr(f, data, ctx);
        if (a.debito > 0) lista.push({ data, texto: dsr ? 'Falta e DSR' : 'Falta', horas: 0, diarias: dsr ? 2 : 1 });
        continue;
      }
      if (a.debito > 0.001) {
        const itens = marcacoes(f, a, ctx).filter((o) => !o.livre);
        lista.push({ data, texto: itens.map((o) => `${o.rotulo} ${o.texto}`.trim()).join(', ') || 'Jornada menor que a prevista', horas: -a.debito, diarias: 0 });
      }
      if (a.extra > 0.001) lista.push({ data, texto: sobras(a).map((o) => `${o.rotulo} ${o.texto}`.trim()).join(', '), horas: a.extra, diarias: 0, cheio: a.adicionalCheio });
    }
    for (const s of folgasDoBanco(f, atual, ctx, solicitacoes)) lista.push({ data: s.dataA, texto: 'Folga pelo banco de horas', horas: -s.horas!, diarias: 0 });
    const doMes = acertoDoMes(f, atual, ctx, solicitacoes, quitacoes);
    for (const p of parcelasDoFuncionario(ctx.adiantamentos, f.id)) if (p.data.startsWith(atual)) lista.push({ data: p.data, texto: `Adiantamento ${p.numero}/${p.total}`, horas: 0, diarias: 0, reais: p.valor });
    if (doMes.quitacoes.length) lista.push({ data: paraISO(new Date(doMes.quitacoes.at(-1)!.quando)), texto: 'Quitação', horas: horasDoSaldo(doMes.depois) - horasDoSaldo(doMes.antes), diarias: doMes.depois.diarias - doMes.antes.diarias, reais: doMes.depois.reais - doMes.antes.reais });
  }
  return lista.sort((x, y) => x.data.localeCompare(y.data));
}
