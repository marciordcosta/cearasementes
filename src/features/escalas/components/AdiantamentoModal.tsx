import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { parcelasDe } from '../adiantamento';
import { formatarReais } from '../ponto';
import { dataCurta } from '../solicitacoes';
import type { Adiantamento, Funcionario } from '../types';

const campo = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotulo = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';
const dataCompleta = (d: string) => d.split('-').reverse().join('/');

export type AdiantamentoInput = Omit<Adiantamento, 'id' | 'quando' | 'quem'>;

interface AdiantamentoModalProps {
  funcionario: Funcionario;
  /** Dia clicado na escala. */
  data: string;
  lista: Adiantamento[];
  onSalvar: (a: AdiantamentoInput) => Promise<boolean>;
  onApagar: (a: Adiantamento) => Promise<boolean>;
  onClose: () => void;
}

/** Lança um adiantamento (à vista ou parcelado), que entra como desconto no fechamento. */
export function AdiantamentoModal({ funcionario, data, lista, onSalvar, onApagar, onClose }: AdiantamentoModalProps) {
  const [valor, setValor] = useState('');
  const [parcelas, setParcelas] = useState('1');
  const [periodo, setPeriodo] = useState<Adiantamento['periodo']>('mensal');
  const [primeira, setPrimeira] = useState(data);
  const [observacao, setObservacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const v = Number(valor);
  const n = Number(parcelas);
  const valido = v > 0 && Number.isInteger(n) && n >= 1 && n <= 48 && v / n >= 0.01 && !!primeira;
  const previa = valido ? parcelasDe({ valor: v, parcelas: n, periodo, primeira }) : [];
  const meus = lista.filter((a) => a.funcionarioId === funcionario.id).sort((a, b) => b.data.localeCompare(a.data));

  async function executar(acao: () => Promise<boolean>) {
    setSalvando(true);
    try {
      return await acao();
    } finally {
      setSalvando(false);
    }
  }

  async function confirmar() {
    if (await executar(() => onSalvar({ funcionarioId: funcionario.id, data, valor: Math.round(v * 100) / 100, parcelas: n, periodo, primeira, observacao: observacao.trim() }))) onClose();
  }

  return (
    <Modal
      open
      title={`Adiantamento — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[440px]"
      footer={
        <>
          <Button onClick={onClose}>Fechar</Button>
          <Button variant="primary" disabled={!valido || salvando} onClick={confirmar}>
            {salvando ? 'Salvando…' : 'Lançar'}
          </Button>
        </>
      }
    >
      <div data-adiantamento className="num space-y-3 text-sm text-[var(--color-text)]">
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={rotulo}>Valor (R$)</span>
            <input type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} className={campo} />
          </label>
          <label>
            <span className={rotulo}>Parcelas</span>
            <input type="number" min="1" max="48" step="1" value={parcelas} onChange={(e) => setParcelas(e.target.value)} className={campo} />
          </label>
          <label>
            <span className={rotulo}>Descontar</span>
            <select value={periodo} disabled={n <= 1} onChange={(e) => setPeriodo(e.target.value as Adiantamento['periodo'])} className={campo}>
              <option value="mensal">Mensal</option>
              <option value="quinzenal">Quinzenal</option>
            </select>
          </label>
          <label>
            <span className={rotulo}>1º desconto</span>
            <input type="date" value={primeira} onChange={(e) => setPrimeira(e.target.value)} className={campo} />
          </label>
        </div>
        <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação (opcional)" className={campo} />
        {previa.length > 1 && (
          <ul data-parcelas className="max-h-40 divide-y divide-[var(--color-line)] overflow-y-auto">
            {previa.map((p) => (
              <li key={p.numero} className="flex justify-between py-1">
                <span>
                  {p.numero}/{p.total} · {dataCompleta(p.data)}
                </span>
                <strong>{formatarReais(p.valor)}</strong>
              </li>
            ))}
          </ul>
        )}
        {meus.length > 0 && (
          <ul data-lancados className="divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
            {meus.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <span>
                  {dataCurta(a.data)} · <strong>{formatarReais(a.valor)}</strong>
                  {a.parcelas > 1 && ` em ${a.parcelas}x ${a.periodo === 'quinzenal' ? 'quinzenais' : 'mensais'}`}
                  {a.observacao && ` · ${a.observacao}`}
                </span>
                <Button variant="danger" disabled={salvando} onClick={() => window.confirm('Excluir esse adiantamento? O que já tiver sido descontado dele volta como crédito.') && executar(() => onApagar(a))}>
                  Excluir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
