import { Fragment, type ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { NOMES_DIA_CURTO, paraISO } from '../calculations';
import type { Funcionario } from '../types';

/** Linha grossa que separa as semanas (e os nomes e o total delas). */
const DIVISA = 'border-l-[3px] border-l-[#8c9bb2]';
const TOPO = 'bg-[var(--color-navy)] text-white';
/** Hoje: a coluna inteira entre duas linhas verdes, só nas laterais. */
export const COLUNA_DE_HOJE = '!border-x-2 !border-x-good';
/** Quadro de dia trabalhado: cinza clarinho sobre a linha branca. */
export const QUADRO_DE_TRABALHO = 'bg-[color-mix(in_srgb,#64748b_11%,var(--color-surface))]';
export const QUADRO_DE_FERIADO = 'bg-[#facc15]';
export const QUADRO_BASE = 'relative mx-auto flex h-6 w-6 items-center justify-center rounded font-semibold hover:ring-2 hover:ring-[var(--color-accent)]';

interface GradeEmLinhaProps {
  /** Semanas de segunda a domingo, na ordem. */
  semanas: Date[][];
  funcionarios: Funcionario[];
  /** Dia do mês vizinho: o cabeçalho aparece apagado. */
  apagado: (d: Date) => boolean;
  nome?: (f: Funcionario) => ReactNode;
  quadro: (f: Funcionario, d: Date) => ReactNode;
  /** Coluna no fim (total, média…). */
  coluna?: { titulo: string; valor: (f: Funcionario) => ReactNode };
}

/** Grade do mês: uma linha por pessoa, as semanas lado a lado. Usada na visão Mês e na prévia da geração. */
export function GradeEmLinha({ semanas, funcionarios, apagado, nome, quadro, coluna }: GradeEmLinhaProps) {
  const hoje = paraISO(new Date());
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-[var(--color-navy)] px-3 py-2 text-left font-medium text-white">Equipe</th>
            {semanas.map((semana) => (
              <Fragment key={paraISO(semana[0])}>
                {semana.map((d, j) => (
                  <th key={paraISO(d)} className={`px-0.5 py-1.5 text-center font-medium ${TOPO} ${j === 0 ? DIVISA : ''} ${paraISO(d) === hoje ? COLUNA_DE_HOJE : ''}`}>
                    <span className={`block ${apagado(d) ? 'opacity-40' : ''}`}>
                      <span className="block text-[10px]">{NOMES_DIA_CURTO[d.getDay()][0]}</span>
                      <span className={`num mx-auto mt-0.5 flex h-6 w-6 items-center justify-center rounded-md font-bold ${paraISO(d) === hoje ? 'bg-good text-white' : 'bg-[#8fbaff]/35 text-white'}`}>{d.getDate()}</span>
                    </span>
                  </th>
                ))}
              </Fragment>
            ))}
            {coluna && <th className={`px-3 py-2 text-right font-medium ${TOPO} ${DIVISA}`}>{coluna.titulo}</th>}
          </tr>
        </thead>
        <tbody>
          {funcionarios.map((f, n) => {
            // Linha grossa embaixo do último de cada setor (a lista já vem agrupada).
            const fimDoSetor = n < funcionarios.length - 1 && funcionarios[n + 1].setorId !== f.setorId;
            const celula = `bg-[var(--color-surface)] ${n === funcionarios.length - 1 ? '' : fimDoSetor ? 'border-b-[3px] border-b-[#8c9bb2]' : 'border-b border-b-[var(--color-line)]'}`;
            return (
              <tr key={f.id}>
                <td className={`sticky left-0 z-10 whitespace-nowrap px-3 py-1 font-semibold text-[var(--color-text)] ${celula}`}>{nome ? nome(f) : f.nome}</td>
                {semanas.map((semana) => (
                  <Fragment key={paraISO(semana[0])}>
                    {semana.map((d, j) => (
                      <td key={paraISO(d)} data-hoje={paraISO(d) === hoje || undefined} className={`px-0.5 py-1 ${celula} ${j === 0 ? DIVISA : ''} ${paraISO(d) === hoje ? COLUNA_DE_HOJE : ''}`}>
                        {quadro(f, d)}
                      </td>
                    ))}
                  </Fragment>
                ))}
                {coluna && <td className={`num whitespace-nowrap px-3 py-1 text-right font-semibold text-[var(--color-text)] ${celula} ${DIVISA}`}>{coluna.valor(f)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
