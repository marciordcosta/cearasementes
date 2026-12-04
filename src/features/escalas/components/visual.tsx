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

/** Dia mexido por um pedido pendente: `com` é o primeiro nome do colega (null em pedido de folga). */
export interface DiaPendente {
  com: string | null;
}

export const textoPendente = (p: DiaPendente, trabalha: boolean) => `⇄ ${p.com ? `Trocar com ${p.com}` : trabalha ? 'Folgar' : 'Trabalhar'}`;

export const ROTULO_STATUS = { pendente: 'Pendente', aprovada: 'Aprovado', recusada: 'Recusado', cancelada: 'Cancelado' };
export const COR_STATUS = { pendente: 'bg-warn-soft text-warn', aprovada: 'bg-good-soft text-good', recusada: 'bg-bad-soft text-bad', cancelada: 'bg-[var(--color-line)] text-[var(--color-text-soft)]' };

/** Fundo da folga: destaca quem não vem, igual em todas as visões. */
export const FUNDO_FOLGA = 'bg-[#d6e4ff] text-[#173f8a]';

/** Cores do dia: trabalho passado = cinza, hoje = amarelo, futuro = verde; folga em azul (apagado se já passou). */
export function estiloDoDia(dia: DiaEscala, hoje: string): string {
  if (dia.trabalha) return dia.data < hoje ? 'bg-[var(--color-line)] text-[var(--color-text-soft)]' : dia.data === hoje ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good';
  if (dia.status === 'falta') return 'bg-bad-soft text-bad';
  if (dia.status === 'afastamento') return 'bg-warn-soft text-warn';
  if (dia.status === 'folga') return `${FUNDO_FOLGA}${dia.data < hoje ? ' opacity-60' : ''}`;
  return 'bg-[var(--color-line)]/40 text-[var(--color-text-soft)]';
}
