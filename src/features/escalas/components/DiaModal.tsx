import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, formatarHoras, horarioDoFuncionario, NOMES_DIA, paraISO } from '../calculations';
import type { ExcecaoInput } from '../api';
import type { DiaEscala, EscalaParametros, Funcionario } from '../types';

interface DiaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  dia: DiaEscala | null;
  /** Administrador também altera a escala (folga/trabalho/horário) direto por aqui. */
  admin: boolean;
  parametros: EscalaParametros;
  /** Registra uma falta nesse dia (só dias de trabalho, de hoje pra trás). */
  onSalvar: (input: ExcecaoInput) => void;
  /** Desfaz a falta registrada. */
  onRestaurar: (excecaoId: string) => void;
  /** Abre a troca de folga com um colega do mesmo setor. */
  onTrocar: () => void;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

/** Só administrador: muda o dia (folga ou trabalho com o horário que quiser), inclusive dias já cumpridos. */
function AlterarDia({ funcionario, dia, parametros, onSalvar, onRestaurar }: { funcionario: Funcionario; dia: DiaEscala; parametros: EscalaParametros; onSalvar: (i: ExcecaoInput) => void; onRestaurar: (id: string) => void }) {
  const padrao = horarioDoFuncionario(funcionario, parametros, dia.diaSemana);
  const [tipo, setTipo] = useState<'trabalho' | 'folga'>(dia.trabalha ? 'trabalho' : 'folga');
  const [inicio, setInicio] = useState(dia.inicio ?? padrao.inicio);
  const [fim, setFim] = useState(dia.fim ?? padrao.fim);
  const [observacao, setObservacao] = useState(dia.excecao?.observacao ?? '');
  const personalizado = inicio !== padrao.inicio || fim !== padrao.fim;

  return (
    <div className="space-y-2 border-t border-[var(--color-line)] pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Alterar a escala (administrador)</p>
      <div className="flex gap-2">
        {(['trabalho', 'folga'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipo(t)}
            className={`flex-1 rounded-md border px-3 py-1.5 text-sm font-semibold transition ${
              tipo === t ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)] hover:bg-[var(--color-line)]/40'
            }`}
          >
            {t === 'trabalho' ? 'Trabalha' : 'Folga'}
          </button>
        ))}
      </div>
      {tipo === 'trabalho' && (
        <div className="grid grid-cols-2 gap-2">
          <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campoClasse} title="Início" />
          <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} className={campoClasse} title="Fim" />
        </div>
      )}
      <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação (opcional)" className={campoClasse} />
      <div className="flex justify-end gap-2">
        {dia.excecao && <Button onClick={() => onRestaurar(dia.excecao!.id)}>Voltar ao padrão</Button>}
        <Button
          variant="primary"
          onClick={() =>
            onSalvar({
              funcionarioId: funcionario.id,
              data: dia.data,
              tipo,
              horarioInicio: tipo === 'trabalho' && personalizado ? inicio : null,
              horarioFim: tipo === 'trabalho' && personalizado ? fim : null,
              observacao: observacao.trim(),
            })
          }
        >
          Salvar alteração
        </Button>
      </div>
    </div>
  );
}

/**
 * Tela ao clicar num dia da escala. Operador: só TROCAR folga ou registrar FALTA.
 * Administrador: além disso, altera o próprio dia.
 */
export function DiaModal({ open, funcionario, dia, admin, parametros, onSalvar, onRestaurar, onTrocar, onClose }: DiaModalProps) {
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
        {admin && <AlterarDia key={`${funcionario.id}-${dia.data}`} funcionario={funcionario} dia={dia} parametros={parametros} onSalvar={onSalvar} onRestaurar={onRestaurar} />}
      </div>
    </Modal>
  );
}
