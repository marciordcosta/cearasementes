import { Card } from '@/components/ui/Card';
import { formatarHoras, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO } from '../calculations';
import { rotuloDoDia } from '../compartilhar';
import { apurarDia, formatarSaldo } from '../ponto';
import type { ContextoEscala, DiaEscala, Funcionario, Setor, Solicitacao } from '../types';
import { ListaPedidos } from './ListaPedidos';
import { Avatar, estiloDoDia, textoPendente, type DiaPendente } from './visual';

interface AgendaFuncionarioProps {
  funcionario: Funcionario;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  admin: boolean;
  ano: number;
  mes0: number;
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
}

/** Escala completa de uma pessoa no mês, em formato de agenda, com as trocas e folgas pedidas dela. */
export function AgendaFuncionario({ funcionario, funcionarios, setores, ctx, solicitacoes, admin, ano, mes0, pendentes, onClicarDia }: AgendaFuncionarioProps) {
  const hoje = paraISO(new Date());
  const datas = Array.from({ length: new Date(ano, mes0 + 1, 0).getDate() }, (_, i) => new Date(ano, mes0, i + 1));
  // Casas vazias antes do dia 1 (a semana começa na segunda).
  const vazias = (datas[0].getDay() + 6) % 7;
  const apuracoes = datas.map((d) => apurarDia(funcionario, paraISO(d), ctx));
  const prefixo = paraISO(datas[0]).slice(0, 7);
  const doMes = solicitacoes.filter((s) => (s.funcionarioId === funcionario.id || s.colegaId === funcionario.id) && (s.dataA.startsWith(prefixo) || s.dataB?.startsWith(prefixo)));
  const resumo = [
    ['Dias de trabalho', String(apuracoes.filter((a) => a.dia.trabalha).length)],
    ['Folgas', String(apuracoes.filter((a) => a.dia.status === 'folga').length)],
    ['Faltas', String(apuracoes.filter((a) => a.dia.status === 'falta').length)],
    ...(admin ? [['Horas na escala', formatarHoras(apuracoes.reduce((s, a) => s + a.dia.horas, 0))]] : []),
  ];

  return (
    <div className="space-y-3">
      <Card className="p-3">
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2.5">
            <Avatar funcionario={funcionario} />
            <div>
              <p className="text-sm font-bold text-[var(--color-text)]">{funcionario.nome}</p>
              <p className="text-xs text-[var(--color-text-soft)]">{[setores.find((s) => s.id === funcionario.setorId)?.nome, funcionario.cargo].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {resumo.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <p className="num text-base font-bold leading-tight text-[var(--color-text)]">{valor}</p>
              <p className="text-[11px] text-[var(--color-text-soft)]">{rotulo}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {ORDEM_DIAS.map((d) => (
            <span key={d} className="text-center text-[11px] font-semibold uppercase text-[var(--color-text-soft)]">
              {NOMES_DIA_CURTO[d]}
            </span>
          ))}
          {Array.from({ length: vazias }, (_, i) => (
            <span key={`v${i}`} />
          ))}
          {apuracoes.map(({ dia, registro, extra, debito }) => {
            const pendente = pendentes.get(`${funcionario.id}|${dia.data}`);
            const diferenca = extra - debito;
            const aviso = ctx.justificativas.get(`${funcionario.id}|${dia.data}`);
            return (
              <button
                key={dia.data}
                type="button"
                data-dia={dia.data}
                onClick={() => onClicarDia(funcionario, dia)}
                title={[aviso ? `Aviso: ${aviso}` : null, dia.feriado, admin ? dia.excecao?.observacao : null, pendente ? `${textoPendente(pendente, dia.trabalha)} (aguardando aprovação)` : null].filter(Boolean).join(' · ') || 'Clique para ver as opções'}
                className={`relative flex min-h-16 min-w-0 flex-col rounded-md px-1.5 py-1 text-left text-xs leading-tight transition hover:ring-2 hover:ring-[var(--color-accent)] ${estiloDoDia(dia, hoje)} ${pendente ? 'border-2 border-dashed border-warn' : ''} ${dia.data === hoje ? 'ring-2 ring-[var(--color-accent)]' : ''}`}
              >
                <span className="num text-sm font-bold">{Number(dia.data.slice(8))}</span>
                <span className="num max-w-full truncate font-semibold">{registro?.entrada ? `${registro.entrada}–${registro.saida ?? '…'}` : dia.trabalha ? `${dia.inicio}–${dia.fim}` : rotuloDoDia(dia)}</span>
                {diferenca !== 0 && <strong className={`num text-[11px] ${diferenca > 0 ? 'text-good' : 'text-bad'}`}>{formatarSaldo(diferenca)}</strong>}
                {pendente && <span className="max-w-full truncate text-[11px] font-bold text-warn">{textoPendente(pendente, dia.trabalha)}</span>}
                {aviso && <span data-alerta className="absolute -left-1 -top-1.5 rounded-full bg-warn px-1.5 text-[10px] font-bold text-white">!</span>}
                {pendente && <span data-pedido className="absolute -right-1 -top-1.5 rounded-full bg-warn px-1 text-[10px] font-bold text-white">⇄</span>}
              </button>
            );
          })}
        </div>
      </Card>
      <Card className="px-4 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Trocas e pedidos do mês</p>
        <ListaPedidos pedidos={doMes} funcionarios={funcionarios} ctx={ctx} vazio="Nenhuma troca ou pedido neste mês." />
      </Card>
    </div>
  );
}
