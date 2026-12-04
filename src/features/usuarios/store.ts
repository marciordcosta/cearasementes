/**
 * Usuários do sistema — por enquanto só no rascunho deste PC (localStorage), pra testar a tela e a visão de cada um.
 * A senha NÃO é guardada aqui: quando for pro banco, quem a guarda (criptografada) é o Supabase Auth.
 */
import { useMemo, useSyncExternalStore } from 'react';

export const DOMINIO_USUARIOS = 'cearasementes.com';

export const MODULOS = [
  { path: '/escalas', nome: 'Escalas' },
  { path: '/precificacao', nome: 'Precificação' },
  { path: '/fretes', nome: 'Fretes' },
  { path: '/arquivos', nome: 'Arquivos' },
  { path: '/conciliacao', nome: 'Conciliação' },
  { path: '/', nome: 'Painel BI' },
  { path: '/uploads', nome: 'Uploads' },
];

export interface UsuarioSistema {
  id: string;
  usuario: string;
  funcionarioId: string | null;
  modulos: string[];
  bloqueado: boolean;
}

const CHAVE = 'usuarios.rascunho.v1';
const CHAVE_VER = 'usuarios.verComo';
const ouvintes = new Set<() => void>();

function assinar(avisar: () => void) {
  ouvintes.add(avisar);
  window.addEventListener('storage', avisar);
  return () => {
    ouvintes.delete(avisar);
    window.removeEventListener('storage', avisar);
  };
}

function gravar(chave: string, valor: string) {
  localStorage.setItem(chave, valor);
  ouvintes.forEach((avisar) => avisar());
}

const interpretar = (texto: string): UsuarioSistema[] => (texto ? (JSON.parse(texto) as UsuarioSistema[]) : []);
const ler = () => interpretar(localStorage.getItem(CHAVE) ?? '');

export function useUsuarios(): UsuarioSistema[] {
  const texto = useSyncExternalStore(assinar, () => localStorage.getItem(CHAVE) ?? '');
  return useMemo(() => interpretar(texto), [texto]);
}

/** Usuário cuja visão está sendo testada; `null` = administrador. */
export function useVerComo(): UsuarioSistema | null {
  const usuarios = useUsuarios();
  const id = useSyncExternalStore(assinar, () => localStorage.getItem(CHAVE_VER) ?? '');
  return usuarios.find((u) => u.id === id && !u.bloqueado) ?? null;
}

export function definirVerComo(id: string): void {
  gravar(CHAVE_VER, id);
}

/** Nome de usuário em minúsculas e sem espaços; devolve o motivo quando não serve. */
export function problemaDoNome(nome: string, id: string | null): string | null {
  if (!/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(nome) || nome.length < 3 || nome.includes('..'))
    return 'Use pelo menos 3 caracteres: letras sem acento, números, ponto, hífen ou _.';
  return ler().some((u) => u.usuario === nome && u.id !== id) ? 'Já existe um usuário com esse nome.' : null;
}

export function salvarUsuario(dados: Omit<UsuarioSistema, 'id'>, id: string | null): void {
  const lista = ler();
  gravar(CHAVE, JSON.stringify(id ? lista.map((u) => (u.id === id ? { ...dados, id } : u)) : [...lista, { ...dados, id: crypto.randomUUID() }]));
}

export function apagarUsuario(id: string): void {
  gravar(CHAVE, JSON.stringify(ler().filter((u) => u.id !== id)));
}
