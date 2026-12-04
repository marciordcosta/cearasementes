import { Fragment } from 'react';
import { Card } from '@/components/ui/Card';
import { diasDaSemana, formatarHoras, NOMES_DIA_CURTO, paraISO, resumirSemana } from '../calculations';
import { agruparPorSetor } from '../compartilhar';
import { apurarDia, formatarSaldo, type Apuracao } from '../ponto';
import type { ContextoEscala, DiaEscala, Funcionario, Intervalo, Setor } from '../types';
import { IntervaloIcones } from './IntervaloIcones';
import { Avatar, estiloDoDia, ROTULO_AFASTAMENTO, textoPendente, type DiaPendente } from './visual';

interface EscalaSemanaProps {
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Avisos de regra e a conferência da semana aparecem só pro administrador. */
  admin: boolean;
  segunda: Date;
  /** Dias com pedido pendente: chave `funcionarioId|yyyy-mm-dd`. */
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
  onSalvarIntervalo: (i: Intervalo, acao: string) => Promise<unknown>;
}

function Turno({ apuracao, justificativa, admin, hoje, pendente, onClick }: { apuracao: Apuracao; justificativa?: string; admin: boolean; hoje: string; pendente?: DiaPendente; onClick: () => void }) {
  const { dia, registro } = apuracao;
  const diferenca = apuracao.extra - apuracao.debito;
  let titulo: string;
  let detalhe: string | null = null;
  if (dia.trabalha) {
    titulo = `${dia.inicio}–${dia.fim}`;
    // Pra quem não administra o cartão mostra só o horário.
    detalhe = [admin ? formatarHoras(dia.horas) : null, dia.compensatoria ? 'compens.' : dia.feriado ? 'feriado' : null].filter(Boolean).join(' · ') || null;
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
  if (registro?.entrada) {
    titulo = `${registro.entrada}–${registro.saida ?? '…'}`;
    // Horas trabalhadas só pro administrador.
    detalhe = apuracao.trabalhadas === null ? 'em andamento' : admin ? formatarHoras(apuracao.trabalhadas) : null;
  }

  // Pedido em andamento tem prioridade na segunda linha. Observação do dia é só o "!" (texto na dica e na janela).
  if (pendente) detalhe = textoPendente(pendente, dia.trabalha);

  const dica = [justificativa ? `Aviso: ${justificativa}` : null, pendente ? `${textoPendente(pendente, dia.trabalha)} (aguardando aprovação)` : null, admin && dia.excecao ? `Ajustado${dia.excecao.observacao ? `: ${dia.excecao.observacao}` : ''}` : null, dia.feriado]
    .filter(Boolean)
    .join(' · ');

  return (
    <button
      type="button"
      onClick={onClick}
      title={dica || 'Clique para ver as opções'}
      className={`relative flex h-11 w-full min-w-[84px] flex-col justify-center rounded-md px-2 text-left text-xs leading-tight transition hover:ring-2 hover:ring-[var(--color-accent)] ${estiloDoDia(dia, hoje)} ${pendente ? 'border-2 border-dashed border-warn' : ''}`}
    >
      <span className="num truncate font-semibold">{titulo}</span>
      {(detalhe || diferenca !== 0) && (
        <span className="num flex justify-between gap-1 text-[11px]">
          <span className={`truncate ${pendente ? 'min-w-0' : 'max-w-[110px]'} ${pendente ? 'font-bold text-warn' : 'opacity-80'}`}>{detalhe}</span>
          {diferenca !== 0 && <strong className={diferenca > 0 ? 'text-good' : 'text-bad'}>{formatarSaldo(diferenca)}</strong>}
        </span>
      )}
      {justificativa && <span data-alerta className="absolute -left-1 -top-1.5 rounded-full bg-warn px-1.5 text-[10px] font-bold text-white">!</span>}
      {pendente && <span data-pedido className="absolute -right-1 -top-1.5 rounded-full bg-warn px-1 text-[10px] font-bold text-white">⇄</span>}
      {admin && !pendente && dia.excecao && <span className="absolute right-1 top-0.5 text-[9px]">●</span>}
    </button>
  );
}

export function EscalaSemana({ funcionarios, setores, ctx, admin, segunda, pendentes, onClicarDia, onSalvarIntervalo }: EscalaSemanaProps) {
  const datas = diasDaSemana(segunda);
  const hoje = paraISO(new Date());
  const resumos = new Map(funcionarios.map((f) => [f.id, resumirSemana(f, segunda, ctx)]));
  const comAlerta = funcionarios.filter((f) => resumos.get(f.id)!.alertas.length > 0);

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
                  <th key={d.getTime()} className="px-1 py-2 text-center font-medium">
                    <span className="block text-xs uppercase">{NOMES_DIA_CURTO[d.getDay()]}</span>
                    <span className={`num mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${ehHoje ? 'bg-warn text-white' : 'text-white'}`}>{d.getDate()}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {agruparPorSetor(funcionarios, setores).map(({ setor, membros }) => (
              <Fragment key={setor?.id ?? 'sem-setor'}>
                <tr className="border-y border-[var(--color-line)] bg-[var(--color-page)]">
                  <th className="sticky left-0 z-10 bg-[var(--color-page)] px-3 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-[var(--color-text)]">
                    {setor?.nome ?? 'Sem setor'}
                    {admin && setor && (
                      <span className="ml-2 font-normal normal-case text-[var(--color-text-soft)]">
                        mín {setor.minimo}
                        {setor.maximo !== null ? ` · máx ${setor.maximo}` : ''}
                      </span>
                    )}
                  </th>
                  <td colSpan={datas.length} />
                </tr>
                {membros.map((f) => {
                  const r = resumos.get(f.id)!;
                  const erros = r.alertas.filter((a) => a.tipo === 'erro').length;
                  return (
                    <tr key={f.id} className="border-b border-[var(--color-line)] last:border-b-0">
                      <td className="sticky left-0 z-10 bg-[var(--color-surface)] px-3 py-1.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar funcionario={f} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-[var(--color-text)]">
                              {f.nome}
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
                          {datas.some((d) => paraISO(d) === hoje) && <IntervaloIcones funcionario={f} admin={admin} ctx={ctx} onSalvar={onSalvarIntervalo} />}
                        </div>
                      </td>
                      {r.dias.map((dia) => (
                        <td key={dia.data} className={`px-1 py-1.5 ${dia.data === hoje ? 'bg-[var(--color-accent)]/5' : ''}`}>
                          <Turno admin={admin} apuracao={apurarDia(f, dia.data, ctx)} justificativa={ctx.justificativas.get(`${f.id}|${dia.data}`)} hoje={hoje} pendente={pendentes.get(`${f.id}|${dia.data}`)} onClick={() => onClicarDia(f, dia)} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {admin && (
                  <tr className="border-b border-[var(--color-line)]" data-contagem>
                    <th className="sticky left-0 z-10 bg-[var(--color-surface)] px-3 py-1 text-left text-[11px] font-medium text-[var(--color-text-soft)]">Trabalhando</th>
                    {datas.map((_, i) => {
                      const dias = membros.map((f) => resumos.get(f.id)!.dias[i]);
                      const n = dias.filter((d) => d.trabalha).length;
                      const semConta = dias.every((d) => d.status === 'fechado' || d.status === 'feriado' || d.status === 'sem_escala');
                      const fora = admin && !semConta && setor !== null && !dias.some((d) => d.status === 'sem_escala') && (n < setor.minimo || (setor.maximo !== null && n > setor.maximo));
                      return (
                        <td key={i} className="px-1 py-1 text-center">
                          {semConta ? null : (
                            <span
                              title={fora ? 'Fora do mínimo/máximo do setor' : 'Pessoas trabalhando'}
                              className={`num inline-block rounded-full px-1.5 align-middle text-[10px] font-medium leading-[15px] ${fora ? 'bg-bad text-white' : 'bg-[var(--color-line)] text-[var(--color-text-soft)]'}`}
                            >
                              {n} de {membros.length}
                            </span>
                          )}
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
