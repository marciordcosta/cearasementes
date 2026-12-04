import { Fragment } from 'react';
import { Card } from '@/components/ui/Card';
import { diaDoFuncionario, formatarHoras, NOMES_DIA_CURTO, paraISO } from '../calculations';
import { agruparPorSetor, rotuloDoDia } from '../compartilhar';
import type { ContextoEscala, DiaEscala, Funcionario, Setor } from '../types';
import { FUNDO_FOLGA, textoPendente, type DiaPendente } from './visual';

interface EscalaMesProps {
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  admin: boolean;
  ano: number;
  mes0: number;
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
}

function marca(dia: DiaEscala, hoje: string): [string, string] {
  if (dia.trabalha) return ['', dia.data < hoje ? 'bg-[var(--color-line)]' : dia.data === hoje ? 'bg-warn-soft ring-1 ring-warn' : 'bg-good-soft'];
  if (dia.status === 'folga') return ['', `${FUNDO_FOLGA}${dia.data < hoje ? ' opacity-60' : ''}`];
  if (dia.status === 'falta') return ['X', 'bg-bad text-white'];
  if (dia.status === 'afastamento') return ['A', 'bg-warn-soft text-warn'];
  return [dia.status === 'sem_escala' ? '' : '–', 'text-[var(--color-text-soft)]'];
}

export function EscalaMes({ funcionarios, setores, ctx, admin, ano, mes0, pendentes, onClicarDia }: EscalaMesProps) {
  const hoje = paraISO(new Date());
  const datas = Array.from({ length: new Date(ano, mes0 + 1, 0).getDate() }, (_, i) => new Date(ano, mes0, i + 1));

  return (
    <div className="space-y-2">
      <Card className="overflow-x-auto p-0">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-navy)] text-white">
              <th className="sticky left-0 z-10 bg-[var(--color-navy)] px-3 py-2 text-left font-medium">Equipe</th>
              {datas.map((d) => (
                <th key={d.getDate()} className="px-0.5 py-1.5 text-center font-medium">
                  <span className="block text-[10px]">{NOMES_DIA_CURTO[d.getDay()][0]}</span>
                  <span className={`num mx-auto flex h-5 w-5 items-center justify-center rounded-full font-bold text-white ${paraISO(d) === hoje ? 'bg-warn' : ''}`}>{d.getDate()}</span>
                </th>
              ))}
              {admin && <th className="px-3 py-2 text-right font-medium">Horas</th>}
            </tr>
          </thead>
          <tbody>
            {agruparPorSetor(funcionarios, setores).map(({ setor, membros }) => (
              <Fragment key={setor?.id ?? 'sem-setor'}>
                <tr className="bg-[var(--color-page)]">
                  <th colSpan={datas.length + (admin ? 2 : 1)} className="px-3 py-1 text-left text-[11px] font-bold uppercase tracking-wide text-[var(--color-text)]">
                    {setor?.nome ?? 'Sem setor'}
                  </th>
                </tr>
                {membros.map((f) => {
                  const dias = datas.map((d) => diaDoFuncionario(f, d, ctx));
                  return (
                    <tr key={f.id} className="border-b border-[var(--color-line)] last:border-b-0">
                      <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--color-surface)] px-3 py-1 font-semibold text-[var(--color-text)]">{f.nome}</td>
                      {dias.map((dia) => {
                        const [letra, classe] = marca(dia, hoje);
                        const pendente = pendentes.get(`${f.id}|${dia.data}`);
                        const aviso = ctx.justificativas.get(`${f.id}|${dia.data}`);
                        return (
                          <td key={dia.data} className="px-0.5 py-1">
                            <button
                              type="button"
                              onClick={() => onClicarDia(f, dia)}
                              title={`${rotuloDoDia(dia)}${dia.feriado ? ` · ${dia.feriado}` : ''}${pendente ? ` · ${textoPendente(pendente, dia.trabalha)} (aguardando aprovação)` : ''}${aviso ? ` · aviso: ${aviso}` : ''}`}
                              className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded font-semibold hover:ring-2 hover:ring-[var(--color-accent)] ${classe} ${pendente ? 'ring-2 ring-warn' : ''}`}
                            >
                              {letra}
                              {aviso && <span data-alerta className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-warn text-[8px] font-bold text-white">!</span>}
                            </button>
                          </td>
                        );
                      })}
                      {admin && <td className="num px-3 py-1 text-right font-semibold text-[var(--color-text)]">{formatarHoras(dias.reduce((s, d) => s + d.horas, 0))}</td>}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-[var(--color-text-soft)]">Quadro verde/amarelo/cinza = trabalha (futuro/hoje/passado) · azul = folga · X falta · A afastado · – fechado/feriado · vazio = mês sem escala · ! aviso do funcionário</p>
    </div>
  );
}
