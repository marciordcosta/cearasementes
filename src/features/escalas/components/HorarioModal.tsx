import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { formatarHoras, horasLiquidas } from '../calculations';
import type { Horarios, Turno } from '../types';

interface HorarioModalProps {
  titulo: string;
  inicial: Horarios;
  /** Informado no horário de um setor: os dias sem expediente do padrão ficam travados. */
  padrao?: Horarios;
  onSalvar: (h: Horarios) => void;
  onVoltar?: () => void;
  onFechar: () => void;
}

const BLOCOS = [
  ['semana', 'Seg a Sex'],
  ['sabado', 'Sábado'],
  ['domingo', 'Domingo'],
] as const;

const campoClasse = 'num w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-1 py-1.5 text-center text-sm text-[var(--color-text)] [&::-webkit-calendar-picker-indicator]:hidden';

export function HorarioModal({ titulo, inicial, padrao, onSalvar, onVoltar, onFechar }: HorarioModalProps) {
  const vazio: Turno = { inicio: '', fim: '', pausaMinutos: 0 };
  const [form, setForm] = useState({ semana: inicial.semana, sabado: inicial.sabado ?? vazio, domingo: inicial.domingo ?? vazio });
  const mudar = (bloco: keyof Horarios, campos: Partial<Turno>) => setForm({ ...form, [bloco]: { ...form[bloco], ...campos } });
  const travado = (bloco: keyof Horarios) => !!padrao && !padrao[bloco];

  const incompleto = BLOCOS.some(([bloco]) => {
    const { inicio, fim } = form[bloco];
    if (travado(bloco)) return false;
    // Só no padrão o fim de semana pode ficar em branco (sem expediente).
    const podeVazio = !padrao && bloco !== 'semana';
    return !(inicio && fim) && !(podeVazio && !inicio && !fim);
  });

  function salvar() {
    const turno = (t: Turno) => (t.inicio && t.fim ? { inicio: t.inicio, fim: t.fim, pausaMinutos: t.pausaMinutos } : null);
    onSalvar({ semana: turno(form.semana)!, sabado: turno(form.sabado), domingo: turno(form.domingo) });
    onFechar();
  }

  const cabeca = 'px-1 pb-1 text-xs font-semibold text-[var(--color-text-soft)]';
  return (
    <Modal
      open
      title={titulo}
      onClose={onFechar}
      widthClassName="max-w-[520px]"
      footer={
        <>
          {onVoltar && (
            <Button
              onClick={() => {
                onVoltar();
                onFechar();
              }}
            >
              Voltar ao padrão
            </Button>
          )}
          <Button variant="primary" disabled={incompleto} onClick={salvar}>
            Salvar
          </Button>
        </>
      }
    >
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={`${cabeca} text-left`}>Dia</th>
            <th className={cabeca}>Início</th>
            <th className={cabeca}>Fim</th>
            <th className={`${cabeca} w-20`}>Pausa (min)</th>
            <th className={`${cabeca} text-right`}>Horas</th>
          </tr>
        </thead>
        <tbody>
          {BLOCOS.map(([bloco, nome]) => {
            const t = form[bloco];
            return (
              <tr key={bloco} className="border-t border-[var(--color-line)]">
                <th className="whitespace-nowrap py-1.5 pr-2 text-left text-sm font-semibold text-[var(--color-text)]">{nome}</th>
                {travado(bloco) ? (
                  <td colSpan={4} className="px-1 py-1.5 text-center text-xs text-[var(--color-text-soft)]">
                    Sem expediente
                  </td>
                ) : (
                  <>
                    <td className="px-1 py-1.5">
                      <input type="time" aria-label={`Início de ${nome}`} value={t.inicio} onChange={(e) => mudar(bloco, { inicio: e.target.value })} className={campoClasse} />
                    </td>
                    <td className="px-1 py-1.5">
                      <input type="time" aria-label={`Fim de ${nome}`} value={t.fim} onChange={(e) => mudar(bloco, { fim: e.target.value })} className={campoClasse} />
                    </td>
                    <td className="px-1 py-1.5">
                      <input type="number" min="0" step="5" aria-label={`Pausa de ${nome}`} value={t.pausaMinutos} onChange={(e) => mudar(bloco, { pausaMinutos: Math.max(0, parseInt(e.target.value) || 0) })} className={campoClasse} />
                    </td>
                    <td className="num whitespace-nowrap px-1 py-1.5 text-right text-sm font-semibold text-[var(--color-text)]">{t.inicio && t.fim ? formatarHoras(horasLiquidas(t.inicio, t.fim, t.pausaMinutos)) : '—'}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!padrao && <p className="mt-2 text-xs text-[var(--color-text-soft)]">Sábado ou domingo em branco = sem expediente.</p>}
    </Modal>
  );
}
