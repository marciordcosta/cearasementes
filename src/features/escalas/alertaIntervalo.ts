/** Som no computador quando um intervalo está acabando. Só toca com o sistema aberto naquele PC. */
import { useEffect, useRef, useState } from 'react';
import { paraISO } from './calculations';
import { situacaoDoIntervalo } from './intervalo';
import type { ContextoEscala, Funcionario } from './types';

const CHAVE = 'escalas.somIntervalo';

let audio: AudioContext | null = null;

/** O navegador só deixa tocar depois que alguém clica na página: o primeiro clique já libera. */
function liberarSom(): AudioContext | null {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    return null;
  }
  return audio;
}

export function tocar(vezes: number) {
  const a = liberarSom();
  if (!a) return;
  for (let i = 0; i < vezes; i++) {
    const inicio = a.currentTime + i * 0.35;
    const nota = a.createOscillator();
    const volume = a.createGain();
    nota.frequency.value = 880;
    volume.gain.setValueAtTime(0.25, inicio);
    volume.gain.exponentialRampToValueAtTime(0.001, inicio + 0.25);
    nota.connect(volume).connect(a.destination);
    nota.start(inicio);
    nota.stop(inicio + 0.25);
  }
}

/** Liga/desliga o som neste computador (vale só pra ele). */
export function useSomDoIntervalo() {
  const [ligado, setLigado] = useState(() => localStorage.getItem(CHAVE) !== '0');
  function alternar() {
    localStorage.setItem(CHAVE, ligado ? '0' : '1');
    setLigado(!ligado);
    if (!ligado) tocar(1);
  }
  return [ligado, alternar] as const;
}

/** Avisa quando falta 1 minuto e quando o tempo acaba, uma vez cada por período. */
export function useAlertaDeIntervalo(funcionarios: Funcionario[], ctx: ContextoEscala, ligado: boolean, onAviso: (texto: string) => void) {
  const dados = useRef({ funcionarios, ctx, ligado, onAviso });
  dados.current = { funcionarios, ctx, ligado, onAviso };
  const avisados = useRef(new Set<string>());

  useEffect(() => {
    const destravar = () => void liberarSom();
    window.addEventListener('pointerdown', destravar, { once: true });
    const id = window.setInterval(() => {
      const { funcionarios, ctx, ligado, onAviso } = dados.current;
      const agora = new Date();
      const hoje = paraISO(agora);
      for (const f of funcionarios) {
        const s = situacaoDoIntervalo(f, hoje, ctx, agora);
        if (!s.rodando) continue;
        // Quem abre a página muito depois do fim não é avisado de coisa velha.
        const etapa = s.restanteSeg <= 0 ? (s.restanteSeg > -120 ? 'fim' : null) : s.restanteSeg <= 60 ? 'minuto' : null;
        if (!etapa) continue;
        const chave = `${f.id}|${s.periodos.at(-1)?.inicio}|${etapa}`;
        if (avisados.current.has(chave)) continue;
        avisados.current.add(chave);
        if (!ligado) continue;
        tocar(etapa === 'fim' ? 4 : 2);
        onAviso(etapa === 'fim' ? `O intervalo de ${f.nome} terminou.` : `Falta 1 minuto do intervalo de ${f.nome}.`);
      }
    }, 1000);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pointerdown', destravar);
    };
  }, []);
}
