import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { deISO, horarioDoFuncionario, NOMES_DIA_CURTO } from '../calculations';
import type { ExcecaoInput } from '../api';
import type { EscalaParametros, Excecao, Funcionario } from '../types';

interface AjustesPanelProps {
  funcionarios: Funcionario[];
  excecoes: Excecao[];
  parametros: EscalaParametros;
  onSalvar: (input: ExcecaoInput) => void;
  onApagar: (id: string) => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const ROTULO_TIPO = { trabalho: 'Trabalha', folga: 'Folga', falta: 'Falta' } as const;

/**
 * Ajustes finos de UM dia de UM funcionário (horário diferente, folga extra, falta etc.) — só aqui, na Parametrização.
 * As trocas de folga e faltas feitas na tela da escala também aparecem na lista, e dá pra desfazer daqui.
 */
export function AjustesPanel({ funcionarios, excecoes, parametros, onSalvar, onApagar }: AjustesPanelProps) {
  const [funcionarioId, setFuncionarioId] = useState('');
  const [data, setData] = useState('');
  const [tipo, setTipo] = useState<'trabalho' | 'folga' | 'falta'>('trabalho');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [observacao, setObservacao] = useState('');

  const funcionario = funcionarios.find((f) => f.id === funcionarioId);
  const padrao = funcionario && data ? horarioDoFuncionario(funcionario, parametros, deISO(data).getDay()) : null;
  const ordenadas = [...excecoes].sort((a, b) => b.data.localeCompare(a.data));

  function adicionar() {
    if (!funcionarioId || !data) return;
    const personalizado = tipo === 'trabalho' && inicio && fim && padrao && (inicio !== padrao.inicio || fim !== padrao.fim);
    onSalvar({
      funcionarioId,
      data,
      tipo,
      horarioInicio: personalizado ? inicio : null,
      horarioFim: personalizado ? fim : null,
      observacao: observacao.trim(),
    });
    setData('');
    setObservacao('');
    setInicio('');
    setFim('');
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Ajustes de dia</p>
      <p className="text-xs text-[var(--color-text-soft)]">
        Muda UM dia de UM funcionário sem mexer no resto da escala: horário diferente, folga extra, dia trabalhado ou falta. Trocas de folga e faltas registradas na tela da escala também aparecem aqui.
      </p>
      <Card className="max-h-72 overflow-auto p-0">
        <table className="w-full text-sm">
          <tbody>
            {ordenadas.map((e) => (
              <tr key={e.id} className="border-b border-[var(--color-line)] last:border-b-0">
                <td className="num whitespace-nowrap px-4 py-2 text-[var(--color-text-soft)]">
                  {deISO(e.data).toLocaleDateString('pt-BR')} · {NOMES_DIA_CURTO[deISO(e.data).getDay()]}
                </td>
                <td className="px-4 py-2 font-semibold text-[var(--color-text)]">{funcionarios.find((f) => f.id === e.funcionarioId)?.nome ?? '—'}</td>
                <td className="px-4 py-2 text-[var(--color-text-soft)]">
                  {ROTULO_TIPO[e.tipo]}
                  {e.horarioInicio && e.horarioFim ? ` ${e.horarioInicio}–${e.horarioFim}` : ''}
                </td>
                <td className="px-4 py-2 text-xs text-[var(--color-text-soft)]">{e.observacao}</td>
                <td className="px-4 py-2 text-right">
                  <button type="button" onClick={() => onApagar(e.id)} title="Desfazer ajuste (volta ao padrão)" className="text-[var(--color-text-soft)] hover:text-bad">
                    🗑
                  </button>
                </td>
              </tr>
            ))}
            {ordenadas.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-center text-[var(--color-text-soft)]">Nenhum ajuste de dia.</td>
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
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={campoClasse} />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={campoClasse}>
          {(Object.keys(ROTULO_TIPO) as (keyof typeof ROTULO_TIPO)[]).map((t) => (
            <option key={t} value={t}>
              {ROTULO_TIPO[t]}
            </option>
          ))}
        </select>
        {tipo === 'trabalho' && (
          <>
            <input type="time" value={inicio || padrao?.inicio || ''} onChange={(e) => setInicio(e.target.value)} className={campoClasse} title="Início" />
            <span className="text-xs text-[var(--color-text-soft)]">às</span>
            <input type="time" value={fim || padrao?.fim || ''} onChange={(e) => setFim(e.target.value)} className={campoClasse} title="Fim" />
          </>
        )}
        <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação (opcional)" className={`${campoClasse} w-52`} />
        <Button variant="primary" disabled={!funcionarioId || !data} onClick={adicionar}>
          + Novo Ajuste
        </Button>
      </div>
    </div>
  );
}
