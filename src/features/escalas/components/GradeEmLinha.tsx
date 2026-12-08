import { Fragment, type ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { NOMES_DIA_CURTO, paraISO } from '../calculations';
import type { DiaEscala, Funcionario } from '../types';

/** Linha grossa que separa as semanas (e os nomes e o total delas). */
const DIVISA = 'border-l-[3px] border-l-[#8c9bb2]';
const TOPO = 'bg-[var(--color-navy)] text-white';
/** Hoje: a coluna inteira entre duas linhas verdes, só nas laterais. */
export const COLUNA_DE_HOJE = '!border-x-2 !border-x-good';
/** Fim de semana: as cores se invertem, coluna cinza e quadro de trabalho branco. */
const fimDeSemana = (d: Date) => (d.getDay() === 0 || d.getDay() === 6 ? '!bg-[color-mix(in_srgb,#64748b_24%,var(--color-surface))] [&_.quadro-trabalho]:!bg-[var(--color-surface)]' : '');
/** Quadro de dia trabalhado: cinza clarinho sobre a linha branca. */
export const QUADRO_DE_TRABALHO = 'quadro-trabalho bg-[color-mix(in_srgb,#64748b_11%,var(--color-surface))]';
/** Dia fechado, feriado ou mês sem escala não entra na contagem de quem trabalha. */
export const contaNoDia = (dia: DiaEscala) => (dia.status === 'fechado' || dia.status === 'feriado' || dia.status === 'sem_escala' ? (dia.trabalha || null) : dia.trabalha);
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
  /** Colunas no fim (média, saldo…). */
  colunas?: { titulo: string; valor: (f: Funcionario) => ReactNode }[];
  /** Não destaca o dia de hoje (prévia da geração). */
  semHoje?: boolean;
  /** Linha com quantos trabalham no dia, no fim de cada setor. `trabalha` null: dia que não se conta. */
  contagem?: { nome: (setorId: string | null) => string; trabalha: (f: Funcionario, d: Date) => boolean | null; dica?: (membros: Funcionario[], d: Date) => string };
}

/** Grade do mês: uma linha por pessoa, as semanas lado a lado. Usada na visão Mês e na prévia da geração. */
export function GradeEmLinha({ semanas, funcionarios, apagado, nome, quadro, colunas = [], contagem, semHoje }: GradeEmLinhaProps) {
  const hoje = semHoje ? '' : paraISO(new Date());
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
            {colunas.map((c) => (
              <th key={c.titulo} className={`px-3 py-2 text-right font-medium ${TOPO} ${DIVISA}`}>{c.titulo}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {funcionarios.map((f, n) => {
            // Linha grossa embaixo do último de cada setor (a lista já vem agrupada).
            const ultimo = n === funcionarios.length - 1;
            const fimDoSetor = ultimo || funcionarios[n + 1].setorId !== f.setorId;
            const divisaDoSetor = ultimo ? '' : 'border-b-[3px] border-b-[#8c9bb2]';
            const linha = 'border-b border-b-[var(--color-line)]';
            const celula = `bg-[var(--color-surface)] ${fimDoSetor && !contagem ? divisaDoSetor : ultimo && !contagem ? '' : linha}`;
            const membros = fimDoSetor && contagem ? funcionarios.filter((x) => x.setorId === f.setorId) : [];
            const rodape = `bg-[var(--color-page)] font-bold text-[var(--color-text)] ${divisaDoSetor}`;
            return (
              <Fragment key={f.id}>
              <tr>
                <td className={`sticky left-0 z-10 whitespace-nowrap px-3 py-1 font-semibold text-[var(--color-text)] ${celula}`}>{nome ? nome(f) : f.nome}</td>
                {semanas.map((semana) => (
                  <Fragment key={paraISO(semana[0])}>
                    {semana.map((d, j) => (
                      <td key={paraISO(d)} data-hoje={paraISO(d) === hoje || undefined} className={`px-0.5 py-1 ${celula} ${fimDeSemana(d)} ${j === 0 ? DIVISA : ''} ${paraISO(d) === hoje ? COLUNA_DE_HOJE : ''}`}>
                        {quadro(f, d)}
                      </td>
                    ))}
                  </Fragment>
                ))}
                {colunas.map((c) => (
                  <td key={c.titulo} className={`num whitespace-nowrap px-3 py-1 text-right font-semibold text-[var(--color-text)] ${celula} ${DIVISA}`}>{c.valor(f)}</td>
                ))}
              </tr>
              {contagem && fimDoSetor && (
                <tr data-contagem>
                  <td className={`sticky left-0 z-10 whitespace-nowrap px-3 py-1 ${rodape}`}>{contagem.nome(f.setorId)}</td>
                  {semanas.map((semana) => (
                    <Fragment key={paraISO(semana[0])}>
                      {semana.map((d, j) => {
                        const dias = membros.map((x) => contagem.trabalha(x, d));
                        return (
                          <td key={paraISO(d)} title={contagem.dica?.(membros.filter((x) => contagem.trabalha(x, d)), d) ?? 'Pessoas trabalhando'} className={`num px-0.5 py-1 text-center ${rodape} !font-normal ${fimDeSemana(d)} ${j === 0 ? DIVISA : ''} ${paraISO(d) === hoje ? COLUNA_DE_HOJE : ''}`}>
                            <span className={apagado(d) ? 'opacity-40' : ''}>{dias.every((x) => x === null) ? '' : dias.filter(Boolean).length}</span>
                          </td>
                        );
                      })}
                    </Fragment>
                  ))}
                  {colunas.map((c) => (
                    <td key={c.titulo} className={`${rodape} ${DIVISA}`} />
                  ))}
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
