import { useEffect, useState } from 'react';

/** Hora atual, renovada a cada segundo enquanto `ativo` (pra desenhar cronômetro em andamento). */
export function useAgora(ativo: boolean): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    if (!ativo) return;
    setAgora(new Date());
    const id = window.setInterval(() => setAgora(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [ativo]);
  // Parado, vale a hora do desenho (um registro recém-gravado não pode ficar "no futuro").
  return ativo ? new Date(Math.max(agora.getTime(), Date.now())) : new Date();
}
