import { comSinal, montarExtrato, type ExtratoValoresProps } from '../valores';
import { formatarReais } from '../ponto';
import { dataCurta } from '../solicitacoes';

const cor = (v: number) => (v > 0.004 ? 'text-[#2563eb]' : v < -0.004 ? 'text-bad' : '');

/** Extrato de um valor em dinheiro do fechamento: de onde ele vem. */
export function ExtratoValores(props: ExtratoValoresProps) {
  const { coluna } = props;
  const { linhas, total, movimentos } = montarExtrato(props);
  const assinado = coluna === 'acertar';
  const escrever = (v: number) => (assinado ? comSinal(v) : `${v < -0.004 ? '−' : ''}${formatarReais(Math.abs(v))}`);
  const tom = (v: number) => (assinado ? cor(v) : coluna === 'extrasEmReais' ? (v < -0.004 ? 'text-bad' : 'text-[#2563eb]') : coluna === 'desconto' ? (v < 0.005 ? 'text-[var(--color-text-soft)]' : 'text-bad') : '');

  return (
    <div data-extrato className="num text-sm text-[var(--color-text)]">
      <ul className="divide-y divide-[var(--color-line)]">
        {linhas.map((l, i) => (
          <li key={`${l.rotulo}-${i}`} className="py-2.5">
            <div className="flex items-start justify-between gap-3">
              <span>
                <span className="font-semibold">{l.rotulo}</span>
                {l.conta && <span className="block text-xs text-[var(--color-text-soft)]">{l.conta}</span>}
              </span>
              <strong className={l.quitacao ? 'text-[#6b7280]' : tom(l.valor)}>{escrever(l.valor)}</strong>
            </div>
            {l.origem && movimentos.length > 0 && (
              <ul data-origem className="mt-1.5 space-y-1 border-l-2 border-[var(--color-line)] pl-2.5 text-xs">
                {movimentos.map((m, n) => (
                  <li key={n} className="flex justify-between gap-3">
                    <span>
                      <strong>{dataCurta(m.data)}</strong> {m.texto}
                    </span>
                    <strong className={`shrink-0 ${m.emReais < 0 ? 'text-bad' : 'text-[#2563eb]'}`}>{comSinal(m.emReais)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t-2 border-[var(--color-line)] pt-2.5 text-base font-bold">
        <span>{total.rotulo}</span>
        <span className={tom(total.valor)}>{assinado ? formatarReais(Math.abs(total.valor)) : formatarReais(total.valor)}</span>
      </p>
    </div>
  );
}
