import { useEffect, useRef, useState } from 'react';

/**
 * Observação do dia, em qualquer data (inclusive futura). Fica visível pra equipe.
 * É só informação: não muda horas, não abona nem impede desconto.
 * Salva sozinha ao sair da caixa ou fechar a janela; apagar o texto remove.
 */
export function Observacao({ rotulo, inicial, onSalvar }: { rotulo: string; inicial: string; onSalvar: (texto: string) => void }) {
  const [texto, setTexto] = useState(inicial);
  const atual = useRef(texto);
  const enviado = useRef(inicial);
  const gravar = useRef(onSalvar);
  atual.current = texto;
  gravar.current = onSalvar;

  function salvar() {
    const novo = atual.current.trim();
    if (novo === enviado.current) return;
    enviado.current = novo;
    gravar.current(novo);
  }

  // Fechar com Esc não tira o foco da caixa antes: salva também ao desmontar.
  useEffect(() => () => salvar(), []);

  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">{rotulo}</span>
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={salvar} rows={2} className="w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]" />
    </label>
  );
}
