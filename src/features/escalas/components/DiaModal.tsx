import { intervaloAlterado } from '../intervalo';
import { apurarDia, formatarSaldo } from '../ponto';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, folgaPelaMedia, NOMES_DIA, paraISO } from '../calculations';
import type { ExcecaoInput } from '../api';
import { descricaoDoPedido, folgaTrocavel } from '../solicitacoes';
import { Observacao } from './Observacao';
import { EditorDoDia, type DadosDoDia } from './EditorDoDia';
import type { DiaEscala, EscalaParametros, Funcionario, Solicitacao } from '../types';

interface DiaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  dia: DiaEscala | null;
  /** Administrador também registra falta, lança horário e altera o dia. */
  admin: boolean;
  parametros: EscalaParametros;
  /** Registra uma falta nesse dia (só dias de trabalho, de hoje pra trás). */
  onSalvar: (input: ExcecaoInput) => void;
  /** Desfaz a falta registrada. */
  onRestaurar: (excecaoId: string) => void;
  /** Abre a troca de folga com um colega do mesmo setor. */
  onTrocar: () => void;
  /** Pedidos pendentes que mexem nesse dia. */
  pedidos: Solicitacao[];
  nomeDe: (id: string | null) => string;
  onExcluirPedido: (s: Solicitacao) => void;
  ponto: DadosDoDia;
  onClose: () => void;
}

/**
 * Tela ao clicar num dia da escala. Operador: só vê, PEDE troca e deixa observação.
 * Administrador: além disso, dá folga, registra falta, lança horário e altera o dia.
 */
export function DiaModal({ open, funcionario, dia, admin, parametros, onSalvar, onRestaurar, onTrocar, pedidos, nomeDe, onExcluirPedido, ponto, onClose }: DiaModalProps) {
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
  else if (dia.status === 'afastamento') situacao = 'Afastado (férias/atestado)';
  else if (dia.status === 'sem_escala') situacao = 'Escala do mês ainda não gerada';

  // Quem não administra vê o horário realizado nas próprias linhas: vermelho = atraso, verde = extra.
  const registro = admin ? undefined : ponto.ctx.pontos.get(`${funcionario.id}|${dia.data}`);
  const realizado = registro?.entrada ? registro : undefined;
  const cor = (extra: boolean, atraso: boolean) => (extra ? 'text-good' : atraso ? 'text-bad' : '');
  const corDaEntrada = !realizado?.entrada ? '' : !dia.trabalha ? 'text-good' : cor(realizado.entrada < (dia.inicio ?? ''), realizado.entrada > (dia.inicio ?? ''));
  const corDaSaida = !realizado?.saida ? '' : !dia.trabalha ? 'text-good' : cor(realizado.saida > (dia.fim ?? ''), realizado.saida < (dia.fim ?? ''));
  const debitoDaFalta = !admin && faltou ? apurarDia(funcionario, dia.data, ponto.ctx).debito : 0;

  // O administrador já vê os horários nos próprios campos de "Horário realizado", no topo.
  const editaHorario = admin && dia.trabalha && dia.data <= hoje;

  const observacaoDoFuncionario = (
    <>
      {dia.excecao?.observacao && <p className="text-xs text-[var(--color-text-soft)]">{dia.excecao.observacao}</p>}
      {!semObservacao && <Observacao key={`obs-${funcionario.id}-${dia.data}-${ponto.justificativa}`} inicial={ponto.justificativa} onSalvar={ponto.onJustificar} />}
    </>
  );
  const acoes = (
    <div className="flex flex-col gap-2">
      {pedidos.map((s) => (
        <div key={s.id} className="space-y-2 rounded-md bg-warn-soft p-2.5">
          <p className="text-xs text-warn">
            <strong>Aguardando aprovação:</strong> {descricaoDoPedido(s, nomeDe)}
          </p>
          <Button variant="danger" onClick={() => onExcluirPedido(s)}>
            Excluir pedido de {s.tipo === 'troca' ? 'troca' : 'folga'}
          </Button>
        </div>
      ))}
      {!pendente && (folgaTrocavel(dia) || (dia.trabalha && dia.data >= hoje && folgaPelaMedia(parametros))) && (
        <Button variant="action" onClick={onTrocar}>
          {admin ? 'Trocar folga com colega do setor' : 'Pedir troca de folga'}
        </Button>
      )}
      {!admin && dia.trabalha && dia.data >= hoje && !folgaPelaMedia(parametros) && <p className="text-xs text-[var(--color-text-soft)]">Pra trocar folga, clique no dia da folga.</p>}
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
        {editaHorario ? null : dia.trabalha || realizado ? (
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
            {debitoDaFalta > 0 && <span className="num text-bad"> · {formatarSaldo(-debitoDaFalta)}</span>}
          </p>
        )}
        {registro?.saidas.map((x, i) => (
          <p key={i} className="num text-xs text-[var(--color-text-soft)]">
            Saída não programada {x.inicio}–{x.fim}
            {x.motivo && ` · ${x.motivo}`}
          </p>
        ))}
        {registro?.observacao && <p className="text-xs text-[var(--color-text-soft)]">{registro.observacao}</p>}
        {!admin && observacaoDoFuncionario}
        {!admin && acoes}
        {admin && (
          <EditorDoDia
            key={`${funcionario.id}-${dia.data}-${ponto.ctx.pontos.get(`${funcionario.id}|${dia.data}`)?.id ?? ''}-${dia.excecao?.id ?? ''}`}
            funcionario={funcionario}
            dia={dia}
            pendente={pendente}
            observacaoDoFuncionario={observacaoDoFuncionario}
            acoes={acoes}
            {...ponto}
            onRegistrarFalta={() => onSalvar({ funcionarioId: funcionario.id, data: dia.data, tipo: 'falta', horarioInicio: null, horarioFim: null, observacao: 'Falta' })}
            onDesfazerFalta={onRestaurar}
          />
        )}
      </div>
    </Modal>
  );
}
