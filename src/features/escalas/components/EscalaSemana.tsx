import { MarcaAdiantamento } from './Adiantamentos';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { diasDaSemana, formatarHoras, NOMES_DIA_CURTO, paraISO, resumirSemana } from '../calculations';
import { agruparPorSetor } from '../compartilhar';
import { apurarDia, type Apuracao } from '../ponto';
import { folgaDeTroca, marcaDaTroca, avisoDeSenior, niveisDoDia } from '../solicitacoes';
import { HorarioRealizado, SaldoDoDia } from './SaldoDoDia';
import type { ContextoEscala, DiaEscala, Funcionario, Intervalo, Setor, Solicitacao } from '../types';
import { COLUNA_DE_HOJE } from './GradeEmLinha';
import { IntervaloIcones } from './IntervaloIcones';
import { Avatar, DIA_MARCADO, estiloDoDia, ROTULO_AFASTAMENTO, textoPendente, type DiaPendente, Advertencia } from './visual';

interface EscalaSemanaProps {
  solicitacoes: Solicitacao[];
  /** Clique no nome. */
  onAbrirFuncionario?: (funcionario: Funcionario) => void;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Avisos de regra e a conferência da semana aparecem só pro administrador. */
  admin: boolean;
  /** Na visão de um funcionário, o cronômetro aparece só na linha dele. */
  meuId?: string;
  segunda: Date;
  /** Dias com pedido pendente: chave `funcionarioId|yyyy-mm-dd`. */
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
  /** Botão direito (só o administrador): marca a folga ou a falta que vai mudar de dia. */
  onMarcar?: (funcionario: Funcionario, dia: DiaEscala) => void;
  /** Dia marcado (`funcionarioId|yyyy-mm-dd`). */
  marcada?: string;
  onSalvarIntervalo: (i: Intervalo, acao: string) => Promise<unknown>;
}

/** Mesma espessura e cor das divisões entre semanas no Mês. */
const DIVISA_DE_SETOR = 'border-b-[3px] border-[#8c9bb2]';

function Turno({ selo, apuracao, semHorario, justificativa, admin, hoje, pendente, onClick, onMarcar, marcado, troca, advertencia }: { advertencia: string | null; troca: ReturnType<typeof marcaDaTroca>; onMarcar?: () => void; marcado: boolean; selo: ReactNode; apuracao: Apuracao; semHorario?: boolean; justificativa?: string; admin: boolean; hoje: string; pendente?: DiaPendente; onClick: () => void }) {
  const { dia, registro } = apuracao;
  const diferenca = apuracao.extra - apuracao.semana - apuracao.debito;
  let titulo: ReactNode;
  let detalhe: string | null = null;
  if (dia.trabalha) {
    titulo = `${dia.inicio}–${dia.fim}`;
    detalhe = dia.extra ? 'extra' : dia.compensatoria ? 'compens.' : dia.feriado ? 'feriado' : null;
  } else if (dia.status === 'folga') {
    titulo = 'Folga';
    detalhe = dia.compensatoria ? 'compensatória' : null;
  } else if (dia.status === 'falta') titulo = 'Falta';
  else if (dia.status === 'afastamento') titulo = ROTULO_AFASTAMENTO[dia.afastamento ?? 'outro'];
  else if (dia.status === 'feriado') {
    titulo = 'Feriado';
    detalhe = dia.feriado;
  } else if (dia.status === 'fechado') titulo = 'Fechado';
  else titulo = '—';

  // Com horário lançado, o cartão mostra o realizado.
  if (registro?.entrada && dia.status !== 'falta') {
    titulo = <HorarioRealizado a={apuracao} />;
    detalhe = apuracao.trabalhadas === null ? 'em andamento' : dia.extra ? 'extra' : null;
  }

  // Do colega, o funcionário sabe que está escalado, não o horário.
  if (semHorario && dia.trabalha) {
    titulo = 'Trabalha';
    detalhe = null;
  }

  // Dia extra sem lançamento leva só a etiqueta: o horário ainda é incerto.
  if (dia.extra && !registro?.entrada) {
    titulo = 'Extra';
    detalhe = null;
  }

  // Pedido em andamento tem prioridade na segunda linha. Observação do dia é só o "!" (texto na dica e na janela).
  if (pendente) detalhe = textoPendente(pendente, dia.trabalha);

  const dica = [justificativa ? `Aviso: ${justificativa}` : null, pendente ? `${textoPendente(pendente, dia.trabalha)} (aguardando aprovação)` : null, troca?.texto, !troca && admin && dia.excecao ? `Ajustado${dia.excecao.observacao ? `: ${dia.excecao.observacao}` : ''}` : null, dia.feriado]
    .filter(Boolean)
    .join(' · ');

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onMarcar && ((e) => { e.preventDefault(); onMarcar(); })}
      // O cartão do colega é só pra ver.
      disabled={semHorario}
      title={dica || (semHorario ? undefined : 'Clique para ver as opções')}
      className={`relative flex h-11 w-full min-w-[84px] flex-col justify-center rounded-md px-2 text-left text-xs leading-tight transition ${semHorario ? 'cursor-default' : 'hover:ring-2 hover:ring-[var(--color-accent)]'} ${estiloDoDia(dia, hoje, false)} ${pendente ? 'border-2 border-dashed border-warn' : troca?.classe ?? ''} ${marcado ? DIA_MARCADO : ''}`}
    >
      <span className="num flex items-center gap-1 font-semibold">
        <span className="truncate">{titulo}</span>
        {folgaDeTroca(dia) && !pendente && <ArrowLeftRight data-troca size={13} strokeWidth={2.5} aria-label="Troca" className="shrink-0" />}
        {advertencia && <Advertencia texto={advertencia} />}
        {selo}
      </span>
      {(detalhe || (dia.status !== 'falta' && (Math.round(diferenca * 60) !== 0 || apuracao.abonado > 0.001))) && (
        <span className="num flex justify-between gap-1 text-[11px]">
          {detalhe && <span className={`truncate ${pendente ? 'min-w-0' : 'max-w-[110px]'} ${pendente ? 'font-bold text-warn' : 'opacity-80'}`}>{detalhe}</span>}
          <SaldoDoDia a={apuracao} />
        </span>
      )}
      {justificativa && <span data-alerta className="absolute -left-1 -top-1.5 rounded-full bg-warn px-1.5 text-[10px] font-bold text-white">!</span>}
      {pendente && <span data-pedido className="absolute -right-1 -top-1.5 rounded-full bg-warn px-1 text-[10px] font-bold text-white">⇄</span>}
    </button>
  );
}

export function EscalaSemana({ funcionarios, setores, ctx, admin, segunda, pendentes, onClicarDia, onSalvarIntervalo, meuId, onAbrirFuncionario, onMarcar, marcada, solicitacoes }: EscalaSemanaProps) {
  const datas = diasDaSemana(segunda);
  const hoje = paraISO(new Date());
  const resumos = new Map(funcionarios.map((f) => [f.id, resumirSemana(f, segunda, ctx)]));
  const comAlerta = funcionarios.filter((f) => resumos.get(f.id)!.alertas.length > 0);

  // A contagem por setor é ferramenta do administrador; para os demais fica só a linha que separa os setores.
  const grupos = agruparPorSetor(funcionarios, setores);

  return (
    <div className="space-y-3">
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[960px] table-fixed border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-navy)] text-white">
              <th className="sticky left-0 z-10 w-72 bg-[var(--color-navy)] px-3 py-2 text-left font-medium">Equipe</th>
              {datas.map((d) => {
                const ehHoje = paraISO(d) === hoje;
                return (
                  <th key={d.getTime()} className={`px-1 py-2 text-center font-medium ${ehHoje ? COLUNA_DE_HOJE : ''}`}>
                    <span className="block text-xs uppercase">{NOMES_DIA_CURTO[d.getDay()]}</span>
                    <span className={`num mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-md text-sm font-bold text-white ${ehHoje ? 'bg-good' : 'bg-[#8fbaff]/35'}`}>{d.getDate()}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grupos.map(({ setor, membros }, g) => (
              <Fragment key={setor?.id ?? 'sem-setor'}>
                {membros.map((f, n) => {
                  const r = resumos.get(f.id)!;
                  const erros = r.alertas.filter((a) => a.tipo === 'erro').length;
                  return (
                    <tr key={f.id} className={!admin && n === membros.length - 1 && g < grupos.length - 1 ? DIVISA_DE_SETOR : 'border-b border-[var(--color-line)] last:border-b-0'}>
                      <td className="sticky left-0 z-10 bg-[var(--color-surface)] px-3 py-1.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar funcionario={f} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-[var(--color-text)]">
                              {onAbrirFuncionario ? (
                                <button type="button" title="Ver a escala" onClick={() => onAbrirFuncionario(f)} className="font-semibold cursor-pointer hover:text-[var(--color-accent)] hover:underline">
                                  {f.nome}
                                </button>
                              ) : (
                                f.nome
                              )}
                              {admin && f.folgaTravada && <span title="Folga travada"> 🔒</span>}
                            </div>
                            <div className="num flex items-center gap-1.5 truncate text-xs text-[var(--color-text-soft)]">
                              <span>{!admin ? f.cargo : r.semEscala ? f.cargo || 'sem escala' : `${formatarHoras(r.horasTotais)} · ${r.diasTrabalhados} dias`}</span>
                              {admin && r.alertas.length > 0 && (
                                <span title={r.alertas.map((a) => a.texto).join('\n')} className={`rounded px-1 font-bold ${erros ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'}`}>
                                  ⚠ {r.alertas.length}
                                </span>
                              )}
                            </div>
                          </div>
                          {datas.some((d) => paraISO(d) === hoje) && (meuId === undefined || meuId === f.id) && <IntervaloIcones funcionario={f} admin={admin} ctx={ctx} onSalvar={onSalvarIntervalo} />}
                        </div>
                      </td>
                      {r.dias.map((dia) => (
                        <td key={dia.data} data-hoje={dia.data === hoje || undefined} className={`px-1 py-1.5 ${dia.data === hoje ? COLUNA_DE_HOJE : ''}`}>
                          <Turno advertencia={admin ? avisoDeSenior(ctx, f, dia.data) : null} troca={marcaDaTroca(dia, f.id, ctx, solicitacoes)} selo={<MarcaAdiantamento ctx={ctx} funcionarioId={f.id} data={dia.data} className="ml-auto shrink-0" />} semHorario={f.semHorario} admin={admin} apuracao={apurarDia(f, dia.data, ctx)} justificativa={ctx.justificativas.get(`${f.id}|${dia.data}`)} hoje={hoje} pendente={pendentes.get(`${f.id}|${dia.data}`)} onClick={() => onClicarDia(f, dia)} onMarcar={onMarcar && (() => onMarcar(f, dia))} marcado={marcada === `${f.id}|${dia.data}`} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {admin && (
                  <tr className={g === grupos.length - 1 ? '' : DIVISA_DE_SETOR} data-contagem>
                    <th
                      className="sticky left-0 z-10 bg-[var(--color-surface)] px-3 py-0 text-left align-middle text-xs font-bold uppercase tracking-wide text-[var(--color-text)]"
                    >
                      {setor?.nome ?? 'Sem setor'}
                    </th>
                    {datas.map((_, i) => {
                      const dias = membros.map((f) => resumos.get(f.id)!.dias[i]);
                      const n = dias.filter((d) => d.trabalha).length;
                      const semConta = dias.every((d) => d.status === 'fechado' || d.status === 'feriado' || d.status === 'sem_escala');
                      return (
                        <td key={i} className={`p-0 align-middle ${paraISO(datas[i]) === hoje ? COLUNA_DE_HOJE : ''}`}>
                          {/* Caixa de altura fixa: sobra o mesmo espaço em cima e embaixo da etiqueta. */}
                          <div className="flex h-8 items-center justify-center">
                            {semConta ? null : (
                              <span
                                title={niveisDoDia(membros.filter((_, m) => dias[m].trabalha))}
                                className="num block rounded-full bg-[var(--color-line)] px-1.5 text-[10px] font-medium leading-[15px] text-[var(--color-text-soft)]"
                              >
                                {n} de {membros.length}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>

      {admin && comAlerta.length > 0 && (
        <details className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface)] px-4 py-2.5 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--color-text)]">Conferência da semana — {comAlerta.length} pessoa(s) com aviso</summary>
          <ul className="mt-2 space-y-1">
            {comAlerta.map((f) => (
              <li key={f.id} className="text-[var(--color-text-soft)]">
                <strong className="text-[var(--color-text)]">{f.nome}:</strong>{' '}
                {resumos.get(f.id)!.alertas.map((a, i) => (
                  <span key={i} className={a.tipo === 'erro' ? 'font-semibold text-bad' : ''}>
                    {a.texto}{' '}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
