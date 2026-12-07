import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { comHorariosPadrao, formatarHoras, horarioDoFuncionario, horariosPadrao, horasLiquidas, NOMES_DIA_CURTO, ORDEM_DIAS, pausaDoDia, resumoDosHorarios } from '../calculations';
import { podeFolgar } from '../gerador';
import { simularEquipe } from '../simulacao';
import { HorarioModal } from './HorarioModal';
import type { SetorCampos } from '../apiBanco';
import type { EscalaParametros, Funcionario, Setor } from '../types';

interface SetoresPanelProps {
  setores: Setor[];
  funcionarios: Funcionario[];
  parametros: EscalaParametros;
  onAdicionar: (nome: string) => void;
  onAtualizar: (id: string, campos: SetorCampos) => void;
  onApagar: (setor: Setor) => void;
  onSalvarPadrao: (p: EscalaParametros) => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

export function SetoresPanel({ setores, funcionarios, parametros, onAdicionar, onAtualizar, onApagar, onSalvarPadrao }: SetoresPanelProps) {
  const [novo, setNovo] = useState('');
  /** Id do setor com o horário aberto, ou `padrao`. */
  const [editando, setEditando] = useState<string | null>(null);
  const setorEditado = setores.find((s) => s.id === editando);
  const padrao = horariosPadrao(parametros);
  // Mesma média mostrada nas Regras; setor sem ninguém sorteável não tem valor.
  const equipe = useMemo(() => simularEquipe(parametros, funcionarios, setores, []), [parametros, funcionarios, setores]);
  const media = (s: Setor) => equipe?.setores.find((x) => x.nome === s.nome)?.media;

  /** Horas da semana de uma pessoa do setor conforme onde cai a folga, quando há uma folga sorteada por semana. */
  function extremos(s: Setor): { rotulo: string; horas: number }[] {
    const f = { horarios: s.horarios } as Funcionario;
    const dias = ORDEM_DIAS.filter((d) => !parametros.diasSemExpediente.includes(d));
    if (dias.length - parametros.diasTrabalhoSemana !== 1) return [];
    const horas = (d: number) => {
      const h = horarioDoFuncionario(f, parametros, d);
      return horasLiquidas(h.inicio, h.fim, pausaDoDia(f, parametros, d));
    };
    const total = dias.reduce((soma, d) => soma + horas(d), 0);
    const podem = dias.filter((d) => podeFolgar(s.diasFolga, d));
    const util = podem.find((d) => d >= 1 && d <= 5);
    return [
      ...(util !== undefined ? [{ rotulo: 'folga na semana', horas: total - horas(util) }] : []),
      ...(podem.includes(6) ? [{ rotulo: 'folga no sábado', horas: total - horas(6) }] : []),
    ];
  }
  const cor = (horas: number) => (horas > parametros.horasSemanais + 0.001 ? 'text-bad' : 'text-good');

  function adicionar() {
    const nome = novo.trim();
    if (!nome) return;
    onAdicionar(nome);
    setNovo('');
  }

  return (
    <div className="space-y-2">
      <Card className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
        <span className="font-semibold text-[var(--color-text)]">Horário padrão</span>
        <button type="button" onClick={() => setEditando('padrao')} title="Editar o horário padrão" className="num text-left text-[var(--color-text)] hover:underline">
          {resumoDosHorarios(padrao)} <span aria-hidden>✎</span>
        </button>
      </Card>
      <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Setores</p>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-left text-[var(--color-text-soft)]">
              <th className="px-4 py-2.5 font-medium">Setor</th>
              <th className="px-4 py-2.5 text-center font-medium">Funcionários</th>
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
                    <button type="button" onClick={() => setEditando(s.id)} title="Editar o horário do setor" className="group text-left">
                      <span className={`num block whitespace-nowrap text-sm group-hover:underline ${s.horarios ? 'font-semibold text-[var(--color-text)]' : 'text-[var(--color-text-soft)]'}`}>
                        {s.horarios ? resumoDosHorarios(s.horarios) : 'Padrão'} <span aria-hidden>✎</span>
                      </span>
                      {media(s) !== undefined && <span className={`num block text-xs font-bold ${cor(media(s)!)}`}>Média {formatarHoras(media(s)!)}/semana</span>}
                      <span className="num block whitespace-nowrap text-xs text-[var(--color-text-soft)]">
                        {extremos(s).map((e, i) => (
                          <span key={e.rotulo}>
                            {i > 0 && ' · '}
                            <strong className={cor(e.horas)}>{formatarHoras(e.horas)}</strong> com {e.rotulo}
                          </span>
                        ))}
                      </span>
                    </button>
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
                <td colSpan={6} className="px-4 py-6 text-center text-[var(--color-text-soft)]">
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
      {editando === 'padrao' && (
        <HorarioModal
          titulo="Horário padrão"
          inicial={padrao}
          onSalvar={(h) => onSalvarPadrao(comHorariosPadrao(parametros, h))}
          onFechar={() => setEditando(null)}
        />
      )}
      {setorEditado && (
        <HorarioModal
          titulo={`Horário — ${setorEditado.nome}`}
          inicial={{ semana: setorEditado.horarios?.semana ?? padrao.semana, sabado: padrao.sabado && (setorEditado.horarios?.sabado ?? padrao.sabado), domingo: padrao.domingo && (setorEditado.horarios?.domingo ?? padrao.domingo) }}
          padrao={padrao}
          // Igual ao padrão não é horário próprio: o setor volta a acompanhar o padrão.
          onSalvar={(h) => onAtualizar(setorEditado.id, { horarios: JSON.stringify(h) === JSON.stringify(padrao) ? null : h })}
          onVoltar={setorEditado.horarios ? () => onAtualizar(setorEditado.id, { horarios: null }) : undefined}
          onFechar={() => setEditando(null)}
        />
      )}
    </div>
  );
}
