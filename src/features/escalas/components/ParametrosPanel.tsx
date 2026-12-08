import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatarHoras, NOMES_DIA_CURTO, simularJornada } from '../calculations';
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
  const entre = ([a, b]: [number, number]) => (a === b ? String(a) : `${a} a ${b}`);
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
            const acima = s.media > form.horasSemanais + 0.001;
            return (
              <div key={s.nome} className="px-4 py-3">
                <p className="font-semibold">
                  {s.nome} <span className="text-xs font-normal text-[var(--color-text-soft)]">· {s.pessoas} pessoa(s)</span>
                </p>
                <p className={`num text-xl font-bold leading-tight ${acima ? 'text-bad' : 'text-good'}`}>{formatarHoras(s.media)}</p>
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
  const alterado = JSON.stringify(form) !== JSON.stringify(parametros);

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-[var(--color-text)]">Regras da escala</p>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
        <Card className="space-y-3 p-4">
          <p className="text-sm font-bold text-[var(--color-text)]">Jornada</p>
          <div className="max-w-[260px]">
            <label className={rotuloClasse}>Horas trabalhadas por semana</label>
            <input type="number" step="0.5" min="0" value={form.horasSemanais} onChange={(e) => setForm({ ...form, horasSemanais: parseFloat(e.target.value) || 0 })} className={`num ${campoClasse}`} />
          </div>
          <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
            <input type="checkbox" checked={form.bancoSemanal} onChange={(e) => setForm({ ...form, bancoSemanal: e.target.checked })} className="accent-[var(--color-navy)]" />
            Banco de horas semanal
          </label>
          <p className="text-xs text-[var(--color-text-soft)]">
            {form.bancoSemanal ? 'O que passar das horas em cada semana vai pro banco.' : 'Só vai pro banco o que a média semanal do mês passar das horas; entra no fim do mês.'}
          </p>
          <p className="text-xs text-[var(--color-text-soft)]">Os horários ficam na aba Setores.</p>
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
          <Button variant="primary" disabled={!alterado || form.mudancasHora.some((m) => !m.desde)} onClick={() => onSalvar(form)}>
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
