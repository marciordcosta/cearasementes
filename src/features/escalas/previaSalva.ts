/** Prévia do sorteio guardada no banco (SQL 0112), uma por mês, até virar escala. Sem a tabela, fica neste computador. */
import { supabase } from '@/lib/supabase';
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
const tabela = () => supabase.from('escala_previas' as never);

// Os mapas são gravados como lista de pares; as datas, como texto.
const escrever = (p: PreviaSalva) => JSON.stringify(p, (_, v) => (v instanceof Map ? { __mapa: [...v] } : v));
function interpretar(texto: string): PreviaSalva {
  const salva = JSON.parse(texto, (_, v) => (v && typeof v === 'object' && '__mapa' in v ? new Map(v.__mapa) : v)) as PreviaSalva;
  if (salva.resultado) salva.resultado.semanas = salva.resultado.semanas.map((d) => new Date(d));
  return salva;
}

/** Uma gravação de cada vez, na ordem em que foram pedidas; a leitura espera as pendentes. */
let fila: Promise<void> = Promise.resolve();

export async function lerPrevia(mes: string): Promise<PreviaSalva | null> {
  await fila;
  try {
    if (!emRascunho()) {
      const { data, error } = await tabela().select('dados').eq('mes', mes).maybeSingle();
      const linha = data as { dados: unknown } | null;
      if (!error && linha) return interpretar(JSON.stringify(linha.dados));
    }
    const local = localStorage.getItem(chave(mes));
    return local ? interpretar(local) : null;
  } catch {
    return null;
  }
}

/** Sem nada escolhido nem sorteado, apaga. `onFalha`: não chegou ao banco e ficou só neste computador. */
export function guardarPrevia(mes: string, p: PreviaSalva, onFalha: () => void): void {
  const vazia = !p.resultado && !p.reforco.size && !p.decisoes.size;
  const texto = escrever(p);
  fila = fila.then(async () => {
    try {
      if (!emRascunho()) {
        const { error } = vazia ? await tabela().delete().eq('mes', mes) : await tabela().upsert({ mes, dados: JSON.parse(texto), atualizado_em: new Date().toISOString() } as never);
        if (!error) return localStorage.removeItem(chave(mes));
        if (!vazia) onFalha();
      }
      if (vazia) localStorage.removeItem(chave(mes));
      else localStorage.setItem(chave(mes), texto);
    } catch {
      onFalha();
    }
  });
}
