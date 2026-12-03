import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { diaDoFuncionario, formatarHoras, NOMES_DIA_CURTO, paraISO, somarDias } from '../calculations';
import { formatarDataCurta, gerarEscalaMes, semanasDoMes, type ResultadoGeracao } from '../gerador';
import type { ContextoEscala, Funcionario, Setor } from '../types';

interface GerarEscalaModalProps {
  open: boolean;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Meses já gerados (`yyyy-mm`) — pra avisar que gerar de novo substitui a escala existente. */
  mesesGerados: Set<string>;
  onAplicar: (resultado: ResultadoGeracao) => Promise<void>;
  onClose: () => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

function proximoMes(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function GerarEscalaModal({ open, funcionarios, setores, ctx, mesesGerados, onAplicar, onClose }: GerarEscalaModalProps) {
  const [mes, setMes] = useState(proximoMes);
  const [resultado, setResultado] = useState<ResultadoGeracao | null>(null);
  const [salvando, setSalvando] = useState(false);

  const ativos = useMemo(() => funcionarios.filter((f) => f.ativo), [funcionarios]);
  const [ano, mes1] = mes.split('-').map(Number);
  const jaGerado = mesesGerados.has(mes);
  // Mês que já tem escala: tudo até hoje é dia cumprido e não muda. Mês nunca gerado: sorteia inteiro.
  const hoje = paraISO(new Date());
  const congeladoAte = jaGerado ? hoje : null;
  const ultimaSemana = ano && mes1 ? semanasDoMes(ano, mes1 - 1).at(-1) : undefined;
  const mesCumprido = jaGerado && !!ultimaSemana && paraISO(somarDias(ultimaSemana, 6)) <= hoje;

  function gerar() {
    if (!ano || !mes1 || mesCumprido) return;
    setResultado(gerarEscalaMes(ano, mes1 - 1, ativos, setores, ctx, congeladoAte));
  }

  async function aplicar() {
    if (!resultado) return;
    setSalvando(true);
    try {
      await onAplicar(resultado);
      setResultado(null);
    } finally {
      setSalvando(false);
    }
  }

  // Contexto só da prévia: as folgas sorteadas valem como se o mês já estivesse gerado.
  const ctxPrevia: ContextoEscala | null = resultado
    ? {
        ...ctx,
        // Dias cumpridos continuam como estão; dali pra frente vale só o sorteio novo.
        excecoes: ctx.excecoes.filter((e) => resultado.congeladoAte !== null && e.data <= resultado.congeladoAte),
        folgasGeradas: new Set([
          ...[...ctx.folgasGeradas].filter((k) => resultado.congeladoAte !== null && k.split('|')[1] <= resultado.congeladoAte),
          ...resultado.folgas.map((f) => `${f.funcionarioId}|${f.data}`),
        ]),
        mesesGerados: new Set([...ctx.mesesGerados, mes]),
      }
    : null;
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
          <input type="month" value={mes} onChange={(e) => (setMes(e.target.value), setResultado(null))} className={campoClasse} />
          <Button variant="action" onClick={gerar} disabled={ativos.length === 0 || mesCumprido}>
            {resultado ? 'Gerar' : 'Gerar prévia'}
          </Button>
          <p className="text-xs text-[var(--color-text-soft)]">
            Considera dias sem expediente, feriados, férias/atestados, setores (mín/máx), folgas travadas e o horário de cada dia. A semana pertence ao mês da quinta-feira dela.
          </p>
        </div>

        {mesCumprido && (
          <p className="rounded-md border border-[var(--color-line)] bg-[var(--color-page)] p-2.5 text-xs text-[var(--color-text-soft)]">
            Este mês já foi todo cumprido — não dá pra gerar de novo. Correções só pela Parametrização → Ajustes de dia.
          </p>
        )}

        {jaGerado && !mesCumprido && (
          <p className="rounded-md border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
            Este mês já tem escala gerada. Os dias <strong>até hoje não mudam</strong>; de amanhã em diante, aplicar uma nova substitui as folgas e apaga ajustes e trocas.
          </p>
        )}

        {resultado && ctxPrevia && (
          <>
            {resultado.avisos.length > 0 ? (
              <div className="rounded-md border border-bad/40 bg-bad-soft p-3 text-xs text-[#8F2E2E]">
                <p className="mb-1 font-semibold">Não deu pra cumprir tudo ({resultado.avisos.length}) — tente "Sortear de novo" ou ajuste os limites:</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {resultado.avisos.slice(0, 12).map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                  {resultado.avisos.length > 12 && <li>… e mais {resultado.avisos.length - 12}.</li>}
                </ul>
              </div>
            ) : (
              <p className="rounded-md border border-good/30 bg-good-soft p-2.5 text-xs font-semibold text-good">✓ Todos os limites de setor foram respeitados.</p>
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
                            ? 'bg-[var(--color-navy)] text-white'
                            : dia.status === 'afastamento'
                              ? 'bg-warn-soft text-warn'
                              : 'bg-[var(--color-line)]/50 text-[var(--color-text-soft)]';
                        const letra = dia.trabalha ? '' : dia.status === 'folga' ? 'F' : dia.status === 'afastamento' ? 'A' : '–';
                        return (
                          <td key={paraISO(d)} className="px-0.5 py-1">
                            <div
                              title={dia.feriado ?? undefined}
                              className={`mx-auto flex h-6 w-6 items-center justify-center rounded font-semibold ${classe} ${resultado.congeladoAte && dia.data <= resultado.congeladoAte ? 'opacity-40' : ''}`}
                            >
                              {letra}
                            </div>
                          </td>
                        );
                      })}
                      <td
                        title={`Total do período: ${formatarHoras(resultado.horasPorFuncionario.get(f.id) ?? 0)} em ${resultado.semanas.length} semanas`}
                        className="num px-3 py-1.5 text-right font-semibold text-[var(--color-text)]"
                      >
                        {formatarHoras((resultado.horasPorFuncionario.get(f.id) ?? 0) / resultado.semanas.length)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[var(--color-text-soft)]">
              F = folga · A = afastado · – = fechado/feriado · verde = trabalha. Período: {formatarDataCurta(paraISO(datas[0]))} a {formatarDataCurta(paraISO(datas[datas.length - 1]))}.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

