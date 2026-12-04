import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, diaDoFuncionario, formatarHoras, paraISO } from '../calculations';
import { fecharMes, formatarSaldo } from '../ponto';
import { dataCurta, impacto, simular } from '../solicitacoes';
import type { ContextoEscala, Funcionario, Setor, Solicitacao } from '../types';
import { FUNDO_FOLGA } from './visual';

interface FolgaHorasModalProps {
  funcionario: Funcionario;
  /** `yyyy-mm` do saldo usado; a folga fica no mesmo mês. */
  mes: string;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  onConfirmar: (data: string, horas: number) => Promise<void>;
  onClose: () => void;
}

/** Administrador troca horas extras do mês por uma folga a mais. */
export function FolgaHorasModal({ funcionario, mes, funcionarios, setores, ctx, solicitacoes, onConfirmar, onClose }: FolgaHorasModalProps) {
  const [data, setData] = useState('');
  const [ciente, setCiente] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [ano, mes1] = mes.split('-').map(Number);
  const saldo = fecharMes(funcionario, ano, mes1 - 1, ctx, solicitacoes).saldo;
  const hoje = paraISO(new Date());
  const dias = Array.from({ length: new Date(ano, mes1, 0).getDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)
    .filter((d) => d >= hoje)
    .map((d) => diaDoFuncionario(funcionario, deISO(d), ctx))
    .filter((d) => d.trabalha);
  const escolhido = dias.find((d) => d.data === data);

  const avisos: string[] = [];
  if (escolhido) {
    if (escolhido.horas > saldo + 0.001) avisos.push(`A folga consome ${formatarHoras(escolhido.horas)} e o saldo é ${formatarSaldo(saldo)}: o que faltar vira desconto no fechamento.`);
    const depois = simular(ctx, [], `${funcionario.id}|${data}`);
    avisos.push(...impacto(ctx, { ...depois, excecoes: depois.excecoes.filter((e) => !(e.funcionarioId === funcionario.id && e.data === data)) }, [funcionario], [data], funcionarios, setores));
  }

  return (
    <Modal
      open
      title={`Folga por horas extras — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[460px]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            disabled={!escolhido || salvando || (avisos.length > 0 && !ciente)}
            onClick={async () => {
              setSalvando(true);
              try {
                await onConfirmar(data, escolhido!.horas);
              } finally {
                setSalvando(false);
              }
            }}
          >
            Dar a folga
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-[var(--color-text)]">
          Saldo de {mes.split('-').reverse().join('/')}: <strong className={saldo >= 0 ? 'text-good' : 'text-bad'}>{formatarSaldo(saldo)}</strong>. Escolha o dia da folga a mais:
        </p>
        {dias.length === 0 && <p className="text-xs text-[var(--color-text-soft)]">Não há mais dias de trabalho neste mês. As horas ficam pra pagamento no fechamento.</p>}
        <div className="flex flex-wrap gap-1.5">
          {dias.map((d) => (
            <button
              key={d.data}
              type="button"
              aria-pressed={data === d.data}
              onClick={() => (setData(d.data), setCiente(false))}
              className={`num rounded-md px-2.5 py-1.5 text-xs font-semibold ${data === d.data ? 'bg-[var(--color-navy)] text-white' : `${FUNDO_FOLGA} hover:brightness-95`}`}
            >
              {dataCurta(d.data)} · {formatarHoras(d.horas)}
            </button>
          ))}
        </div>
        {avisos.length > 0 && (
          <div className="rounded-md border border-bad/40 bg-bad-soft p-2 text-xs text-[#8F2E2E]">
            <ul className="list-disc pl-4">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            <label className="mt-1.5 flex items-center gap-1.5 font-semibold">
              <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} />
              Dar mesmo assim
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}
