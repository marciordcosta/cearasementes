import { Fragment } from 'react';
import { deISO, diaDoFuncionario, diasDaSemana, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO, segundaDaSemana, somarDias } from '../calculations';
import { rotuloDoDia } from '../compartilhar';
import type { ContextoEscala, Funcionario } from '../types';
import { FUNDO_FOLGA } from './visual';

export interface Mudanca {
  funcionarioId: string;
  data: string;
  /** Como o dia fica com o pedido. */
  vira: 'folga' | 'trabalho';
}

interface AgendaPedidoProps {
  pessoas: Funcionario[];
  mudancas: Mudanca[];
  ctx: ContextoEscala;
}

const diaMes = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** O pedido desenhado na agenda: só as semanas que mudam, uma linha por pessoa, já como fica depois. */
export function AgendaPedido({ pessoas, mudancas, ctx }: AgendaPedidoProps) {
  const semanas = [...new Set(mudancas.map((m) => paraISO(segundaDaSemana(deISO(m.data)))))].sort();
  const mudanca = (id: string, iso: string) => mudancas.find((m) => m.funcionarioId === id && m.data === iso);

  return (
    <div className="space-y-2" data-agenda>
      {semanas.map((s) => {
        const segunda = deISO(s);
        const datas = diasDaSemana(segunda);
        return (
          <div key={s} className="overflow-x-auto rounded-md border border-[var(--color-line)] p-1.5">
            <p className="mb-1 text-[11px] font-semibold text-[var(--color-text-soft)]">
              Semana de {diaMes(segunda)} a {diaMes(somarDias(segunda, 6))}
            </p>
            <div className="grid min-w-[440px] grid-cols-[minmax(80px,1.4fr)_repeat(7,minmax(0,1fr))_44px] items-stretch gap-1 text-center text-[11px]">
              <span />
              {datas.map((d, i) => (
                <span key={i} className="font-semibold uppercase text-[var(--color-text-soft)]">
                  {NOMES_DIA_CURTO[ORDEM_DIAS[i]]} <span className="num">{d.getDate()}</span>
                </span>
              ))}
              <span className="font-semibold uppercase text-[var(--color-text-soft)]">Folgas</span>
              {pessoas.map((f) => {
                const dias = datas.map((d) => {
                  const dia = diaDoFuncionario(f, d, ctx);
                  const m = mudanca(f.id, paraISO(d));
                  const folga = m ? m.vira === 'folga' : (dia.status === 'folga' && !dia.compensatoria) || dia.status === 'fechado' || dia.status === 'feriado';
                  return { dia, m, folga };
                });
                const folgas = dias.filter((x) => x.folga).length;
                return (
                  <Fragment key={f.id}>
                    <span className="self-center truncate text-left text-xs font-semibold text-[var(--color-text)]">{f.nome}</span>
                    {dias.map(({ dia, m }) => {
                      let texto = dia.trabalha ? 'Trab.' : rotuloDoDia(dia);
                      let classe = dia.trabalha ? 'bg-[var(--color-line)]/50 text-[var(--color-text-soft)]' : dia.status === 'folga' ? FUNDO_FOLGA : 'bg-[var(--color-line)]/30 text-[var(--color-text-soft)]';
                      if (m) {
                        texto = m.vira === 'folga' ? 'Folga' : 'Trabalha';
                        classe = m.vira === 'folga' ? 'bg-[var(--color-navy)] font-bold text-white' : 'border-2 border-dashed border-warn bg-warn-soft font-bold text-warn';
                      }
                      return (
                        <span key={dia.data} data-muda={m?.vira} className={`flex h-10 flex-col items-center justify-center overflow-hidden rounded leading-tight ${classe}`}>
                          <span className="max-w-full truncate px-0.5">{texto}</span>
                          {m && <span className="text-[9px] font-normal">{m.vira === 'folga' ? 'nova' : 'era folga'}</span>}
                        </span>
                      );
                    })}
                    <span className={`num self-center text-sm font-bold ${folgas > ctx.parametros.maxFolgasSemana ? 'text-bad' : 'text-[var(--color-text)]'}`}>{folgas}</span>
                  </Fragment>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-soft)]">
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[var(--color-navy)]" />
          passa a folgar
        </span>
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-warn bg-warn-soft" />
          passa a trabalhar
        </span>
        <span>
          <span className={`mr-1 inline-block h-2.5 w-2.5 rounded-sm ${FUNDO_FOLGA}`} />
          folga que continua
        </span>
      </p>
    </div>
  );
}
