import { AdiantamentosDoDia } from './Adiantamentos';
import type { ReactNode } from 'react';
import { intervaloAlterado } from '../intervalo';
import { apurarDia } from '../ponto';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, NOMES_DIA, paraISO } from '../calculations';
import type { ExcecaoInput } from '../api';
import { descricaoDoPedido, folgaTrocavel } from '../solicitacoes';
import { Observacao } from './Observacao';
import { ETIQUETA } from './SaldoDoDia';
import { ROTULO_AFASTAMENTO } from './visual';
import { EditorDoDia, type DadosDoDia } from './EditorDoDia';
import type { DiaEscala, Funcionario, Solicitacao } from '../types';

interface DiaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  dia: DiaEscala | null;
  /** Administrador também registra falta, lança horário e altera o dia. */
  admin: boolean;
  /** Registra uma falta nesse dia (só dias de trabalho, de hoje pra trás). */
  onSalvar: (input: ExcecaoInput) => void;
  /** Desfaz a falta registrada. */
  onRestaurar: (excecaoId: string) => void;
  /** Abre a troca de folga com um colega do mesmo setor. */
  onTrocar: () => void;
  /** Dia de descanso vira trabalho extra, e o contrário. */
  onExtra: () => void;
  onDesfazerExtra: () => void;
  /** Pedidos pendentes que mexem nesse dia. */
  pedidos: Solicitacao[];
  nomeDe: (id: string | null) => string;
  onExcluirPedido: (s: Solicitacao) => void;
  ponto: DadosDoDia;
  banco: ReactNode;
  onClose: () => void;
}

/**
 * Tela ao clicar num dia da escala. Operador: só vê, PEDE troca e deixa observação.
 * Administrador: além disso, dá folga, registra falta, lança horário e altera o dia.
 */
export function DiaModal({ open, funcionario, dia, admin, onSalvar, onRestaurar, onTrocar, onExtra, onDesfazerExtra, pedidos, nomeDe, onExcluirPedido, ponto, banco, onClose }: DiaModalProps) {
  if (!funcionario || !dia) return null;
  const pendente = pedidos.length > 0;
  const hoje = paraISO(new Date());
  const data = deISO(dia.data);
  const faltou = dia.status === 'falta';
  // O usuário só anota em dia com escala (ou falta): folga e dia fechado não têm o que justificar.
  const semObservacao = !admin && !dia.trabalha && !faltou && !ponto.justificativa;

  let situacao = 'Escala';
  if (faltou) situacao = 'Falta registrada';
  else if (dia.status === 'folga') situacao = 'Folga';
  else if (dia.status === 'feriado') situacao = `Feriado — ${dia.feriado}`;
  else if (dia.status === 'fechado') situacao = 'Empresa fechada';
  else if (dia.status === 'afastamento') situacao = ROTULO_AFASTAMENTO[dia.afastamento ?? 'outro'];
  else if (dia.status === 'sem_escala') situacao = 'Escala do mês ainda não gerada';

  // Quem não administra vê o horário realizado nas próprias linhas: vermelho = atraso, azul = extra.
  const registro = admin ? undefined : ponto.ctx.pontos.get(`${funcionario.id}|${dia.data}`);
  const realizado = registro?.entrada && !faltou ? registro : undefined;
  const azul = `${ETIQUETA} bg-[#2563eb]`;
  const cor = (extra: boolean, atraso: boolean) => (extra ? azul : atraso ? `${ETIQUETA} bg-bad` : '');
  const corDaEntrada = dia.extra ? azul : !realizado?.entrada ? '' : !dia.trabalha ? azul : cor(realizado.entrada < (dia.inicio ?? ''), realizado.entrada > (dia.inicio ?? ''));
  const corDaSaida = dia.extra ? azul : !realizado?.saida ? '' : !dia.trabalha ? azul : cor(realizado.saida > (dia.fim ?? ''), realizado.saida < (dia.fim ?? ''));
  const perdeDiaria = !admin && faltou && apurarDia(funcionario, dia.data, ponto.ctx).debito > 0;

  // O administrador já vê os horários nos próprios campos de "Horário realizado", no topo.
  const editaHorario = admin && dia.trabalha && dia.data <= hoje;
  // Dia extra: o horário ainda é incerto, só aparece depois que o dia passa.
  const extraPorVir = dia.extra && dia.data >= hoje;

  const obsDoAfastamento = admin && dia.status === 'afastamento' ? ponto.ctx.afastamentos.find((a) => a.funcionarioId === funcionario.id && dia.data >= a.dataInicio && dia.data <= a.dataFim)?.observacao : '';

  const adiantamento = <AdiantamentosDoDia ctx={ponto.ctx} funcionarioId={funcionario.id} data={dia.data} />;

  const observacaoDoFuncionario = (
    <>
      {dia.excecao?.observacao && !dia.extra && <p className="text-xs text-[var(--color-text-soft)]">{dia.excecao.observacao}</p>}
      {!semObservacao && <Observacao key={`obs-${funcionario.id}-${dia.data}-${ponto.justificativa}`} rotulo={admin ? 'Observação do funcionário' : 'Observação'} inicial={ponto.justificativa} onSalvar={ponto.onJustificar} />}
    </>
  );
  const podeTrocar = !pendente && folgaTrocavel(dia);
  // Extra: só num dia de descanso.
  const podeExtra = admin && !pendente && ((dia.status === 'folga' && !dia.compensatoria) || dia.status === 'fechado' || dia.status === 'feriado');
  const acoes = (
    <div className="flex flex-col gap-2">
      {pedidos.map((s) => (
        <div key={s.id} className="space-y-2 rounded-md bg-warn-soft p-2.5">
          <p className="text-xs text-warn">
            <strong>{s.tipo === 'troca' ? `Aguardando ${nomeDe(s.colegaId)}:` : 'Aguardando aprovação:'}</strong> {descricaoDoPedido(s, nomeDe)}
          </p>
          {/* Quem foi convidado pra troca responde em Pedidos. */}
          {!(!admin && s.tipo === 'troca' && s.colegaId === funcionario.id) && (
            <Button variant="danger" onClick={() => onExcluirPedido(s)}>
              Excluir pedido de {s.tipo === 'troca' ? 'troca' : 'folga'}
            </Button>
          )}
        </div>
      ))}
      {!admin && podeTrocar && (
        <Button variant="action" onClick={onTrocar}>
          Pedir troca de folga
        </Button>
      )}
      {!admin && dia.trabalha && dia.data >= hoje && <p className="text-xs text-[var(--color-text-soft)]">Pra trocar folga, clique no dia da folga.</p>}
    </div>
  );

  return (
    <Modal
      open={open}
      title={`${funcionario.nome} — ${NOMES_DIA[dia.diaSemana]}, ${data.toLocaleDateString('pt-BR')}`}
      onClose={onClose}
      widthClassName="max-w-[480px]"
    >
      <div className="space-y-4">
        {dia.extra && <p className="text-sm font-bold text-[#c2570a]">Dia extra</p>}
        {editaHorario || extraPorVir ? null : dia.trabalha || realizado ? (
          <div data-horarios className="num space-y-0.5 text-sm text-[var(--color-text)]">
            {!dia.trabalha && <p className="font-semibold">{situacao}</p>}
            <p>
              Entrada <strong className={corDaEntrada}>{realizado?.entrada ?? dia.inicio}</strong>
            </p>
            <p>
              Saída <strong className={corDaSaida}>{realizado ? (realizado.saida ?? '—') : dia.fim}</strong>
            </p>
            {realizado && intervaloAlterado(funcionario, dia.data, realizado.pausaMinutos, ponto.ctx) && (
              <p>
                Intervalo <strong>{realizado.pausaMinutos} min</strong>
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm font-semibold text-[var(--color-text)]">
            {situacao}
            {perdeDiaria && <span className="num text-bad"> · desconta 1 diária</span>}
          </p>
        )}
        {obsDoAfastamento && <p className="text-xs text-[var(--color-text-soft)]">{obsDoAfastamento}</p>}
        {registro?.saidas.map((x, i) => (
          <p key={i} className="num text-xs text-[var(--color-text-soft)]">
            Saída não programada {x.inicio}–{x.fim}
            {x.motivo && ` · ${x.motivo}`}
          </p>
        ))}
        {registro?.observacao && <p className="text-xs text-[var(--color-text-soft)]">{registro.observacao}</p>}
        {!admin && observacaoDoFuncionario}
        {!admin && adiantamento}
        {!admin && acoes}
        {admin && (
          <EditorDoDia
            key={`${funcionario.id}-${dia.data}-${ponto.ctx.pontos.get(`${funcionario.id}|${dia.data}`)?.id ?? ''}-${dia.excecao?.id ?? ''}`}
            funcionario={funcionario}
            dia={dia}
            pendente={pendente}
            observacaoDoFuncionario={observacaoDoFuncionario}
            acoes={acoes}
            /* O adiantamento fica logo abaixo do banco de horas. */
            banco={
              <>
                {banco}
                {adiantamento}
              </>
            }
            {...ponto}
            podeTrocar={podeTrocar}
            podeExtra={podeExtra}
            onTrocar={onTrocar}
            onExtra={onExtra}
            onDesfazerExtra={onDesfazerExtra}
            onRegistrarFalta={() => onSalvar({ funcionarioId: funcionario.id, data: dia.data, tipo: 'falta', horarioInicio: null, horarioFim: null, observacao: 'Falta' })}
            onDesfazerFalta={onRestaurar}
          />
        )}
      </div>
    </Modal>
  );
}
