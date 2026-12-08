import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO } from '../calculations';
import { aguardandoSorteio, ajustesDaFolga, ajustesDaTroca, dataCurta, descricaoDoPedido, diasSemSenior, impacto, planejarFolga, problemaDaTroca, simular } from '../solicitacoes';
import type { ContextoEscala, Funcionario, Setor, Solicitacao } from '../types';
import { COR_STATUS, ROTULO_STATUS } from './visual';

interface PedidosModalProps {
  open: boolean;
  solicitacoes: Solicitacao[];
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  admin: boolean;
  /** Funcionário que está usando a tela (nenhum, no administrador). */
  meuId?: string;
  onAprovar: (s: Solicitacao, reposicao: string | null) => Promise<void>;
  onRecusar: (s: Solicitacao, resposta: string) => Promise<void>;
  onCancelar: (s: Solicitacao) => Promise<void>;
  /** Quem pediu (ou qualquer usuário) desiste de um pedido ainda pendente. */
  onExcluir: (s: Solicitacao) => Promise<void>;
  onClose: () => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text)]';

function Pendente({ s, ...p }: { s: Solicitacao } & PedidosModalProps) {
  const [reposicao, setReposicao] = useState('');
  const [resposta, setResposta] = useState('');
  const [ciente, setCiente] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const f = p.funcionarios.find((x) => x.id === s.funcionarioId);
  const colega = p.funcionarios.find((x) => x.id === s.colegaId);
  // Troca é um por outro: quem responde é o colega. O administrador só decide os pedidos de folga.
  const troca = s.tipo === 'troca';
  const decide = troca ? p.meuId !== undefined && s.colegaId === p.meuId : p.admin;
  let problema: string | null = null;
  let nota: string | null = null;
  let avisos: string[] = [];
  let reposicoes: string[] = [];
  let escolhida: string | null = null;

  if (!f || (s.tipo === 'troca' && (!colega || !s.dataB))) problema = 'Funcionário não encontrado.';
  else if (s.tipo === 'troca') {
    problema = problemaDaTroca(f, colega!, s.dataA, s.dataB!, p.ctx);
    // Entre colegas não existe "aprovar mesmo assim": troca que quebra regra não passa.
    if (!problema) {
      const depois = simular(p.ctx, ajustesDaTroca(f, colega!, s.dataA, s.dataB!));
      problema = impacto({ ...p.ctx, equipe: undefined }, { ...depois, equipe: undefined }, [f, colega!], [s.dataA, s.dataB!]).join(' ') || null;
      // Dia sem sênior só avisa.
      const jaSem = new Set(diasSemSenior(p.ctx, [s.dataA, s.dataB!]));
      if (!problema) avisos = diasSemSenior(depois, [s.dataA, s.dataB!]).filter((a) => !jaSem.has(a));
    }
  } else {
    const plano = planejarFolga(f, s.dataA, s.compensatoria, p.ctx, p.funcionarios);
    problema = plano.problema;
    reposicoes = plano.reposicoes;
    escolhida = reposicoes.includes(reposicao) ? reposicao : (reposicoes[0] ?? null);
    if (!problema) {
      if (s.compensatoria) {
        const depois = simular(p.ctx, [], `${f.id}|${s.dataA}`);
        avisos.push(...impacto(p.ctx, { ...depois, excecoes: depois.excecoes.filter((e) => !(e.funcionarioId === f.id && e.data === s.dataA)) }, [f], [s.dataA]));
      } else if (plano.aguardaGeracao) nota = 'O mês ainda não tem escala: aprovando, o sorteio coloca a folga nesse dia.';
      else if (escolhida) avisos = impacto(p.ctx, simular(p.ctx, ajustesDaFolga(f, s.dataA, escolhida)), [f], [s.dataA, escolhida]);
    }
  }

  async function agir(acao: () => Promise<void>) {
    setSalvando(true);
    try {
      await acao();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <li className="space-y-2 px-1">
      {s.motivo && <p className="text-xs text-[var(--color-text-soft)]">Motivo: {s.motivo}</p>}
      {problema && (
        <p className="rounded-md bg-bad-soft p-2 text-xs text-bad">
          <strong>{s.tipo === 'troca' ? 'Troca não permitida' : 'Folga não permitida'}:</strong> {problema}
        </p>
      )}
      {nota && <p className="text-xs text-[var(--color-text-soft)]">{nota}</p>}
      {reposicoes.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-soft)]">
          Em troca, trabalha em
          <select value={escolhida ?? ''} disabled={!p.admin} onChange={(e) => (setReposicao(e.target.value), setCiente(false))} className={campoClasse}>
            {reposicoes.map((d) => (
              <option key={d} value={d}>
                {dataCurta(d)}
              </option>
            ))}
          </select>
        </label>
      )}
      {troca && !decide && !problema && <p className="text-xs font-semibold text-warn">Aguardando a resposta de {colega?.nome}.</p>}
      {decide && avisos.length > 0 && (
        <div className="rounded-md border border-bad/40 bg-bad-soft p-2 text-xs text-[#8F2E2E]">
          <p className="font-semibold">Aprovar vai causar:</p>
          <ul className="list-disc pl-4">
            {avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <label className="mt-1.5 flex items-center gap-1.5 font-semibold">
            <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} />
            Aprovar mesmo assim
          </label>
        </div>
      )}
      {decide && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <input value={resposta} onChange={(e) => setResposta(e.target.value)} placeholder="Resposta (se recusar)" className={`${campoClasse} min-w-0 flex-1`} />
          <Button variant="danger" disabled={salvando} onClick={() => agir(() => p.onRecusar(s, resposta.trim()))}>
            Recusar
          </Button>
          <Button variant="primary" disabled={salvando || !!problema || (avisos.length > 0 && !ciente)} onClick={() => agir(() => p.onAprovar(s, escolhida))}>
            Aprovar
          </Button>
        </div>
      )}
    </li>
  );
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0];

/** Um pedido pendente que a regra atual não deixa aprovar. */
function bloqueado(s: Solicitacao, funcionarios: Funcionario[], ctx: ContextoEscala): boolean {
  if (s.status !== 'pendente') return false;
  const f = funcionarios.find((x) => x.id === s.funcionarioId);
  if (!f) return true;
  if (s.tipo === 'folga') return !!planejarFolga(f, s.dataA, s.compensatoria, ctx, funcionarios).problema;
  const colega = funcionarios.find((x) => x.id === s.colegaId);
  return !colega || !s.dataB || !!problemaDaTroca(f, colega, s.dataA, s.dataB, ctx);
}

/** O que escrever em cada dia que o pedido mexe. Na troca, a seta mostra pra quem vai a folga daquele dia. */
function marcas(s: Solicitacao, nome: (id: string | null) => string): { data: string; texto: string }[] {
  const a = primeiroNome(nome(s.funcionarioId));
  if (s.tipo === 'folga' || !s.dataB) return [{ data: s.dataA, texto: `${a}: folga` }];
  const b = primeiroNome(nome(s.colegaId));
  return [
    { data: s.dataA, texto: `${a} → ${b}` },
    { data: s.dataB, texto: `${b} → ${a}` },
  ];
}

const COR_MARCA = {
  solicitado: 'bg-good-soft text-good ring-1 ring-inset ring-[var(--color-accent)]',
  aprovado: 'bg-[var(--color-accent)] text-white',
  negado: 'bg-bad text-white',
};

const doMes = (s: Solicitacao, mes: string) => s.dataA.startsWith(mes) || !!s.dataB?.startsWith(mes);

/** Pedidos do mês numa agenda; embaixo a lista, com os detalhes do pedido escolhido. */
function Conteudo(p: PedidosModalProps) {
  const nome = (id: string | null) => p.funcionarios.find((f) => f.id === id)?.nome ?? '—';
  const hoje = paraISO(new Date());
  const pendentes = p.solicitacoes.filter((s) => s.status === 'pendente').sort((a, b) => a.dataA.localeCompare(b.dataA));
  const [mes, setMes] = useState(() => (pendentes.some((s) => doMes(s, hoje.slice(0, 7))) ? hoje : (pendentes[0]?.dataA ?? hoje)).slice(0, 7));
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);

  // Pendentes primeiro; dentro de cada grupo, por data.
  // Excluídos e cancelados saem da agenda (continuam no Histórico).
  const lista = p.solicitacoes.filter((s) => s.status !== 'cancelada' && doMes(s, mes)).sort((a, b) => Number(b.status === 'pendente') - Number(a.status === 'pendente') || a.dataA.localeCompare(b.dataA));
  // Sem escolha, abre o primeiro pendente; `''` = a pessoa fechou.
  const aberto = escolhido === null ? (lista.find((s) => s.status === 'pendente')?.id ?? '') : escolhido;
  const outros = pendentes.filter((s) => !doMes(s, mes));
  const [ano, mes1] = mes.split('-').map(Number);
  const datas = Array.from({ length: new Date(ano, mes1, 0).getDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
  // Casas vazias antes do dia 1 (a semana começa na segunda).
  const vazias = (deISO(datas[0]).getDay() + 6) % 7;

  async function excluir(s: Solicitacao) {
    if (!window.confirm(`Excluir este pedido de ${s.tipo === 'troca' ? 'troca' : 'folga'}?

${descricaoDoPedido(s, nome)}`)) return;
    setExcluindo(s.id);
    try {
      await p.onExcluir(s);
    } finally {
      setExcluindo(null);
    }
  }

  function irPara(novo: string) {
    setMes(novo);
    setEscolhido(null);
  }
  const andar = (passo: number) => irPara(paraISO(new Date(ano, mes1 - 1 + passo, 1)).slice(0, 7));
  // Cor da descrição no dia: verde claro = solicitado, verde = aprovado, vermelho = negado (ou que a regra não deixa aprovar).
  const situacaoDe = (s: Solicitacao) => (s.status === 'aprovada' ? 'aprovado' : s.status === 'recusada' || bloqueado(s, p.funcionarios, p.ctx) ? 'negado' : 'solicitado');
  const cor = (s: Solicitacao) => (bloqueado(s, p.funcionarios, p.ctx) ? COR_STATUS.recusada : COR_STATUS[s.status]);
  // Só dá pra cancelar folga aprovada que ainda não virou ajuste gravado na escala.
  const cancelavel = (s: Solicitacao) =>
    p.admin && s.status === 'aprovada' && s.tipo === 'folga' && s.dataA >= hoje && (s.compensatoria || aguardandoSorteio(s, p.funcionarios.find((f) => f.id === s.funcionarioId), p.ctx));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => andar(-1)} title="Mês anterior">
          ‹
        </Button>
        <p className="min-w-36 text-center text-sm font-bold text-[var(--color-text)] first-letter:uppercase">{deISO(datas[0]).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p>
        <Button onClick={() => andar(1)} title="Próximo mês">
          ›
        </Button>
        {outros.length > 0 && (
          <button type="button" onClick={() => irPara(outros[0].dataA.slice(0, 7))} className="ml-auto text-xs font-semibold text-warn hover:underline">
            {outros.length} pendente(s) em outro mês
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1" data-agenda-pedidos>
        {ORDEM_DIAS.map((d) => (
          <span key={d} className="text-center text-[11px] font-semibold uppercase text-[var(--color-text-soft)]">
            {NOMES_DIA_CURTO[d]}
          </span>
        ))}
        {Array.from({ length: vazias }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {datas.map((data) => {
          const itens = lista.flatMap((s, i) => marcas(s, nome).filter((m) => m.data === data).map((m) => ({ s, i, texto: m.texto })));
          return (
            <div
              key={data}
              onClick={() => itens[0] && setEscolhido(itens[0].s.id)}
              className={`flex min-h-14 min-w-0 flex-col gap-0.5 rounded-md border p-1 border-[var(--color-line)] ${data === hoje ? 'bg-warn-soft/40' : ''} ${itens.length ? 'cursor-pointer' : ''}`}
            >
              <span className="num flex justify-between gap-1 text-[11px] font-bold text-[var(--color-text-soft)]">
                {Number(data.slice(8))}
                {data === hoje && <span className="text-warn">Hoje</span>}
              </span>
              {itens.map(({ s, i, texto }) => (
                <button
                  key={s.id}
                  type="button"
                  data-marca={situacaoDe(s)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEscolhido(s.id);
                  }}
                  title={descricaoDoPedido(s, nome)}
                  className={`truncate rounded px-1 py-0.5 text-left text-[11px] font-semibold ${COR_MARCA[situacaoDe(s)]}`}
                >
                  <span className="num">{i + 1}.</span> {texto}
                </button>
              ))}
            </div>
          );
        })}
      </div>

      {lista.length === 0 ? (
        <p className="text-sm text-[var(--color-text-soft)]">Nenhum pedido neste mês. Pra pedir, clique num dia da escala.</p>
      ) : (
        <ul className="space-y-1.5">
          {lista.map((s, i) => {
            const linha = (
              <div className={`flex items-center gap-1 rounded-lg border pr-1.5 hover:bg-[var(--color-line)]/30 ${aberto === s.id ? 'border-[var(--color-accent)]' : 'border-[var(--color-line)]'}`}>
                <button type="button" data-linha onClick={() => setEscolhido(aberto === s.id ? '' : s.id)} className="flex min-w-0 flex-1 items-start gap-2 px-2.5 py-2 text-left text-xs">
                  <span className="num font-bold text-[var(--color-text-soft)]">{i + 1}.</span>
                  <span className={`rounded px-1.5 py-0.5 font-semibold ${cor(s)}`}>{bloqueado(s, p.funcionarios, p.ctx) ? 'Não permitido' : ROTULO_STATUS[s.status]}</span>
                  <span className="min-w-0 flex-1 text-[var(--color-text)]">
                    <span className="block">
                      Solicitante: <strong>{nome(s.funcionarioId)}</strong>
                    </span>
                    {descricaoDoPedido(s, nome)}
                  </span>
                </button>
                {/* O colega responde com Aprovar ou Recusar; excluir é de quem pediu (ou do administrador). */}
                {s.status === 'pendente' && !(s.tipo === 'troca' && p.meuId !== undefined && s.colegaId === p.meuId) && (
                  <button
                    type="button"
                    data-excluir
                    disabled={excluindo === s.id}
                    onClick={() => excluir(s)}
                    title={`Excluir pedido de ${s.tipo === 'troca' ? 'troca' : 'folga'}`}
                    aria-label={`Excluir pedido de ${s.tipo === 'troca' ? 'troca' : 'folga'}`}
                    className="shrink-0 rounded-md p-1.5 text-bad hover:bg-bad-soft disabled:opacity-40"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            );
            if (aberto !== s.id) return <li key={s.id}>{linha}</li>;
            return (
              <li key={s.id} className="space-y-1.5">
                {linha}
                {s.status === 'pendente' ? (
                  <ul>
                    <Pendente s={s} {...p} />
                  </ul>
                ) : (
                  (s.motivo || s.resposta || cancelavel(s)) && (
                    <div className="flex flex-wrap items-center gap-3 px-1 text-xs text-[var(--color-text-soft)]">
                      {s.motivo && <span>Motivo: {s.motivo}</span>}
                      {s.resposta && <span>Resposta: {s.resposta}</span>}
                      {cancelavel(s) && (
                        <button type="button" onClick={() => p.onCancelar(s)} className="ml-auto font-semibold text-bad hover:underline">
                          Cancelar
                        </button>
                      )}
                    </div>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function PedidosModal(p: PedidosModalProps) {
  if (!p.open) return null;
  return (
    <Modal open title="Trocas e folgas" onClose={p.onClose} widthClassName="max-w-[860px]">
      <Conteudo {...p} />
    </Modal>
  );
}
