import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { NOMES_DIA_CURTO } from '../calculations';
import type { Reforco } from '../gerador';
import { mudarQuantidade, voltarAoAutomatico, type DivisaoDoSetor } from '../reforco';

interface EquipePorDiaProps {
  setores: DivisaoDoSetor[];
  reforco: Reforco;
  onMudar: (setorId: string, novo: Reforco) => void;
}

/** Quanto menos gente, mais escuro; o dia mais cheio fica branco. */
function tom(pessoas: number, dias: { pessoas: number }[]) {
  const [menor, maior] = [Math.min(...dias.map((d) => d.pessoas)), Math.max(...dias.map((d) => d.pessoas))];
  const forca = pessoas === maior ? 0 : 35 + (65 * (maior - pessoas)) / (maior - menor);
  return { style: { background: `color-mix(in srgb, #c98a1f ${forca}%, var(--color-surface))` }, claro: forca <= 55 };
}

export function EquipePorDia({ setores, reforco, onMudar }: EquipePorDiaProps) {
  /** Dia aberto para edição (`setorId|dia`). */
  const [aberto, setAberto] = useState('');
  // Clicar fora do cartão aberto esconde as setas.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!(e.target as Element).closest(`[data-cartao="${aberto}"]`)) setAberto('');
    };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);
  if (setores.length === 0) return null;
  // As setas flutuam acima e abaixo do cartão, sem mudar o tamanho de nada.
  const seta = 'absolute left-1/2 z-10 flex h-6 w-9 -translate-x-1/2 items-center justify-center rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-md hover:border-[var(--color-accent)] disabled:text-[var(--color-text-soft)]/40 disabled:hover:border-[var(--color-line)]';
  return (
    <div data-equipe className="space-y-2">
      <p className="text-sm font-bold text-[var(--color-text)]">
        Equipe por dia <span className="text-xs font-normal text-[var(--color-text-soft)]">· clique num dia e use as setas; os outros dias compensam (0 = o setor folga nesse dia em todo o mês)</span>
      </p>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {setores.map((s) => (
          <div key={s.setor.id} data-setor={s.setor.nome} className="space-y-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-[var(--color-text)]">
                <strong>{s.setor.nome}</strong> <span className="text-xs text-[var(--color-text-soft)]">· {s.pessoas} pessoa(s)</span>
              </p>
              {s.ajustado && (
                <button type="button" onClick={() => onMudar(s.setor.id, voltarAoAutomatico(s.setor.id, reforco))} className="text-xs font-semibold text-[var(--color-accent)] hover:underline">
                  Automático
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {s.dias.map((d) => {
                const chave = `${s.setor.id}|${d.dia}`;
                const editando = aberto === chave;
                const { style, claro } = tom(d.pessoas, s.dias);
                const botaoDeSeta = (passo: 1 | -1) => {
                  const novo = mudarQuantidade(s, d.dia, passo, reforco);
                  return (
                    <button type="button" aria-label={passo > 0 ? 'Mais um' : 'Menos um'} disabled={!novo} onClick={() => novo && onMudar(s.setor.id, novo)} className={`${seta} ${passo > 0 ? '-top-7' : '-bottom-7'}`}>
                      {passo > 0 ? <ChevronUp size={16} strokeWidth={3} /> : <ChevronDown size={16} strokeWidth={3} />}
                    </button>
                  );
                };
                return (
                  <div key={d.dia} data-dia={d.dia} data-cartao={chave} className="relative">
                    {editando && botaoDeSeta(1)}
                    <button type="button" aria-expanded={editando} onClick={() => setAberto(editando ? '' : chave)} style={style} className={`block w-14 rounded-md border py-1 text-center ${editando ? 'border-[var(--color-accent)] ring-2 ring-[var(--color-accent)]' : 'border-[var(--color-line)]'} ${claro ? 'text-[var(--color-text)]' : 'text-white'}`}>
                      <span className="block text-[11px] font-semibold">{NOMES_DIA_CURTO[d.dia]}</span>
                      <span className="num block text-sm font-bold">{d.pessoas}</span>
                    </button>
                    {editando && botaoDeSeta(-1)}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
