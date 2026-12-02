import { Card } from '@/components/ui/Card';
import { NOMES_DIA_CURTO } from '../calculations';
import type { EscalaParametros, Funcionario, Setor } from '../types';

interface FuncionariosTableProps {
  funcionarios: Funcionario[];
  parametros: EscalaParametros;
  setores: Setor[];
  onToggleAtivo: (id: string, ativo: boolean) => void;
  onEditar: (f: Funcionario) => void;
  onApagar: (f: Funcionario) => void;
}

export function FuncionariosTable({ funcionarios, parametros, setores, onToggleAtivo, onEditar, onApagar }: FuncionariosTableProps) {
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-left text-[var(--color-text-soft)]">
            <th className="px-4 py-2.5 font-medium">Funcionário</th>
            <th className="px-4 py-2.5 font-medium">Cargo</th>
            <th className="px-4 py-2.5 font-medium">Setor</th>
            <th className="px-4 py-2.5 font-medium">Folgas</th>
            <th className="px-4 py-2.5 font-medium">Horário</th>
            <th className="px-4 py-2.5 text-center font-medium">Ativo</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {funcionarios.map((f) => (
            <tr key={f.id} className={`border-b border-[var(--color-line)] last:border-b-0 ${f.ativo ? '' : 'opacity-50'}`}>
              <td className="px-4 py-2 font-semibold text-[var(--color-text)]">{f.nome}</td>
              <td className="px-4 py-2 text-[var(--color-text-soft)]">{f.cargo || '—'}</td>
              <td className="px-4 py-2 text-[var(--color-text-soft)]">{setores.find((x) => x.id === f.setorId)?.nome ?? '—'}</td>
              <td className="px-4 py-2 text-[var(--color-text-soft)]">{f.folgaTravada ? (
                  <>
                    {f.folgas.map((d) => NOMES_DIA_CURTO[d]).join(', ') || '—'} <span title="Folga travada">🔒</span>
                  </>
                ) : (
                  'Automática'
                )}</td>
              <td className="num px-4 py-2 text-[var(--color-text-soft)]">
                {f.horarioInicio || f.horarioFim ? `${f.horarioInicio ?? parametros.horarioInicio}–${f.horarioFim ?? parametros.horarioFim}` : 'Padrão'}
              </td>
              <td className="px-4 py-2 text-center">
                <input type="checkbox" checked={f.ativo} onChange={(e) => onToggleAtivo(f.id, e.target.checked)} className="accent-[var(--color-navy)]" />
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-right">
                <button type="button" onClick={() => onEditar(f)} title="Editar" className="mr-2 text-[var(--color-text-soft)] hover:text-[var(--color-text)]">
                  ✎
                </button>
                <button type="button" onClick={() => onApagar(f)} title="Excluir" className="text-[var(--color-text-soft)] hover:text-bad">
                  🗑
                </button>
              </td>
            </tr>
          ))}
          {funcionarios.length === 0 && (
            <tr>
              <td colSpan={7} className="px-4 py-6 text-center text-[var(--color-text-soft)]">
                Nenhum funcionário cadastrado ainda.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}
