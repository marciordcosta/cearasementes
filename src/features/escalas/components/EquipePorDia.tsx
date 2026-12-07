import { NOMES_DIA_CURTO, paraISO } from '../calculations';
import { formatarDataCurta } from '../gerador';
import type { DivisaoDoSetor } from '../reforco';

interface EquipePorDiaProps {
  setores: DivisaoDoSetor[];
  onEscolher: (setorId: string, dias: number[]) => void;
}

const quantidade = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** "1 dia com 5 · 5 dias com 4" */
function resumo(dias: DivisaoDoSetor['dias']): string {
  const valores = [...new Set(dias.map((d) => d.pessoas))].sort((a, b) => b - a);
  if (valores.length === 1) return `Todos os dias com ${valores[0]}`;
  return valores.map((v) => `${quantidade(dias.filter((d) => d.pessoas === v).length)} com ${v}`).join(' · ');
}

export function EquipePorDia({ setores, onEscolher }: EquipePorDiaProps) {
  if (setores.length === 0) return null;
  return (
    <div data-equipe className="space-y-2">
      <p className="text-sm font-bold text-[var(--color-text)]">
        Equipe por dia
        {setores.some((s) => s.quantos > 0) && <span className="text-xs font-normal text-[var(--color-text-soft)]"> · marque o dia que fica com menos gente</span>}
      </p>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {setores.map((s) => {
          const faltam = s.quantos - s.escolhidos.length;
          const alternar = (dia: number) =>
            onEscolher(s.setor.id, s.escolhidos.includes(dia) ? s.escolhidos.filter((d) => d !== dia) : [...s.escolhidos, dia].slice(-s.quantos));
          return (
            <div key={s.setor.id} data-setor={s.setor.nome} className="space-y-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
              <p className="text-sm text-[var(--color-text)]">
                <strong>{s.setor.nome}</strong> <span className="text-xs text-[var(--color-text-soft)]">· {s.pessoas} pessoa(s)</span>
              </p>
              <p className="text-xs text-[var(--color-text)]">
                {resumo(s.dias)}
                {faltam > 0 && <strong className="text-warn"> · escolha mais {quantidade(faltam)}</strong>}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {s.dias.map((d) => {
                  const marcado = s.escolhidos.includes(d.dia);
                  const abaixo = d.pessoas < s.setor.minimo;
                  return (
                    <button
                      key={d.dia}
                      type="button"
                      data-dia={d.dia}
                      aria-pressed={marcado}
                      disabled={s.quantos === 0}
                      onClick={() => alternar(d.dia)}
                      title={abaixo ? `Abaixo do mínimo (${s.setor.minimo})` : undefined}
                      className={`w-14 rounded-md border py-1 text-center ${marcado ? 'border-warn bg-warn text-white' : 'border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-text)]'} ${s.quantos === 0 ? 'cursor-default' : 'hover:border-warn'}`}
                    >
                      <span className="block text-[11px] font-semibold">{NOMES_DIA_CURTO[d.dia]}</span>
                      <span className={`num block text-sm font-bold ${abaixo ? 'rounded bg-bad-soft text-bad' : ''}`}>{d.pessoas}</span>
                    </button>
                  );
                })}
              </div>
              {s.outras.map((o) => (
                <p key={paraISO(o.segunda)} className="num text-xs text-[var(--color-text-soft)]">
                  Semana de {formatarDataCurta(paraISO(o.segunda))}:{' '}
                  {o.dias.map((d, i) => (
                    <span key={d.dia} className={d.pessoas < s.setor.minimo ? 'font-bold text-bad' : ''}>
                      {i > 0 && ' · '}
                      {NOMES_DIA_CURTO[d.dia]} {d.pessoas}
                    </span>
                  ))}
                </p>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
