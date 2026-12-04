/**
 * Modo rascunho: as telas de Escalas gravam só no navegador deste PC (localStorage), sem tocar no banco real.
 * Existe apenas rodando local (npm run dev) — a versão publicada sempre usa o banco.
 */
export const RASCUNHO_DISPONIVEL = import.meta.env.DEV;

const CHAVE_MODO = 'escalas.modo';

const CHAVE_SEM_LOGIN = 'escalas.semLogin';

/**
 * Prévia local sem login (o Google devolve pro site publicado quando o endereço do PC não está liberado no
 * Supabase). Sem sessão o banco não entrega nem aceita nada; só o rascunho funciona.
 */
export function previaSemLogin(): boolean {
  return RASCUNHO_DISPONIVEL && localStorage.getItem(CHAVE_SEM_LOGIN) === '1';
}

export function entrarSemLogin(): void {
  localStorage.setItem(CHAVE_SEM_LOGIN, '1');
  definirRascunho(true);
}

export function emRascunho(): boolean {
  return RASCUNHO_DISPONIVEL && localStorage.getItem(CHAVE_MODO) !== 'banco';
}

export function definirRascunho(ativo: boolean): void {
  localStorage.setItem(CHAVE_MODO, ativo ? 'rascunho' : 'banco');
}
