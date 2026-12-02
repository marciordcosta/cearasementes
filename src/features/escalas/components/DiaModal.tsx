import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, formatarHoras, NOMES_DIA, paraISO } from '../calculations';
import type { ExcecaoInput } from '../api';
import type { DiaEscala, Funcionario } from '../types';

interface DiaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  dia: DiaEscala | null;
  /** Registra uma falta nesse dia (só dias de trabalho, de hoje pra trás). */
  onSalvar: (input: ExcecaoInput) => void;
  /** Desfaz a falta registrada. */
  onRestaurar: (excecaoId: string) => void;
  /** Abre a troca de folga com um colega do mesmo setor. */
  onTrocar: () => void;
  onClose: () => void;
}

/**
 * Tela que os operadores veem ao clicar num dia da escala: só dá pra TROCAR folga ou registrar FALTA.
 * Ajustar horário, folga ou qualquer outra coisa do dia fica na Parametrização ("Ajustes de dia").
 */
export function DiaModal({ open, funcionario, dia, onSalvar, onRestaurar, onTrocar, onClose }: DiaModalProps) {
  if (!funcionario || !dia) return null;
  const hoje = paraISO(new Date());
  const data = deISO(dia.data);
  const faltou = dia.status === 'falta';
  const podeRegistrarFalta = dia.trabalha && dia.data <= hoje;

  let situacao = 'Trabalha';
  if (dia.trabalha) situacao = `Trabalha — ${dia.inicio} às ${dia.fim} (${formatarHoras(dia.horas)})`;
  else if (faltou) situacao = 'Falta registrada';
  else if (dia.status === 'folga') situacao = 'Folga';
  else if (dia.status === 'feriado') situacao = `Feriado — ${dia.feriado}`;
  else if (dia.status === 'fechado') situacao = 'Empresa fechada';
  else if (dia.status === 'afastamento') situacao = 'Afastado (férias/atestado)';
  else if (dia.status === 'sem_escala') situacao = 'Escala do mês ainda não gerada';

  return (
    <Modal
      open={open}
      title={`${funcionario.nome} — ${NOMES_DIA[dia.diaSemana]}, ${data.toLocaleDateString('pt-BR')}`}
      onClose={onClose}
      widthClassName="max-w-[400px]"
    >
      <div className="space-y-4">
        <p className="text-sm font-semibold text-[var(--color-text)]">{situacao}</p>
        {dia.excecao?.observacao && <p className="text-xs text-[var(--color-text-soft)]">{dia.excecao.observacao}</p>}
        <div className="flex flex-col gap-2">
          <Button variant="action" onClick={onTrocar}>
            Trocar folga com colega do setor
          </Button>
          {faltou && dia.excecao ? (
            <Button onClick={() => onRestaurar(dia.excecao!.id)}>Desfazer falta</Button>
          ) : (
            <Button
              variant="danger"
              disabled={!podeRegistrarFalta}
              title={podeRegistrarFalta ? undefined : 'Só dá pra registrar falta em dia de trabalho que já começou'}
              onClick={() =>
                onSalvar({ funcionarioId: funcionario.id, data: dia.data, tipo: 'falta', horarioInicio: null, horarioFim: null, observacao: 'Falta' })
              }
            >
              Registrar falta
            </Button>
          )}
        </div>
        <p className="text-xs text-[var(--color-text-soft)]">Pra ajustar horário ou o dia em si, use a engrenagem (Parametrização) → Ajustes de dia.</p>
      </div>
    </Modal>
  );
}
