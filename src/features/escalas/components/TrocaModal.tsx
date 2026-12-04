import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, diaDoFuncionario, folgaPelaMedia, paraISO, segundaDaSemana } from '../calculations';
import { ajustesDaTroca, dataCurta, excessoDeFolgas, folgaTrocavel, impacto, simular } from '../solicitacoes';
import type { ContextoEscala, DiaEscala, Funcionario, Setor, Solicitacao } from '../types';
import { CalendarioDoMes, diasDoMes } from './CalendarioDoMes';
import { AvisoPendentes, DIA_PENDENTE, pendentesDoMes } from './PendentesDoMes';
import { FUNDO_FOLGA } from './visual';

interface TrocaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  /** Dia clicado: define o mês da agenda e já vem marcado quando serve pra troca. */
  dia: DiaEscala | null;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Como a escala ficaria com as trocas pendentes: o limite semanal vale também somando com elas. */
  ctxPendentes: ContextoEscala;
  /** Dias com pedido pendente (`funcionarioId|yyyy-mm-dd`): ficam fora das opções. */
  pendentes: Pick<Set<string>, 'has'>;
  solicitacoes: Solicitacao[];
  nomeDe: (id: string | null) => string;
  /** Fecha a janela e abre os Pedidos. */
  onResolver: () => void;
  /** Administrador aplica na hora; os demais enviam um pedido pra aprovação. */
  direto: boolean;
  onConfirmar: (troca: { colega: Funcionario; dataA: string; dataB: string; motivo: string }) => Promise<void>;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

/** `dar` = folga de quem pediu que passa pro colega; `pegar` = folga do colega que passa pra quem pediu. */
type Papel = 'dar' | 'pegar' | null;

function papelDoDia(a: Funcionario, b: Funcionario, data: Date, ctx: ContextoEscala, pendentes: Pick<Set<string>, 'has'>): Papel {
  const iso = paraISO(data);
  if (pendentes.has(`${a.id}|${iso}`) || pendentes.has(`${b.id}|${iso}`)) return null;
  const da = diaDoFuncionario(a, data, ctx);
  const db = diaDoFuncionario(b, data, ctx);
  if (folgaTrocavel(da) && db.trabalha) return 'dar';
  if (folgaTrocavel(db) && da.trabalha) return 'pegar';
  return null;
}

interface Par {
  dar: string;
  pegar: string;
}

/** Só as combinações do mês que respeitam o máximo de folgas por semana. */
function paresPossiveis(a: Funcionario, b: Funcionario, datas: Date[], ctx: ContextoEscala, ctxPendentes: ContextoEscala, pendentes: Pick<Set<string>, 'has'>): Par[] {
  const com = (papel: Papel) => datas.filter((d) => papelDoDia(a, b, d, ctx, pendentes) === papel).map(paraISO);
  const pegar = com('pegar');
  return com('dar').flatMap((d) => pegar.filter((p) => !excessoDeFolgas(a, b, d, p, ctx) && !excessoDeFolgas(a, b, d, p, ctxPendentes)).map((p) => ({ dar: d, pegar: p })));
}

/**
 * O que fica marcado ao tocar num dia. Se só há um par possível (ou, no regime de folga fixa por semana, um só na mesma
 * semana), os dois já vêm marcados; senão a pessoa escolhe o segundo, que pode ser de outra semana.
 */
function marcarAPartirDe(iso: string, pares: Par[], porMedia: boolean): Par {
  const dele = pares.filter((x) => x.dar === iso || x.pegar === iso);
  if (dele.length === 0) return { dar: '', pegar: '' };
  const semana = (d: string) => paraISO(segundaDaSemana(deISO(d)));
  const naSemana = dele.filter((x) => semana(x.dar) === semana(x.pegar));
  if (dele.length === 1) return dele[0];
  if (!porMedia && naSemana.length === 1) return naSemana[0];
  return dele[0].dar === iso ? { dar: iso, pegar: '' } : { dar: '', pegar: iso };
}

const primeiroNome = (f: Funcionario) => f.nome.trim().split(/\s+/)[0];

/**
 * Troca de folga entre dois colegas do MESMO setor, sempre folga por folga, dentro do mesmo mês, marcada numa agenda
 * com o nome de quem folga em cada dia. Ninguém perde nem ganha folga no mês.
 */
export function TrocaModal({ open, funcionario, dia, funcionarios, setores, ctx, ctxPendentes, pendentes, solicitacoes, nomeDe, onResolver, direto, onConfirmar, onClose }: TrocaModalProps) {
  const [colegaId, setColegaId] = useState('');
  const [dar, setDar] = useState('');
  const [pegar, setPegar] = useState('');
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setColegaId('');
    setDar('');
    setPegar('');
    setMotivo('');
  }, [open, funcionario?.id, dia?.data]);

  if (!open || !funcionario || !dia) return null;

  const colegas = funcionario.setorId === null ? [] : funcionarios.filter((c) => c.ativo && c.id !== funcionario.id && c.setorId === funcionario.setorId);
  const colega = colegas.find((c) => c.id === colegaId) ?? null;
  const base = deISO(dia.data);
  const doMes = diasDoMes(base);
  const aguardando = pendentesDoMes(solicitacoes, colega ? [funcionario.id, colega.id] : [funcionario.id], dia.data.slice(0, 7));
  const papeis = new Map(colega ? doMes.map((d) => [paraISO(d), papelDoDia(funcionario, colega, d, ctx, pendentes)]) : []);
  const pares = colega ? paresPossiveis(funcionario, colega, doMes, ctx, ctxPendentes, pendentes) : [];
  const porMedia = folgaPelaMedia(ctx.parametros);
  // Com um lado já marcado, o outro lado só oferece o que combina com ele.
  const liberado = (iso: string, papel: Papel) => {
    if (papel === 'dar') return pares.some((x) => x.dar === iso && (!pegar || !!dar || x.pegar === pegar));
    if (papel === 'pegar') return pares.some((x) => x.pegar === iso && (!dar || !!pegar || x.dar === dar));
    return false;
  };
  function tocar(iso: string, papel: Papel) {
    let marca: Par;
    if (iso === dar || iso === pegar) marca = { dar: '', pegar: '' };
    else if (papel === 'dar' && pegar && !dar) marca = { dar: iso, pegar };
    else if (papel === 'pegar' && dar && !pegar) marca = { dar, pegar: iso };
    else marca = marcarAPartirDe(iso, pares, porMedia);
    setDar(marca.dar);
    setPegar(marca.pegar);
  }
  const pronto = !!colega && !!dar && !!pegar;
  const avisos = pronto ? impacto(ctx, simular(ctx, ajustesDaTroca(funcionario, colega, dar, pegar)), [funcionario, colega], [dar, pegar], funcionarios, setores) : [];

  function escolherColega(c: Funcionario) {
    setColegaId(c.id);
    // O dia clicado já vem marcado se alguma combinação com ele for permitida.
    const marca = marcarAPartirDe(dia!.data, paresPossiveis(funcionario!, c, doMes, ctx, ctxPendentes, pendentes), porMedia);
    setDar(marca.dar);
    setPegar(marca.pegar);
  }

  async function confirmar() {
    if (!colega || !dar || !pegar) return;
    setSalvando(true);
    try {
      await onConfirmar({ colega, dataA: dar, dataB: pegar, motivo: motivo.trim() });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      title={`${direto ? 'Trocar folga' : 'Pedir troca de folga'} — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[560px]"
      heightClassName="sm:max-h-[92vh]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          {pronto && (
            <Button variant="primary" disabled={salvando} onClick={confirmar}>
              {salvando ? 'Salvando…' : direto ? 'Confirmar troca' : 'Solicitar troca'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        {funcionario.setorId === null ? (
          <p className="text-sm text-[var(--color-text-soft)]">Este funcionário não tem setor. Defina o setor no cadastro pra poder trocar folga com um colega.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-[var(--color-text)]">
              <span className="-mr-1.5">Trocar com</span>
              {colegas.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-colega
                  aria-pressed={c.id === colegaId}
                  onClick={() => escolherColega(c)}
                  className={c.id === colegaId ? 'font-bold' : 'text-[var(--color-text-soft)] hover:underline'}
                >
                  {c.nome}
                </button>
              ))}
              {colegas.length === 0 && <span className="text-xs text-bad">Não há outro funcionário ativo neste setor.</span>}
            </div>
            {colega && (
              <>
                <div>
                  <CalendarioDoMes base={base}>
                    {(d, iso) => {
                      const papel = papeis.get(iso) ?? null;
                      const folgaMinha = diaDoFuncionario(funcionario, d, ctx).status === 'folga';
                      const folgaDele = diaDoFuncionario(colega, d, ctx).status === 'folga';
                      const marcado = iso === dar || iso === pegar;
                      const preso = pendentes.has(`${funcionario.id}|${iso}`) || pendentes.has(`${colega.id}|${iso}`);
                      const ativo = marcado || liberado(iso, papel);
                      const cor = marcado
                        ? 'bg-[var(--color-accent)] text-white'
                        : preso
                          ? DIA_PENDENTE
                        : ativo && papel === 'pegar'
                          ? `${FUNDO_FOLGA} hover:ring-2 hover:ring-[var(--color-accent)]`
                          : ativo && papel === 'dar'
                            ? 'bg-warn-soft text-warn ring-1 ring-warn/50 hover:ring-2'
                            : 'bg-[var(--color-line)]/30 text-[var(--color-text-soft)] opacity-60';
                      const rotulo = [folgaMinha ? primeiroNome(funcionario) : null, folgaDele ? primeiroNome(colega) : null].filter(Boolean).join(' · ');
                      return (
                        <button
                          key={iso}
                          type="button"
                          disabled={!ativo}
                          data-papel={ativo ? (papel ?? undefined) : undefined}
                          aria-pressed={marcado}
                          data-preso={preso || undefined}
                          onClick={() => tocar(iso, papel)}
                          className={`flex h-12 min-w-0 flex-col items-center justify-center rounded-md leading-tight transition disabled:cursor-default ${cor} ${preso ? '!opacity-100' : ''} ${iso === dia.data ? 'outline outline-2 outline-[var(--color-accent)]' : ''}`}
                        >
                          <span className="num text-sm font-bold">{d.getDate()}</span>
                          <span className="max-w-full truncate px-0.5 text-[10px] font-semibold">{preso ? '⇄ pedido' : rotulo}</span>
                        </button>
                      );
                    }}
                  </CalendarioDoMes>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-soft)]">
                    <span>
                      <span className={`mr-1 inline-block h-2.5 w-2.5 rounded-sm ${FUNDO_FOLGA}`} />
                      folga de {primeiroNome(colega)}
                    </span>
                    <span>
                      <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-warn-soft ring-1 ring-warn" />
                      folga de {primeiroNome(funcionario)}
                    </span>
                  </p>
                </div>
                {pares.length === 0 ? (
                  <p className="rounded-md bg-warn-soft p-2 text-xs text-warn">
                    Com {colega.nome} não há troca possível neste mês, de hoje em diante, sem passar de {ctx.parametros.maxFolgasSemana} folgas na semana.
                  </p>
                ) : (
                  <p className="rounded-md border border-[var(--color-line)] p-2 text-xs text-[var(--color-text)]">
                    {pronto ? (
                      <>
                        Como fica: <strong>{funcionario.nome}</strong> folga {dataCurta(pegar)} e trabalha {dataCurta(dar)}. <strong>{colega.nome}</strong> folga {dataCurta(dar)} e trabalha {dataCurta(pegar)}.
                      </>
                    ) : dar || pegar ? (
                      `Agora toque na folga de ${primeiroNome(dar ? colega : funcionario)} que entra na troca.`
                    ) : (
                      'Toque numa folga pra trocar.'
                    )}
                  </p>
                )}
                <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional)" className={campoClasse} />
              </>
            )}
            <AvisoPendentes pedidos={aguardando} nomeDe={nomeDe} onResolver={onResolver} />
            {direto && avisos.length > 0 && (
              <div className="rounded-md border border-bad/40 bg-bad-soft p-2 text-xs text-[#8F2E2E]">
                <p className="font-semibold">Atenção, essa troca causa:</p>
                <ul className="list-disc pl-4">
                  {avisos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
