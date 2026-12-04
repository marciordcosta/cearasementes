import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { TabToggle } from '@/components/ui/TabToggle';
import type { ContextoEscala, Funcionario, Registro, Setor, Solicitacao } from '../types';
import { ListaPedidos } from './ListaPedidos';
import { ROTULO_STATUS } from './visual';

interface HistoricoPanelProps {
  registros: Registro[];
  solicitacoes: Solicitacao[];
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

export function HistoricoPanel({ registros, solicitacoes, funcionarios, setores, ctx }: HistoricoPanelProps) {
  const [vista, setVista] = useState<'pedidos' | 'alteracoes'>('pedidos');
  const [setorId, setSetorId] = useState('');
  const [funcionarioId, setFuncionarioId] = useState('');
  const [mes, setMes] = useState('');
  const [tipo, setTipo] = useState('troca');
  const [status, setStatus] = useState('');

  const doSetor = setorId ? funcionarios.filter((f) => f.setorId === setorId) : funcionarios;
  const escolhidos = funcionarioId ? doSetor.filter((f) => f.id === funcionarioId) : doSetor;
  const ids = new Set(escolhidos.map((f) => f.id));
  const filtraPessoa = !!setorId || !!funcionarioId;

  const pedidos = solicitacoes.filter(
    (s) =>
      (!filtraPessoa || ids.has(s.funcionarioId) || (!!s.colegaId && ids.has(s.colegaId))) &&
      (!tipo || s.tipo === tipo) &&
      (!status || s.status === status) &&
      (!mes || s.dataA.startsWith(mes) || !!s.dataB?.startsWith(mes)),
  );
  // O registro de alterações é só texto: filtra pelo nome da pessoa (ou do setor) e pelo mês em que foi feito.
  const nomes = [...escolhidos.map((f) => f.nome), ...(setorId && !funcionarioId ? [`setor ${setores.find((s) => s.id === setorId)?.nome}`] : [])];
  const alteracoes = registros.filter((r) => (!filtraPessoa || nomes.some((n) => r.acao.includes(n))) && (!mes || new Date(r.quando).toLocaleDateString('sv-SE').startsWith(mes)));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <TabToggle
          value={vista}
          onChange={setVista}
          options={[
            { value: 'pedidos', label: 'Trocas e folgas' },
            { value: 'alteracoes', label: 'Todas as alterações' },
          ]}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select aria-label="Setor" value={setorId} onChange={(e) => (setSetorId(e.target.value), setFuncionarioId(''))} className={campoClasse}>
            <option value="">Todos os setores</option>
            {setores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
          <select aria-label="Funcionário" value={funcionarioId} onChange={(e) => setFuncionarioId(e.target.value)} className={campoClasse}>
            <option value="">Todos os funcionários</option>
            {doSetor.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
          {vista === 'pedidos' && (
            <>
              <select aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={campoClasse}>
                <option value="troca">Só trocas</option>
                <option value="folga">Só pedidos de folga</option>
                <option value="">Trocas e folgas</option>
              </select>
              <select aria-label="Situação" value={status} onChange={(e) => setStatus(e.target.value)} className={campoClasse}>
                <option value="">Qualquer situação</option>
                {Object.entries(ROTULO_STATUS).map(([valor, rotulo]) => (
                  <option key={valor} value={valor}>
                    {rotulo}
                  </option>
                ))}
              </select>
            </>
          )}
          <input type="month" aria-label="Mês" value={mes} onChange={(e) => setMes(e.target.value)} className={campoClasse} />
        </div>
      </div>
      {vista === 'pedidos' ? (
        <Card className="max-h-[55vh] overflow-auto px-4 py-1">
          <ListaPedidos pedidos={pedidos} funcionarios={funcionarios} ctx={ctx} vazio="Nenhum registro com esses filtros." />
        </Card>
      ) : (
        <Card className="max-h-[55vh] overflow-auto p-0">
          <table className="w-full text-sm">
            <tbody>
              {alteracoes.map((r) => (
                <tr key={r.id} className="border-b border-[var(--color-line)] last:border-b-0">
                  <td className="num whitespace-nowrap px-4 py-2 text-[var(--color-text-soft)]">{new Date(r.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td className="px-4 py-2 text-[var(--color-text)]">{r.acao}</td>
                  <td className="px-4 py-2 text-right text-xs text-[var(--color-text-soft)]">{r.quem}</td>
                </tr>
              ))}
              {alteracoes.length === 0 && (
                <tr>
                  <td className="px-4 py-6 text-center text-[var(--color-text-soft)]">Nenhum registro com esses filtros.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
