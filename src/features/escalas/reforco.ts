/** A divisão mostrada antes de gerar: quantas pessoas de cada setor ficam em cada dia, e o ajuste pelas setas. */
import { ORDEM_DIAS } from './calculations';
import { equipeNaSemana, type Reforco } from './gerador';
import type { ContextoEscala, Funcionario, Setor } from './types';

export interface DivisaoDoSetor {
  setor: Setor;
  pessoas: number;
  /** Há quantidades definidas pelo administrador. */
  ajustado: boolean;
  /** Semana típica do mês; `maximo` = quantos estariam sem nenhuma folga. */
  dias: { dia: number; pessoas: number; maximo: number }[];
}

/** Dias que o administrador já mexeu, pra compensação não desfazer: guardados no mesmo mapa. */
const chaveDosFixos = (setorId: string) => `${setorId}:fixos`;

const total = (dias: { pessoas: number }[]) => dias.reduce((s, d) => s + d.pessoas, 0);

export function dividirEquipe(semanas: Date[], funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala, reforco: Reforco): DivisaoDoSetor[] {
  return setores.flatMap((setor) => {
    const membros = funcionarios.filter((f) => f.ativo && f.setorId === setor.id);
    if (membros.length === 0 || semanas.length === 0) return [];
    // A semana típica é a mais completa do mês (sem férias nem feriado).
    const base = semanas.map((s) => equipeNaSemana(s, membros, ctx, [], setor.diasFolga));
    const peso = (i: number) => base[i].length * 1000 + total(base[i]) + base.filter((x) => JSON.stringify(x) === JSON.stringify(base[i])).length / 100;
    const tipica = base.reduce((m, _, i) => (peso(i) > peso(m) ? i : m), 0);
    const escolha = reforco.get(setor.id) ?? [];
    const ajustado = escolha.length === 7;
    const dias = ajustado
      ? base[tipica].map((d) => ({ ...d, pessoas: Math.min(escolha[d.dia], d.maximo) }))
      : equipeNaSemana(semanas[tipica], membros, ctx, escolha, setor.diasFolga);
    return [{ setor, pessoas: membros.length, ajustado, dias }];
  });
}

/**
 * Sobe ou desce um dia mantendo o total da semana (cada um continua com as suas folgas): o que sai vai pro dia com
 * menos gente, começando pela segunda; o que entra sai do dia com mais gente. `null`: não há de onde compensar.
 */
export function mudarQuantidade(s: DivisaoDoSetor, dia: number, passo: 1 | -1, reforco: Reforco): Reforco | null {
  const alvo = s.dias.find((d) => d.dia === dia)!;
  if (passo > 0 ? alvo.pessoas >= alvo.maximo : alvo.pessoas <= 0) return null;
  const fixos = reforco.get(chaveDosFixos(s.setor.id)) ?? [];
  const posicao = (d: number) => ORDEM_DIAS.indexOf(d);
  const outro = s.dias
    .filter((d) => d.dia !== dia && (passo > 0 ? d.pessoas > 0 : d.pessoas < d.maximo))
    .sort((a, b) => Number(fixos.includes(a.dia)) - Number(fixos.includes(b.dia)) || (passo > 0 ? b.pessoas - a.pessoas || posicao(b.dia) - posicao(a.dia) : a.pessoas - b.pessoas || posicao(a.dia) - posicao(b.dia)))[0];
  if (!outro) return null;
  const quantidades = [0, 0, 0, 0, 0, 0, 0];
  for (const d of s.dias) quantidades[d.dia] = d.pessoas + (d.dia === dia ? passo : d.dia === outro.dia ? -passo : 0);
  return new Map(reforco).set(s.setor.id, quantidades).set(chaveDosFixos(s.setor.id), [...new Set([...fixos, dia])]);
}

export function voltarAoAutomatico(setorId: string, reforco: Reforco): Reforco {
  const novo = new Map(reforco);
  novo.delete(setorId);
  novo.delete(chaveDosFixos(setorId));
  return novo;
}
