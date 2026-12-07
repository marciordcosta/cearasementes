import { deISO, NOMES_DIA_CURTO } from '../calculations';
import { formatarDataCurta } from '../gerador';
import type { FeriadoDoMes } from '../types';

interface FeriadosDaGeracaoProps {
  feriados: FeriadoDoMes[];
  onEscolher: (feriado: FeriadoDoMes, folga: boolean) => void;
}

/** Perguntado antes de gerar: no feriado, se há escala; no facultativo, se é folga coletiva. `folga`: a equipe não trabalha na data. */
export function FeriadosDaGeracao({ feriados, onEscolher }: FeriadosDaGeracaoProps) {
  if (feriados.length === 0) return null;
  return (
    <div data-feriados className="space-y-2">
      <p className="text-sm font-bold text-[var(--color-text)]">
        {feriados.length === 1 ? '1 feriado' : `${feriados.length} feriados`} no mês
      </p>
      <div className="divide-y divide-[var(--color-line)] rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)]">
        {feriados.map((f) => {
          const facultativo = f.origem === 'facultativo';
          const folga = f.tratamento === 'fechado';
          // A pergunta se inverte: no facultativo "Sim" é folga; no feriado, "Sim" é trabalhar.
          const resposta = facultativo ? folga : !folga;
          return (
            <div key={f.data} data-feriado={f.data} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm text-[var(--color-text)]">
              <p className="min-w-0 flex-1">
                <strong className="num">
                  {NOMES_DIA_CURTO[deISO(f.data).getDay()]} {formatarDataCurta(f.data)}
                </strong>{' '}
                · {f.nome}
                {f.origem === 'facultativo' && <span className="text-xs text-[var(--color-text-soft)]"> (facultativo)</span>}
              </p>
              <span className="text-xs font-semibold text-[var(--color-text-soft)]">{facultativo ? 'Folga coletiva?' : 'Vai ter escala?'}</span>
              <div className="flex gap-1.5">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    aria-pressed={resposta === v}
                    onClick={() => resposta !== v && onEscolher(f, facultativo ? v : !v)}
                    className={`w-14 rounded-md border py-1 text-xs font-bold ${resposta === v ? 'border-good bg-good text-white' : 'border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-good'}`}
                  >
                    {v ? 'Sim' : 'Não'}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
