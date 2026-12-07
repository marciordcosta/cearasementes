import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { baixarResumoPdf, resumoDoMes, type Item } from '../resumo';
import type { ContextoEscala, Funcionario, Quitacao, Solicitacao } from '../types';

const COR = { azul: 'text-[#2563eb]', vermelho: 'text-bad', cinza: 'text-[#6b7280]' };

export function Linha({ item, total }: { item: Item; total?: boolean }) {
  return (
    <div className={`flex items-start justify-between gap-3 px-1 py-2 ${total ? 'border-t-2 border-[var(--color-line)] font-bold' : ''}`}>
      <span className="min-w-0">
        <span className={total ? '' : 'font-semibold'}>{item.texto}</span>
        {item.detalhes?.map((d, i) => (
          <span key={i} className="block text-xs font-normal text-[var(--color-text-soft)]">
            {d}
          </span>
        ))}
      </span>
      {item.valor && (
        <span className={`shrink-0 text-right ${item.tom ? COR[item.tom] : ''}`}>
          <strong className={`block ${item.riscado ? 'line-through' : ''}`}>{item.valor}</strong>
          {item.marca && <span className="block text-xs font-semibold">{item.marca}</span>}
        </span>
      )}
    </div>
  );
}

interface ResumoProps {
  f: Funcionario;
  mes: string;
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  quitacoes: Quitacao[];
  salario: number | null;
  admin: boolean;
}

/** O mês de um funcionário: extrato dia a dia e valores, com PDF pra entregar a ele. */
export function ResumoDoFuncionario({ f, mes, ctx, solicitacoes, quitacoes, salario, admin }: ResumoProps) {
  const [gerando, setGerando] = useState(false);
  const secoes = resumoDoMes(f, mes, ctx, solicitacoes, quitacoes, salario, admin);
  return (
    <div data-resumo className="num space-y-4 text-sm text-[var(--color-text)]">
      <Button
        variant="primary"
        className="w-full"
        disabled={gerando}
        onClick={async () => {
          setGerando(true);
          try {
            await baixarResumoPdf(f, mes, secoes);
          } finally {
            setGerando(false);
          }
        }}
      >
        {gerando ? 'Gerando…' : 'Salvar PDF'}
      </Button>
      {secoes.map((s) => (
        <section key={s.titulo}>
          <h3 className="rounded-md bg-[var(--color-navy)] px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-white">{s.titulo}</h3>
          <div className="divide-y divide-[var(--color-line)]">
            {s.itens.map((item, i) => (
              <Linha key={i} item={item} />
            ))}
          </div>
          {s.totais?.map((item) => (
            <Linha key={item.texto} item={item} total />
          ))}
        </section>
      ))}
    </div>
  );
}
