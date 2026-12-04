import { deISO, diaDoFuncionario, paraISO } from '../calculations';
import { dataCurta } from '../solicitacoes';
import type { ContextoEscala, DiaEscala, Funcionario } from '../types';

interface AvisosEquipeProps {
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
}

/** Observações de hoje em diante, pra equipe saber com antecedência de atraso ou falta. */
export function AvisosEquipe({ funcionarios, ctx, onClicarDia }: AvisosEquipeProps) {
  const hoje = paraISO(new Date());
  const avisos = [...ctx.justificativas]
    .map(([chave, texto]) => {
      const [id, data] = chave.split('|');
      return { chave, texto, data, f: funcionarios.find((x) => x.id === id) };
    })
    .filter((a) => a.f && a.data >= hoje)
    .sort((a, b) => a.data.localeCompare(b.data));
  if (avisos.length === 0) return null;
  return (
    <div className="rounded-xl border border-warn/50 bg-warn-soft px-3 py-2" data-avisos>
      <p className="text-xs font-bold uppercase tracking-wide text-warn">⚠ Avisos da equipe</p>
      <ul className="mt-1 max-h-32 overflow-auto">
        {avisos.map((a) => (
          <li key={a.chave}>
            <button type="button" onClick={() => onClicarDia(a.f!, diaDoFuncionario(a.f!, deISO(a.data), ctx))} disabled={a.f!.semHorario} className={`flex w-full flex-wrap gap-x-2 rounded px-1 py-0.5 text-left text-xs text-[var(--color-text)] ${a.f!.semHorario ? 'cursor-default' : 'hover:bg-black/5'}`}>
              <strong className="num">{a.data === hoje ? 'Hoje' : dataCurta(a.data)}</strong>
              <strong>{a.f!.nome}</strong>
              <span>{a.texto}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
