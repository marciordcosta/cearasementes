import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { formatarHoras } from '../calculations';
import { apurarDia, fecharMes, formatarReais, formatarSaldo, perdeDsr, taxasDoMes, valores, type Apuracao } from '../ponto';
import { intervaloAlterado, periodosEmTexto, situacaoDoIntervalo } from '../intervalo';
import { dataCurta } from '../solicitacoes';
import type { ContextoEscala, Funcionario, Salario, Solicitacao } from '../types';

interface FechamentoModalProps {
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  /** Vazio pra quem não é administrador. */
  salarios: Salario[];
  admin: boolean;
  mesInicial: string;
  onDarFolga: (f: Funcionario, mes: string) => void;
  onClose: () => void;
}

const horas = (h: number) => (h > 0.001 ? formatarHoras(h) : '—');
/** Cores do extrato: azul é o que soma a favor do funcionário, vermelho é desconto. */
const CREDITO = 'text-[#2563eb]';
const DEBITO = 'text-bad';
const corDoSinal = (v: number) => (v > 0.001 ? CREDITO : v < -0.001 ? DEBITO : '');
const arredonda = (v: number) => Math.round(v * 100) / 100;

type Coluna = 'tudo' | 'extras' | 'faltas' | 'ausencias' | 'saldo';

const TITULO: Record<Coluna, string> = { tudo: 'Dias lançados', extras: 'Extras', faltas: 'Faltas', ausencias: 'Ausências (atrasos e saídas)', saldo: 'Saldo' };

/** Quanto o dia soma na coluna; `null` = o dia não entra nela. */
function valorNaColuna(a: Apuracao, coluna: Coluna): number | null {
  const se = (v: number) => (v > 0.001 ? v : null);
  if (coluna === 'extras') return se(a.extra);
  if (coluna === 'faltas') return a.dia.status === 'falta' ? se(a.debito) : null;
  if (coluna === 'ausencias') return a.dia.status === 'falta' ? null : se(a.debito);
  if (coluna === 'saldo') return a.extra > 0.001 || a.debito > 0.001 ? a.extra - a.debito : null;
  return null;
}

interface DetalheProps {
  f: Funcionario;
  mes: string;
  coluna: Coluna;
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  admin: boolean;
}

/** Os dias do mês que formam o valor clicado. */
function Detalhe({ f, mes, coluna, ctx, solicitacoes, admin }: DetalheProps) {
  const [ano, mes1] = mes.split('-').map(Number);
  const comSinal = coluna === 'saldo' || coluna === 'tudo';
  const dias = Array.from({ length: new Date(ano, mes1, 0).getDate() }, (_, i) => apurarDia(f, `${mes}-${String(i + 1).padStart(2, '0')}`, ctx)).flatMap((a) => {
    if (coluna === 'tudo') return a.registro || a.dia.status === 'falta' || (admin && ctx.intervalos.get(`${f.id}|${a.dia.data}`)?.periodos.length) ? [{ data: a.dia.data, a, valor: a.extra - a.debito }] : [];
    const valor = valorNaColuna(a, coluna);
    return valor === null ? [] : [{ data: a.dia.data, a, valor }];
  });
  // Folga trocada por horas desconta do saldo.
  const folgas = comSinal ? solicitacoes.filter((s) => s.funcionarioId === f.id && s.status === 'aprovada' && s.horas !== null && s.dataA.startsWith(mes)).map((s) => ({ data: s.dataA, a: null, valor: -s.horas! })) : [];
  const linhas: { data: string; a: Apuracao | null; valor: number }[] = [...dias, ...folgas].sort((x, y) => x.data.localeCompare(y.data));
  if (linhas.length === 0) return <p className="text-sm text-[var(--color-text-soft)]">Nenhum horário lançado no mês.</p>;
  const total = linhas.reduce((s, l) => s + l.valor, 0);
  const escrever = (v: number) => (comSinal ? formatarSaldo(v) : formatarHoras(v));
  const cor = (v: number) => (comSinal ? corDoSinal(v) : coluna === 'extras' ? CREDITO : DEBITO);

  return (
    <div data-detalhe>
      <ul className="divide-y divide-[var(--color-line)]">
        {linhas.map(({ data, a, valor }) => {
          const justificativa = ctx.justificativas.get(`${f.id}|${data}`);
          const intervalo = situacaoDoIntervalo(f, data, ctx);
          let horario = 'Folga trocada por horas';
          if (a) horario = a.dia.status === 'falta' ? 'Falta' : a.registro ? `Entrada ${a.registro.entrada ?? '—'} · saída ${a.registro.saida ?? '—'}` : 'Sem horário lançado';
          const notas =
            !a
              ? []
              : [
                  ...(a.registro?.saidas.map((s) => `fora ${s.inicio}–${s.fim}${s.motivo && ` (${s.motivo})`}`) ?? []),
                  a.registro?.entrada && (admin || intervaloAlterado(f, data, a.registro.pausaMinutos, ctx)) ? `intervalo ${a.registro.pausaMinutos} min` : '',
                  admin && intervalo.periodos.length > 0 ? `cronômetro ${periodosEmTexto(intervalo.periodos)} (${Math.floor(intervalo.usadoSeg / 60)} min)` : '',
                  a.adicionalCheio && a.extra > 0.001 ? 'extra de domingo/feriado' : '',
                  a.registro?.abonado ? 'abonado' : '',
                  perdeDsr(f, data, ctx) ? 'perde o DSR da semana' : '',
                  a.registro?.observacao ?? '',
                  justificativa ? `Justificativa: ${justificativa}` : '',
                ].filter(Boolean);
          return (
            <li key={`${data}-${a ? 'dia' : 'folga'}`} className="num flex items-start gap-3 py-2 text-sm text-[var(--color-text)]">
              <strong className="w-20 shrink-0">{dataCurta(data)}</strong>
              <span className="min-w-0 flex-1">
                {horario}
                {notas.length > 0 && <span className="block text-xs text-[var(--color-text-soft)]">{notas.join(' · ')}</span>}
              </span>
              {(!comSinal || Math.abs(valor) > 0.001) && <strong className={cor(valor)}>{escrever(valor)}</strong>}
            </li>
          );
        })}
      </ul>
      <p className="num flex justify-between border-t-2 border-[var(--color-line)] pt-2 text-sm font-bold text-[var(--color-text)]">
        <span>Total · {linhas.length} dia(s)</span>
        <span className={cor(total)}>{escrever(total)}</span>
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

export function FechamentoModal({ funcionarios, ctx, solicitacoes, salarios, admin, mesInicial, onDarFolga, onClose }: FechamentoModalProps) {
  const [mes, setMes] = useState(mesInicial);
  const [aberto, setAberto] = useState<{ f: Funcionario; coluna: Coluna } | null>(null);
  const [ano, mes1] = mes.split('-').map(Number);
  const taxas = taxasDoMes(ctx.parametros, mes);
  const linhas = funcionarios.map((f) => {
    const r = fecharMes(f, ano, mes1 - 1, ctx, solicitacoes);
    const salario = salarios.find((s) => s.funcionarioId === f.id)?.valor ?? null;
    return { f, r, salario, v: salario === null || !f.calculaPonto ? null : valores(r, salario, ctx.parametros, mes) };
  });
  const totalExtras = linhas.reduce((s, l) => s + (l.v?.extras ?? 0), 0);
  const totalDesconto = linhas.reduce((s, l) => s + (l.v?.desconto ?? 0), 0);
  const semLancamento = linhas.reduce((s, l) => s + l.r.semLancamento, 0);
  const colunas = ['Funcionário', 'Extras', 'Faltas', 'Ausências', 'Saldo', ...(admin ? ['Salário', 'Extras a pagar', 'Desconto', ''] : [])];

  async function exportar() {
    const XLSX = await import('xlsx');
    const planilha = XLSX.utils.json_to_sheet(
      linhas.map(({ f, r, salario, v }) => ({
        Funcionário: f.nome,
        'Horas previstas': arredonda(r.previstas),
        'Horas lançadas': arredonda(r.trabalhadas),
        'Dias sem lançamento': r.semLancamento,
        Extras: arredonda(r.extra),
        'Extras domingo/feriado': arredonda(r.extraCheio),
        Faltas: arredonda(r.faltas),
        'DSR perdidos (dias)': r.dsr,
        'Ausências (atrasos e saídas)': arredonda(r.debito - r.faltas),
        'Folgas por horas': arredonda(r.folgas),
        Saldo: arredonda(r.saldo),
        Salário: salario ?? '',
        'Extras a pagar (R$)': v ? arredonda(v.extras) : '',
        'DSR no desconto (R$)': v ? arredonda(v.dsr) : '',
        'Desconto (R$)': v ? arredonda(v.desconto) : '',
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
              <p className="num text-sm text-[var(--color-text)]">
                Extras a pagar: <strong className={CREDITO}>{formatarReais(totalExtras)}</strong> · Descontos: <strong className={DEBITO}>{formatarReais(totalDesconto)}</strong>
              </p>
              <Button variant="action" className="ml-auto" onClick={exportar}>
                Baixar planilha
              </Button>
            </>
          )}
        </div>
        {admin && semLancamento > 0 && <p className="rounded-md border border-warn/40 bg-warn-soft p-2 text-xs text-warn">{semLancamento} dia(s) de trabalho já passados sem entrada e saída: contam como cumpridos no horário.</p>}
        <div className="overflow-x-auto rounded-lg border border-[var(--color-line)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-[var(--color-text-soft)]">
                {colunas.map((c, i) => (
                  <th key={i} className={`px-3 py-2 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ f, r, salario, v }) => (
                  <tr key={f.id} className="num border-b border-[var(--color-line)] text-right text-[var(--color-text)]">
                    <td className="px-3 py-2 text-left">
                      <button type="button" onClick={() => setAberto({ f, coluna: 'tudo' })} className="font-semibold hover:underline">
                        {f.nome}
                      </button>
                      {!f.calculaPonto && <span className="ml-1 text-xs text-[var(--color-text-soft)]">(só registro)</span>}
                    </td>
                    <td className={`px-3 py-2 ${corDoSinal(r.extra + r.extraCheio)}`}>
                      <Valor texto={horas(r.extra + r.extraCheio)} abre={r.extra + r.extraCheio > 0.001} onClick={() => setAberto({ f, coluna: 'extras' })} />
                    </td>
                    <td className={`px-3 py-2 ${corDoSinal(-r.faltas)}`}>
                      <Valor texto={horas(r.faltas)} abre={r.faltas > 0.001} onClick={() => setAberto({ f, coluna: 'faltas' })} />
                      {r.dsr > 0 && <span className="block text-xs">+ {r.dsr} DSR</span>}
                    </td>
                    <td className={`px-3 py-2 ${corDoSinal(-(r.debito - r.faltas))}`}>
                      <Valor texto={horas(r.debito - r.faltas)} abre={r.debito - r.faltas > 0.001} onClick={() => setAberto({ f, coluna: 'ausencias' })} />
                    </td>
                    <td className={`px-3 py-2 font-bold ${corDoSinal(r.saldo)}`}><Valor texto={formatarSaldo(r.saldo)} abre={r.extra + r.extraCheio + r.debito + r.folgas > 0.001} onClick={() => setAberto({ f, coluna: 'saldo' })} /></td>
                    {admin && (
                      <>
                        <td className="px-3 py-2">{salario === null ? '—' : formatarReais(salario)}</td>
                        <td className={`px-3 py-2 ${corDoSinal(v?.extras ?? 0)}`}>{v ? formatarReais(v.extras) : '—'}</td>
                        <td className={`px-3 py-2 ${corDoSinal(-(v?.desconto ?? 0))}`}>
                          {v ? formatarReais(v.desconto) : '—'}
                          {!!v?.dsr && <span className="block text-xs">DSR {formatarReais(v.dsr)}</span>}
                        </td>
                        <td className="px-3 py-2">
                          {f.calculaPonto && r.saldo > 0.001 && (
                            <Button variant="action" onClick={() => onDarFolga(f, mes)}>
                              Trocar por folga
                            </Button>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--color-text-soft)]">
          Faltas, ausências e folgas por horas são abatidas das extras antes de calcular. Falta não abonada também perde o DSR da semana (um por semana).{admin && <> Neste mês: hora = salário ÷ {taxas.divisorHoras}; adicional de {taxas.adicionalExtra}% ({taxas.adicionalDomingo}% em domingo/feriado); DSR = salário ÷ 30. Estimativa de apoio:
          não calcula reflexos das extras (DSR sobre extras, encargos) nem substitui a folha ou o registro oficial de ponto.</>}
        </p>
      </div>
    </Modal>
    {aberto && (
      <Modal open title={`${aberto.f.nome} — ${TITULO[aberto.coluna]} · ${mes.split('-').reverse().join('/')}`} onClose={() => setAberto(null)} widthClassName="max-w-[640px]">
        <Detalhe f={aberto.f} mes={mes} coluna={aberto.coluna} ctx={ctx} solicitacoes={solicitacoes} admin={admin} />
      </Modal>
    )}
    </>
  );
}
