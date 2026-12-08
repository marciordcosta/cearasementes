import { MarcaAdiantamento } from './Adiantamentos';
import { ArrowLeftRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { diaDoFuncionario, paraISO } from '../calculations';
import { agruparPorSetor, rotuloDoDia } from '../compartilhar';
import { apurarDia } from '../ponto';
import { folgaDeTroca, avisoDeSenior, niveisDoDia } from '../solicitacoes';
import { HorarioRealizado, SaldoDoDia } from './SaldoDoDia';
import type { ContextoEscala, DiaEscala, Funcionario, Intervalo, Setor } from '../types';
import { IntervaloIcones } from './IntervaloIcones';
import { Avatar, estiloDoDia, textoPendente, type DiaPendente, Advertencia } from './visual';

interface EscalaDiaProps {
  /** Clique no nome. */
  onAbrirFuncionario?: (funcionario: Funcionario) => void;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  data: Date;
  admin: boolean;
  /** Na visão de um funcionário, o cronômetro aparece só na linha dele. */
  meuId?: string;
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
  onSalvarIntervalo: (i: Intervalo, acao: string) => Promise<unknown>;
}

/** Quem trabalha e quem não trabalha num dia — a visão boa pro celular. */
export function EscalaDia({ funcionarios, setores, ctx, data, admin, pendentes, onClicarDia, onSalvarIntervalo, meuId, onAbrirFuncionario }: EscalaDiaProps) {
  const hoje = paraISO(new Date());
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {agruparPorSetor(funcionarios, setores).map(({ setor, membros }) => {
        const linhas = membros.map((f) => ({ f, dia: diaDoFuncionario(f, data, ctx) })).sort((a, b) => Number(b.dia.trabalha) - Number(a.dia.trabalha));
        const n = linhas.filter((l) => l.dia.trabalha).length;
        // O espaço do cronômetro só alarga no setor que tem intervalo rodando, pra sobrar lugar pros nomes.
        const rodando = membros.some((f) => (meuId === undefined || meuId === f.id) && ctx.intervalos.get(`${f.id}|${hoje}`)?.periodos.some((p) => !p.fim));
        return (
          <Card key={setor?.id ?? 'sem-setor'} className="p-0">
            <div data-cabecalho-setor className="flex items-center justify-between rounded-t-[11px] bg-[var(--color-navy)] px-3 py-2 text-white">
              <p className="text-xs font-bold uppercase tracking-wide">{setor?.nome ?? 'Sem setor'}</p>
              <span title={admin ? niveisDoDia(linhas.filter((l) => l.dia.trabalha).map((l) => l.f)) : undefined} className="num text-xs font-semibold text-white/80">
                {n} de {membros.length} trabalhando
              </span>
            </div>
            <ul>
              {linhas.map(({ f, dia }) => (
                <li key={f.id} className={`flex items-center border-b border-[var(--color-line)] last:border-b-0 ${f.semHorario ? '' : 'hover:bg-[var(--color-line)]/30'}`}>
                  <button type="button" onClick={() => onClicarDia(f, dia)} disabled={f.semHorario} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left disabled:cursor-default">
                    <Avatar funcionario={f} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[var(--color-text)]">
                        {/* A linha toda abre o dia; o nome abre a escala da pessoa. */}
                        <span title={onAbrirFuncionario && 'Ver a escala'} onClick={onAbrirFuncionario && ((e) => (e.stopPropagation(), onAbrirFuncionario(f)))} className={onAbrirFuncionario ? 'cursor-pointer hover:text-[var(--color-accent)] hover:underline' : ''}>
                          {f.nome}
                        </span>
                        {admin && avisoDeSenior(ctx, f, dia.data) && <Advertencia texto={avisoDeSenior(ctx, f, dia.data)!} className="ml-1 align-middle" />}
                      </span>
                      <span className={`block truncate text-xs ${pendentes.has(`${f.id}|${dia.data}`) ? 'font-bold text-warn' : 'text-[var(--color-text-soft)]'}`}>
                        {pendentes.has(`${f.id}|${dia.data}`) ? `${textoPendente(pendentes.get(`${f.id}|${dia.data}`)!, dia.trabalha)} (aguardando aprovação)` : f.cargo}
                      </span>
                      {ctx.justificativas.has(`${f.id}|${dia.data}`) && <span data-alerta className="mt-0.5 block rounded bg-warn-soft px-1.5 py-0.5 text-xs font-semibold text-warn">⚠ {ctx.justificativas.get(`${f.id}|${dia.data}`)}</span>}
                    </span>
                    {/* Com horário lançado, o verde de hoje sai do fundo pra não confundir com as cores das marcações. */}
                    <span data-horario className={`num w-[104px] shrink-0 rounded-md px-1 py-1 text-center text-xs font-semibold ${estiloDoDia(dia, hoje, dia.status === 'falta' || !ctx.pontos.get(`${f.id}|${dia.data}`)?.entrada)}`}>
                      {(() => {
                        const a = apurarDia(f, dia.data, ctx);
                        const diferenca = a.extra - a.semana - a.debito;
                        return (
                          <>
                            {!dia.extra && dia.status !== 'falta' && !f.semHorario && a.registro?.entrada ? <HorarioRealizado a={a} /> : rotuloDoDia(dia, f.semHorario)}
                            {folgaDeTroca(dia) && <ArrowLeftRight data-troca size={13} strokeWidth={2.5} aria-label="Troca" className="ml-1 inline" />}
                            <MarcaAdiantamento ctx={ctx} funcionarioId={f.id} data={dia.data} className="ml-1 inline-block align-middle" />
                            {!dia.extra && dia.status !== 'falta' && (Math.round(diferenca * 60) !== 0 || a.abonado > 0.001) && (
                              <span className="block text-[11px] font-normal">
                                <SaldoDoDia a={a} />
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </span>
                  </button>
                  {dia.data === hoje && (
                    // O espaço fica reservado em todas as linhas, pra as etiquetas alinharem.
                    <span data-vaga className={`flex shrink-0 justify-end pr-2 ${rodando ? 'w-36' : 'w-10'}`}>
                      {(meuId === undefined || meuId === f.id) && <IntervaloIcones funcionario={f} admin={admin} ctx={ctx} onSalvar={onSalvarIntervalo} />}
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
