import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { emReais, quitar, temOQueQuitar, type Acerto } from '../acerto';
import { formatarReais } from '../ponto';
import type { EscalaParametros, Funcionario, Quitacao } from '../types';

interface QuitarModalProps {
  funcionario: Funcionario;
  mes: string;
  acerto: Acerto;
  salario: number;
  parametros: EscalaParametros;
  /** Mês posterior que já tem quitação: ela já levou em conta o saldo daqui. */
  quitadoDepois?: string;
  onQuitar: (q: Omit<Quitacao, 'id' | 'quando' | 'quem'>) => Promise<boolean>;
  onDesfazer: (q: Quitacao) => Promise<boolean>;
  onClose: () => void;
}

const paraTexto = (v: number) => Math.abs(v).toFixed(2);

/** Registra o que foi pago ou descontado do saldo (tudo ou parte) e desfaz quitações do mês. */
export function QuitarModal({ funcionario, mes, acerto, salario, parametros, quitadoDepois, onQuitar, onDesfazer, onClose }: QuitarModalProps) {
  const v = emReais(acerto.depois, salario, parametros, mes);
  const total = Math.abs(v.saldo);
  const aPagar = v.saldo > 0;
  const aberto = temOQueQuitar(acerto.depois, salario) && !quitadoDepois;
  const [texto, setTexto] = useState(() => paraTexto(v.saldo));
  const [salvando, setSalvando] = useState(false);
  const valor = Number(texto);
  const invalido = texto === '' || !Number.isFinite(valor) || valor < 0 || valor > total + 0.005 || (total > 0 && valor === 0);
  const resta = Math.max(0, total - (Number.isFinite(valor) ? valor : 0));

  async function executar(acao: () => Promise<boolean>) {
    setSalvando(true);
    try {
      return await acao();
    } finally {
      setSalvando(false);
    }
  }

  async function confirmar() {
    if (await executar(() => onQuitar({ funcionarioId: funcionario.id, mes, ...quitar(acerto.depois, valor, salario, parametros, mes) }))) onClose();
  }

  return (
    <Modal
      open
      title={`Quitar — ${funcionario.nome} · ${mes.split('-').reverse().join('/')}`}
      onClose={onClose}
      widthClassName="max-w-[420px]"
      footer={
        <>
          <Button onClick={onClose}>Fechar</Button>
          {aberto && (
            <Button variant="primary" disabled={invalido || salvando} onClick={confirmar}>
              {salvando ? 'Salvando…' : 'Quitar'}
            </Button>
          )}
        </>
      }
    >
      <div data-quitar className="num space-y-3 text-sm text-[var(--color-text)]">
        {aberto ? (
          <>
            <p className="flex justify-between">
              <span>Horas extras</span>
              <strong className="text-[#2563eb]">{formatarReais(v.extras)}</strong>
            </p>
            <p className="flex justify-between">
              <span>Descontos</span>
              <strong className="text-bad">{formatarReais(v.desconto)}</strong>
            </p>
            <p className="flex justify-between border-t-2 border-[var(--color-line)] pt-2 text-base font-bold">
              <span>{aPagar ? 'A pagar' : total > 0 ? 'A descontar' : 'Saldo'}</span>
              <span className={aPagar ? 'text-[#2563eb]' : total > 0 ? 'text-bad' : ''}>{formatarReais(total)}</span>
            </p>
            {total > 0 && (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">{aPagar ? 'Valor pago (R$)' : 'Valor descontado (R$)'}</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  max={paraTexto(total)}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]"
                />
              </label>
            )}
            <p data-resta className="flex justify-between text-xs text-[var(--color-text-soft)]">
              <span>Passa pro próximo mês</span>
              <strong>{formatarReais(resta)}</strong>
            </p>
          </>
        ) : (
          <p>{quitadoDepois ? `Já há quitação em ${quitadoDepois.split('-').reverse().join('/')}. Quite por lá, ou desfaça aquela primeiro.` : 'Saldo quitado.'}</p>
        )}
        {acerto.quitacoes.length > 0 && (
          <ul data-quitacoes className="divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
            {acerto.quitacoes.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <span>
                  {new Date(q.quando).toLocaleDateString('pt-BR')} · {q.valor > 0 ? 'pago' : q.valor < 0 ? 'descontado' : 'compensado'} <strong>{formatarReais(Math.abs(q.valor))}</strong>
                </span>
                <Button variant="danger" disabled={salvando} onClick={() => window.confirm('Desfazer essa quitação? O valor volta pro saldo.') && executar(() => onDesfazer(q))}>
                  Desfazer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
