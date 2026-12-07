import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { NOMES_DIA_CURTO, ORDEM_DIAS } from '../calculations';
import type { Funcionario, Setor } from '../types';

interface SetoresPanelProps {
  setores: Setor[];
  funcionarios: Funcionario[];
  diasSemExpediente: number[];
  onAdicionar: (nome: string) => void;
  onAtualizar: (id: string, campos: { nome?: string; minimo?: number; diasFolga?: number[] }) => void;
  onApagar: (setor: Setor) => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

export function SetoresPanel({ setores, funcionarios, diasSemExpediente, onAdicionar, onAtualizar, onApagar }: SetoresPanelProps) {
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
                      {ORDEM_DIAS.filter((d) => !diasSemExpediente.includes(d)).map((d) => {
                        const marcado = !!s.diasFolga?.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={marcado}
                            onClick={() => onAtualizar(s.id, { diasFolga: marcado ? s.diasFolga.filter((x) => x !== d) : [...(s.diasFolga ?? []), d] })}
                            className={`rounded-md border px-2 py-1 text-xs font-semibold ${marcado ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)] hover:border-[var(--color-accent)]'}`}
                          >
                            {NOMES_DIA_CURTO[d]}
                          </button>
                        );
                      })}
                    </div>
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
                <td colSpan={5} className="px-4 py-6 text-center text-[var(--color-text-soft)]">
                  Nenhum setor cadastrado ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-[var(--color-text-soft)]">O sorteio só põe folga nos dias marcados. Nenhum dia marcado = qualquer dia aberto. Vale a partir da próxima escala gerada.</p>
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
