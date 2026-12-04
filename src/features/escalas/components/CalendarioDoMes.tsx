import type { ReactNode } from 'react';
import { NOMES_DIA_CURTO, ORDEM_DIAS, paraISO } from '../calculations';

/** Todos os dias do mês de `base`. */
export function diasDoMes(base: Date): Date[] {
  return Array.from({ length: new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate() }, (_, i) => new Date(base.getFullYear(), base.getMonth(), i + 1));
}

/** Grade de um mês (segunda → domingo); quem usa desenha cada dia. */
export function CalendarioDoMes({ base, children }: { base: Date; children: (d: Date, iso: string) => ReactNode }) {
  const dias = diasDoMes(base);
  // Casas vazias antes do dia 1 (a semana começa na segunda).
  const vazias = (dias[0].getDay() + 6) % 7;
  return (
    <>
      <p className="mb-1 text-sm font-bold text-[var(--color-text)] first-letter:uppercase">{base.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p>
      <div className="grid grid-cols-7 gap-1 text-center">
        {ORDEM_DIAS.map((d) => (
          <span key={d} className="text-[11px] font-semibold uppercase text-[var(--color-text-soft)]">
            {NOMES_DIA_CURTO[d]}
          </span>
        ))}
        {Array.from({ length: vazias }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {dias.map((d) => children(d, paraISO(d)))}
      </div>
    </>
  );
}
