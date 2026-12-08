import { Card } from '@/components/ui/Card';
import { NOMES_DIA_CURTO, ORDEM_DIAS, paraISO, resumoDosHorarios } from '../calculations';
import { dataCurta } from '../solicitacoes';
import type { Afastamento, EscalaParametros, Funcionario, Setor } from '../types';

interface FuncionariosTableProps {
  funcionarios: Funcionario[];
  parametros: EscalaParametros;
  setores: Setor[];
  afastamentos: Afastamento[];
  onFerias: (f: Funcionario) => void;
  onToggleAtivo: (id: string, ativo: boolean) => void;
  onToggleBanco: (id: string, calcula: boolean) => void;
  onEditar: (f: Funcionario) => void;
  onApagar: (f: Funcionario) => void;
}

export function FuncionariosTable({ funcionarios, parametros, setores, afastamentos, onFerias, onToggleAtivo, onToggleBanco, onEditar, onApagar }: FuncionariosTableProps) {
  const hoje = paraISO(new Date());
  /** Férias em andamento ou a próxima marcada. */
  const proximas = (id: string) => afastamentos.filter((a) => a.funcionarioId === id && a.tipo === 'ferias' && a.dataFim >= hoje).sort((a, b) => a.dataInicio.localeCompare(b.dataInicio))[0];

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-left text-[var(--color-text-soft)]">
            <th className="px-4 py-2.5 font-medium">Funcionário</th>
            <th className="px-4 py-2.5 font-medium">Cargo</th>
            <th className="px-4 py-2.5 font-medium">Nível</th>
            <th className="px-4 py-2.5 font-medium">Setor</th>
            <th className="px-4 py-2.5 font-medium">Folgas</th>
            <th className="px-4 py-2.5 font-medium">Horário</th>
            <th className="px-4 py-2.5 text-center font-medium">Férias</th>
            <th className="px-4 py-2.5 text-center font-medium">Banco de horas</th>
            <th className="px-4 py-2.5 text-center font-medium">Ativo</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {funcionarios.map((f) => (
            <tr key={f.id} className={`border-b border-[var(--color-line)] last:border-b-0 ${f.ativo ? '' : 'opacity-50'}`}>
              <td className="px-4 py-2 font-semibold text-[var(--color-text)]">{f.nome}</td>
              <td className="px-4 py-2 text-[var(--color-text-soft)]">{f.cargo || '—'}</td>
              <td className={`px-4 py-2 ${f.nivel === 'senior' ? 'font-semibold text-[var(--color-text)]' : 'text-[var(--color-text-soft)]'}`}>{f.nivel === 'senior' ? 'Sênior' : f.nivel === 'junior' ? 'Júnior' : 'Padrão'}</td>
              <td className="px-4 py-2 text-[var(--color-text-soft)]">{setores.find((x) => x.id === f.setorId)?.nome ?? '—'}</td>
              <td className="px-4 py-2 text-[var(--color-text-soft)]">{f.folgaTravada ? (
                  <>
                    {ORDEM_DIAS.filter((d) => f.folgas.includes(d) || parametros.diasSemExpediente.includes(d)).map((d) => NOMES_DIA_CURTO[d]).join(', ') || '—'} <span title="Folga travada">🔒</span>
                  </>
                ) : (
                  'Automática'
                )}</td>
              <td className="num px-4 py-2 text-[var(--color-text-soft)]">
                {f.horarios ? resumoDosHorarios(f.horarios) : 'Padrão'}
              </td>
              <td className="px-4 py-2 text-center">
                <button
                  type="button"
                  data-ferias
                  onClick={() => onFerias(f)}
                  className="num whitespace-nowrap rounded-md border border-[var(--color-line)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)]"
                >
                  {proximas(f.id) ? `${dataCurta(proximas(f.id).dataInicio)} a ${dataCurta(proximas(f.id).dataFim)}` : 'Férias'}
                </button>
              </td>
              <td className="px-4 py-2 text-center">
                {(() => {
                  const setorSemBanco = setores.find((x) => x.id === f.setorId)?.calculaPonto === false;
                  return <input type="checkbox" aria-label={`${f.nome} calcula banco de horas`} title={setorSemBanco ? 'O setor não calcula banco de horas' : undefined} disabled={setorSemBanco} checked={f.calculaPonto} onChange={(e) => onToggleBanco(f.id, e.target.checked)} className="accent-[var(--color-navy)] disabled:cursor-not-allowed" />;
                })()}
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
              <td colSpan={10} className="px-4 py-6 text-center text-[var(--color-text-soft)]">
                Nenhum funcionário cadastrado ainda.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}
