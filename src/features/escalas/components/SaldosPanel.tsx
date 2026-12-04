import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { formatarHoras } from '../calculations';
import { compensatorias, saldoDoMes } from '../saldos';
import type { ContextoEscala, Funcionario, Solicitacao } from '../types';

interface SaldosPanelProps {
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  solicitacoes: Solicitacao[];
  /** `yyyy-mm` inicial. */
  mesInicial: string;
}

export function SaldosPanel({ funcionarios, ctx, solicitacoes, mesInicial }: SaldosPanelProps) {
  const [mes, setMes] = useState(mesInicial);
  const [ano, mes1] = mes.split('-').map(Number);
  const colunas = ['Funcionário', 'Dias', 'Horas no mês', 'Já cumpridas', 'Folgas', 'Domingos', 'Faltas', 'Afastado', 'Compensatórias (ganhas − usadas = saldo)'];
  let incompleto = false;
  const linhas = funcionarios.map((f) => {
    const s = saldoDoMes(f, ano, mes1 - 1, ctx);
    incompleto ||= s.incompleto;
    return { f, s, c: compensatorias(f, ctx, solicitacoes) };
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Saldo por funcionário</p>
        <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} className="rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]" />
        {incompleto && <span className="text-xs text-warn">Há dias deste mês sem escala gerada — os números estão incompletos.</span>}
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-[var(--color-text-soft)]">
              {colunas.map((c, i) => (
                <th key={c} className={`px-3 py-2 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ f, s, c }) => (
              <tr key={f.id} className="num border-b border-[var(--color-line)] text-right text-[var(--color-text)] last:border-b-0">
                <td className="px-3 py-2 text-left font-semibold">{f.nome}</td>
                <td className="px-3 py-2">{s.dias}</td>
                <td className="px-3 py-2">{formatarHoras(s.horas)}</td>
                <td className="px-3 py-2">{formatarHoras(s.horasCumpridas)}</td>
                <td className="px-3 py-2">{s.folgas}</td>
                <td className="px-3 py-2">{s.domingos}</td>
                <td className={`px-3 py-2 ${s.faltas ? 'font-semibold text-bad' : ''}`}>{s.faltas}</td>
                <td className="px-3 py-2">{s.afastado}</td>
                <td className="px-3 py-2">
                  {c.ganhas} − {c.usadas} = <strong className={c.saldo < 0 ? 'text-bad' : ''}>{c.saldo}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-[var(--color-text-soft)]">
        A compensatória é ganha ao trabalhar num feriado marcado como "compensatória" (aba Feriados) e usada num pedido de folga compensatória aprovado. É um controle de apoio, não substitui o ponto.
      </p>
    </div>
  );
}
