import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, diaDoFuncionario, NOMES_DIA_CURTO, paraISO } from '../calculations';
import { ajustesDaSubstituicao, dataCurta, impacto, simular } from '../solicitacoes';
import type { ContextoEscala, DiaEscala, Funcionario, Solicitacao } from '../types';
import { CalendarioDoMes, diasDoMes } from './CalendarioDoMes';
import { AvisoPendentes, DIA_PENDENTE, pendentesDoMes } from './PendentesDoMes';
import { contaNoDia } from './GradeEmLinha';
import { FUNDO_FOLGA } from './visual';

interface FolgaModalProps {
  /** Quem e em que dia: um dia de trabalho ou uma falta (vira folga) ou uma folga (muda de dia); `null` = fechada. */
  alvo: { funcionario: Funcionario; dia: DiaEscala } | null;
  funcionarios: Funcionario[];
  ctx: ContextoEscala;
  /** Dias com pedido pendente (`funcionarioId|yyyy-mm-dd`): ficam fora das opções. */
  pendentes: Pick<Set<string>, 'has'>;
  solicitacoes: Solicitacao[];
  nomeDe: (id: string | null) => string;
  /** Fecha a janela e abre os Pedidos. */
  onResolver: () => void;
  onConfirmar: (folgaSubstituida: string) => Promise<void>;
  onClose: () => void;
}

/**
 * Administrador: passa uma folga do funcionário pra outro dia do mês. Começando num dia de trabalho, escolhe a folga
 * que vai pra ele; começando numa folga, escolhe pra que dia ela vai. O limite de folgas por semana não vale aqui; o
 * que a mudança causa só aparece como aviso.
 */
export function FolgaModal({ alvo, funcionarios, ctx, pendentes, solicitacoes, nomeDe, onResolver, onConfirmar, onClose }: FolgaModalProps) {
  const [escolhida, setEscolhida] = useState('');
  const [salvando, setSalvando] = useState(false);
  /** Meses à frente do primeiro mostrado (só na falta). */
  const [salto, setSalto] = useState(0);

  useEffect(() => {
    setEscolhida('');
    setSalto(0);
  }, [alvo?.funcionario.id, alvo?.dia.data]);

  if (!alvo) return null;
  const { funcionario, dia } = alvo;
  const hoje = paraISO(new Date());
  const aguardando = pendentesDoMes(solicitacoes, [funcionario.id], dia.data.slice(0, 7));
  const mudando = dia.status === 'folga';
  const eraFalta = dia.status === 'falta';
  // Falta antiga abre no mês de hoje, onde estão as folgas que ainda vêm, e deixa avançar.
  const primeiro = deISO(eraFalta && dia.data < hoje ? hoje : dia.data);
  const base = new Date(primeiro.getFullYear(), primeiro.getMonth() + salto, 1);
  const disponivel = (d: Date, iso: string) => {
    const x = diaDoFuncionario(funcionario, d, ctx);
    // Dia que já passou não entra em mudança nenhuma.
    if (iso < hoje) return false;
    return (mudando ? x.trabalha : x.status === 'folga' && !x.compensatoria) && !pendentes.has(`${funcionario.id}|${iso}`);
  };
  /** O que o dia é, escrito nas datas travadas. */
  const motivo = (d: Date, iso: string) => {
    const x = diaDoFuncionario(funcionario, d, ctx);
    if (x.status === 'fechado') return NOMES_DIA_CURTO[x.diaSemana].toLowerCase();
    if (x.status === 'afastamento') return x.afastamento === 'ferias' ? 'férias' : x.afastamento === 'atestado' ? 'atestado' : 'afastado';
    if (x.status === 'sem_escala') return 'sem escala';
    if (x.trabalha) return iso < hoje ? 'passou' : 'escala';
    return x.status;
  };
  const doSetor = funcionario.setorId === null ? [] : funcionarios.filter((f) => f.ativo && f.setorId === funcionario.setorId);
  /** Quem do setor trabalha na data; `null` quando o dia não se conta (fechado, feriado, sem escala). */
  const trabalhando = (d: Date) => {
    const dias = doSetor.map((f) => ({ nome: f.nome, conta: contaNoDia(diaDoFuncionario(f, d, ctx)) }));
    return dias.every((x) => x.conta === null) ? null : dias.filter((x) => x.conta).map((x) => x.nome);
  };
  const semOpcao = !diasDoMes(base).some((d) => disponivel(d, paraISO(d)));
  const [novaFolga, vaiTrabalhar] = mudando ? [escolhida, dia.data] : [dia.data, escolhida];
  const avisos = escolhida ? impacto(ctx, simular(ctx, ajustesDaSubstituicao(funcionario, novaFolga, vaiTrabalhar)), [funcionario], [novaFolga, vaiTrabalhar]) : [];
  const lancado = escolhida && ctx.pontos.get(`${funcionario.id}|${novaFolga}`)?.entrada ? novaFolga : !mudando && ctx.pontos.get(`${funcionario.id}|${dia.data}`)?.entrada ? dia.data : null;

  async function confirmar() {
    setSalvando(true);
    try {
      await onConfirmar(escolhida);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      title={`${mudando ? 'Mudar a folga de' : eraFalta ? 'Trocar a falta por folga:' : 'Folga em'} ${dataCurta(dia.data)} — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[560px]"
      heightClassName="sm:max-h-[92vh]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          {escolhida && (
            <Button variant="primary" disabled={salvando} onClick={confirmar}>
              {salvando ? 'Salvando…' : mudando ? 'Confirmar mudança' : 'Confirmar folga'}
            </Button>
          )}
        </>
      }
    >
      <div data-folga className="space-y-3">
        <div className={`relative ${eraFalta ? '[&>p]:mb-3 [&>p]:pt-1' : ''}`}>
          {eraFalta && (
            <div className="absolute -top-1 right-0 flex gap-1">
              <Button aria-label="Mês anterior" disabled={salto === 0} onClick={() => { setSalto(salto - 1); setEscolhida(''); }}>
                ‹
              </Button>
              <Button aria-label="Próximo mês" onClick={() => { setSalto(salto + 1); setEscolhida(''); }}>
                ›
              </Button>
            </div>
          )}
          <CalendarioDoMes base={base}>
            {(d, iso) => {
              const ativo = disponivel(d, iso);
              const marcado = iso === escolhida;
              const novo = iso === dia.data;
              const preso = pendentes.has(`${funcionario.id}|${iso}`);
              const cor = marcado
                ? 'bg-[var(--color-accent)] text-white'
                : preso
                  ? DIA_PENDENTE
                  : ativo
                  ? `${mudando ? 'bg-good-soft text-good' : FUNDO_FOLGA} hover:ring-2 hover:ring-[var(--color-accent)]`
                  : novo && mudando
                    ? FUNDO_FOLGA
                    : 'bg-[var(--color-line)]/30 text-[var(--color-text-soft)] opacity-60';
              const nomes = trabalhando(d);
              const dica = [preso ? 'Há um pedido aguardando resposta nesse dia' : '', nomes ? `Trabalhando no setor (${nomes.length}): ${nomes.join(', ') || 'ninguém'}` : ''].filter(Boolean).join('\n');
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={!ativo}
                  data-disponivel={ativo || undefined}
                  data-preso={preso || undefined}
                  title={dica || undefined}
                  aria-pressed={marcado}
                  onClick={() => setEscolhida(marcado ? '' : iso)}
                  className={`relative flex h-12 min-w-0 flex-col items-center justify-center rounded-md leading-tight transition disabled:cursor-default ${cor} ${preso ? '!opacity-100' : ''} ${novo ? '!opacity-100 outline outline-2 outline-[var(--color-accent)]' : ''}`}
                >
                  {nomes && <span data-quantos className="num absolute right-1 top-0.5 text-[10px] font-semibold opacity-60">{nomes.length}</span>}
                  <span className="num text-sm font-bold">{d.getDate()}</span>
                  <span className="text-[10px] font-semibold">{novo ? (mudando ? 'folga' : 'folgar') : marcado && mudando ? 'folgar' : preso ? '⇄ pedido' : ativo ? '' : motivo(d, iso)}</span>
                </button>
              );
            }}
          </CalendarioDoMes>
        </div>
        <AvisoPendentes pedidos={aguardando} nomeDe={nomeDe} onResolver={onResolver} />
        <p className="rounded-md border border-[var(--color-line)] p-2 text-xs text-[var(--color-text)]">
          {semOpcao ? (
            mudando ? 'Não há dia de trabalho de hoje em diante neste mês pra receber a folga.' : 'Não há folga de hoje em diante neste mês.'
          ) : escolhida ? (
            <>
              Como fica: <strong>{funcionario.nome}</strong> folga {dataCurta(novaFolga)} e trabalha {dataCurta(vaiTrabalhar)}.
            </>
          ) : mudando ? (
            'Toque no dia que vai virar folga.'
          ) : (
            'Toque na folga que vai virar dia de trabalho.'
          )}
        </p>
        {lancado && <p className="rounded-md bg-warn-soft p-2 text-xs text-warn">{dataCurta(lancado)} já tem horário lançado: com a folga, essas horas passam pro banco de horas.</p>}
        {avisos.length > 0 && (
          <div className="rounded-md border border-bad/40 bg-bad-soft p-2 text-xs text-[#8F2E2E]">
            <p className="font-semibold">Atenção, essa mudança causa:</p>
            <ul className="list-disc pl-4">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}
