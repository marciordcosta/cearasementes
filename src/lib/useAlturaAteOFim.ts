import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Altura que sobra do topo do elemento até o fim da área visível da página, pra grade rolar por dentro sem a página
 * rolar. `reserva` é o que ainda vem embaixo dele. Indefinida fora da área principal.
 */
export function useAlturaAteOFim(ref: RefObject<HTMLElement | null>, reserva: number, ativo = true): number | undefined {
  const [altura, setAltura] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current;
    const main = el?.closest('main');
    if (!ativo || !el || !main) return;
    const medir = () => {
      const topo = el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      // Em tela muito baixa a grade não encolhe além disso.
      setAltura(Math.max(280, Math.floor(main.clientHeight - topo - reserva)));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(main);
    if (main.firstElementChild) observador.observe(main.firstElementChild);
    return () => observador.disconnect();
  }, [ref, reserva, ativo]);
  return ativo ? altura : undefined;
}
