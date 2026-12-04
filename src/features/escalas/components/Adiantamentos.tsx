import { parcelasDe } from '../adiantamento';
import { formatarReais } from '../ponto';
import type { ContextoEscala } from '../types';

const doDia = (ctx: ContextoEscala, funcionarioId: string, data: string) => (ctx.adiantamentos ?? []).filter((a) => a.funcionarioId === funcionarioId && a.data === data);

/** Selo "R$" no dia em que houve adiantamento. O contexto só traz os que quem está na tela pode ver. */
export function MarcaAdiantamento({ ctx, funcionarioId, data, className = '' }: { ctx: ContextoEscala; funcionarioId: string; data: string; className?: string }) {
  if (!doDia(ctx, funcionarioId, data).length) return null;
  return (
    <span data-marca-adiantamento title="Adiantamento" className={`rounded bg-[#15803d] px-1 text-[9px] font-bold leading-[13px] text-white ${className}`}>
      R$
    </span>
  );
}

/** Na janela do dia: o valor adiantado e os dias em que será descontado. */
export function AdiantamentosDoDia({ ctx, funcionarioId, data }: { ctx: ContextoEscala; funcionarioId: string; data: string }) {
  const lista = doDia(ctx, funcionarioId, data);
  if (!lista.length) return null;
  return (
    <>
      {lista.map((a) => (
        <div key={a.id} data-adiantamento-dia className="num rounded-md border border-[var(--color-line)] px-3 py-2 text-sm text-[var(--color-text)]">
          <p className="flex justify-between gap-3 font-bold">
            <span>Adiantamento</span>
            <span>{formatarReais(a.valor)}</span>
          </p>
          {a.observacao && <p className="text-xs text-[var(--color-text-soft)]">{a.observacao}</p>}
          <ul className="mt-1 max-h-32 overflow-y-auto text-xs text-[var(--color-text-soft)]">
            {parcelasDe(a).map((p) => (
              <li key={p.numero} className="flex justify-between gap-3 py-0.5">
                <span>
                  Desconto em {p.data.split('-').reverse().join('/')}
                  {p.total > 1 && ` · ${p.numero}/${p.total}`}
                </span>
                <strong>{formatarReais(p.valor)}</strong>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
