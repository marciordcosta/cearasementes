import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { paraISO, formatarHoras } from '../calculations';
import { horasVencidas, MESES_DO_BANCO, acertoDoMes, emReais, horasDoSaldo, temOQueQuitar, type Saldos, salarioNoMes } from '../acerto';
import { apurarDia, formatarReais, formatarSaldo, perdeDsr, taxasDoMes, type Apuracao } from '../ponto';
import { QuitarModal } from './QuitarModal';
import { ExtratoValores } from './ExtratoValores';
import { ResumoDoFuncionario } from './ResumoDoFuncionario';
import { TITULO_DO_VALOR, type ColunaDeValor } from '../valores';
import { periodosEmTexto, situacaoDoIntervalo } from '../intervalo';
import { dataCurta } from '../solicitacoes';
import type { Afastamento, ContextoEscala, Funcionario, Quitacao, Salario, Solicitacao } from '../types';
import { CampoDoAnexo } from './CampoDoAnexo';
import { marcacoes, sobras } from '../ocorrencias';

interface FechamentoModalProps {
  /** Guarda a apuração do mês: depois disso, mudanças de regra ou horário não mexem nele. */
  onFecharMes: (mes: string) => Promise<boolean>;
  onReabrirMes: (mes: string) => Promise<boolean>;
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  /** Vazio pra quem não é administrador. */
  salarios: Salario[];
  quitacoes: Quitacao[];
  onQuitar: (q: Omit<Quitacao, 'id' | 'quando' | 'quem'>) => Promise<boolean>;
  onDesfazerQuitacao: (q: Quitacao) => Promise<boolean>;
  admin: boolean;
  mesInicial: string;
  /** Põe, troca ou tira (`null`) o arquivo de um atestado. */
  onAnexar: (atestado: Afastamento, arquivo: File | null) => Promise<unknown>;
  onClose: () => void;
}

const horas = (h: number) => (h > 0.001 ? formatarHoras(h) : '—');
/** Cores do extrato: azul é o que soma a favor do funcionário, vermelho é desconto. */
const CREDITO = 'text-[#2563eb]';
const DEBITO = 'text-bad';
const ABONO = 'text-[#6b7280]';
const corDoSinal = (v: number) => (v > 0.001 ? CREDITO : v < -0.001 ? DEBITO : '');
const arredonda = (v: number) => Math.round(v * 100) / 100;

type Coluna = 'tudo' | 'extras' | 'faltas' | 'ausencias' | 'atestados' | 'saldo' | ColunaDeValor;

const TITULO: Record<Coluna, string> = { tudo: 'Resumo', extras: 'Banco de horas', faltas: 'Faltas', ausencias: 'Atrasos e saídas', atestados: 'Atestados', saldo: 'Saldo', ...TITULO_DO_VALOR };

/** Quanto o dia soma na coluna; `null` = o dia não entra nela. */
function valorNaColuna(a: Apuracao, coluna: Coluna): number | null {
  const se = (v: number) => (v > 0.001 ? v : null);
  if (coluna === 'extras') return se(a.extra);
  // Falta conta em dias; a abonada aparece, mas não soma.
  if (coluna === 'faltas') return a.dia.status === 'falta' ? (a.registro?.abonado ? 0 : 1) : null;
  if (coluna === 'ausencias') return a.dia.status === 'falta' ? null : se(a.debito + a.abonado + a.tolerado);
  return null;
}

const ATESTADO = 'text-[#6d28d9]';
/** Linha que separa a conta do saldo (horas) do que é contado em dias, fora dele. */
const FORA_DO_SALDO = 'border-l-2 border-[var(--color-line)]';
const emDias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const emDiarias = (n: number) => `${n} ${n === 1 ? 'diária' : 'diárias'}`;

/** Atestados que pegam o mês, cada um com os dias que caem dentro dele. */
function atestadosDoMes(f: Funcionario, mes: string, ctx: ContextoEscala) {
  const [ano, mes1] = mes.split('-').map(Number);
  const primeiro = `${mes}-01`;
  const ultimo = `${mes}-${new Date(ano, mes1, 0).getDate()}`;
  return ctx.afastamentos
    .filter((a) => a.funcionarioId === f.id && a.tipo === 'atestado' && a.dataInicio <= ultimo && a.dataFim >= primeiro)
    .sort((x, y) => x.dataInicio.localeCompare(y.dataInicio))
    .map((a) => {
      const de = a.dataInicio > primeiro ? a.dataInicio : primeiro;
      const ate = a.dataFim < ultimo ? a.dataFim : ultimo;
      return { a, dias: Number(ate.slice(8)) - Number(de.slice(8)) + 1 };
    });
}

const totalDeDias = (lista: { dias: number }[]) => lista.reduce((s, x) => s + x.dias, 0);
const periodoDo = (a: Afastamento) => (a.dataInicio === a.dataFim ? dataCurta(a.dataInicio) : `${dataCurta(a.dataInicio)} a ${dataCurta(a.dataFim)}`);

/** Os atestados do mês e o arquivo de cada um. Não entram no saldo. */
function Atestados({ f, mes, ctx, admin, onAnexar }: Pick<DetalheProps, 'f' | 'mes' | 'ctx' | 'admin'> & Pick<FechamentoModalProps, 'onAnexar'>) {
  const lista = atestadosDoMes(f, mes, ctx);
  const [enviando, setEnviando] = useState<string | null>(null);
  async function anexar(a: Afastamento, arquivo: File | null) {
    setEnviando(a.id);
    try {
      await onAnexar(a, arquivo);
    } finally {
      setEnviando(null);
    }
  }
  if (lista.length === 0) return <p className="text-sm text-[var(--color-text-soft)]">Nenhum atestado no mês.</p>;
  return (
    <div data-atestados>
      <ul className="divide-y divide-[var(--color-line)]">
        {lista.map(({ a, dias }) => (
          <li key={a.id} className="num space-y-1.5 py-2.5 text-sm text-[var(--color-text)]">
            <p className="flex justify-between gap-3">
              <strong>{periodoDo(a)}</strong>
              <strong className={ATESTADO}>{emDias(dias)}</strong>
            </p>
            {a.observacao && <p className="text-xs text-[var(--color-text-soft)]">{a.observacao}</p>}
            <CampoDoAnexo
              anexo={a.anexo ?? null}
              ocupado={enviando === a.id}
              onEscolher={admin ? (arquivo) => anexar(a, arquivo) : undefined}
              onRemover={admin ? () => window.confirm('Remover o arquivo deste atestado?') && anexar(a, null) : undefined}
            />
          </li>
        ))}
      </ul>
      <p className="num flex justify-between border-t-2 border-[var(--color-line)] pt-2 text-sm font-bold text-[var(--color-text)]">
        <span>Total no mês</span>
        <span className={ATESTADO}>{emDias(totalDeDias(lista))}</span>
      </p>
    </div>
  );
}

interface DetalheProps {
  f: Funcionario;
  mes: string;
  coluna: Coluna;
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  admin: boolean;
}

/** O saldo é a conta entre as colunas: cada linha com o total dela, que abre os dias. */
function ContaDoSaldo({ f, mes, ctx, solicitacoes, quitacoes, onAbrir }: Pick<DetalheProps, 'f' | 'mes' | 'ctx' | 'solicitacoes'> & { quitacoes: Quitacao[]; onAbrir: (coluna: Coluna) => void }) {
  const { r, anterior, antes, depois } = acertoDoMes(f, mes, ctx, solicitacoes, quitacoes);
  const veio = horasDoSaldo(anterior);
  const quitado = horasDoSaldo(depois) - horasDoSaldo(antes);
  const linhas: { rotulo: string; valor: number; coluna: Coluna | null; cor: string; temDias?: boolean }[] = [
    ...(Math.abs(veio) > 0.001 ? [{ rotulo: 'Saldo anterior', valor: veio, coluna: null, cor: corDoSinal(veio) }] : []),
    { rotulo: 'Banco de horas', valor: r.extra + r.extraCheio, coluna: 'extras', cor: CREDITO },
    // Só o que desconta; o abonado e o tolerado aparecem riscados nos dias.
    { rotulo: 'Atrasos e saídas', valor: -r.debito, coluna: 'ausencias', cor: DEBITO, temDias: r.ausencias > 0.001 },
    ...(Math.abs(r.folgas) > 0.001 ? [{ rotulo: 'Folgas pelo banco', valor: -r.folgas, coluna: null, cor: corDoSinal(-r.folgas) }] : []),
    ...(Math.abs(quitado) > 0.001 ? [{ rotulo: 'Quitado', valor: quitado, coluna: null, cor: ABONO }] : []),
  ];
  return (
    <div data-conta className="num text-sm text-[var(--color-text)]">
      <ul className="divide-y divide-[var(--color-line)]">
        {linhas.map((l) => {
          const tem = Math.abs(l.valor) > 0.001;
          const conteudo = (
            <>
              <span className="font-semibold">{l.rotulo}</span>
              <strong className={tem ? l.cor : 'text-[var(--color-text-soft)]'}>{tem ? formatarSaldo(l.valor) : '—'}</strong>
            </>
          );
          return (
            <li key={l.rotulo}>
              {(tem || l.temDias) && l.coluna ? (
                <button type="button" data-linha={l.coluna} title="Ver os dias" onClick={() => onAbrir(l.coluna!)} className="flex w-full justify-between py-2.5 text-left hover:bg-[var(--color-page)]">
                  {conteudo}
                </button>
              ) : (
                <p className="flex justify-between py-2.5">{conteudo}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="flex justify-between border-t-2 border-[var(--color-line)] pt-2.5 text-base font-bold">
        <span>Saldo</span>
        <span className={corDoSinal(horasDoSaldo(depois))}>{formatarSaldo(horasDoSaldo(depois))}</span>
      </p>
    </div>
  );
}

/** Extrato das extras (só o período a mais) ou dos atrasos e saídas: dia, período, tempo e, no que não desconta, o motivo. */
function ExtratoDeHoras({ f, ctx, dias, extras }: { f: Funcionario; ctx: ContextoEscala; dias: Apuracao[]; extras: boolean }) {
  // O saldo deste extrato: as extras dele, ou só o que desconta nele.
  const saldo = dias.reduce((s, a) => s + (extras ? a.extra : -a.debito), 0);
  return (
    <div data-detalhe className="num text-sm text-[var(--color-text)]">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-[var(--color-line)] text-xs text-[var(--color-text-soft)]">
            <th className="py-1.5 pr-2 font-semibold">Dia</th>
            <th className="py-1.5 pr-2 font-semibold">Horário</th>
            <th className="py-1.5 text-right font-semibold">Tempo</th>
          </tr>
        </thead>
        {dias.map((a) => {
          const data = a.dia.data;
          const notas = [a.registro?.observacao, ctx.justificativas.get(`${f.id}|${data}`) && `Justificativa: ${ctx.justificativas.get(`${f.id}|${data}`)}`].filter(Boolean).join(' · ');
          // Tolerado e abonado não descontam: o tempo aparece riscado, com o motivo embaixo.
          const itens = extras ? sobras(a, ctx.parametros.bancoSemanal).map((o) => ({ ...o, livre: '' })) : marcacoes(f, a, ctx);
          return (
            <tbody key={data} className="border-b border-[var(--color-line)] align-top">
              {itens.map((o, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap py-1.5 pr-2 font-bold">{i === 0 && dataCurta(data)}</td>
                  <td className="py-1.5 pr-2">
                    {o.rotulo}
                    {o.texto && <span className="block text-xs text-[var(--color-text-soft)]">{o.texto}</span>}
                  </td>
                  <td className={`whitespace-nowrap py-1.5 text-right ${o.livre ? ABONO : extras ? CREDITO : DEBITO}`}>
                    <strong className={o.livre ? 'line-through' : ''}>{formatarHoras(o.minutos / 60)}</strong>
                    {o.livre && <span className="block text-xs font-semibold">{o.livre}</span>}
                  </td>
                </tr>
              ))}
              {notas && (
                <tr>
                  <td />
                  <td colSpan={2} className="pb-1.5 text-xs text-[var(--color-text-soft)]">{notas}</td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
      <p data-saldo className="flex justify-between border-t-2 border-[var(--color-line)] py-2 text-base font-bold">
        <span>Saldo</span>
        <span className={corDoSinal(saldo)}>{formatarSaldo(saldo)}</span>
      </p>
    </div>
  );
}

/** Os dias do mês que formam o valor clicado. */
function Detalhe({ f, mes, coluna, ctx, admin }: Omit<DetalheProps, 'solicitacoes'>) {
  const [ano, mes1] = mes.split('-').map(Number);
  const linhas = Array.from({ length: new Date(ano, mes1, 0).getDate() }, (_, i) => apurarDia(f, `${mes}-${String(i + 1).padStart(2, '0')}`, ctx)).flatMap((a) => {
    const valor = valorNaColuna(a, coluna);
    return valor === null ? [] : [{ data: a.dia.data, a, valor }];
  });
  if (linhas.length === 0) return <p className="text-sm text-[var(--color-text-soft)]">Nada lançado no mês.</p>;
  if (coluna === 'ausencias' || coluna === 'extras') return <ExtratoDeHoras f={f} ctx={ctx} extras={coluna === 'extras'} dias={linhas.map((l) => l.a)} />;

  // Sobra a coluna de faltas.
  const dsr = linhas.filter((l) => perdeDsr(f, l.data, ctx)).length;
  const total = linhas.reduce((s, l) => s + l.valor, 0) + dsr;
  return (
    <div data-detalhe>
      <ul className="divide-y divide-[var(--color-line)]">
        {linhas.map(({ data, a }) => {
          const justificativa = ctx.justificativas.get(`${f.id}|${data}`);
          const intervalo = situacaoDoIntervalo(f, data, ctx);
          const notas = [
            admin && intervalo.periodos.length > 0 ? `cronômetro ${periodosEmTexto(intervalo.periodos)} (${Math.floor(intervalo.usadoSeg / 60)} min)` : '',
            perdeDsr(f, data, ctx) ? 'perde o DSR da semana' : '',
            a.registro?.observacao ?? '',
            justificativa ? `Justificativa: ${justificativa}` : '',
          ].filter(Boolean);
          const abonada = !!a.registro?.abonado;
          return (
            <li key={data} className="num flex items-start gap-3 py-2 text-sm text-[var(--color-text)]">
              <strong className="w-20 shrink-0">{dataCurta(data)}</strong>
              <span className="min-w-0 flex-1">
                Falta
                {notas.length > 0 && <span className="block text-xs text-[var(--color-text-soft)]">{notas.join(' · ')}</span>}
              </span>
              <span data-falta className={`shrink-0 text-right ${abonada ? ABONO : DEBITO}`}>
                <strong className={abonada ? 'line-through' : ''}>1 diária</strong>
                {abonada && <strong> abonada</strong>}
              </span>
            </li>
          );
        })}
      </ul>
      {dsr > 0 && (
        <p data-dsr className="num flex justify-between border-t border-[var(--color-line)] py-2 text-sm text-[var(--color-text)]">
          <span>DSR perdido (um por semana com falta)</span>
          <strong className={DEBITO}>{emDiarias(dsr)}</strong>
        </p>
      )}
      <p className="num flex justify-between border-t-2 border-[var(--color-line)] pt-2 text-sm font-bold text-[var(--color-text)]">
        <span>Total · {linhas.length} dia(s)</span>
        <span className={DEBITO}>{emDiarias(total)}</span>
      </p>
    </div>
  );
}

/** Valor da tabela que abre os dias que o formam. */
function Valor({ texto, abre, onClick }: { texto: string; abre: boolean; onClick: () => void }) {
  if (!abre) return <>{texto}</>;
  return (
    <button type="button" data-valor onClick={onClick} title="Ver os dias" className="underline decoration-dotted underline-offset-4 hover:decoration-solid">
      {texto}
    </button>
  );
}

/** Embaixo do valor do mês, o que entra na conta e não é dele: o que veio de antes, ou parcela de adiantamento. */
function DeFora({ texto, cor, onClick }: { texto: string; cor: string; onClick?: () => void }) {
  return (
    <span data-de-fora className={`block text-xs font-semibold ${cor}`}>
      <Valor texto={texto} abre={!!onClick} onClick={onClick ?? (() => {})} />
    </span>
  );
}

export function FechamentoModal({ funcionarios, ctx, solicitacoes, salarios, quitacoes, onQuitar, onDesfazerQuitacao, onFecharMes, onReabrirMes, admin, mesInicial, onAnexar, onClose }: FechamentoModalProps) {
  const [quitando, setQuitando] = useState<string | null>(null);
  // O saldo vira banco de horas: os valores em dinheiro só aparecem quando se vai pagar.
  const [pagando, setPagando] = useState(false);
  const [mes, setMes] = useState(mesInicial);
  const [aberto, setAberto] = useState<{ f: Funcionario; coluna: Coluna; doSaldo?: boolean } | null>(null);
  const taxas = taxasDoMes(ctx.parametros, mes);
  const linhas = funcionarios.map((f) => {
    const acerto = acertoDoMes(f, mes, ctx, solicitacoes, quitacoes);
    const salario = salarioNoMes(salarios, f.id, mes);
    // Adiantamento é dinheiro: aparece mesmo sem salário cadastrado ou sem apuração de ponto.
    const temAdiantamento = acerto.antes.reais !== 0 || acerto.quitacoes.some((q) => q.reais);
    const emDinheiro = (s: Saldos) => (admin && (temAdiantamento || (salario !== null && f.calculaPonto)) ? emReais(s, salario ?? 0, ctx.parametros, mes) : null);
    return {
      f,
      acerto,
      r: acerto.r,
      salario,
      horasAnteriores: horasDoSaldo(acerto.anterior),
      saldo: horasDoSaldo(acerto.depois),
      v: emDinheiro(acerto.antes),
      resta: emDinheiro(acerto.depois),
      quitado: acerto.quitacoes.reduce((s, q) => s + q.valor, 0),
    };
  });
  const aPagar = linhas.reduce((s, l) => s + Math.max(0, l.resta?.saldo ?? 0), 0);
  const aDescontar = linhas.reduce((s, l) => s + Math.max(0, -(l.resta?.saldo ?? 0)), 0);
  const emQuitacao = linhas.find((l) => l.f.id === quitando);
  const semLancamento = linhas.reduce((s, l) => s + l.r.semLancamento, 0);
  const vencidas = admin
    ? funcionarios.map((f) => ({ nome: f.nome, horas: horasVencidas(f, mes, ctx, solicitacoes, quitacoes) })).filter((v) => v.horas > 0)
    : [];
  const colunas = ['Funcionário', 'Banco de horas', 'Atrasos e saídas', 'Saldo', 'Faltas', 'Atestados', ...(admin ? ['Salário'] : []), ...(admin && pagando ? ['Extras a pagar', 'Desconto', 'A acertar'] : [])];

  async function exportar() {
    const XLSX = await import('xlsx');
    const planilha = XLSX.utils.json_to_sheet(
      linhas.map(({ f, r, salario, v, horasAnteriores, saldo, resta, quitado }) => ({
        Funcionário: f.nome,
        'Horas previstas': arredonda(r.previstas),
        'Horas lançadas': arredonda(r.trabalhadas),
        'Dias sem lançamento': r.semLancamento,
        'Banco de horas': arredonda(r.extra),
        'Banco domingo/feriado': arredonda(r.extraCheio),
        'Atrasos e saídas': arredonda(r.ausencias),
        'Folgas pelo banco': arredonda(r.folgas),
        'Saldo anterior': arredonda(horasAnteriores),
        'Saldo do mês': arredonda(r.saldo),
        'Saldo acumulado': arredonda(saldo),
        'Faltas (dias)': r.faltas,
        'Faltas abonadas (dias)': r.faltasAbonadas,
        'DSR perdidos (dias)': r.dsr,
        'Atestado (dias)': totalDeDias(atestadosDoMes(f, mes, ctx)),
        'Atestado (datas)': atestadosDoMes(f, mes, ctx).map(({ a }) => `${periodoDo(a)}${a.anexo ? ' (com anexo)' : ''}`).join('; '),
        Salário: salario ?? '',
        'Extras a pagar (R$)': v ? arredonda(v.extras) : '',
        'Faltas e DSR no desconto (R$)': v ? arredonda(v.faltas) : '',
        'Desconto (R$)': v ? arredonda(v.desconto) : '',
        'Quitado (R$)': v ? arredonda(quitado) : '',
        'A acertar (R$)': resta ? resta.saldo : '',
      })),
    );
    const livro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(livro, planilha, 'Fechamento');
    XLSX.writeFile(livro, `fechamento-${mes}.xlsx`);
  }

  return (
    <>
    <Modal open title="Horas e fechamento do mês" onClose={onClose} widthClassName="max-w-[95vw]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} className="rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]" />
          {admin && (
            <>
              {pagando && (
                <p className="num text-sm text-[var(--color-text)]">
                  A pagar: <strong className={CREDITO}>{formatarReais(aPagar)}</strong> · A descontar: <strong className={DEBITO}>{formatarReais(aDescontar)}</strong>
                </p>
              )}
              <Button variant={pagando ? 'primary' : 'action'} className="ml-auto" aria-pressed={pagando} onClick={() => setPagando(!pagando)}>
                {pagando ? 'Ocultar valores' : 'Pagar extra'}
              </Button>
              {funcionarios.some((f) => ctx.fechados?.has(`${f.id}|${mes}`)) ? (
                <Button variant="action" title="Mês fechado: os números estão travados" onClick={() => window.confirm('Reabrir o mês? Ele volta a ser calculado pelas regras e horários atuais.') && onReabrirMes(mes)}>
                  <Lock size={14} className="mr-1 inline" />
                  Reabrir mês
                </Button>
              ) : (
                mes < paraISO(new Date()).slice(0, 7) && (
                  <Button variant="action" onClick={() => window.confirm('Fechar o mês? Os números ficam travados: mudanças de regra, horário ou lançamento não mexem mais nele.') && onFecharMes(mes)}>
                    Fechar mês
                  </Button>
                )
              )}
              <Button variant="action" onClick={exportar}>
                Baixar planilha
              </Button>
            </>
          )}
        </div>
        {admin && semLancamento > 0 && <p className="rounded-md border border-warn/40 bg-warn-soft p-2 text-xs text-warn">{semLancamento} dia(s) de trabalho já passados sem entrada e saída: contam como cumpridos no horário.</p>}
        {vencidas.length > 0 && (
          <p data-vencidas className="rounded-md border border-bad/40 bg-bad-soft p-2 text-xs text-bad">
            Banco de horas com mais de {MESES_DO_BANCO} meses, a pagar (CLT art. 59 §5º): {vencidas.map((v) => `${v.nome} ${formatarHoras(v.horas)}`).join(', ')}.
          </p>
        )}
        <div className="overflow-x-auto rounded-lg border border-[var(--color-line)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-[var(--color-text-soft)]">
                {colunas.map((c, i) => (
                  <th key={i} className={`px-3 py-2 font-medium ${i === 0 ? 'text-left' : 'text-right'} ${c === 'Faltas' || c === 'Salário' ? FORA_DO_SALDO : ''}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ f, r, salario, v, horasAnteriores, saldo, resta, acerto }) => (
                  // Sem banco de horas: a linha fica travada, em cinza.
                  <tr key={f.id} title={f.calculaPonto ? undefined : 'Só registro: banco de horas desmarcado no setor ou no cadastro'} className={`num border-b border-[var(--color-line)] text-right ${f.calculaPonto ? 'text-[var(--color-text)]' : 'bg-[var(--color-page)] text-[var(--color-text-soft)]'}`}>
                    <td className="px-3 py-2 text-left">
                      <button type="button" onClick={() => setAberto({ f, coluna: 'tudo' })} className="font-semibold hover:underline">
                        {f.nome}
                      </button>
                    </td>
                    {f.calculaPonto ? (
                      <>
                        <td className={`px-3 py-2 ${corDoSinal(r.extra + r.extraCheio)}`}>
                          <Valor texto={horas(r.extra + r.extraCheio)} abre={r.extra + r.extraCheio > 0.001} onClick={() => setAberto({ f, coluna: 'extras' })} />
                          {acerto.anterior.extra + acerto.anterior.cheio > 0.001 && (
                            <DeFora texto={`anterior ${formatarSaldo(acerto.anterior.extra + acerto.anterior.cheio)}`} cor={CREDITO} onClick={admin ? () => setAberto({ f, coluna: 'extrasEmReais' }) : undefined} />
                          )}
                        </td>
                        <td className={`px-3 py-2 ${corDoSinal(-r.ausencias)}`}>
                          <Valor texto={horas(r.ausencias)} abre={r.ausencias > 0.001} onClick={() => setAberto({ f, coluna: 'ausencias' })} />
                          {acerto.anterior.debito > 0.001 && <DeFora texto={`anterior ${formatarSaldo(-acerto.anterior.debito)}`} cor={DEBITO} onClick={admin ? () => setAberto({ f, coluna: 'desconto' }) : undefined} />}
                        </td>
                        <td className={`px-3 py-2 font-bold ${corDoSinal(saldo)}`}>
                          <Valor texto={formatarSaldo(saldo)} abre={r.extra + r.extraCheio + r.debito + Math.abs(r.folgas) + r.abonoAusencias + Math.abs(horasAnteriores) + acerto.quitacoes.length > 0.001} onClick={() => setAberto({ f, coluna: 'saldo' })} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2">—</td>
                        <td className="px-3 py-2">—</td>
                        <td className="px-3 py-2">—</td>
                      </>
                    )}
                    <td className={`px-3 py-2 ${FORA_DO_SALDO} ${r.faltas > r.faltasAbonadas ? DEBITO : r.faltas ? ABONO : ''}`}>
                      <Valor texto={r.faltas ? emDias(r.faltas) : '—'} abre={r.faltas > 0} onClick={() => setAberto({ f, coluna: 'faltas' })} />
                      {acerto.anterior.diarias > 0.001 && (
                        <DeFora texto={`anterior ${emDiarias(Math.round(acerto.anterior.diarias * 100) / 100)}`} cor={DEBITO} onClick={admin ? () => setAberto({ f, coluna: 'desconto' }) : undefined} />
                      )}
                    </td>
                    <td className={`px-3 py-2 ${atestadosDoMes(f, mes, ctx).length ? ATESTADO : ''}`}>
                      <Valor texto={atestadosDoMes(f, mes, ctx).length ? emDias(totalDeDias(atestadosDoMes(f, mes, ctx))) : '—'} abre={atestadosDoMes(f, mes, ctx).length > 0} onClick={() => setAberto({ f, coluna: 'atestados' })} />
                    </td>
                    {admin && (
                      <>
                        <td className={`px-3 py-2 ${FORA_DO_SALDO}`}>{salario === null ? '—' : <Valor texto={formatarReais(salario)} abre onClick={() => setAberto({ f, coluna: 'salario' })} />}</td>
                        {pagando && (
                        <>
                        <td className={`px-3 py-2 ${corDoSinal(v?.extras ?? 0)}`}>{v ? <Valor texto={formatarReais(v.extras)} abre={v.extras > 0.004} onClick={() => setAberto({ f, coluna: 'extrasEmReais' })} /> : '—'}</td>
                        <td className={`px-3 py-2 ${corDoSinal(-(v?.desconto ?? 0))}`}>
                          {v ? <Valor texto={formatarReais(v.desconto)} abre={v.desconto > 0.004} onClick={() => setAberto({ f, coluna: 'desconto' })} /> : '—'}
                          {acerto.antes.reais > 0.004 && <DeFora texto={`adiantamento ${formatarReais(acerto.antes.reais)}`} cor={DEBITO} onClick={() => setAberto({ f, coluna: 'desconto' })} />}
                        </td>
                        <td data-acertar className="px-3 py-2">
                          {resta ? (
                            <div className="flex items-center justify-end gap-2">
                              <strong className={corDoSinal(resta.saldo)}>
                                <Valor
                                  texto={`${resta.saldo > 0 ? '+' : resta.saldo < 0 ? '−' : ''}${formatarReais(Math.abs(resta.saldo))}`}
                                  abre={resta.saldo !== 0 || acerto.quitacoes.length > 0}
                                  onClick={() => setAberto({ f, coluna: 'acertar' })}
                                />
                              </strong>
                              {(temOQueQuitar(acerto.depois, salario) || acerto.quitacoes.length > 0) && (
                                <Button variant="action" onClick={() => setQuitando(f.id)}>
                                  {temOQueQuitar(acerto.depois, salario) ? 'Quitar' : 'Quitado'}
                                </Button>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        </>
                        )}
                      </>
                    )}
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--color-text-soft)]">
          Saldo de horas = saldo anterior + extras − atrasos e saídas que descontam − folgas pelo banco − quitado. Variações de até 5 min por marcação e 10 no dia não contam. Atrasos não abatem as horas de domingo/feriado: elas são pagas ou viram folga. Falta não abonada desconta 1 diária (salário ÷ 30) mais o DSR da semana (um por semana). Adiantamentos entram no desconto, cada parcela no seu mês. O que não for quitado passa pro mês seguinte.{admin && <> Neste mês: hora = salário ÷ {taxas.divisorHoras}; adicional de {taxas.adicionalExtra}% ({taxas.adicionalDomingo}% em domingo/feriado). Estimativa de apoio:
          não calcula reflexos das extras (DSR sobre extras, encargos) nem substitui a folha ou o registro oficial de ponto.</>}
        </p>
      </div>
    </Modal>
    {aberto && (
      <Modal open title={`${aberto.f.nome} — ${TITULO[aberto.coluna]} · ${mes.split('-').reverse().join('/')}`} onClose={() => setAberto(aberto.doSaldo ? { f: aberto.f, coluna: 'saldo' } : null)} widthClassName={aberto.coluna === 'saldo' || aberto.coluna in TITULO_DO_VALOR ? 'max-w-[420px]' : 'max-w-[640px]'}>
        {aberto.coluna === 'tudo' ? (
          (() => {
            const linha = linhas.find((l) => l.f.id === aberto.f.id);
            return linha && <ResumoDoFuncionario f={aberto.f} mes={mes} ctx={ctx} solicitacoes={solicitacoes} quitacoes={quitacoes} salario={admin ? linha.salario : null} admin={admin} />;
          })()
        ) : aberto.coluna === 'saldo' ? (
          <ContaDoSaldo f={aberto.f} mes={mes} ctx={ctx} solicitacoes={solicitacoes} quitacoes={quitacoes} onAbrir={(coluna) => setAberto({ f: aberto.f, coluna, doSaldo: true })} />
        ) : aberto.coluna === 'atestados' ? (
          <Atestados f={aberto.f} mes={mes} ctx={ctx} admin={admin} onAnexar={onAnexar} />
        ) : aberto.coluna === 'salario' || aberto.coluna === 'extrasEmReais' || aberto.coluna === 'desconto' || aberto.coluna === 'acertar' ? (
          (() => {
            const linha = linhas.find((l) => l.f.id === aberto.f.id);
            return linha && (linha.salario !== null || aberto.coluna !== 'salario') ? <ExtratoValores coluna={aberto.coluna} mes={mes} f={aberto.f} ctx={ctx} solicitacoes={solicitacoes} quitacoes={quitacoes} acerto={linha.acerto} salario={linha.salario ?? 0} parametros={ctx.parametros} /> : null;
          })()
        ) : (
          <Detalhe f={aberto.f} mes={mes} coluna={aberto.coluna} ctx={ctx} admin={admin} />
        )}
      </Modal>
    )}
    {admin && emQuitacao && (
      <QuitarModal
        key={`${emQuitacao.f.id}-${mes}-${emQuitacao.acerto.quitacoes.length}`}
        funcionario={emQuitacao.f}
        mes={mes}
        acerto={emQuitacao.acerto}
        salario={emQuitacao.salario ?? 0}
        quitadoDepois={quitacoes.filter((q) => q.funcionarioId === emQuitacao.f.id && q.mes > mes).map((q) => q.mes).sort().at(-1)}
        parametros={ctx.parametros}
        onQuitar={onQuitar}
        onDesfazer={onDesfazerQuitacao}
        onClose={() => setQuitando(null)}
      />
    )}
    </>
  );
}
