import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { deISO, NOMES_DIA_CURTO } from '../calculations';
import { feriadosDoMes } from '../feriados';
import type { FeriadoSalvo, TratamentoFeriado } from '../types';

interface FeriadosPanelProps {
  salvos: FeriadoSalvo[];
  onSalvar: (input: { data: string; nome: string; tratamento: TratamentoFeriado; local: boolean }) => void;
  onApagar: (id: string) => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

const ROTULO_TRATAMENTO: Record<TratamentoFeriado, string> = {
  fechado: 'Fechado (ninguém trabalha)',
  trabalha: 'Trabalha (dia normal)',
  compensatoria: 'Trabalha (horas a 100%)',
};
const ROTULO_ORIGEM = { nacional: 'Nacional', facultativo: 'Ponto facultativo', local: 'Local' };

export function FeriadosPanel({ salvos, onSalvar, onApagar }: FeriadosPanelProps) {
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes0, setMes0] = useState(hoje.getMonth());
  const [novaData, setNovaData] = useState('');
  const [novoNome, setNovoNome] = useState('');

  const lista = feriadosDoMes(ano, mes0, salvos);
  const nomeMes = new Date(ano, mes0, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  function mover(delta: number) {
    const d = new Date(ano, mes0 + delta, 1);
    setAno(d.getFullYear());
    setMes0(d.getMonth());
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Feriados do mês</p>
      <p className="text-xs text-[var(--color-text-soft)]">
        Os nacionais (e Carnaval/Corpus Christi) já vêm calculados. Cadastre aqui os estaduais, municipais e pontos facultativos. Em cada feriado escolha se a empresa
        fecha, se é um dia normal de trabalho ou se quem trabalhar soma as horas a 100%.
      </p>
      <div className="flex items-center gap-2">
        <Button onClick={() => mover(-1)}>‹</Button>
        <p className="min-w-[150px] text-center text-sm font-bold capitalize text-[var(--color-text)]">{nomeMes}</p>
        <Button onClick={() => mover(1)}>›</Button>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <tbody>
            {lista.map((f) => (
              <tr key={f.data} className="border-b border-[var(--color-line)] last:border-b-0">
                <td className="num whitespace-nowrap px-4 py-2 text-[var(--color-text-soft)]">
                  {deISO(f.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · {NOMES_DIA_CURTO[deISO(f.data).getDay()]}
                </td>
                <td className="px-4 py-2 font-semibold text-[var(--color-text)]">{f.nome}</td>
                <td className="px-4 py-2 text-xs text-[var(--color-text-soft)]">{ROTULO_ORIGEM[f.origem]}</td>
                <td className="px-4 py-2">
                  <select
                    value={f.tratamento}
                    onChange={(e) => onSalvar({ data: f.data, nome: f.nome, tratamento: e.target.value as TratamentoFeriado, local: f.origem === 'local' })}
                    className={campoClasse}
                  >
                    {(Object.keys(ROTULO_TRATAMENTO) as TratamentoFeriado[]).map((t) => (
                      <option key={t} value={t}>
                        {ROTULO_TRATAMENTO[t]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-2 text-right">
                  {f.origem === 'local' && f.idSalvo && (
                    <button type="button" onClick={() => onApagar(f.idSalvo!)} title="Excluir feriado" className="text-[var(--color-text-soft)] hover:text-bad">
                      🗑
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-center text-[var(--color-text-soft)]">Nenhum feriado neste mês.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <div className="flex flex-wrap gap-2">
        <input type="date" value={novaData} onChange={(e) => setNovaData(e.target.value)} className={campoClasse} />
        <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} placeholder="Nome (ex.: Aniversário da cidade)" className={`${campoClasse} w-64`} />
        <Button
          variant="primary"
          disabled={!novaData || !novoNome.trim()}
          onClick={() => {
            onSalvar({ data: novaData, nome: novoNome.trim(), tratamento: 'fechado', local: true });
            // Pula pro mês do feriado recém-cadastrado, senão parece que "não entrou".
            const d = deISO(novaData);
            setAno(d.getFullYear());
            setMes0(d.getMonth());
            setNovaData('');
            setNovoNome('');
          }}
        >
          + Novo Feriado Local
        </Button>
      </div>
    </div>
  );
}
