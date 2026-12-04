import { descricaoDoPedido } from '../solicitacoes';
import type { Funcionario, Solicitacao } from '../types';
import { COR_STATUS, ROTULO_STATUS } from './visual';

interface ListaPedidosProps {
  pedidos: Solicitacao[];
  funcionarios: Funcionario[];
  vazio: string;
  /** Botão extra na linha (ex.: cancelar). */
  acao?: (s: Solicitacao) => React.ReactNode;
}

/** Histórico de trocas e folgas pedidas. */
export function ListaPedidos({ pedidos, funcionarios, vazio, acao }: ListaPedidosProps) {
  const nome = (id: string | null) => funcionarios.find((f) => f.id === id)?.nome ?? '—';
  if (pedidos.length === 0) return <p className="py-3 text-center text-xs text-[var(--color-text-soft)]">{vazio}</p>;
  return (
    <ul>
      {pedidos.map((s) => {
        return (
          <li key={s.id} className="border-b border-[var(--color-line)] py-2 text-xs last:border-b-0">
            <div className="flex flex-wrap items-start gap-2">
              <span className={`rounded px-1.5 py-0.5 font-semibold ${COR_STATUS[s.status]}`}>{ROTULO_STATUS[s.status]}</span>
              <span className="min-w-[200px] flex-1 text-[var(--color-text)]">
                {descricaoDoPedido(s, nome)}
                <span className="block text-[var(--color-text-soft)]">
                  {new Date(s.criadoEm).toLocaleDateString('pt-BR')}
                  {s.motivo && ` · motivo: ${s.motivo}`}
                  {s.resposta && ` · resposta: ${s.resposta}`}
                </span>
              </span>
              {acao?.(s)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
