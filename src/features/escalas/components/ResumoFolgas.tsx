import { Card } from '@/components/ui/Card';
import { chaveMesDaSemana, diaDoFuncionario, NOMES_DIA_CURTO, ORDEM_DIAS } from '../calculations';
import { diasComFolga, folgasEscaladas } from '../saldos';
import type { ContextoEscala, Funcionario } from '../types';

interface ResumoFolgasProps {
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  ano: number;
  mes0: number;
}

/** Como cada um foi escalado: folgas por dia da semana nos dias do mês visto. */
export function ResumoFolgas({ funcionarios, ctx, ano, mes0 }: ResumoFolgasProps) {
  // Só os dias do próprio mês: os das semanas que viram o mês ficam no resumo do mês deles.
  const datas = Array.from({ length: new Date(ano, mes0 + 1, 0).getDate() }, (_, i) => new Date(ano, mes0, i + 1));
  const colunas = diasComFolga(ctx);
  // Domingo (dia sem expediente) e feriado com folga completam o total de descansos, como no ajuste manual da geração.
  const geradas = datas.filter((d) => ctx.mesesGerados.has(chaveMesDaSemana(d)));
  const semAjustes = { ...ctx, excecoes: [] };
  const descansos = funcionarios.map((f) => geradas.map((d) => diaDoFuncionario(f, d, semAjustes)));
  const fixas = [
    ...ORDEM_DIAS.filter((d) => ctx.parametros.diasSemExpediente.includes(d)).map((d) => ({ nome: NOMES_DIA_CURTO[d], valores: descansos.map((x) => x.filter((dia) => dia.status === 'fechado' && dia.diaSemana === d).length) })),
    ...(descansos.some((x) => x.some((dia) => dia.status === 'feriado')) ? [{ nome: 'Feriado', valores: descansos.map((x) => x.filter((dia) => dia.status === 'feriado').length) }] : []),
  ];

  return (
    <div data-resumo-folgas className="space-y-2 pt-2">
      <p className="text-sm font-bold text-[var(--color-text)]">Folgas por dia no mês</p>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[var(--color-navy)] text-white">
              <th className="px-3 py-2 text-left font-medium">Funcionário</th>
              {colunas.map((d) => (
                <th key={d} className="w-16 px-2 py-2 text-center font-medium">
                  {NOMES_DIA_CURTO[d]}
                </th>
              ))}
              {fixas.map((c) => (
                <th key={c.nome} className="w-16 px-2 py-2 text-center font-medium">
                  {c.nome}
                </th>
              ))}
              <th className="w-20 px-3 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {funcionarios.map((f, i) => {
              const n = folgasEscaladas(f, datas, ctx);
              return (
                // Linha grossa embaixo do último de cada setor (a lista já vem agrupada).
                <tr key={f.id} className={`num text-[var(--color-text)] last:border-b-0 ${i < funcionarios.length - 1 && funcionarios[i + 1].setorId !== f.setorId ? 'border-b-[3px] border-[#8c9bb2]' : 'border-b border-[var(--color-line)]'}`}>
                  <td className="whitespace-nowrap px-3 py-1.5 font-semibold">{f.nome}</td>
                  {colunas.map((d) => (
                    <td key={d} className={`px-2 py-1.5 text-center ${n[d] ? '' : 'text-[var(--color-text-soft)]'}`}>
                      {n[d] || '–'}
                    </td>
                  ))}
                  {fixas.map((c) => (
                    <td key={c.nome} className={`px-2 py-1.5 text-center ${c.valores[i] ? '' : 'text-[var(--color-text-soft)]'}`}>
                      {c.valores[i] || '–'}
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-right font-semibold">{colunas.reduce((s, d) => s + n[d], 0) + fixas.reduce((s, c) => s + c.valores[i], 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
