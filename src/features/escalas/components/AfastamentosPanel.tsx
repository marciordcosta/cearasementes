import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { deISO } from '../calculations';
import type { Afastamento, Funcionario, TipoAfastamento } from '../types';

interface AfastamentosPanelProps {
  funcionarios: Funcionario[];
  afastamentos: Afastamento[];
  onAdicionar: (input: { funcionarioId: string; tipo: TipoAfastamento; dataInicio: string; dataFim: string; observacao: string }) => void;
  onApagar: (id: string) => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
export const ROTULO_AFASTAMENTO: Record<TipoAfastamento, string> = { ferias: 'Férias', atestado: 'Atestado', outro: 'Outro afastamento' };

const fmt = (iso: string) => deISO(iso).toLocaleDateString('pt-BR');

export function AfastamentosPanel({ funcionarios, afastamentos, onAdicionar, onApagar }: AfastamentosPanelProps) {
  const [funcionarioId, setFuncionarioId] = useState('');
  const [tipo, setTipo] = useState<TipoAfastamento>('ferias');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [observacao, setObservacao] = useState('');

  const valido = funcionarioId && dataInicio && dataFim && dataFim >= dataInicio;

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Férias e atestados</p>
      <p className="text-xs text-[var(--color-text-soft)]">
        Nos dias do afastamento a pessoa aparece como ausente na escala (sem horas). Pra um atestado de um dia só, também dá pra ajustar direto clicando no dia.
      </p>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <tbody>
            {afastamentos.map((a) => (
              <tr key={a.id} className="border-b border-[var(--color-line)] last:border-b-0">
                <td className="px-4 py-2 font-semibold text-[var(--color-text)]">{funcionarios.find((f) => f.id === a.funcionarioId)?.nome ?? '—'}</td>
                <td className="px-4 py-2 text-[var(--color-text-soft)]">{ROTULO_AFASTAMENTO[a.tipo]}</td>
                <td className="num whitespace-nowrap px-4 py-2 text-[var(--color-text-soft)]">
                  {fmt(a.dataInicio)} a {fmt(a.dataFim)}
                </td>
                <td className="px-4 py-2 text-xs text-[var(--color-text-soft)]">{a.observacao}</td>
                <td className="px-4 py-2 text-right">
                  <button type="button" onClick={() => onApagar(a.id)} title="Excluir" className="text-[var(--color-text-soft)] hover:text-bad">
                    🗑
                  </button>
                </td>
              </tr>
            ))}
            {afastamentos.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-center text-[var(--color-text-soft)]">Nenhum afastamento cadastrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <div className="flex flex-wrap items-center gap-2">
        <select value={funcionarioId} onChange={(e) => setFuncionarioId(e.target.value)} className={campoClasse}>
          <option value="">Funcionário…</option>
          {funcionarios.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAfastamento)} className={campoClasse}>
          {(Object.keys(ROTULO_AFASTAMENTO) as TipoAfastamento[]).map((t) => (
            <option key={t} value={t}>
              {ROTULO_AFASTAMENTO[t]}
            </option>
          ))}
        </select>
        <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className={campoClasse} title="Primeiro dia" />
        <span className="text-xs text-[var(--color-text-soft)]">até</span>
        <input type="date" value={dataFim} min={dataInicio} onChange={(e) => setDataFim(e.target.value)} className={campoClasse} title="Último dia" />
        <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação (opcional)" className={`${campoClasse} w-52`} />
        <Button
          variant="primary"
          disabled={!valido}
          onClick={() => {
            onAdicionar({ funcionarioId, tipo, dataInicio, dataFim, observacao: observacao.trim() });
            setDataInicio('');
            setDataFim('');
            setObservacao('');
          }}
        >
          + Novo Afastamento
        </Button>
      </div>
    </div>
  );
}
