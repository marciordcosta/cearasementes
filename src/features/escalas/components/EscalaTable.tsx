import { Card } from '@/components/ui/Card';
import { diasDaSemana, formatarHoras, NOMES_DIA_CURTO, paraISO, resumirSemana } from '../calculations';
import type { DiaEscala, EscalaParametros, Excecao, Funcionario } from '../types';

interface EscalaTableProps {
  funcionarios: Funcionario[];
  excecoes: Excecao[];
  parametros: EscalaParametros;
  segunda: Date;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
}

export function EscalaTable({ funcionarios, excecoes, parametros, segunda, onClicarDia }: EscalaTableProps) {
  const datas = diasDaSemana(segunda);
  const hoje = paraISO(new Date());

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-left text-[var(--color-text-soft)]">
            <th className="px-4 py-2.5 font-medium">Funcionário</th>
            {datas.map((d) => (
              <th key={d.getTime()} className={`px-2 py-2.5 text-center font-medium ${paraISO(d) === hoje ? 'text-[var(--color-accent)]' : ''}`}>
                <div>{NOMES_DIA_CURTO[d.getDay()]}</div>
                <div className="num text-xs font-normal">{String(d.getDate()).padStart(2, '0')}/{String(d.getMonth() + 1).padStart(2, '0')}</div>
              </th>
            ))}
            <th className="px-4 py-2.5 text-right font-medium">Total</th>
            <th className="px-4 py-2.5 font-medium">Conferência</th>
          </tr>
        </thead>
        <tbody>
          {funcionarios.map((f) => {
            const resumo = resumirSemana(f, segunda, parametros, excecoes);
            const temErro = resumo.alertas.some((a) => a.tipo === 'erro');
            return (
              <tr key={f.id} className="border-b border-[var(--color-line)] last:border-b-0">
                <td className="px-4 py-2">
                  <div className="font-semibold text-[var(--color-text)]">{f.nome}</div>
                  {(f.cargo || f.setor) && <div className="text-xs text-[var(--color-text-soft)]">{[f.cargo, f.setor].filter(Boolean).join(' · ')}</div>}
                </td>
                {resumo.dias.map((dia) => (
                  <td key={dia.data} className="px-1 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => onClicarDia(f, dia)}
                      title={dia.excecao ? `Ajustado manualmente${dia.excecao.observacao ? `: ${dia.excecao.observacao}` : ''}` : 'Clique para ajustar este dia'}
                      className={`relative w-full min-w-[78px] rounded-md px-1.5 py-1.5 text-xs leading-tight transition hover:ring-2 hover:ring-[var(--color-accent)] ${
                        dia.trabalha ? 'bg-good-soft text-good' : 'bg-[var(--color-line)]/50 text-[var(--color-text-soft)]'
                      }`}
                    >
                      {dia.trabalha ? (
                        <>
                          <span className="num block font-semibold">{dia.inicio}–{dia.fim}</span>
                          <span className="num block opacity-80">{formatarHoras(dia.horas)}</span>
                        </>
                      ) : (
                        <span className="block py-1 font-semibold">Folga</span>
                      )}
                      {dia.excecao && <span className="absolute right-1 top-0.5 text-[9px]" aria-label="Ajuste manual">●</span>}
                    </button>
                  </td>
                ))}
                <td className={`num px-4 py-2 text-right font-semibold ${temErro ? 'text-bad' : 'text-[var(--color-text)]'}`}>
                  {formatarHoras(resumo.horasTotais)}
                  <div className="text-xs font-normal text-[var(--color-text-soft)]">{resumo.diasTrabalhados} dias</div>
                </td>
                <td className="px-4 py-2 text-xs">
                  {resumo.alertas.length === 0 ? (
                    <span className="font-semibold text-good">✓ Dentro das regras</span>
                  ) : (
                    <ul className="space-y-0.5">
                      {resumo.alertas.map((a, i) => (
                        <li key={i} className={a.tipo === 'erro' ? 'font-semibold text-bad' : 'text-[var(--color-text-soft)]'}>
                          {a.tipo === 'erro' ? '✕' : '⚠'} {a.texto}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            );
          })}
          {funcionarios.length === 0 && (
            <tr>
              <td colSpan={10} className="px-4 py-8 text-center text-[var(--color-text-soft)]">
                Nenhum funcionário ativo. Cadastre na engrenagem (Parametrização) no menu lateral.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}
