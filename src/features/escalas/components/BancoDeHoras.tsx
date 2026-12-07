import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { bancoDeHoras } from '../acerto';
import { deISO, formatarHoras, NOMES_DIA, paraISO } from '../calculations';
import { formatarSaldo } from '../ponto';
import { impacto, MOTIVO_BANCO_ZERADO, simular } from '../solicitacoes';
import { origemDoSaldo } from '../resumo';
import type { ContextoEscala, DiaEscala, Funcionario, Quitacao, Solicitacao } from '../types';

const zero = (h: number) => Math.round(h * 60) === 0;
const cor = (h: number) => (zero(h) ? 'text-[var(--color-text-soft)]' : h > 0 ? 'text-[#2563eb]' : 'text-bad');
const escrever = (h: number) => (zero(h) ? '0h' : formatarSaldo(h));

interface Dados {
  funcionario: Funcionario;
  dia: DiaEscala;
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  quitacoes: Quitacao[];
}

interface LinhaProps extends Dados {
  admin: boolean;
  /** Há pedido aguardando aprovação nesse dia. */
  pendente: boolean;
  onDescontar: () => void;
  onDesfazer: (folga: Solicitacao) => void;
}

/** Banco de horas na janela do dia. Num dia de escala que ainda vem, o administrador pode descontar o dia dele. */
export function LinhaDoBanco({ funcionario, dia, ctx, solicitacoes, quitacoes, admin, pendente, onDescontar, onDesfazer }: LinhaProps) {
  if (!funcionario.calculaPonto) return null;
  const saldo = bancoDeHoras(funcionario, dia.data, ctx, solicitacoes, quitacoes);
  const origem = origemDoSaldo(funcionario, dia.data, ctx, solicitacoes, quitacoes);
  const podeDescontar = admin && !pendente && dia.trabalha && !dia.extra && dia.data > paraISO(new Date());
  const folga = admin && dia.compensatoria ? solicitacoes.find((s) => s.funcionarioId === funcionario.id && s.dataA === dia.data && s.status === 'aprovada' && s.horas !== null) : undefined;
  const conteudo = (
    <>
      <span className="font-bold">Banco de horas</span>
      <strong className={cor(saldo)}>{escrever(saldo)}</strong>
    </>
  );
  const extrato = origem.length > 0 && (
    <span data-extrato className="my-1 block max-h-32 overflow-y-auto border-t border-[var(--color-line)] pt-1 text-xs text-[var(--color-text-soft)]">
      {origem.map((i, n) => (
        <span key={n} className="flex justify-between gap-3 py-0.5">
          <span className="min-w-0">
            {i.texto}
            {i.detalhes?.length ? ` · ${i.detalhes.join(' · ')}` : ''}
          </span>
          <span className={`shrink-0 font-semibold ${i.tom === 'azul' ? 'text-[#2563eb]' : i.tom === 'vermelho' ? 'text-bad' : ''}`}>{i.valor}</span>
        </span>
      ))}
    </span>
  );
  return (
    <div data-banco className="num space-y-1.5 text-sm text-[var(--color-text)]">
      {podeDescontar ? (
        <button type="button" onClick={onDescontar} className="w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2 text-left hover:border-[var(--color-accent)]">
          <span className="flex justify-between gap-3">{conteudo}</span>
          {extrato}
          <span className="block text-xs font-semibold text-[var(--color-accent)]">Descontar do dia</span>
        </button>
      ) : (
        <div className="rounded-md border border-[var(--color-line)] px-3 py-2">
          <p className="flex justify-between gap-3">{conteudo}</p>
          {extrato}
        </div>
      )}
      {folga && (
        <button type="button" onClick={() => onDesfazer(folga)} className="text-xs font-semibold text-[var(--color-accent)] hover:underline">
          Desfazer a folga do banco de horas
        </button>
      )}
    </div>
  );
}

interface DescontarProps extends Dados {
  /** `horas`: quanto sai do banco. */
  onConfirmar: (horas: number, motivo: string) => Promise<void>;
  onClose: () => void;
}

/** Confirma a folga descontada do banco. O que sobra a favor continua; o que ficar devendo pode ser perdoado. */
export function DescontarDoBancoModal({ funcionario, dia, ctx, solicitacoes, quitacoes, onConfirmar, onClose }: DescontarProps) {
  const [ciente, setCiente] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const saldo = bancoDeHoras(funcionario, dia.data, ctx, solicitacoes, quitacoes);
  const fica = saldo - dia.horas;
  const depois = simular(ctx, [], `${funcionario.id}|${dia.data}`);
  const avisos = impacto(ctx, { ...depois, excecoes: depois.excecoes.filter((e) => !(e.funcionarioId === funcionario.id && e.data === dia.data)) }, [funcionario], [dia.data]);
  const parado = salvando || (avisos.length > 0 && !ciente);

  async function confirmar(horas: number, motivo: string) {
    setSalvando(true);
    try {
      await onConfirmar(horas, motivo);
    } finally {
      setSalvando(false);
    }
  }
  const manter = () => confirmar(dia.horas, 'Descontada do banco de horas');

  return (
    <Modal
      open
      title={`Descontar do banco — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[440px]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          {zero(fica) || fica > 0 ? (
            <Button variant="primary" disabled={parado} onClick={manter}>
              Dar a folga
            </Button>
          ) : (
            <>
              {/* Zerar: sai do banco só o que há nele e a dívida é perdoada. Saldo a favor nunca se apaga. */}
              <Button variant="danger" disabled={parado} onClick={() => confirmar(saldo, MOTIVO_BANCO_ZERADO)}>
                Não, zerar
              </Button>
              <Button variant="primary" disabled={parado} onClick={manter}>
                Sim, manter
              </Button>
            </>
          )}
        </>
      }
    >
      <div data-descontar className="num space-y-3 text-sm text-[var(--color-text)]">
        <p className="font-semibold">
          {NOMES_DIA[dia.diaSemana]}, {deISO(dia.data).toLocaleDateString('pt-BR')} vira folga.
        </p>
        <div className="divide-y divide-[var(--color-line)]">
          <p className="flex justify-between py-2">
            <span>Banco de horas</span>
            <strong className={cor(saldo)}>{escrever(saldo)}</strong>
          </p>
          <p className="flex justify-between py-2">
            <span>Horas do dia</span>
            <strong className="text-bad">−{formatarHoras(dia.horas)}</strong>
          </p>
          <p className="flex justify-between border-t-2 py-2 text-base font-bold">
            <span>Saldo que fica</span>
            <span className={cor(fica)}>{escrever(fica)}</span>
          </p>
        </div>
        {!zero(fica) && fica < 0 && (
          <p className="font-semibold">
            Deseja manter o saldo de <span className={cor(fica)}>{escrever(fica)}</span>?
          </p>
        )}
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
