import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { folgaPelaMedia, formatarHoras, horasLiquidas, NOMES_DIA, NOMES_DIA_CURTO, ORDEM_DIAS } from '../calculations';
import type { EscalaParametros, MudancaHora } from '../types';

interface ParametrosPanelProps {
  parametros: EscalaParametros;
  onSalvar: (p: EscalaParametros) => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
function SeletorDias({ valor, onChange }: { valor: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ORDEM_DIAS.map((dia) => {
        const marcado = valor.includes(dia);
        return (
          <button
            key={dia}
            type="button"
            onClick={() => onChange(marcado ? valor.filter((d) => d !== dia) : [...valor, dia])}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
              marcado ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)] hover:bg-[var(--color-line)]/40'
            }`}
          >
            {NOMES_DIA_CURTO[dia]}
          </button>
        );
      })}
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
    <div className="space-y-2 border-t border-[var(--color-line)] pt-3">
      <p className="text-sm font-semibold text-[var(--color-text)]">Valor da hora extra</p>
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

export function ParametrosPanel({ parametros, onSalvar }: ParametrosPanelProps) {
  const [form, setForm] = useState(parametros);
  useEffect(() => setForm(parametros), [parametros]);

  const alterado = JSON.stringify(form) !== JSON.stringify(parametros);
  const horasDia = horasLiquidas(form.horarioInicio, form.horarioFim, form.pausaMinutos);
  // Horas de cada dia aberto (usando o horário específico do dia, se houver); a semana mais pesada = os N dias mais longos.
  const horasDosDias = ORDEM_DIAS.filter((d) => !form.diasSemExpediente.includes(d))
    .map((d) => {
      const h = form.horariosDia[d] ?? { inicio: form.horarioInicio, fim: form.horarioFim };
      return horasLiquidas(h.inicio, h.fim, form.horariosDia[d]?.pausaMinutos ?? form.pausaMinutos);
    })
    .sort((a, b) => b - a);
  const horasSemana = horasDosDias.slice(0, form.diasTrabalhoSemana).reduce((s, h) => s + h, 0);
  function alterarPausaDia(dia: number, minutos: number) {
    const atual = form.horariosDia[dia];
    if (atual) setForm({ ...form, horariosDia: { ...form.horariosDia, [dia]: { ...atual, pausaMinutos: minutos } } });
  }
  function alterarHorarioDia(dia: number, campo: 'inicio' | 'fim' | null, valor?: string) {
    const novo = { ...form.horariosDia };
    if (campo === null) delete novo[dia];
    else novo[dia] = { ...(novo[dia] ?? { inicio: form.horarioInicio, fim: form.horarioFim }), [campo]: valor as string };
    setForm({ ...form, horariosDia: novo });
  }
  const folgasSemana = 7 - form.diasTrabalhoSemana;

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-[var(--color-text)]">Regras da escala</p>
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={rotuloClasse}>Horas semanais (limite)</label>
            <input type="number" step="0.5" min="0" value={form.horasSemanais} onChange={(e) => setForm({ ...form, horasSemanais: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <div>
            <label className={rotuloClasse}>Dias de trabalho por semana</label>
            <input type="number" step="1" min="1" max="7" value={form.diasTrabalhoSemana} onChange={(e) => setForm({ ...form, diasTrabalhoSemana: Math.min(7, Math.max(1, parseInt(e.target.value) || 1)) })} className={`num ${campoClasse}`} />
          </div>
          <div>
            <label className={rotuloClasse}>Horário de início</label>
            <input type="time" value={form.horarioInicio} onChange={(e) => setForm({ ...form, horarioInicio: e.target.value })} className={campoClasse} />
          </div>
          <div>
            <label className={rotuloClasse}>Horário de fim</label>
            <input type="time" value={form.horarioFim} onChange={(e) => setForm({ ...form, horarioFim: e.target.value })} className={campoClasse} />
          </div>
          <div>
            <label className={rotuloClasse}>Pausa / intervalo (minutos)</label>
            <input type="number" step="5" min="0" value={form.pausaMinutos} onChange={(e) => setForm({ ...form, pausaMinutos: parseInt(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <div>
            <label className={rotuloClasse}>Descanso mínimo entre jornadas (h)</label>
            <input type="number" step="0.5" min="0" value={form.descansoMinimoHoras} onChange={(e) => setForm({ ...form, descansoMinimoHoras: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <div>
            <label className={rotuloClasse}>Avisar jornada acima de (h por dia)</label>
            <input type="number" step="0.5" min="0" value={form.maxHorasDia} onChange={(e) => setForm({ ...form, maxHorasDia: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <div>
            <label className={rotuloClasse}>Máximo de dias seguidos sem folga</label>
            <input type="number" step="1" min="0" value={form.maxDiasSeguidos} onChange={(e) => setForm({ ...form, maxDiasSeguidos: parseInt(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <div>
            <label className={rotuloClasse}>Máximo de folgas por semana (nas trocas)</label>
            <input type="number" min="1" max="6" value={form.maxFolgasSemana} onChange={(e) => setForm({ ...form, maxFolgasSemana: Math.min(6, Math.max(1, parseInt(e.target.value) || 1)) })} className={`num ${campoClasse}`} />
            <p className="mt-1 text-xs text-[var(--color-text-soft)]">
              {folgaPelaMedia(form) ? 'Troca liberada em dias de escala, pela média do mês (exige acordo/convenção).' : `Troca só clicando na folga. Acima de ${7 - form.diasTrabalhoSemana} libera os dias de escala.`} Dia fechado conta.
            </p>
          </div>
          <div>
            <label className={rotuloClasse}>Mínimo de intervalo (min)</label>
            <input type="number" min="0" step="5" value={form.intervaloMinimoMinutos} onChange={(e) => setForm({ ...form, intervaloMinimoMinutos: parseInt(e.target.value) || 0 })} className={`num ${campoClasse}`} />
            <p className="mt-1 text-xs text-[var(--color-text-soft)]">O cronômetro só para depois disso, e o horário do dia não aceita intervalo menor.</p>
          </div>
          <div>
            <label className={rotuloClasse}>Tolerância de ponto (min no dia)</label>
            <input type="number" min="0" value={form.toleranciaMinutos} onChange={(e) => setForm({ ...form, toleranciaMinutos: parseInt(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-[var(--color-text)]">
            <input type="checkbox" checked={form.folgasConsecutivas} onChange={(e) => setForm({ ...form, folgasConsecutivas: e.target.checked })} className="accent-[var(--color-navy)]" />
            Preferir folgas seguidas no sorteio
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-[var(--color-text)]">
            <input type="checkbox" checked={form.domingoFolgaMinimo > 0} onChange={(e) => setForm({ ...form, domingoFolgaMinimo: e.target.checked ? 1 : 0 })} className="accent-[var(--color-navy)]" />
            Avisar se trabalhar no domingo
          </label>
        </div>
        <ValorDaHora form={form} setForm={setForm} />
        <div className="space-y-2 border-t border-[var(--color-line)] pt-3">
          <label className={rotuloClasse}>Horário diferente em algum dia da semana (ex.: sábado mais curto)</label>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            {ORDEM_DIAS.filter((d) => !form.diasSemExpediente.includes(d)).map((d) => {
              const h = form.horariosDia[d];
              return (
                <div key={d} className="flex items-center gap-2 text-sm">
                  <label className="flex w-28 items-center gap-1.5 text-[var(--color-text)]">
                    <input type="checkbox" checked={!!h} onChange={(e) => (e.target.checked ? alterarHorarioDia(d, 'inicio', form.horarioInicio) : alterarHorarioDia(d, null))} className="accent-[var(--color-navy)]" />
                    {NOMES_DIA[d]}
                  </label>
                  {h ? (
                    <>
                      <input type="time" value={h.inicio} onChange={(e) => alterarHorarioDia(d, 'inicio', e.target.value)} className={campoClasse} />
                      <span className="text-xs text-[var(--color-text-soft)]">às</span>
                      <input type="time" value={h.fim} onChange={(e) => alterarHorarioDia(d, 'fim', e.target.value)} className={campoClasse} />
                      <span className="whitespace-nowrap text-xs text-[var(--color-text-soft)]">pausa (min)</span>
                      <input
                        type="number"
                        min="0"
                        step="5"
                        value={h.pausaMinutos ?? form.pausaMinutos}
                        onChange={(e) => alterarPausaDia(d, parseInt(e.target.value) || 0)}
                        className={`num ${campoClasse} !w-20`}
                      />
                    </>
                  ) : (
                    <span className="text-xs text-[var(--color-text-soft)]">horário geral</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 border-t border-[var(--color-line)] pt-3 sm:grid-cols-2">
          <div>
            <label className={rotuloClasse}>Dias sem expediente (empresa fechada — todos folgam)</label>
            <SeletorDias valor={form.diasSemExpediente} onChange={(v) => setForm({ ...form, diasSemExpediente: v })} />
          </div>
          <div>
            <label className={rotuloClasse}>Dias sem folga (ninguém pode folgar — a tabela avisa)</label>
            <SeletorDias valor={form.diasSemFolga} onChange={(v) => setForm({ ...form, diasSemFolga: v })} />
          </div>
        </div>
        <p className="text-xs text-[var(--color-text-soft)]">
          Com essas regras: <strong>{formatarHoras(horasDia)}</strong> líquidas no horário geral; a semana mais cheia (os {form.diasTrabalhoSemana} dias mais longos) soma <strong>{formatarHoras(horasSemana)}</strong>, com{' '}
          {folgasSemana} folga{folgasSemana === 1 ? '' : 's'}.
          {horasSemana > form.horasSemanais + 0.001 && (
            <span className="font-semibold text-bad"> Passa do limite de {formatarHoras(form.horasSemanais)} — reduza o horário ou a pausa.</span>
          )}{' '}
          O horário vale pra todos; cada funcionário pode ter um horário próprio no cadastro. O limite semanal e os avisos aparecem na tabela da escala.
        </p>
        <div className="flex justify-end">
          <Button variant="primary" disabled={!alterado || form.mudancasHora.some((m) => !m.desde)} onClick={() => onSalvar(form)}>
            Salvar regras
          </Button>
        </div>
      </Card>
    </div>
  );
}
