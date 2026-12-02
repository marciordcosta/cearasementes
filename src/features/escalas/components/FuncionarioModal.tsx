import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { NOMES_DIA_CURTO } from '../calculations';
import type { FuncionarioInput } from '../api';
import type { EscalaParametros, Funcionario } from '../types';

interface FuncionarioModalProps {
  open: boolean;
  /** null = novo funcionário. */
  funcionario: Funcionario | null;
  parametros: EscalaParametros;
  onSalvar: (input: FuncionarioInput) => void;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';
// Segunda → domingo, na ordem em que a semana aparece na tabela.
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];

export function FuncionarioModal({ open, funcionario, parametros, onSalvar, onClose }: FuncionarioModalProps) {
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('');
  const [setor, setSetor] = useState('');
  const [folgas, setFolgas] = useState<number[]>([6, 0]);
  const [horarioProprio, setHorarioProprio] = useState(false);
  const [inicio, setInicio] = useState(parametros.horarioInicio);
  const [fim, setFim] = useState(parametros.horarioFim);

  useEffect(() => {
    if (!open) return;
    setNome(funcionario?.nome ?? '');
    setCargo(funcionario?.cargo ?? '');
    setSetor(funcionario?.setor ?? '');
    setFolgas(funcionario?.folgas ?? [6, 0]);
    setHorarioProprio(!!(funcionario?.horarioInicio || funcionario?.horarioFim));
    setInicio(funcionario?.horarioInicio ?? parametros.horarioInicio);
    setFim(funcionario?.horarioFim ?? parametros.horarioFim);
  }, [open, funcionario, parametros]);

  const folgasEsperadas = 7 - parametros.diasTrabalhoSemana;
  const folgasDiferentes = folgas.length !== folgasEsperadas;

  function alternarFolga(dia: number) {
    setFolgas((atual) => (atual.includes(dia) ? atual.filter((d) => d !== dia) : [...atual, dia]));
  }

  function salvar() {
    if (!nome.trim()) return;
    onSalvar({
      nome: nome.trim(),
      cargo: cargo.trim(),
      setor: setor.trim(),
      folgas: [...folgas].sort((a, b) => a - b),
      horarioInicio: horarioProprio ? inicio : null,
      horarioFim: horarioProprio ? fim : null,
    });
  }

  return (
    <Modal
      open={open}
      title={funcionario ? 'Editar funcionário' : 'Novo funcionário'}
      onClose={onClose}
      widthClassName="max-w-[480px]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={!nome.trim()} onClick={salvar}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label className={rotuloClasse}>Nome</label>
          <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} className={campoClasse} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={rotuloClasse}>Cargo</label>
            <input value={cargo} onChange={(e) => setCargo(e.target.value)} className={campoClasse} />
          </div>
          <div>
            <label className={rotuloClasse}>Setor</label>
            <input value={setor} onChange={(e) => setSetor(e.target.value)} className={campoClasse} />
          </div>
        </div>
        <div>
          <label className={rotuloClasse}>Dias de folga fixos na semana</label>
          <div className="flex flex-wrap gap-1.5">
            {ORDEM_DIAS.map((dia) => {
              const marcado = folgas.includes(dia);
              return (
                <button
                  key={dia}
                  type="button"
                  onClick={() => alternarFolga(dia)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                    marcado ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white' : 'border-[var(--color-line)] text-[var(--color-text-soft)] hover:bg-[var(--color-line)]/40'
                  }`}
                >
                  {NOMES_DIA_CURTO[dia]}
                </button>
              );
            })}
          </div>
          {folgasDiferentes && (
            <p className="mt-1 text-xs text-bad">
              As regras pedem {folgasEsperadas} folga{folgasEsperadas === 1 ? '' : 's'} por semana ({parametros.diasTrabalhoSemana} dias de trabalho).
            </p>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
          <input type="checkbox" checked={horarioProprio} onChange={(e) => setHorarioProprio(e.target.checked)} className="accent-[var(--color-navy)]" />
          Horário próprio (senão usa {parametros.horarioInicio}–{parametros.horarioFim} das regras)
        </label>
        {horarioProprio && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={rotuloClasse}>Início</label>
              <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campoClasse} />
            </div>
            <div>
              <label className={rotuloClasse}>Fim</label>
              <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} className={campoClasse} />
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
