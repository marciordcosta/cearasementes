import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, diaDoFuncionario, paraISO, segundaDaSemana } from '../calculations';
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

/** O que está marcado na agenda: o colega vem junto com a folga dele que foi tocada. */
type Marca = Par & { colegaId: string };
const SEM_MARCA: Marca = { colegaId: '', dar: '', pegar: '' };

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
function marcarAPartirDe(iso: string, pares: Par[]): Par {
  const dele = pares.filter((x) => x.dar === iso || x.pegar === iso);
  if (dele.length === 0) return { dar: '', pegar: '' };
  const semana = (d: string) => paraISO(segundaDaSemana(deISO(d)));
  const naSemana = dele.filter((x) => semana(x.dar) === semana(x.pegar));
  if (dele.length === 1) return dele[0];
  if (naSemana.length === 1) return naSemana[0];
  return dele[0].dar === iso ? { dar: iso, pegar: '' } : { dar: '', pegar: iso };
}

const primeiroNome = (f: Funcionario) => f.nome.trim().split(/\s+/)[0];

/**
 * Troca de folga entre dois colegas do MESMO setor, sempre folga por folga, dentro do mesmo mês, marcada numa agenda
 * com o nome de quem folga em cada dia. Ninguém perde nem ganha folga no mês.
 */
export function TrocaModal({ open, funcionario, dia, funcionarios, setores, ctx, ctxPendentes, pendentes, solicitacoes, nomeDe, onResolver, direto, onConfirmar, onClose }: TrocaModalProps) {
  const [marca, setMarca] = useState<Marca>(SEM_MARCA);
  /** Dia tocado em que mais de um colega pode trocar: falta dizer qual. */
  const [perguntando, setPerguntando] = useState('');
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setMarca(SEM_MARCA);
    setPerguntando('');
    setMotivo('');
  }, [open, funcionario?.id, dia?.data]);

  if (!open || !funcionario || !dia) return null;

  const colegas = funcionario.setorId === null ? [] : funcionarios.filter((c) => c.ativo && c.id !== funcionario.id && c.setorId === funcionario.setorId);
  const colega = colegas.find((c) => c.id === marca.colegaId) ?? null;
  const { dar, pegar } = marca;
  const base = deISO(dia.data);
  const doMes = diasDoMes(base);
  const aguardando = pendentesDoMes(solicitacoes, colega ? [funcionario.id, colega.id] : [funcionario.id], dia.data.slice(0, 7));
  const pares = new Map(colegas.map((c) => [c.id, paresPossiveis(funcionario, c, doMes, ctx, ctxPendentes, pendentes)]));
  const existe = (colegaId: string, d: string, p: string) => !!pares.get(colegaId)?.some((x) => x.dar === d && x.pegar === p);
  const haTroca = [...pares.values()].some((lista) => lista.length > 0);

  /** A folga do colega dá pra tocar? Com a minha já marcada e a dele não, só as que combinam com ela. */
  const liberaDoColega = (c: Funcionario, iso: string) => (dar && !pegar ? existe(c.id, dar, iso) : !!pares.get(c.id)?.some((x) => x.pegar === iso));
  /** A minha folga dá pra tocar? Com a do colega marcada e a minha não, só as que combinam com ela. */
  const liberaMinha = (iso: string) => (pegar && !dar ? existe(marca.colegaId, iso, pegar) : [...pares.values()].some((lista) => lista.some((x) => x.dar === iso)));

  function tocarNoColega(c: Funcionario, iso: string) {
    if (c.id === marca.colegaId && iso === pegar) return setMarca(SEM_MARCA);
    // Fica com a minha folga já marcada, ou com o dia clicado pra abrir a janela, quando combinam com a escolhida.
    const minha = [dar, dia!.data].find((d) => d && existe(c.id, d, iso));
    setMarca(minha ? { colegaId: c.id, dar: minha, pegar: iso } : { colegaId: c.id, ...marcarAPartirDe(iso, pares.get(c.id)!) });
  }

  function tocarNaMinha(iso: string) {
    if (iso === dar) return setMarca(SEM_MARCA);
    setMarca(pegar && existe(marca.colegaId, iso, pegar) ? { ...marca, dar: iso } : { colegaId: '', dar: iso, pegar: '' });
  }

  const pronto = !!colega && !!dar && !!pegar;
  const avisos = pronto ? impacto(ctx, simular(ctx, ajustesDaTroca(funcionario, colega, dar, pegar)), [funcionario, colega], [dar, pegar], funcionarios, setores) : [];

  async function confirmar() {
    if (!colega || !dar || !pegar) return;
    setSalvando(true);
    try {
      await onConfirmar({ colega, dataA: dar, dataB: pegar, motivo: motivo.trim() });
    } finally {
      setSalvando(false);
    }
  }

  /** Colegas de folga no dia com quem a troca é possível agora (o já marcado conta, pra poder desmarcar). */
  const opcoes = (iso: string) => colegas.filter((c) => (c.id === marca.colegaId && iso === pegar) || (!pendentes.has(`${c.id}|${iso}`) && !pendentes.has(`${funcionario.id}|${iso}`) && liberaDoColega(c, iso)));

  function escolher(c: Funcionario, iso: string) {
    setPerguntando('');
    tocarNoColega(c, iso);
  }

  /** Um dia da agenda: o nome de quem folga, tocável quando entra numa troca possível. */
  function celula(d: Date, iso: string) {
    const folgoEu = diaDoFuncionario(funcionario!, d, ctx).status === 'folga';
    const folgam = colegas.filter((c) => diaDoFuncionario(c, d, ctx).status === 'folga');
    const quem = folgoEu ? [funcionario!, ...folgam] : folgam;
    const possiveis = folgoEu ? [] : opcoes(iso);
    const marcado = iso === dar || iso === pegar;
    const preso = quem.length > 0 && quem.some((f) => pendentes.has(`${f.id}|${iso}`));
    const ativo = marcado || (folgoEu ? !pendentes.has(`${funcionario!.id}|${iso}`) && liberaMinha(iso) : possiveis.length > 0);
    const cor = marcado
      ? 'bg-[var(--color-accent)] text-white'
      : ativo && folgoEu
        ? 'bg-warn-soft text-warn ring-1 ring-warn/50 hover:ring-2'
        : ativo
          ? `${FUNDO_FOLGA} hover:ring-2 hover:ring-[var(--color-accent)]`
          : preso
            ? DIA_PENDENTE
            : 'bg-[var(--color-line)]/30 text-[var(--color-text-soft)] opacity-60';
    function tocar() {
      if (folgoEu) {
        setPerguntando('');
        tocarNaMinha(iso);
      } else if (possiveis.length === 1) escolher(possiveis[0], iso);
      else setPerguntando(iso);
    }
    return (
      <button
        key={iso}
        type="button"
        disabled={!ativo}
        data-dia={iso}
        data-papel={ativo ? (folgoEu ? 'dar' : 'pegar') : undefined}
        aria-pressed={marcado}
        title={preso ? 'Há um pedido aguardando resposta nesse dia' : quem.map((f) => f.nome).join(', ') || undefined}
        onClick={tocar}
        className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-md py-0.5 leading-tight transition disabled:cursor-default ${cor} ${iso === dia!.data || iso === perguntando ? 'outline outline-2 outline-[var(--color-accent)]' : ''}`}
      >
        <span className="num text-sm font-bold">{d.getDate()}</span>
        {/* Com a troca escolhida, o dia do colega mostra só o nome dele. */}
        {(iso === pegar && colega ? [colega] : quem).map((f) => (
          <span key={f.id} className="max-w-full truncate px-0.5 text-[10px] font-semibold">
            {pendentes.has(`${f.id}|${iso}`) ? `⇄ ${primeiroNome(f)}` : primeiroNome(f)}
          </span>
        ))}
      </button>
    );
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
            <Button variant="primary" disabled={salvando || (!direto && avisos.length > 0)} onClick={confirmar}>
              {salvando ? 'Salvando…' : direto ? 'Confirmar troca' : 'Solicitar troca'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        {funcionario.setorId === null ? (
          <p className="text-sm text-[var(--color-text-soft)]">Este funcionário não tem setor. Defina o setor no cadastro pra poder trocar folga com um colega.</p>
        ) : colegas.length === 0 ? (
          <p className="text-sm text-bad">Não há outro funcionário ativo neste setor.</p>
        ) : (
          <>
            <div>
              <CalendarioDoMes base={base}>
                {celula}
              </CalendarioDoMes>
            </div>
            {perguntando ? (
              <div data-pergunta className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--color-accent)] p-2 text-sm text-[var(--color-text)]">
                <span>Em {dataCurta(perguntando)}, trocar com quem?</span>
                {opcoes(perguntando).map((c) => (
                  <Button key={c.id} type="button" data-colega variant="primary" onClick={() => escolher(c, perguntando)}>
                    {c.nome}
                  </Button>
                ))}
              </div>
            ) : !haTroca ? (
              <p className="rounded-md bg-warn-soft p-2 text-xs text-warn">Não há troca possível neste mês, de hoje em diante, sem passar de {ctx.parametros.maxFolgasSemana} folgas na semana.</p>
            ) : (
              <p className="rounded-md border border-[var(--color-line)] p-2 text-xs text-[var(--color-text)]">
                {pronto ? (
                  <>
                    Como fica: <strong>{funcionario.nome}</strong> folga {dataCurta(pegar)} e trabalha {dataCurta(dar)}. <strong>{colega.nome}</strong> folga {dataCurta(dar)} e trabalha {dataCurta(pegar)}.
                  </>
                ) : pegar ? (
                  `Agora toque na folga de ${primeiroNome(funcionario)} que entra na troca.`
                ) : dar ? (
                  'Agora toque na folga de um colega.'
                ) : (
                  'Toque na folga de um colega pra trocar.'
                )}
              </p>
            )}
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional)" className={campoClasse} />
            <AvisoPendentes pedidos={aguardando} nomeDe={nomeDe} onResolver={onResolver} />
            {avisos.length > 0 && (
              <div className="rounded-md border border-bad/40 bg-bad-soft p-2 text-xs text-[#8F2E2E]">
                <p className="font-semibold">{direto ? 'Atenção, essa troca causa:' : 'Essa troca não pode ser pedida:'}</p>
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
