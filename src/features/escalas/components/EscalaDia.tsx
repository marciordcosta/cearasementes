import { Card } from '@/components/ui/Card';
import { diaDoFuncionario, formatarHoras, paraISO } from '../calculations';
import { agruparPorSetor, rotuloDoDia } from '../compartilhar';
import { apurarDia, formatarSaldo } from '../ponto';
import type { ContextoEscala, DiaEscala, Funcionario, Intervalo, Setor } from '../types';
import { IntervaloIcones } from './IntervaloIcones';
import { Avatar, estiloDoDia, textoPendente, type DiaPendente } from './visual';

interface EscalaDiaProps {
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  data: Date;
  admin: boolean;
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
  onSalvarIntervalo: (i: Intervalo, acao: string) => Promise<unknown>;
}

/** Quem trabalha e quem não trabalha num dia — a visão boa pro celular. */
export function EscalaDia({ funcionarios, setores, ctx, data, admin, pendentes, onClicarDia, onSalvarIntervalo }: EscalaDiaProps) {
  const hoje = paraISO(new Date());
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {agruparPorSetor(funcionarios, setores).map(({ setor, membros }) => {
        const linhas = membros.map((f) => ({ f, dia: diaDoFuncionario(f, data, ctx) })).sort((a, b) => Number(b.dia.trabalha) - Number(a.dia.trabalha));
        const n = linhas.filter((l) => l.dia.trabalha).length;
        return (
          <Card key={setor?.id ?? 'sem-setor'} className="p-0">
            <div className="flex items-center justify-between border-b border-[var(--color-line)] px-3 py-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text)]">{setor?.nome ?? 'Sem setor'}</p>
              <span className={`num text-xs font-semibold ${admin && setor && n < setor.minimo ? 'text-bad' : 'text-[var(--color-text-soft)]'}`}>
                {n} de {membros.length} trabalhando
              </span>
            </div>
            <ul>
              {linhas.map(({ f, dia }) => (
                <li key={f.id} className="flex items-center border-b border-[var(--color-line)] last:border-b-0 hover:bg-[var(--color-line)]/30">
                  <button type="button" onClick={() => onClicarDia(f, dia)} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left">
                    <Avatar funcionario={f} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[var(--color-text)]">{f.nome}</span>
                      <span className={`block truncate text-xs ${pendentes.has(`${f.id}|${dia.data}`) ? 'font-bold text-warn' : 'text-[var(--color-text-soft)]'}`}>
                        {pendentes.has(`${f.id}|${dia.data}`) ? `${textoPendente(pendentes.get(`${f.id}|${dia.data}`)!, dia.trabalha)} (aguardando aprovação)` : f.cargo}
                      </span>
                      {ctx.justificativas.has(`${f.id}|${dia.data}`) && <span data-alerta className="mt-0.5 block rounded bg-warn-soft px-1.5 py-0.5 text-xs font-semibold text-warn">⚠ {ctx.justificativas.get(`${f.id}|${dia.data}`)}</span>}
                    </span>
                    <span data-horario className={`num w-[104px] shrink-0 rounded-md px-1 py-1 text-center text-xs font-semibold ${estiloDoDia(dia, hoje)}`}>
                      {(() => {
                        const a = apurarDia(f, dia.data, ctx);
                        const diferenca = a.extra - a.debito;
                        return (
                          <>
                            {a.registro?.entrada ? `${a.registro.entrada}–${a.registro.saida ?? '…'}` : rotuloDoDia(dia)}
                            {((admin && dia.trabalha) || diferenca !== 0) && (
                              <span className="block text-[11px] font-normal">
                                {admin && formatarHoras(a.trabalhadas ?? dia.horas)} {diferenca !== 0 && <strong className={diferenca > 0 ? 'text-good' : 'text-bad'}>{formatarSaldo(diferenca)}</strong>}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </span>
                  </button>
                  {dia.data === hoje && (
                    <span data-vaga className="flex w-40 shrink-0 justify-end pr-2">
                      <IntervaloIcones funcionario={f} admin={admin} ctx={ctx} onSalvar={onSalvarIntervalo} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}
