import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatarHoras, horasLiquidas, NOMES_DIA_CURTO, ORDEM_DIAS } from '../calculations';
import type { SetorCampos } from '../apiBanco';
import type { EscalaParametros, Funcionario, Setor } from '../types';

interface SetoresPanelProps {
  setores: Setor[];
  funcionarios: Funcionario[];
  parametros: EscalaParametros;
  onAdicionar: (nome: string) => void;
  onAtualizar: (id: string, campos: SetorCampos) => void;
  onApagar: (setor: Setor) => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

export function SetoresPanel({ setores, funcionarios, parametros, onAdicionar, onAtualizar, onApagar }: SetoresPanelProps) {
  const [novo, setNovo] = useState('');

  function adicionar() {
    const nome = novo.trim();
    if (!nome) return;
    onAdicionar(nome);
    setNovo('');
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Setores e mínimo por dia</p>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-left text-[var(--color-text-soft)]">
              <th className="px-4 py-2.5 font-medium">Setor</th>
              <th className="px-4 py-2.5 text-center font-medium">Funcionários</th>
              <th className="px-4 py-2.5 text-center font-medium">Mínimo/dia</th>
              <th className="px-4 py-2.5 font-medium">Dias de folga</th>
              <th className="px-4 py-2.5 font-medium">Horário</th>
              <th className="px-4 py-2.5 text-center font-medium">Banco de horas</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {setores.map((s) => {
              const qtd = funcionarios.filter((f) => f.ativo && f.setorId === s.id).length;
              return (
                <tr key={s.id} className="border-b border-[var(--color-line)] last:border-b-0">
                  <td className="px-4 py-2 font-semibold text-[var(--color-text)]">
                    <input
                      defaultValue={s.nome}
                      onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== s.nome && onAtualizar(s.id, { nome: e.target.value.trim() })}
                      className={`${campoClasse} w-full font-semibold`}
                    />
                  </td>
                  <td className="num px-4 py-2 text-center text-[var(--color-text-soft)]">{qtd}</td>
                  <td className="px-4 py-2 text-center">
                    <input
                      key={`min-${s.id}-${s.minimo}`}
                      type="number"
                      min="0"
                      defaultValue={s.minimo}
                      onBlur={(e) => {
                        const v = Math.max(0, parseInt(e.target.value) || 0);
                        if (v !== s.minimo) onAtualizar(s.id, { minimo: v });
                      }}
                      className={`num ${campoClasse} w-20 text-center`}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex gap-1">
                      {ORDEM_DIAS.map((d) => {
                        // Dia sem expediente (domingo) já é folga de todos: aparece marcado e travado.
                        const fechado = parametros.diasSemExpediente.includes(d);
                        const marcado = fechado || !!s.diasFolga?.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={marcado}
                            disabled={fechado}
                            title={fechado ? 'Sem expediente' : undefined}
                            onClick={() => onAtualizar(s.id, { diasFolga: marcado ? s.diasFolga.filter((x) => x !== d) : [...(s.diasFolga ?? []), d] })}
                            className={`rounded-md border px-2 py-1 text-xs font-semibold disabled:cursor-default disabled:opacity-60 ${marcado ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)] hover:border-[var(--color-accent)]'}`}
                          >
                            {NOMES_DIA_CURTO[d]}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Horário de ${s.nome}`}
                        value={s.horarioInicio ? 'proprio' : 'padrao'}
                        onChange={(e) => onAtualizar(s.id, e.target.value === 'proprio' ? { horarioInicio: parametros.horarioInicio, horarioFim: parametros.horarioFim } : { horarioInicio: null, horarioFim: null })}
                        className={campoClasse}
                      >
                        <option value="padrao">Padrão</option>
                        <option value="proprio">Próprio</option>
                      </select>
                      {/* No horário padrão os campos ficam invisíveis, guardando o lugar pra tabela não pular. */}
                      {(['horarioInicio', 'horarioFim'] as const).map((campo) => (
                          <input
                            key={`${campo}-${s[campo]}`}
                            type="time"
                            aria-label={`${campo === 'horarioInicio' ? 'Início' : 'Fim'} de ${s.nome}`}
                            defaultValue={s[campo] ?? ''}
                            onBlur={(e) => e.target.value && e.target.value !== s[campo] && onAtualizar(s.id, { [campo]: e.target.value })}
                            className={`num ${campoClasse} w-20 !px-1 text-center [&::-webkit-calendar-picker-indicator]:hidden ${s.horarioInicio ? '' : 'invisible'}`}
                          />
                      ))}
                      <label className={`flex items-center gap-1 text-xs text-[var(--color-text-soft)] ${s.horarioInicio ? '' : 'invisible'}`}>
                        pausa
                        <input
                          key={`pausa-${s.pausaMinutos}`}
                          type="number"
                          min="0"
                          step="5"
                          aria-label={`Intervalo de ${s.nome} em minutos`}
                          defaultValue={s.pausaMinutos ?? parametros.pausaMinutos}
                          onBlur={(e) => {
                            const v = Math.max(0, parseInt(e.target.value) || 0);
                            if (v !== (s.pausaMinutos ?? parametros.pausaMinutos)) onAtualizar(s.id, { pausaMinutos: v });
                          }}
                          className={`num ${campoClasse} w-16 !px-1 text-center`}
                        />
                      </label>
                      {/* O horário próprio é igual em todos os dias. */}
                      {(() => {
                        const dias = Math.min(parametros.diasTrabalhoSemana, 7 - parametros.diasSemExpediente.length);
                        const pausa = s.pausaMinutos ?? parametros.pausaMinutos;
                        const semana = s.horarioInicio && s.horarioFim ? dias * horasLiquidas(s.horarioInicio, s.horarioFim, pausa) : 0;
                        return (
                          <span
                            title={`${dias} dias, com ${pausa} min de intervalo`}
                            className={`num w-28 whitespace-nowrap text-xs font-bold ${semana > parametros.horasSemanais + 0.001 ? 'text-bad' : 'text-good'} ${s.horarioInicio ? '' : 'invisible'}`}
                          >
                            {formatarHoras(semana)}/semana
                          </span>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-center">
                    <input type="checkbox" aria-label={`${s.nome} calcula banco de horas`} checked={s.calculaPonto ?? true} onChange={(e) => onAtualizar(s.id, { calculaPonto: e.target.checked })} className="accent-[var(--color-navy)]" />
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button type="button" onClick={() => onApagar(s)} title="Excluir setor" className="text-[var(--color-text-soft)] hover:text-bad">
                      🗑
                    </button>
                  </td>
                </tr>
              );
            })}
            {setores.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-[var(--color-text-soft)]">
                  Nenhum setor cadastrado ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-[var(--color-text-soft)]">O sorteio só põe folga nos dias marcados. Nenhum dia marcado = qualquer dia aberto. Dia sem expediente já vem marcado. Os dias valem a partir da próxima escala gerada. Banco de horas desmarcado: as horas só ficam registradas.</p>
      <div className="flex gap-2">
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && adicionar()}
          placeholder="Nome do novo setor"
          className={`${campoClasse} w-64`}
        />
        <Button variant="primary" disabled={!novo.trim()} onClick={adicionar}>
          + Novo Setor
        </Button>
      </div>
    </div>
  );
}
