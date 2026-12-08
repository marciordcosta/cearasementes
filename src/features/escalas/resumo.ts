/** Resumo completo do mês de um funcionário: a mesma estrutura vai pra janela e pro PDF. */
import { acertoDoMes, horasDoSaldo, precos, temSaldo, type Acerto } from './acerto';
import { parcelasDoFuncionario } from './adiantamento';
import { formatarHoras } from './calculations';
import { marcacoes, movimentosAnteriores, sobras } from './ocorrencias';
import { apurarDia, fecharMes, folgasDoBanco, formatarReais, formatarSaldo, perdeDsr } from './ponto';
import { dataCurta } from './solicitacoes';
import type { ContextoEscala, Funcionario, Quitacao, Solicitacao } from './types';
import { comSinal, montarExtrato, rotuloDosAtrasos, type ColunaDeValor } from './valores';

export type Tom = 'azul' | 'vermelho' | 'cinza';

export interface Item {
  texto: string;
  detalhes?: string[];
  valor?: string;
  tom?: Tom;
  riscado?: boolean;
  /** Por que o tempo não conta: aparece embaixo dele. */
  marca?: string;
}

export interface Secao {
  titulo: string;
  itens: Item[];
  totais?: Item[];
}

const doSinal = (v: number): Tom => (v > 0.004 ? 'azul' : v < -0.004 ? 'vermelho' : 'cinza');
const dataCompleta = (d: string) => d.split('-').reverse().join('/');
const emHoras = (v: number) => (Math.round(v * 60) ? formatarSaldo(v) : '—');

/** Os lançamentos do mês dia a dia, em tempo: extra, atraso, saída, falta, afastamento e folga pelo banco. */
function lancamentosDoMes(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[]): Item[] {
  const [ano, mes1] = mes.split('-').map(Number);
  const primeiro = `${mes}-01`;
  const ultimo = `${mes}-${new Date(ano, mes1, 0).getDate()}`;
  const lista: (Item & { data: string })[] = [];
  const lancar = (data: string, texto: string, item: Omit<Item, 'texto'> = {}) => lista.push({ data, texto: `${dataCurta(data)} · ${texto}`, ...item });

  for (let d = 1; d <= Number(ultimo.slice(8)); d++) {
    const data = `${mes}-${String(d).padStart(2, '0')}`;
    const a = apurarDia(f, data, ctx);
    const justificativa = ctx.justificativas.get(`${f.id}|${data}`);
    const notas = [a.registro?.observacao, justificativa && `Justificativa: ${justificativa}`].filter((x): x is string => !!x);
    const inicio = lista.length;
    if (a.dia.status === 'falta') {
      const abonada = !!a.registro?.abonado;
      const dsr = perdeDsr(f, data, ctx);
      lancar(data, dsr ? 'Falta e DSR' : 'Falta', { valor: dsr ? '2 diárias' : '1 diária', tom: abonada ? 'cinza' : 'vermelho', riscado: abonada, marca: abonada ? 'abonada' : undefined });
    } else {
      if (a.debito + a.abonado + a.tolerado > 0.001) {
        for (const o of marcacoes(f, a, ctx)) {
          const detalhes = o.texto ? [o.texto] : [];
          if (o.livre) lancar(data, o.rotulo, { detalhes, valor: formatarHoras(o.minutos / 60), tom: 'cinza', riscado: true, marca: o.livre });
          else lancar(data, o.rotulo, { detalhes, valor: formatarSaldo(-o.minutos / 60), tom: 'vermelho' });
        }
      }
      if (a.extra > 0.001) for (const o of sobras(a, ctx.parametros.bancoSemanal)) lancar(data, o.rotulo, { detalhes: o.texto ? [o.texto] : [], valor: formatarSaldo(o.minutos / 60), tom: 'azul' });
    }
    if (!notas.length) continue;
    if (lista.length === inicio) lancar(data, 'Observação', { detalhes: notas });
    else lista[inicio].detalhes = [...(lista[inicio].detalhes ?? []), ...notas];
  }
  for (const a of ctx.afastamentos) {
    if (a.funcionarioId !== f.id || a.dataInicio > ultimo || a.dataFim < primeiro) continue;
    const tipo = a.tipo === 'ferias' ? 'Férias' : a.tipo === 'atestado' ? 'Atestado' : 'Afastamento';
    lancar(a.dataInicio > primeiro ? a.dataInicio : primeiro, tipo, { detalhes: [`${dataCompleta(a.dataInicio)} a ${dataCompleta(a.dataFim)}`, ...(a.observacao ? [a.observacao] : [])] });
  }
  for (const s of folgasDoBanco(f, mes, ctx, solicitacoes)) lancar(s.dataA, 'Folga pelo banco de horas', { valor: formatarSaldo(-s.horas!), tom: doSinal(-s.horas!) });
  return lista.sort((x, y) => x.data.localeCompare(y.data));
}

/** Só o mês, sem o que veio de antes nem quitações: o acumulado fica na janela Horas. */
export function extratoSoDoMes(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[]): Secao {
  const [ano, mes1] = mes.split('-').map(Number);
  const { saldo } = fecharMes(f, ano, mes1 - 1, ctx, solicitacoes);
  const itens = lancamentosDoMes(f, mes, ctx, solicitacoes);
  return { titulo: 'Extrato do mês', itens: itens.length ? itens : [{ texto: 'Nada lançado no mês.' }], totais: [{ texto: 'Saldo do mês', valor: emHoras(saldo), tom: doSinal(saldo) }] };
}

/** O extrato da janela Horas: o saldo anterior, os lançamentos do mês e as quitações. */
function extratoDoMes(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[], quitacoes: Quitacao[], acerto: Acerto): Secao {
  const itens = lancamentosDoMes(f, mes, ctx, solicitacoes);
  const veio = horasDoSaldo(acerto.anterior);
  if (Math.abs(veio) > 0.001) {
    const origem = movimentosAnteriores(f, mes, ctx, solicitacoes, quitacoes).filter((m) => Math.round(m.horas * 60));
    itens.unshift({ texto: 'Saldo anterior', detalhes: origem.map((m) => `${dataCurta(m.data)} ${m.texto}${origem.length > 1 ? `: ${formatarSaldo(m.horas)}` : ''}`), valor: formatarSaldo(veio), tom: doSinal(veio) });
  }
  for (const q of acerto.quitacoes) {
    const horas = q.debito - q.extra - q.cheio;
    if (Math.round(horas * 60)) itens.push({ texto: `Quitado em ${new Date(q.quando).toLocaleDateString('pt-BR')}`, valor: formatarSaldo(horas), tom: 'cinza' });
  }
  const saldo = horasDoSaldo(acerto.depois);
  return {
    titulo: 'Extrato do mês',
    itens: itens.length ? itens : [{ texto: 'Nada lançado no mês.' }],
    totais: f.calculaPonto ? [{ texto: 'Saldo de horas', valor: emHoras(saldo), tom: doSinal(saldo) }] : undefined,
  };
}

/** `salario` nulo = sem valores em dinheiro (quem não administra, ou salário não cadastrado). */
export function resumoDoMes(f: Funcionario, mes: string, ctx: ContextoEscala, solicitacoes: Solicitacao[], quitacoes: Quitacao[], salario: number | null, admin: boolean): Secao[] {
  const acerto = acertoDoMes(f, mes, ctx, solicitacoes, quitacoes);
  const secoes = [extratoDoMes(f, mes, ctx, solicitacoes, quitacoes, acerto)];
  const temDinheiro = admin && (salario !== null || temSaldo(acerto.antes) || acerto.quitacoes.length > 0 || parcelasDoFuncionario(ctx.adiantamentos, f.id).some((p) => p.data.startsWith(mes)));
  if (!temDinheiro) return secoes;

  const extrato = (coluna: ColunaDeValor) => montarExtrato({ coluna, mes, acerto, salario: salario ?? 0, parametros: ctx.parametros, f, ctx, solicitacoes, quitacoes });
  const ganhos = extrato('extrasEmReais').linhas;
  const descontos = extrato('desconto').linhas.map((l) => ({ ...l, valor: -l.valor }));
  const acertar = extrato('acertar');
  // Extras e descontos viram uma lista só: o saldo anterior e os atrasos do mês entram cada um numa linha, já líquidos.
  const juntar = (rotulo: string, nomes: string[], conta?: string) => {
    const achadas = [...ganhos, ...descontos].filter((l) => nomes.includes(l.rotulo));
    return achadas.length ? [{ rotulo, conta, valor: achadas.reduce((t, l) => t + l.valor, 0) }] : [];
  };
  const nomeDosAtrasos = rotuloDosAtrasos(acerto.r.folgas);
  const atrasos = [nomeDosAtrasos, 'Horas devidas do mês'];
  const juntadas = ['Saldo anterior', ...atrasos];
  const solta = (l: { rotulo: string }) => !juntadas.includes(l.rotulo);
  const linhas = [
    ...juntar('Saldo anterior', ['Saldo anterior']),
    ...ganhos.filter(solta),
    ...juntar(nomeDosAtrasos, atrasos),
    ...descontos.filter(solta),
    ...acertar.linhas.filter((l) => l.quitacao),
  ].filter((l) => Math.abs(l.valor) > 0.004);

  const itens: Item[] = linhas.map((l) => ({ texto: l.rotulo, detalhes: l.conta ? [l.conta] : [], valor: comSinal(l.valor), tom: 'quitacao' in l && l.quitacao ? 'cinza' : doSinal(l.valor) }));
  const aberto = acertar.total.valor;
  const totais: Item[] = [{ texto: acertar.total.rotulo, valor: formatarReais(Math.abs(aberto)), tom: doSinal(aberto) }];
  if (salario !== null) {
    const preco = precos(salario, ctx.parametros, mes);
    itens.unshift({ texto: 'Salário', detalhes: [`hora ${formatarReais(preco.debito)} · extra ${formatarReais(preco.extra)} · domingo/feriado ${formatarReais(preco.cheio)} · diária ${formatarReais(preco.diaria)}`], valor: formatarReais(salario) });
    totais.push({ texto: 'Salário com o acerto', detalhes: ['Estimativa de apoio: não calcula encargos nem reflexos.'], valor: formatarReais(salario + aberto) });
  }
  secoes.push({ titulo: 'Valores', itens: itens.length ? itens : [{ texto: 'Nada no mês.' }], totais });
  return secoes;
}

const CORES: Record<Tom, [number, number, number]> = { azul: [37, 99, 235], vermelho: [180, 52, 52], cinza: [107, 114, 128] };
/** As fontes padrão do PDF não têm o sinal de menos nem o travessão. */
const limpo = (s: string) => s.replace(/[−–—]/g, '-').replace(/\u00a0/g, ' ');

export async function baixarResumoPdf(f: Funcionario, mes: string, secoes: Secao[]): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margem = 14;
  const largura = 210 - margem * 2;
  const direita = margem + largura - 2;
  let y = margem;
  const cabe = (altura: number) => {
    if (y + altura > 297 - margem) {
      pdf.addPage();
      y = margem;
    }
  };
  const letra = (tamanho: number, negrito: boolean, cor: [number, number, number]) => {
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
    pdf.setFontSize(tamanho);
    pdf.setTextColor(...cor);
  };

  letra(15, true, [17, 36, 63]);
  pdf.text(limpo(`Resumo do mês - ${f.nome}`), margem, y + 5);
  letra(9, false, [107, 114, 128]);
  pdf.text(`Referência ${mes.split('-').reverse().join('/')} · emitido em ${new Date().toLocaleDateString('pt-BR')}`, margem, y + 11);
  y += 17;

  const linha = (item: Item, negrito: boolean) => {
    letra(9.5, negrito, [26, 32, 44]);
    const texto = pdf.splitTextToSize(limpo(item.texto), largura - 45) as string[];
    letra(8, false, [107, 114, 128]);
    const detalhes = (item.detalhes ?? []).flatMap((d) => pdf.splitTextToSize(limpo(d), largura - 45) as string[]);
    const altura = Math.max(texto.length * 4.4 + detalhes.length * 3.6, item.marca ? 8 : 0) + 2.6;
    cabe(altura);
    letra(9.5, negrito, [26, 32, 44]);
    pdf.text(texto, margem + 2, y + 4);
    if (item.valor) {
      letra(9.5, true, item.tom ? CORES[item.tom] : [26, 32, 44]);
      const v = limpo(item.valor);
      pdf.text(v, direita, y + 4, { align: 'right' });
      if (item.riscado) {
        pdf.setDrawColor(107, 114, 128);
        pdf.line(direita - pdf.getTextWidth(v), y + 2.8, direita, y + 2.8);
      }
    }
    if (item.marca) {
      letra(8, false, CORES.cinza);
      pdf.text(item.marca, direita, y + 8, { align: 'right' });
    }
    if (detalhes.length) {
      letra(8, false, [107, 114, 128]);
      pdf.text(detalhes, margem + 2, y + 4 + texto.length * 4.4 - 0.4, { lineHeightFactor: 1.28 });
    }
    y += altura;
    pdf.setDrawColor(226, 230, 236);
    pdf.line(margem, y, margem + largura, y);
  };

  for (const s of secoes) {
    cabe(18);
    y += 3;
    pdf.setFillColor(17, 36, 63);
    pdf.rect(margem, y, largura, 7, 'F');
    letra(9.5, true, [255, 255, 255]);
    pdf.text(limpo(s.titulo), margem + 2, y + 4.8);
    y += 7;
    for (const item of s.itens) linha(item, false);
    for (const item of s.totais ?? []) linha(item, true);
  }
  pdf.save(`resumo-${f.nome.trim().toLowerCase().replace(/\s+/g, '-')}-${mes}.pdf`);
}
