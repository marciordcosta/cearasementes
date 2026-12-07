import { formatarSaldo, type Apuracao } from '../ponto';

/** Marcação fora do horário: fundo na cor (azul soma, vermelho desconta) e letra branca. */
export const ETIQUETA = 'inline-block rounded px-1 text-white';

/**
 * Horário realizado no cartão: a marcação que piora o dia (chegar depois, sair antes) ganha etiqueta vermelha e a que soma
 * (chegar antes, sair depois), azul. No horário, ou dentro da tolerância, fica na cor do cartão.
 */
export function HorarioRealizado({ a }: { a: Apuracao }) {
  const { dia, registro } = a;
  const { entrada, saida } = registro!;
  const conta = dia.trabalha && !dia.extra && (a.extra - a.semana > 0.001 || a.debito > 0.001 || a.abonado > 0.001);
  const cor = (soma: boolean, tira: boolean) => (!conta ? undefined : soma ? `${ETIQUETA} bg-[#2563eb]` : tira ? `${ETIQUETA} bg-bad` : undefined);
  return (
    <>
      <span data-entrada className={cor(entrada! < (dia.inicio ?? ''), entrada! > (dia.inicio ?? ''))}>
        {entrada}
      </span>
      –
      <span data-saida className={saida ? cor(saida > (dia.fim ?? ''), saida < (dia.fim ?? '')) : undefined}>
        {saida ?? '…'}
      </span>
    </>
  );
}

/** Saldo do dia no cartão: azul soma, vermelho desconta, cinza é o que foi abonado (não descontou). */
export function SaldoDoDia({ a, className = '' }: { a: Apuracao; className?: string }) {
  // O que passa do limite semanal não vai no cartão: só no saldo do mês e na janela Horas.
  const diferenca = a.extra - a.semana - a.debito;
  const temSaldo = Math.round(diferenca * 60) !== 0;
  // No dia extra e na falta o cartão leva só a etiqueta; as horas ficam na janela do dia e no extrato.
  if (a.dia.extra || a.dia.status === 'falta' || (!temSaldo && a.abonado <= 0.001)) return null;
  return (
    <span className={`num inline-flex max-w-full flex-wrap gap-x-1 font-normal ${className}`}>
      {a.abonado > 0.001 && (
        <span data-abonado className="text-[#6b7280]">
          {formatarSaldo(-a.abonado)}
        </span>
      )}
      {temSaldo && <span className={diferenca > 0 ? 'text-[#2563eb]' : 'text-bad'}>{formatarSaldo(diferenca)}</span>}
    </span>
  );
}
