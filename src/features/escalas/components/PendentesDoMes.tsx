import { descricaoDoPedido } from '../solicitacoes';
import type { Solicitacao } from '../types';

/** Dia preso num pedido ainda sem resposta: aparece no calendário, mas não dá pra escolher. */
export const DIA_PENDENTE = 'border-2 border-dashed border-warn bg-warn-soft text-warn';

/** Pedidos pendentes do mês (`yyyy-mm`) que envolvem alguma das pessoas. */
export function pendentesDoMes(solicitacoes: Solicitacao[], ids: string[], mes: string): Solicitacao[] {
  return solicitacoes.filter((s) => s.status === 'pendente' && [s.funcionarioId, s.colegaId].some((id) => !!id && ids.includes(id)) && (s.dataA.startsWith(mes) || !!s.dataB?.startsWith(mes)));
}

export function AvisoPendentes({ pedidos, nomeDe, onResolver }: { pedidos: Solicitacao[]; nomeDe: (id: string | null) => string; onResolver: () => void }) {
  if (pedidos.length === 0) return null;
  return (
    <div data-pendentes className="space-y-1 rounded-md border border-dashed border-warn bg-warn-soft p-2 text-xs text-warn">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">Pedido(s) aguardando resposta neste mês: os dias marcados ficam bloqueados.</p>
        <button type="button" onClick={onResolver} className="shrink-0 font-bold underline">
          Resolver
        </button>
      </div>
      <ul className="list-disc pl-4">
        {pedidos.map((s) => (
          <li key={s.id}>{descricaoDoPedido(s, nomeDe)}</li>
        ))}
      </ul>
    </div>
  );
}
