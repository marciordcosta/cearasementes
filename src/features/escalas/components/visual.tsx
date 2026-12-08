import { TriangleAlert } from 'lucide-react';
/** Peças visuais comuns às visões da escala (dia, semana, mês). */
import type { DiaEscala, Funcionario } from '../types';

const CORES = ['#0e9d74', '#2f6fdb', '#8a4fd3', '#c2602f', '#0f8a9d', '#b83e6b', '#6b7d1f', '#5560c9'];

export function Avatar({ funcionario }: { funcionario: Funcionario }) {
  const partes = funcionario.nome.trim().split(/\s+/);
  const iniciais = (partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '');
  const cor = CORES[[...funcionario.id].reduce((s, c) => s + c.charCodeAt(0), 0) % CORES.length];
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold uppercase text-white" style={{ background: cor }} aria-hidden>
      {iniciais}
    </span>
  );
}

export const ROTULO_AFASTAMENTO = { ferias: 'Férias', atestado: 'Atestado', outro: 'Afastado' };
const ATESTADO = 'bg-[#ede0ff] text-[#5b2a9e]';
export const COR_AFASTAMENTO = { ferias: 'bg-[#cdeff2] text-[#0b5e68]', atestado: ATESTADO, outro: ATESTADO };

/** Dia mexido por um pedido pendente: `com` é o primeiro nome do colega (null em pedido de folga). */
export interface DiaPendente {
  com: string | null;
}

export const textoPendente = (p: DiaPendente, trabalha: boolean) => `⇄ ${p.com ? `Trocar com ${p.com}` : trabalha ? 'Folgar' : 'Trabalhar'}`;

export const ROTULO_STATUS = { pendente: 'Pendente', aprovada: 'Aprovado', recusada: 'Recusado', cancelada: 'Cancelado' };
export const COR_STATUS = { pendente: 'bg-warn-soft text-warn', aprovada: 'bg-good-soft text-good', recusada: 'bg-bad-soft text-bad', cancelada: 'bg-[var(--color-line)] text-[var(--color-text-soft)]' };

/** Fundo da folga: destaca quem não vem, igual em todas as visões. */
export const FUNDO_FOLGA = 'bg-[#d6e4ff] text-[#173f8a]';

/** Dia extra (descanso que virou trabalho). */
export const COR_EXTRA = 'bg-[#ffe0bd] text-[#8a4300]';

/** Cores do dia: trabalho passado = cinza, hoje = verde, futuro = cinza bem clarinho; folga em azul (apagado se já passou). */
export function estiloDoDia(dia: DiaEscala, hoje: string, destacaHoje = true): string {
  if (dia.extra) return COR_EXTRA;
  if (dia.trabalha) return dia.data < hoje ? 'bg-[var(--color-line)] text-[var(--color-text-soft)]' : dia.data === hoje && destacaHoje ? 'bg-good-soft text-good' : 'bg-[color-mix(in_srgb,#64748b_4%,var(--color-surface))] text-[var(--color-text)]';
  if (dia.status === 'falta') return 'bg-bad-soft text-bad';
  if (dia.status === 'afastamento') return COR_AFASTAMENTO[dia.afastamento ?? 'outro'];
  if (dia.status === 'folga' || dia.status === 'fechado') return `${FUNDO_FOLGA}${dia.data < hoje ? ' opacity-60' : ''}`;
  return 'bg-[var(--color-line)]/40 text-[var(--color-text-soft)]';
}

/** Folga (ou falta) marcada com o botão direito pra mudar de dia. */
export const DIA_MARCADO = '!border-2 !border-dashed !border-[#1d4ed8] !bg-[#d6e4ff] !text-[#1d4ed8] !opacity-100';

/** Triângulo discreto de advertência; o texto aparece ao passar o mouse. */
export function Advertencia({ texto, className = '' }: { texto: string; className?: string }) {
  return (
    <span data-advertencia title={texto} aria-label={texto} className={`inline-flex shrink-0 ${className}`}>
      <TriangleAlert size={11} strokeWidth={2.5} className="fill-[#fde68a] text-[#b45309]" />
    </span>
  );
}
