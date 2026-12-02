import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, NOMES_DIA, formatarHoras, horarioDoFuncionario, horasLiquidas } from '../calculations';
import type { ExcecaoInput } from '../api';
import type { DiaEscala, EscalaParametros, Funcionario } from '../types';

interface DiaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  dia: DiaEscala | null;
  parametros: EscalaParametros;
  onSalvar: (input: ExcecaoInput) => void;
  /** Remove o ajuste e volta ao padrão do funcionário. */
  onRestaurar: (excecaoId: string) => void;
  /** Abre a troca de folga com um colega do mesmo setor. */
  onTrocar: () => void;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';

/** Ajuste de UM dia de UM funcionário (folga extra/trocada, horário diferente) sem mexer no padrão semanal dele. */
export function DiaModal({ open, funcionario, dia, parametros, onSalvar, onRestaurar, onTrocar, onClose }: DiaModalProps) {
  const [tipo, setTipo] = useState<'folga' | 'trabalho'>('trabalho');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [observacao, setObservacao] = useState('');

  useEffect(() => {
    if (!open || !funcionario || !dia) return;
    const padrao = horarioDoFuncionario(funcionario, parametros, dia.diaSemana);
    setTipo(dia.trabalha ? 'trabalho' : 'folga');
    setInicio(dia.inicio ?? padrao.inicio);
    setFim(dia.fim ?? padrao.fim);
    setObservacao(dia.excecao?.observacao ?? '');
  }, [open, funcionario, dia, parametros]);

  if (!funcionario || !dia) return null;
  const dataFmt = deISO(dia.data).toLocaleDateString('pt-BR');
  const padrao = horarioDoFuncionario(funcionario, parametros, dia.diaSemana);
  const igualAoPadrao = tipo === 'trabalho' && inicio === padrao.inicio && fim === padrao.fim;

  return (
    <Modal
      open={open}
      title={`${funcionario.nome} — ${NOMES_DIA[dia.diaSemana]}, ${dataFmt}`}
      onClose={onClose}
      widthClassName="max-w-[420px]"
      footer={
        <>
          {dia.excecao && (
            <Button className="mr-auto" onClick={() => onRestaurar(dia.excecao!.id)}>
              Voltar ao padrão
            </Button>
          )}
          <Button onClick={onTrocar} title="Trocar folga com um colega do mesmo setor">
            Trocar folga…
          </Button>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            onClick={() =>
              onSalvar({
                funcionarioId: funcionario.id,
                data: dia.data,
                tipo,
                horarioInicio: tipo === 'trabalho' && !igualAoPadrao ? inicio : null,
                horarioFim: tipo === 'trabalho' && !igualAoPadrao ? fim : null,
                observacao: observacao.trim(),
              })
            }
          >
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          {(['trabalho', 'folga'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipo(t)}
              className={`flex-1 rounded-md border px-3 py-2 text-sm font-semibold transition ${
                tipo === t ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)] hover:bg-[var(--color-line)]/40'
              }`}
            >
              {t === 'trabalho' ? 'Trabalha' : 'Folga'}
            </button>
          ))}
        </div>
        {tipo === 'trabalho' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={rotuloClasse}>Início</label>
              <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campoClasse} />
            </div>
            <div>
              <label className={rotuloClasse}>Fim</label>
              <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} className={campoClasse} />
            </div>
            <p className="col-span-2 text-xs text-[var(--color-text-soft)]">
              {formatarHoras(horasLiquidas(inicio, fim, parametros.pausaMinutos))} líquidas (pausa de {parametros.pausaMinutos} min descontada).
            </p>
          </div>
        )}
        <div>
          <label className={rotuloClasse}>Observação (opcional)</label>
          <input value={observacao} onChange={(e) => setObservacao(e.target.value)} className={campoClasse} placeholder="Ex.: troca de folga, banco de horas" />
        </div>
      </div>
    </Modal>
  );
}
