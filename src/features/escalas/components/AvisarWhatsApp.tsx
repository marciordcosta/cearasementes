import { useState } from 'react';
import { linkWhatsApp } from '../intervalo';
import type { Funcionario } from '../types';

export interface Aviso {
  funcionario: Funcionario;
  /** Frase sem o nome nem o link, que entram aqui. */
  texto: string;
}

/** Depois de uma mudança: um botão por pessoa, que abre a conversa dela com a mensagem pronta. */
export function AvisarWhatsApp({ avisos, onFechar }: { avisos: Aviso[]; onFechar: () => void }) {
  const [abertos, setAbertos] = useState<string[]>([]);
  return (
    <div data-avisar className="fixed bottom-4 right-4 z-40 max-w-[calc(100vw-2rem)] rounded-lg border border-good/40 bg-[var(--color-surface)] p-3 text-sm text-[var(--color-text)] shadow-lg">
      <div className="mb-2 flex items-center justify-between gap-6">
        <strong>Avisar no WhatsApp</strong>
        <button type="button" onClick={onFechar} className="text-xs font-semibold text-[var(--color-text-soft)] hover:underline">
          Fechar
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {avisos.map(({ funcionario, texto }) => {
          const mensagem = `${funcionario.nome.trim().split(/\s+/)[0]}, ${texto} Veja sua escala: ${window.location.origin}`;
          // Sem telefone no cadastro, o WhatsApp abre pra você escolher o contato.
          const link = linkWhatsApp(funcionario.telefone, mensagem);
          return (
            <a
              key={funcionario.id}
              href={link ?? `https://wa.me/?text=${encodeURIComponent(mensagem)}`}
              target="_blank"
              rel="noreferrer"
              title={mensagem}
              onClick={() => setAbertos((a) => [...a, funcionario.id])}
              className="rounded-md bg-good-soft px-3 py-1.5 font-semibold text-good hover:brightness-95"
            >
              {abertos.includes(funcionario.id) ? '✓ ' : ''}
              {funcionario.nome}
              {link ? '' : ' (sem telefone)'}
            </a>
          );
        })}
      </div>
    </div>
  );
}
