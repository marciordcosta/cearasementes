import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatarHoras, horasLiquidas, NOMES_DIA, NOMES_DIA_CURTO, ORDEM_DIAS, simularJornada } from '../calculations';
import { formatarSaldo } from '../ponto';
import { simularEquipe } from '../simulacao';
import type { EscalaParametros, Funcionario, MudancaHora, Setor } from '../types';

interface ParametrosPanelProps {
  parametros: EscalaParametros;
  funcionarios: Funcionario[];
  setores: Setor[];
  onSalvar: (p: EscalaParametros) => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
/** Resumo ao lado das regras: o que elas dão de jornada, já com o que ainda não foi salvo. */
function ResumoDaJornada({ form, funcionarios, setores }: { form: EscalaParametros; funcionarios: Funcionario[]; setores: Setor[] }) {
  const j = simularJornada(form);
  // Ensaio com a equipe: só refaz quando o que influencia o sorteio muda. Sem feriados, pra mostrar a semana normal.
  const chave = JSON.stringify([form.diasTrabalhoSemana, form.horarioInicio, form.horarioFim, form.pausaMinutos, form.horariosDia, form.diasSemExpediente, form.horasSemanais, funcionarios, setores]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const equipe = useMemo(() => simularEquipe(form, funcionarios, setores, []), [chave]);
  const entre = ([a, b]: [number, number], texto: (v: number) => string = String) => (texto(a) === texto(b) ? texto(a) : `${texto(a)} a ${texto(b)}`);
  const nomes = (dias: number[]) => dias.map((d) => NOMES_DIA_CURTO[d]).join(', ');
  const titulo = 'mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]';

  return (
    <Card data-simulacao className="overflow-hidden divide-y divide-[var(--color-line)] text-sm text-[var(--color-text)]">
      <div className="p-4">
        <p className={titulo}>Jornada semanal · {Math.min(form.diasTrabalhoSemana, j.dias.length)} dias</p>
        {j.porFolga.length > 1 ? (
          <div className="space-y-1.5">
            <p className="text-xs">
              {form.diasSemExpediente.length > 0 ? `Descanso: ${nomes(form.diasSemExpediente)} (fechado) + 1 folga na semana.` : 'Descanso: 1 folga na semana.'}
            </p>
            {j.porFolga.map((g) => (
              <div key={g.horas} className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-xs text-[var(--color-text-soft)]">
                  Folga em {g.dias.length > 1 ? `um destes: ${nomes(g.dias)}` : nomes(g.dias)}
                </p>
                <strong className="num shrink-0">{formatarHoras(g.horas)}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="num text-lg font-bold">{j.menor === j.maior ? formatarHoras(j.menor) : `${formatarHoras(j.menor)} a ${formatarHoras(j.maior)}`}</p>
        )}
      </div>
      {equipe && (
        <div data-setores>
          <p className={`${titulo} !mb-0 px-4 pt-4`}>Média semanal por setor</p>
          {equipe.setores.map((s) => {
            const acima = s.media[1] > form.horasSemanais + 0.001;
            return (
              <div key={s.nome} className="px-4 py-3">
                <p className="font-semibold">
                  {s.nome} <span className="text-xs font-normal text-[var(--color-text-soft)]">· {s.pessoas} pessoa(s)</span>
                </p>
                <p className={`num text-xl font-bold leading-tight ${acima ? 'text-bad' : 'text-good'}`}>{entre(s.media, formatarHoras)}</p>
                <p className="num text-xs font-semibold">
                  {entre([s.media[0] - form.horasSemanais, s.media[1] - form.horasSemanais], formatarSaldo)} para {formatarHoras(form.horasSemanais)}
                </p>
                {!form.diasSemExpediente.includes(6) && (
                  <p className="num text-xs text-[var(--color-text-soft)]">{s.sabadoFixo ? 'Folga fixa no sábado' : `Sábados de folga: ${entre(s.sabadosNoMes)} no mês por pessoa`}</p>
                )}
                {!s.sabadoFixo && s.mesesSemSabado.length > 0 && <p className="mt-1 rounded bg-warn-soft px-1.5 py-1 text-xs text-warn">Alguém fica sem sábado de folga em: {s.mesesSemSabado.join(', ')}.</p>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

type HorarioDoDia = { inicio: string; fim: string; pausaMinutos: number };

const CHAVE_TRAVAR_INICIO = 'escalas.travarInicio';

function horarioDoDia(form: EscalaParametros, d: number): HorarioDoDia {
  const h = form.horariosDia[d];
  // Dia fechado aparece em branco; só mostra o que estiver sendo preenchido.
  if (form.diasSemExpediente.includes(d)) return { inicio: h && (!h.inicio || !h.fim) ? h.inicio : '', fim: h && (!h.inicio || !h.fim) ? h.fim : '', pausaMinutos: h?.pausaMinutos ?? form.pausaMinutos };
  return { inicio: h?.inicio ?? form.horarioInicio, fim: h?.fim ?? form.horarioFim, pausaMinutos: h?.pausaMinutos ?? form.pausaMinutos };
}

/** Com a trava, o primeiro dia útil aberto (segunda) dita o início e o intervalo dos outros dias úteis; sábado e domingo ficam livres. */
const diaQueManda = (form: EscalaParametros) => ORDEM_DIAS.find((d) => !form.diasSemExpediente.includes(d));
const diaUtil = (d: number) => d >= 1 && d <= 5;

/** Aplica a mudança de um dia e remonta o horário geral e as exceções. */
function comMudanca(form: EscalaParametros, travado: boolean, dia?: number, campos: Partial<HorarioDoDia> = {}): EscalaParametros {
  const semana = new Map(ORDEM_DIAS.map((d) => [d, { ...horarioDoDia(form, d), ...(d === dia ? campos : {}) }]));
  const manda = ORDEM_DIAS.find((d) => semana.get(d)!.inicio && semana.get(d)!.fim);
  if (travado && manda !== undefined) {
    const { inicio, pausaMinutos } = semana.get(manda)!;
    for (const [d, h] of semana) {
      if (!diaUtil(d) || !diaUtil(manda) || (!h.inicio && !h.fim)) continue;
      h.inicio = inicio;
      h.pausaMinutos = pausaMinutos;
    }
  }
  const fechados = ORDEM_DIAS.filter((d) => !semana.get(d)!.inicio || !semana.get(d)!.fim);
  const abertos = ORDEM_DIAS.filter((d) => !fechados.includes(d));
  const chave = (d: number) => JSON.stringify(semana.get(d));
  const vezes = (d: number) => abertos.filter((x) => chave(x) === chave(d)).length;
  const comum = abertos.length ? abertos.reduce((melhor, d) => (vezes(d) > vezes(melhor) ? d : melhor)) : null;
  const geral = comum === null ? { inicio: form.horarioInicio, fim: form.horarioFim, pausaMinutos: form.pausaMinutos } : semana.get(comum)!;
  const proprios = ORDEM_DIAS.filter((d) => (fechados.includes(d) ? !!(semana.get(d)!.inicio || semana.get(d)!.fim) : comum !== null && chave(d) !== chave(comum)));
  return {
    ...form,
    diasSemExpediente: fechados,
    horarioInicio: geral.inicio,
    horarioFim: geral.fim,
    pausaMinutos: geral.pausaMinutos,
    horariosDia: Object.fromEntries(proprios.map((d) => [d, semana.get(d)!])),
  };
}

/**
 * Um dia da semana por linha. Dia sem horário é dia sem expediente. Por trás continua um horário geral (o da maioria
 * dos dias abertos, usado também por quem tem horário próprio incompleto) e as exceções.
 */
function HorariosDaSemana({ form, setForm, travado }: { form: EscalaParametros; setForm: (p: EscalaParametros) => void; travado: boolean }) {
  const aberto = (d: number) => !form.diasSemExpediente.includes(d);
  const manda = diaQueManda(form);

  function mudar(dia: number, campos: Partial<HorarioDoDia>) {
    // Com o início travado, apagar o campo não fecha o dia (senão a semana toda pularia pro dia seguinte); pra fechar, o ✕.
    if (travado && dia === manda && campos.inicio === '' && campos.fim === undefined) return;
    setForm(comMudanca(form, travado, dia, campos));
  }

  const cabeca = 'px-1 pb-1 text-xs font-semibold text-[var(--color-text-soft)]';
  const horario = `num ${campoClasse} !px-1 text-center [&::-webkit-calendar-picker-indicator]:hidden`;
  return (
    <div className="overflow-x-auto">
      <table data-horarios-semana className="w-full border-collapse">
        <thead>
          <tr>
            <th className={`${cabeca} text-left`}>Dia</th>
            <th className={cabeca}>Início</th>
            <th className={cabeca}>Fim</th>
            <th className={`${cabeca} w-24`}>Pausa (min)</th>
            <th className={`${cabeca} hidden text-right sm:table-cell`}>Horas</th>
            <th className="w-6" />
          </tr>
        </thead>
        <tbody>
          {ORDEM_DIAS.map((d) => {
            const h = horarioDoDia(form, d);
            const segue = travado && manda !== undefined && d !== manda && diaUtil(d) && diaUtil(manda);
            const nome = NOMES_DIA[d];
            return (
              <tr key={d} data-dia={d} className="border-t border-[var(--color-line)]">
                <th className="py-1 pr-2 text-left text-sm font-semibold text-[var(--color-text)]">
                  <span className="hidden sm:inline">{nome}</span>
                  <span className="sm:hidden">{NOMES_DIA_CURTO[d]}</span>
                </th>
                <td className="px-1 py-1">
                  <input type="time" aria-label={`Início de ${nome}`} value={h.inicio} disabled={segue} onChange={(e) => mudar(d, { inicio: e.target.value })} className={`${horario} disabled:cursor-not-allowed disabled:opacity-50`} />
                </td>
                <td className="px-1 py-1">
                  <input type="time" aria-label={`Fim de ${nome}`} value={h.fim} onChange={(e) => mudar(d, { fim: e.target.value })} className={horario} />
                </td>
                {aberto(d) ? (
                  <>
                    <td className="px-1 py-1">
                      <input type="number" min="0" step="5" aria-label={`Pausa de ${nome}`} value={h.pausaMinutos} disabled={segue} onChange={(e) => mudar(d, { pausaMinutos: parseInt(e.target.value) || 0 })} className={`num ${campoClasse} !px-1 text-center disabled:cursor-not-allowed disabled:opacity-50`} />
                    </td>
                    <td className="num hidden px-1 py-1 text-right text-sm font-semibold text-[var(--color-text)] sm:table-cell">{formatarHoras(horasLiquidas(h.inicio, h.fim, h.pausaMinutos))}</td>
                  </>
                ) : (
                  <td className="px-1 py-1 text-center text-xs text-[var(--color-text-soft)]">
                    Sem expediente
                  </td>
                )}
                {!aberto(d) && <td className="hidden sm:table-cell" />}
                <td className="py-1 text-right">
                  {(h.inicio || h.fim) && (
                    <button type="button" onClick={() => mudar(d, { inicio: '', fim: '' })} title={`Deixar ${nome.toLowerCase()} sem expediente`} aria-label={`Limpar ${nome}`} className="px-1 text-xs text-[var(--color-text-soft)] hover:text-bad">
                      ✕
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';

const CAMPOS_HORA = [
  ['divisorHoras', 'Divisor do salário (horas/mês)'],
  ['adicionalExtra', 'Adicional de hora extra (%)'],
  ['adicionalDomingo', 'Adicional domingo/feriado (%)'],
] as const;

/** Divisor e adicionais: valores atuais + mudanças programadas por mês (não recalculam o que veio antes). */
function ValorDaHora({ form, setForm }: { form: EscalaParametros; setForm: (p: EscalaParametros) => void }) {
  const mudar = (i: number, campos: Partial<MudancaHora>) => setForm({ ...form, mudancasHora: form.mudancasHora.map((m, j) => (j === i ? { ...m, ...campos } : m)) });
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CAMPOS_HORA.map(([campo, rotulo]) => (
          <div key={campo}>
            <label className={rotuloClasse}>{rotulo}</label>
            <input type="number" min="0" value={form[campo]} onChange={(e) => setForm({ ...form, [campo]: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
        ))}
      </div>
      {form.mudancasHora.map((m, i) => (
        <div key={i} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={rotuloClasse}>A partir do mês</label>
            <div className="flex items-center gap-2">
              <input type="month" value={m.desde} onChange={(e) => mudar(i, { desde: e.target.value })} className={campoClasse} />
              <button type="button" onClick={() => setForm({ ...form, mudancasHora: form.mudancasHora.filter((_, j) => j !== i) })} title="Remover mudança" className="px-1 text-[var(--color-text-soft)] hover:text-bad">
                ✕
              </button>
            </div>
          </div>
          {CAMPOS_HORA.map(([campo, rotulo]) => (
            <div key={campo}>
              <label className={rotuloClasse}>{rotulo}</label>
              <input type="number" min="0" value={m[campo]} onChange={(e) => mudar(i, { [campo]: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
            </div>
          ))}
        </div>
      ))}
      <button
        type="button"
        onClick={() => setForm({ ...form, mudancasHora: [...form.mudancasHora, { desde: '', divisorHoras: form.divisorHoras, adicionalExtra: form.adicionalExtra, adicionalDomingo: form.adicionalDomingo }] })}
        className="text-xs font-semibold text-[var(--color-accent)] hover:underline"
      >
        + Programar mudança a partir de um mês
      </button>
    </div>
  );
}

export function ParametrosPanel({ parametros, funcionarios, setores, onSalvar }: ParametrosPanelProps) {
  const [form, setForm] = useState(parametros);
  useEffect(() => setForm(parametros), [parametros]);
  const [travarInicio, setTravarInicio] = useState(() => localStorage.getItem(CHAVE_TRAVAR_INICIO) === 'sim');

  function mudarTrava(travar: boolean) {
    localStorage.setItem(CHAVE_TRAVAR_INICIO, travar ? 'sim' : 'nao');
    setTravarInicio(travar);
    if (travar) setForm(comMudanca(form, true));
  }

  const alterado = JSON.stringify(form) !== JSON.stringify(parametros);

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-[var(--color-text)]">Regras da escala</p>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
        <Card className="space-y-3 p-4">
          <p className="text-sm font-bold text-[var(--color-text)]">Jornada</p>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div className="w-full max-w-[260px]">
            <label className={rotuloClasse}>Horas trabalhadas por semana</label>
            <input type="number" step="0.5" min="0" value={form.horasSemanais} onChange={(e) => setForm({ ...form, horasSemanais: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <label className="flex items-center gap-2 py-1.5 text-sm text-[var(--color-text)]">
            <input type="checkbox" checked={travarInicio} onChange={(e) => mudarTrava(e.target.checked)} />
            Travar horário inicial e intervalo (seg a sex)
          </label>
        </div>
        <div className="max-w-[560px] space-y-1 border-t border-[var(--color-line)] pt-3">
          <p className={rotuloClasse}>Horário de cada dia</p>
          <HorariosDaSemana form={form} setForm={setForm} travado={travarInicio} />
        </div>
        </Card>
        <Card className="space-y-3 p-4">
          <p className="text-sm font-bold text-[var(--color-text)]">Folgas e trocas</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className={rotuloClasse}>Máx. dias sem folga</label>
            <input type="number" step="1" min="0" value={form.maxDiasSeguidos} onChange={(e) => setForm({ ...form, maxDiasSeguidos: parseInt(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
        </div>
        </Card>
        <Card className="space-y-3 p-4">
          <p className="text-sm font-bold text-[var(--color-text)]">Ponto</p>
        <p className="text-xs text-[var(--color-text-soft)]">
          Tolerância da lei (CLT art. 58 §1º): até 5 min por marcação e 10 no dia não descontam nem viram extra. Passou, conta tudo.
        </p>
        </Card>
        <Card className="space-y-3 p-4">
          <p className="text-sm font-bold text-[var(--color-text)]">Hora extra (quando paga)</p>
        <ValorDaHora form={form} setForm={setForm} />
        </Card>
        <div className="flex justify-end">
          <Button variant="primary" disabled={!alterado || form.mudancasHora.some((m) => !m.desde)} onClick={() => onSalvar({ ...form, horariosDia: Object.fromEntries(Object.entries(form.horariosDia).filter(([d]) => !form.diasSemExpediente.includes(Number(d)))) })}>
            Salvar regras
          </Button>
        </div>
      </div>
      {/* No celular o resumo vem antes das regras; ao lado, acompanha a rolagem. */}
      <div className="order-first lg:sticky lg:top-0 lg:order-none lg:max-h-[68vh] lg:overflow-y-auto">
        <ResumoDaJornada form={form} funcionarios={funcionarios} setores={setores} />
      </div>
      </div>
    </div>
  );
}
