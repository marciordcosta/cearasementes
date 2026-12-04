import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { NOMES_DIA_CURTO, ORDEM_DIAS } from '../calculations';
import { linkWhatsApp } from '../intervalo';
import type { FuncionarioInput } from '../api';
import type { EscalaParametros, Funcionario, Setor } from '../types';

interface FuncionarioModalProps {
  open: boolean;
  /** null = novo funcionário. */
  funcionario: Funcionario | null;
  parametros: EscalaParametros;
  setores: Setor[];
  /** Salário atual (null = não informado). */
  salario: number | null;
  onSalvar: (input: FuncionarioInput, salario: number | null) => void;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';

export function FuncionarioModal({ open, funcionario, parametros, setores, salario, onSalvar, onClose }: FuncionarioModalProps) {
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('');
  const [setorId, setSetorId] = useState('');
  const [folgaTravada, setFolgaTravada] = useState(false);
  const [folgas, setFolgas] = useState<number[]>([]);
  const [horarioProprio, setHorarioProprio] = useState(false);
  const [inicio, setInicio] = useState(parametros.horarioInicio);
  const [fim, setFim] = useState(parametros.horarioFim);
  const [calculaPonto, setCalculaPonto] = useState(true);
  const [valorSalario, setValorSalario] = useState('');
  const [telefone, setTelefone] = useState('');

  useEffect(() => {
    if (!open) return;
    setNome(funcionario?.nome ?? '');
    setCargo(funcionario?.cargo ?? '');
    setSetorId(funcionario?.setorId ?? '');
    setFolgaTravada(funcionario?.folgaTravada ?? false);
    setFolgas(funcionario?.folgaTravada ? funcionario.folgas : []);
    setHorarioProprio(!!(funcionario?.horarioInicio || funcionario?.horarioFim));
    setInicio(funcionario?.horarioInicio ?? parametros.horarioInicio);
    setFim(funcionario?.horarioFim ?? parametros.horarioFim);
    setCalculaPonto(funcionario?.calculaPonto ?? true);
    setTelefone(funcionario?.telefone ?? '');
    setValorSalario(salario === null ? '' : String(salario));
  }, [open, funcionario, parametros, salario]);

  const folgasEsperadas = 7 - parametros.diasTrabalhoSemana;
  // O dia sem expediente (domingo) já conta como uma das folgas fixas.
  const fechado = (dia: number) => parametros.diasSemExpediente.includes(dia);
  const escolhidas = folgas.filter((d) => !fechado(d));
  const folgasDiferentes = folgaTravada && escolhidas.length + parametros.diasSemExpediente.length !== folgasEsperadas;

  function alternarFolga(dia: number) {
    setFolgas((atual) => (atual.includes(dia) ? atual.filter((d) => d !== dia) : [...atual, dia]));
  }

  function salvar() {
    if (!nome.trim()) return;
    onSalvar(
      {
      calculaPonto,
      telefone: telefone.trim(),
      nome: nome.trim(),
      cargo: cargo.trim(),
      setorId: setorId || null,
      folgaTravada,
      // Sem folga travada, os dias de folga são sorteados pelo gerador — nada fixo no cadastro.
      folgas: folgaTravada ? [...escolhidas].sort((a, b) => a - b) : [],
      horarioInicio: horarioProprio ? inicio : null,
      horarioFim: horarioProprio ? fim : null,
      },
      valorSalario.trim() === '' ? null : Math.max(0, Number(valorSalario) || 0),
    );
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
            <select value={setorId} onChange={(e) => setSetorId(e.target.value)} className={campoClasse}>
              <option value="">Sem setor</option>
              {setores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={rotuloClasse}>Celular (WhatsApp), com DDD</label>
          <input type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(85) 90000-0000" className={`num ${campoClasse}`} />
          {telefone.trim() !== '' && !linkWhatsApp(telefone, '') && <p className="mt-1 text-xs text-bad">Informe o DDD e o número.</p>}
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
          <input type="checkbox" checked={folgaTravada} onChange={(e) => setFolgaTravada(e.target.checked)} className="accent-[var(--color-navy)]" />
          Folga fixa (travada) — senão o sistema sorteia as folgas todo mês
        </label>
        {folgaTravada && (
          <div>
            <label className={rotuloClasse}>Dias de folga fixos</label>
            <div className="flex flex-wrap gap-1.5">
              {ORDEM_DIAS.map((dia) => {
                const marcado = fechado(dia) || folgas.includes(dia);
                return (
                  <button
                    key={dia}
                    type="button"
                    disabled={fechado(dia)}
                    title={fechado(dia) ? 'Sem expediente' : undefined}
                    onClick={() => alternarFolga(dia)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-default disabled:opacity-60 ${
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
        )}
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
        <div className="space-y-3 border-t border-[var(--color-line)] pt-3">
          <label className="flex items-start gap-2 text-sm text-[var(--color-text)]">
            <input type="checkbox" checked={calculaPonto} onChange={(e) => setCalculaPonto(e.target.checked)} className="mt-1 accent-[var(--color-navy)]" />
            <span>
              Horário padrão
              <span className="block text-xs text-[var(--color-text-soft)]">Calcula banco de horas, desconto e folga compensatória. Desmarcado: as horas só ficam registradas.</span>
            </span>
          </label>
          <div>
            <label className={rotuloClasse}>Salário mensal (R$) — só o administrador vê</label>
            <input type="number" min="0" step="0.01" value={valorSalario} onChange={(e) => setValorSalario(e.target.value)} placeholder="Não informado" className={`num ${campoClasse}`} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
