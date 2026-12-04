import { useState } from 'react';
import { descricaoDoPedido, mudancasDoPedido } from '../solicitacoes';
import type { ContextoEscala, Funcionario, Solicitacao } from '../types';
import { AgendaPedido } from './AgendaPedido';
import { COR_STATUS, ROTULO_STATUS } from './visual';

interface ListaPedidosProps {
  pedidos: Solicitacao[];
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  vazio: string;
  /** Botão extra na linha (ex.: cancelar). */
  acao?: (s: Solicitacao) => React.ReactNode;
}

/** Histórico de trocas e folgas pedidas; cada linha abre a agenda do pedido. */
export function ListaPedidos({ pedidos, funcionarios, ctx, vazio, acao }: ListaPedidosProps) {
  const [aberto, setAberto] = useState<string | null>(null);
  const nome = (id: string | null) => funcionarios.find((f) => f.id === id)?.nome ?? '—';
  if (pedidos.length === 0) return <p className="py-3 text-center text-xs text-[var(--color-text-soft)]">{vazio}</p>;
  return (
    <ul>
      {pedidos.map((s) => {
        const pessoas = [s.funcionarioId, s.colegaId].flatMap((id) => funcionarios.filter((f) => f.id === id));
        const mudancas = mudancasDoPedido(s);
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
              {pessoas.length > 0 && (
                <button type="button" onClick={() => setAberto(aberto === s.id ? null : s.id)} className="font-semibold text-[var(--color-accent)] hover:underline">
                  {aberto === s.id ? 'Ocultar agenda' : 'Ver na agenda'}
                </button>
              )}
              {acao?.(s)}
            </div>
            {aberto === s.id && (
              <div className="mt-2 space-y-1">
                {s.status !== 'aprovada' && <p className="text-[11px] text-[var(--color-text-soft)]">Como ficaria se o pedido valesse:</p>}
                <AgendaPedido pessoas={pessoas} mudancas={mudancas} ctx={ctx} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
