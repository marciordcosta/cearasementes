import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, diaDoFuncionario, NOMES_DIA, paraISO, segundaDaSemana, somarDias } from '../calculations';
import type { ExcecaoInput } from '../api';
import type { ContextoEscala, DiaEscala, Funcionario, Setor } from '../types';

interface TrocaModalProps {
  open: boolean;
  funcionario: Funcionario | null;
  /** Dia em que se clicou — serve só de sugestão inicial e pra definir a semana de partida. */
  dia: DiaEscala | null;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Recebe os 4 ajustes de dia que formam a troca (cada funcionário folga num dia e cobre no outro). */
  onConfirmar: (ajustes: ExcecaoInput[]) => Promise<void>;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';
/** Semanas à frente (além da atual) em que a troca pode cair. */
const SEMANAS_A_FRENTE = 4;

function rotuloData(iso: string): string {
  const d = deISO(iso);
  return `${NOMES_DIA[d.getDay()]}, ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
}

/**
 * Troca de folga entre dois colegas do MESMO setor: A passa a folgar no dia de folga do B e vice-versa. Cada um
 * folga num dia e cobre no outro, então ninguém perde nem ganha folga no mês e o setor mantém a mesma quantidade
 * de gente em cada dia.
 */
export function TrocaModal({ open, funcionario, dia, funcionarios, setores, ctx, onConfirmar, onClose }: TrocaModalProps) {
  const [colegaId, setColegaId] = useState('');
  const [diaA, setDiaA] = useState(''); // dia de folga do A que passa pro colega
  const [diaB, setDiaB] = useState(''); // dia de folga do colega que passa pro A
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (open) {
      setColegaId('');
      setDiaA('');
      setDiaB('');
    }
  }, [open, funcionario, dia]);

  const colegas = useMemo(
    () => (funcionario ? funcionarios.filter((f) => f.ativo && f.id !== funcionario.id && f.setorId === funcionario.setorId && funcionario.setorId !== null) : []),
    [funcionarios, funcionario],
  );
  const colega = colegas.find((c) => c.id === colegaId) ?? null;
  const setor = setores.find((s) => s.id === funcionario?.setorId);

  // Dias candidatos (de hoje em diante, da semana clicada até algumas semanas à frente).
  const candidatos = useMemo(() => {
    if (!funcionario || !colega || !dia) return { daA: [] as string[], daB: [] as string[] };
    const hoje = paraISO(new Date());
    const inicio = segundaDaSemana(deISO(dia.data));
    const datas = Array.from({ length: 7 * (SEMANAS_A_FRENTE + 1) }, (_, i) => somarDias(inicio, i)).filter((d) => paraISO(d) >= hoje);
    const daA: string[] = [];
    const daB: string[] = [];
    for (const d of datas) {
      const a = diaDoFuncionario(funcionario, d, ctx);
      const b = diaDoFuncionario(colega, d, ctx);
      if (a.status === 'folga' && b.status === 'trabalho') daA.push(a.data);
      if (b.status === 'folga' && a.status === 'trabalho') daB.push(a.data);
    }
    return { daA, daB };
  }, [funcionario, colega, dia, ctx]);

  // Sugere o dia clicado quando ele se encaixa.
  useEffect(() => {
    if (!dia) return;
    if (candidatos.daA.includes(dia.data)) setDiaA(dia.data);
    else if (candidatos.daB.includes(dia.data)) setDiaB(dia.data);
  }, [candidatos, dia]);

  if (!funcionario) return null;

  async function confirmar() {
    if (!funcionario || !colega || !diaA || !diaB) return;
    const obs = (outro: string) => `Troca de folga com ${outro}`;
    setSalvando(true);
    try {
      await onConfirmar([
        // Dia de folga do A (diaA): o A passa a trabalhar e o colega folga.
        { funcionarioId: funcionario.id, data: diaA, tipo: 'trabalho', horarioInicio: null, horarioFim: null, observacao: obs(colega.nome) },
        { funcionarioId: colega.id, data: diaA, tipo: 'folga', horarioInicio: null, horarioFim: null, observacao: obs(funcionario.nome) },
        // Dia de folga do colega (diaB): o colega passa a trabalhar e o A folga.
        { funcionarioId: colega.id, data: diaB, tipo: 'trabalho', horarioInicio: null, horarioFim: null, observacao: obs(funcionario.nome) },
        { funcionarioId: funcionario.id, data: diaB, tipo: 'folga', horarioInicio: null, horarioFim: null, observacao: obs(colega.nome) },
      ]);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={open}
      title={`Trocar folga — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[460px]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={!colega || !diaA || !diaB || salvando} onClick={confirmar}>
            {salvando ? 'Salvando…' : 'Confirmar troca'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {funcionario.setorId === null ? (
          <p className="text-sm text-[var(--color-text-soft)]">Este funcionário não tem setor. Defina o setor no cadastro pra poder trocar folga com um colega.</p>
        ) : (
          <>
            <p className="text-xs text-[var(--color-text-soft)]">
              Troca só entre colegas do setor <strong>{setor?.nome}</strong>. Cada um folga no dia do outro e cobre depois — o mês continua com as mesmas folgas pros dois.
            </p>
            <div>
              <label className={rotuloClasse}>Trocar com</label>
              <select value={colegaId} onChange={(e) => (setColegaId(e.target.value), setDiaA(''), setDiaB(''))} className={campoClasse}>
                <option value="">Escolha um colega…</option>
                {colegas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
              {colegas.length === 0 && <p className="mt-1 text-xs text-bad">Não há outro funcionário ativo neste setor.</p>}
            </div>
            {colega && (
              <>
                <div>
                  <label className={rotuloClasse}>Folga de {funcionario.nome} que passa pra {colega.nome}</label>
                  <select value={diaA} onChange={(e) => setDiaA(e.target.value)} className={campoClasse}>
                    <option value="">Escolha o dia…</option>
                    {candidatos.daA.map((d) => (
                      <option key={d} value={d}>
                        {rotuloData(d)}
                      </option>
                    ))}
                  </select>
                  {candidatos.daA.length === 0 && <p className="mt-1 text-xs text-[var(--color-text-soft)]">Nenhum dia em que {funcionario.nome} folga e {colega.nome} trabalha (de hoje em diante).</p>}
                </div>
                <div>
                  <label className={rotuloClasse}>Folga de {colega.nome} que passa pra {funcionario.nome}</label>
                  <select value={diaB} onChange={(e) => setDiaB(e.target.value)} className={campoClasse}>
                    <option value="">Escolha o dia…</option>
                    {candidatos.daB.map((d) => (
                      <option key={d} value={d}>
                        {rotuloData(d)}
                      </option>
                    ))}
                  </select>
                  {candidatos.daB.length === 0 && <p className="mt-1 text-xs text-[var(--color-text-soft)]">Nenhum dia em que {colega.nome} folga e {funcionario.nome} trabalha (de hoje em diante).</p>}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
