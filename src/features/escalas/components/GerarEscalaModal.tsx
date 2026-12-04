import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import type { ExcecaoInput } from '../api';
import { diaDoFuncionario, formatarHoras, horarioDoFuncionario, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO } from '../calculations';
import { bloqueioDeSorteio, formatarDataCurta, gerarEscalaMes, historicoAnterior, mesIniciado, type ResultadoGeracao } from '../gerador';
import { conferirPrevia, DIFERENCA_DE_HORAS, montarPrevia } from '../previa';
import type { ContextoEscala, DiaEscala, Funcionario, Setor } from '../types';
import { FUNDO_FOLGA } from './visual';

interface GerarEscalaModalProps {
  open: boolean;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Meses já gerados (`yyyy-mm`): depois de iniciados não podem ser sorteados de novo. */
  mesesGerados: Set<string>;
  /** `ajustes`: o que foi mudado à mão na prévia e precisa virar ajuste de dia. */
  onAplicar: (resultado: ResultadoGeracao, ajustes: ExcecaoInput[]) => Promise<void>;
  onClose: () => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

/** O mês atual, se ainda dá pra sortear; senão o seguinte. */
function mesSugerido(mesesGerados: Set<string>): string {
  const d = new Date();
  if (bloqueioDeSorteio(d.getFullYear(), d.getMonth(), mesesGerados)) d.setMonth(d.getMonth() + 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Mudança de um dia ainda na prévia, igual ao ajuste manual: folga ou trabalho, com o horário que quiser. */
function AjusteNaPrevia({ funcionario, dia, ctx, ajustado, onSalvar, onDesfazer, onFechar }: { funcionario: Funcionario; dia: DiaEscala; ctx: ContextoEscala; ajustado: boolean; onSalvar: (a: ExcecaoInput) => void; onDesfazer: () => void; onFechar: () => void }) {
  const padrao = horarioDoFuncionario(funcionario, ctx.parametros, dia.diaSemana);
  // Clicar já propõe o contrário do que está.
  const [tipo, setTipo] = useState<'trabalho' | 'folga'>(ajustado ? (dia.trabalha ? 'trabalho' : 'folga') : dia.trabalha ? 'folga' : 'trabalho');
  const [inicio, setInicio] = useState(dia.inicio ?? padrao.inicio);
  const [fim, setFim] = useState(dia.fim ?? padrao.fim);
  const personalizado = inicio !== padrao.inicio || fim !== padrao.fim;

  return (
    <div data-ajuste className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--color-accent)] bg-[var(--color-surface)] p-2.5 text-sm text-[var(--color-text)]">
      <strong>
        {funcionario.nome} · {NOMES_DIA_CURTO[dia.diaSemana]} {formatarDataCurta(dia.data)}
      </strong>
      {(['trabalho', 'folga'] as const).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => setTipo(t)}
          className={`rounded-md border px-3 py-1.5 text-sm font-semibold ${tipo === t ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)]'}`}
        >
          {t === 'trabalho' ? 'Trabalha' : 'Folga'}
        </button>
      ))}
      {tipo === 'trabalho' && (
        <>
          <input type="time" aria-label="Entrada" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campoClasse} />
          <input type="time" aria-label="Saída" value={fim} onChange={(e) => setFim(e.target.value)} className={campoClasse} />
        </>
      )}
      <div className="ml-auto flex gap-2">
        {ajustado && <Button onClick={onDesfazer}>Voltar ao sorteado</Button>}
        <Button onClick={onFechar}>Cancelar</Button>
        <Button
          variant="primary"
          onClick={() =>
            onSalvar({ funcionarioId: funcionario.id, data: dia.data, tipo, horarioInicio: tipo === 'trabalho' && personalizado ? inicio : null, horarioFim: tipo === 'trabalho' && personalizado ? fim : null, observacao: 'Ajuste na prévia' })
          }
        >
          Ajustar
        </Button>
      </div>
    </div>
  );
}

export function GerarEscalaModal({ open, funcionarios, setores, ctx, mesesGerados, onAplicar, onClose }: GerarEscalaModalProps) {
  const [escolhido, setMes] = useState('');
  const [resultado, setResultado] = useState<ResultadoGeracao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ajustes, setAjustes] = useState<ExcecaoInput[]>([]);
  const [selecionado, setSelecionado] = useState<{ funcionarioId: string; data: string } | null>(null);

  const ativos = useMemo(() => funcionarios.filter((f) => f.ativo), [funcionarios]);
  const mes = escolhido || mesSugerido(mesesGerados);
  const [ano, mes1] = mes.split('-').map(Number);
  const jaGerado = mesesGerados.has(mes);
  const bloqueio = bloqueioDeSorteio(ano, mes1 - 1, mesesGerados);
  const iniciado = mesIniciado(ano, mes1 - 1);

  function limparAjustes() {
    setAjustes([]);
    setSelecionado(null);
  }

  function gerar() {
    if (bloqueio) return;
    if (ajustes.length > 0 && !window.confirm('Sortear de novo descarta os ajustes feitos nesta prévia. Continuar?')) return;
    limparAjustes();
    setResultado(gerarEscalaMes(ano, mes1 - 1, ativos, setores, ctx));
  }

  // Contexto só da prévia: o sorteio mais os ajustes feitos à mão, como se já estivesse aplicado.
  const previa = resultado ? montarPrevia(resultado, ajustes, ativos, ctx, iniciado) : null;
  const ctxPrevia = previa?.ctx ?? null;
  const conferencia = resultado && ctxPrevia ? conferirPrevia(resultado, ctxPrevia, ativos, setores) : null;
  const desiguais = conferencia?.medias.filter((m) => m.diferenca > DIFERENCA_DE_HORAS + 0.001) ?? [];
  // Pedidos que o sorteio não conseguiu atender (os de setor são recalculados na conferência).
  const doSorteio = ajustes.length === 0 ? (resultado?.avisos.filter((a) => !/(mínimo|máximo) \d+\.$/.test(a)) ?? []) : [];
  const erros = [...doSorteio, ...(conferencia?.erros ?? [])];

  async function aplicar() {
    if (!resultado || !previa) return;
    if (erros.length + desiguais.length > 0) {
      const partes = [erros.length ? `${erros.length} advertência(s)` : '', desiguais.length ? `diferença de horas em ${desiguais.map((m) => m.setor).join(', ')}` : ''].filter(Boolean);
      if (!window.confirm(`Ainda há ${partes.join(' e ')}. Aplicar a escala mesmo assim?`)) return;
    }
    setSalvando(true);
    try {
      await onAplicar({ ...resultado, folgas: previa.folgas }, previa.excecoes);
      setResultado(null);
      limparAjustes();
    } finally {
      setSalvando(false);
    }
  }

  const alvo = selecionado ? ativos.find((f) => f.id === selecionado.funcionarioId) : undefined;
  const ajustadoEm = (funcionarioId: string, data: string) => ajustes.find((a) => a.funcionarioId === funcionarioId && a.data === data);
  const semAjusteEm = (funcionarioId: string, data: string) => ajustes.filter((a) => a.funcionarioId !== funcionarioId || a.data !== data);
  const datas = resultado ? resultado.semanas.flatMap((s) => Array.from({ length: 7 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i))) : [];

  return (
    <Modal
      open={open}
      title="Gerar escala do mês"
      onClose={onClose}
      widthClassName="max-w-[95vw]"
      footer={
        <>
          <Button onClick={onClose}>Fechar</Button>
          {resultado && <Button onClick={gerar}>Sortear de novo</Button>}
          {resultado && (
            <Button variant="primary" disabled={salvando} onClick={aplicar}>
              {salvando ? 'Salvando…' : 'Aplicar esta escala'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input type="month" value={mes} onChange={(e) => (setMes(e.target.value), setResultado(null), limparAjustes())} className={campoClasse} />
          <Button variant="action" onClick={gerar} disabled={ativos.length === 0 || !!bloqueio}>
            {resultado ? 'Gerar' : 'Gerar prévia'}
          </Button>
          <p className="text-xs text-[var(--color-text-soft)]">
            Considera dias sem expediente, feriados, férias/atestados, setores (mín/máx), folgas travadas e o horário de cada dia. A semana pertence ao mês da quinta-feira dela.
          </p>
        </div>

        {bloqueio && <p className="rounded-md border border-[var(--color-line)] bg-[var(--color-page)] p-2.5 text-xs text-[var(--color-text-soft)]">{bloqueio}</p>}

        {!bloqueio && jaGerado && (
          <p className="rounded-md border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
            Este mês já tem escala gerada, mas ainda não começou: aplicar uma nova <strong>substitui as folgas e apaga ajustes e trocas</strong> dele.
          </p>
        )}

        {!bloqueio && iniciado && (
          <p className="rounded-md border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
            Este mês já começou: depois de aplicar, a escala <strong>não pode ser sorteada de novo</strong>.
          </p>
        )}

        {resultado && ctxPrevia && (
          <>
            <p data-resumo className={`rounded-md border p-2.5 text-xs font-semibold ${erros.length || desiguais.length ? 'border-warn/40 bg-warn-soft text-warn' : 'border-good/30 bg-good-soft text-good'}`}>
              {erros.length || desiguais.length ? `${erros.length} advertência(s)${desiguais.length ? ` · horas desiguais em ${desiguais.length} setor(es)` : ''}. Ajuste os dias ou sorteie de novo.` : '✓ Sem advertências.'}
              <span className="font-normal"> Clique num dia pra ajustar; nada vale antes de aplicar.</span>
              {ajustes.length > 0 && <span className="font-normal"> {ajustes.length} ajuste(s) nesta prévia.</span>}
            </p>

            {selecionado && alvo && (
              <AjusteNaPrevia
                key={`${selecionado.funcionarioId}-${selecionado.data}`}
                funcionario={alvo}
                dia={diaDoFuncionario(alvo, new Date(`${selecionado.data}T12:00`), ctxPrevia)}
                ctx={ctxPrevia}
                ajustado={!!ajustadoEm(selecionado.funcionarioId, selecionado.data)}
                onSalvar={(a) => (setAjustes([...semAjusteEm(a.funcionarioId, a.data), a]), setSelecionado(null))}
                onDesfazer={() => (setAjustes(semAjusteEm(selecionado.funcionarioId, selecionado.data)), setSelecionado(null))}
                onFechar={() => setSelecionado(null)}
              />
            )}

            <div className="overflow-x-auto rounded-lg border border-[var(--color-line)]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-[var(--color-text-soft)]">
                    <th className="sticky left-0 bg-[var(--color-page)] px-3 py-2 text-left font-medium">Funcionário</th>
                    {datas.map((d) => (
                      <th key={d.getTime()} className="px-1 py-1.5 text-center font-medium">
                        <div>{NOMES_DIA_CURTO[d.getDay()]}</div>
                        <div className="num font-normal">{String(d.getDate()).padStart(2, '0')}</div>
                      </th>
                    ))}
                    <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Média semanal</th>
                    <th className="whitespace-nowrap px-3 py-2 text-left font-medium">Folgas por dia (anterior + este)</th>
                  </tr>
                </thead>
                <tbody>
                  {ativos.map((f) => (
                    <tr key={f.id} className="border-b border-[var(--color-line)] last:border-b-0">
                      <td className="sticky left-0 whitespace-nowrap bg-[var(--color-surface)] px-3 py-1.5 font-semibold text-[var(--color-text)]">
                        {f.nome}
                        {f.folgaTravada && <span title="Folga travada"> 🔒</span>}
                      </td>
                      {datas.map((d) => {
                        const dia = diaDoFuncionario(f, d, ctxPrevia);
                        const classe = dia.trabalha
                          ? 'bg-good-soft text-good'
                          : dia.status === 'folga'
                            ? FUNDO_FOLGA
                            : dia.status === 'afastamento'
                              ? 'bg-warn-soft text-warn'
                              : 'bg-[var(--color-line)]/50 text-[var(--color-text-soft)]';
                        const letra = dia.trabalha ? '' : dia.status === 'folga' ? 'F' : dia.status === 'afastamento' ? 'A' : '–';
                        return (
                          <td key={paraISO(d)} className="px-0.5 py-1">
                            <button
                              type="button"
                              data-celula={`${f.id}|${dia.data}`}
                              onClick={() => setSelecionado({ funcionarioId: f.id, data: dia.data })}
                              title={`${dia.trabalha ? `${dia.inicio}–${dia.fim}` : letra === 'F' ? 'Folga' : letra === 'A' ? 'Afastado' : 'Fechado'}${dia.feriado ? ` · ${dia.feriado}` : ''}${ajustadoEm(f.id, dia.data) ? ' · ajustado' : ''}`}
                              className={`mx-auto flex h-6 w-6 items-center justify-center rounded font-semibold hover:ring-2 hover:ring-[var(--color-accent)] ${classe} ${
                                selecionado?.funcionarioId === f.id && selecionado.data === dia.data ? 'ring-2 ring-[var(--color-accent)]' : ajustadoEm(f.id, dia.data) ? 'ring-2 ring-[var(--color-navy)]' : ''
                              }`}
                            >
                              {letra}
                            </button>
                          </td>
                        );
                      })}
                      {(() => {
                        const total = datas.reduce((s, d) => s + diaDoFuncionario(f, d, ctxPrevia).horas, 0);
                        return (
                          <td title={`Total do período: ${formatarHoras(total)} em ${resultado.semanas.length} semanas`} className="num px-3 py-1.5 text-right font-semibold text-[var(--color-text)]">
                            {formatarHoras(total / resultado.semanas.length)}
                          </td>
                        );
                      })()}
                      <td className="num whitespace-nowrap px-3 py-1.5 text-[var(--color-text-soft)]">
                        {f.folgaTravada
                          ? 'fixa'
                          : ORDEM_DIAS.filter((d) => !ctx.parametros.diasSemExpediente.includes(d))
                              .map((d) => {
                                const antes = historicoAnterior(ano, mes1 - 1, ctx).get(f.id)?.porDia[d] ?? 0;
                                const agora = (previa?.folgas ?? []).filter((x) => x.funcionarioId === f.id && new Date(`${x.data}T12:00`).getDay() === d).length;
                                return `${NOMES_DIA_CURTO[d]} ${antes + agora}`;
                              })
                              .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[var(--color-text-soft)]">
              F = folga · A = afastado · – = fechado/feriado · verde = trabalha · contorno escuro = ajustado. Período: {formatarDataCurta(paraISO(datas[0]))} a {formatarDataCurta(paraISO(datas[datas.length - 1]))}.
            </p>

            {conferencia && conferencia.medias.length > 0 && (
              <div data-medias className="space-y-1 rounded-md border border-[var(--color-line)] p-3 text-xs text-[var(--color-text)]">
                <p className="font-semibold">Média semanal de horas por setor</p>
                {conferencia.medias.map((m) => {
                  const desigual = m.diferenca > DIFERENCA_DE_HORAS + 0.001;
                  return (
                    <p key={m.setor} className="num">
                      <strong>{m.setor}:</strong> {m.pessoas.map((p) => `${p.nome} ${formatarHoras(p.media)}${p.diasAfastado ? ` (${p.diasAfastado} dia(s) afastado)` : ''}`).join(' · ')}
                      <span className={`ml-2 rounded px-1.5 py-0.5 font-semibold ${desigual ? 'bg-warn-soft text-warn' : 'text-[var(--color-text-soft)]'}`}>
                        {desigual ? '⚠ ' : ''}diferença de {m.diferenca < 0.001 ? '0h' : formatarHoras(m.diferenca)}
                      </span>
                    </p>
                  );
                })}
              </div>
            )}

            {erros.length > 0 && (
              <div data-erros className="max-h-56 overflow-auto rounded-md border border-bad/40 bg-bad-soft p-3 text-xs text-[#8F2E2E]">
                <p className="mb-1 font-semibold">Advertências ({erros.length})</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {erros.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            {conferencia && conferencia.avisos.length > 0 && (
              <details className="rounded-md border border-[var(--color-line)] p-3 text-xs text-[var(--color-text-soft)]">
                <summary className="cursor-pointer font-semibold text-[var(--color-text)]">Avisos ({conferencia.avisos.length})</summary>
                <ul className="mt-1 max-h-56 list-disc space-y-0.5 overflow-auto pl-4">
                  {conferencia.avisos.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

