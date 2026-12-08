/** Prévia do sorteio guardada neste computador, uma por mês, até virar escala. */
import type { ExcecaoInput } from './api';
import type { ResultadoGeracao } from './gerador';
import { emRascunho } from './modo';
import type { FeriadoSalvo } from './types';

export interface PreviaSalva {
  resultado: ResultadoGeracao | null;
  ajustes: ExcecaoInput[];
  marcadas: Map<string, string>;
  metas: Map<string, number[]>;
  reforco: Map<string, number[]>;
  decisoes: Map<string, FeriadoSalvo>;
}

const chave = (mes: string) => `escalas.previa.${emRascunho() ? 'rascunho.' : ''}${mes}`;

export function lerPrevia(mes: string): PreviaSalva | null {
  try {
    const texto = localStorage.getItem(chave(mes));
    if (!texto) return null;
    // Os mapas são gravados como lista de pares; as datas, como texto.
    const salva = JSON.parse(texto, (_, v) => (v && typeof v === 'object' && '__mapa' in v ? new Map(v.__mapa) : v)) as PreviaSalva;
    if (salva.resultado) salva.resultado.semanas = salva.resultado.semanas.map((d) => new Date(d));
    return salva;
  } catch {
    return null;
  }
}

/** Sem nada escolhido nem sorteado, apaga. */
export function guardarPrevia(mes: string, p: PreviaSalva): void {
  try {
    if (!p.resultado && !p.reforco.size && !p.decisoes.size) localStorage.removeItem(chave(mes));
    else localStorage.setItem(chave(mes), JSON.stringify(p, (_, v) => (v instanceof Map ? { __mapa: [...v] } : v)));
  } catch {
    // Armazenamento cheio ou bloqueado: a prévia só não sobrevive ao recarregar.
  }
}
