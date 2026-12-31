/**
 * Tipos e regras dos usuários, e a cópia de rascunho deste PC (localStorage) pra testar a visão de cada um.
 * No banco ver banco.ts; a senha só existe no Supabase Auth.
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
  { path: '/vendas', nome: 'Catálogo de vendas' },
];

/** Tabelas de preço do Catálogo de vendas (loja). */
export const TABELAS_CATALOGO = [
  { chave: 'catalogo', nome: 'Padrão' },
  { chave: 'revenda', nome: 'Revenda CE' },
  { chave: 'revenda_pi', nome: 'Revenda PI' },
  { chave: 'vendedor', nome: 'Vendedor CE' },
  { chave: 'vendedor_pi', nome: 'Vendedor PI' },
];

export interface UsuarioSistema {
  id: string;
  usuario: string;
  funcionarioId: string | null;
  modulos: string[];
  bloqueado: boolean;
  /** Administrador das Escalas: opera tudo, menos as configurações. */
  admin?: boolean;
  /** Código do funcionário no ERP360: vai como vendedor nos pedidos do Catálogo de vendas (loja). */
  codigoVendedor?: number | null;
  /** Tabelas do Catálogo de vendas liberadas (ver TABELAS_CATALOGO). */
  tabelas?: string[];
  /** Catálogo de vendas: `null` = não altera valores; senão o desconto máximo (%) por tabela (acréscimo até 50%). */
  descontos?: Record<string, number> | null;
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
export function problemaDoNome(nome: string): string | null {
  if (!/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(nome) || nome.length < 3 || nome.includes('..'))
    return 'Use pelo menos 3 caracteres: letras sem acento, números, ponto, hífen ou _.';
  return null;
}

export function salvarUsuario(dados: Omit<UsuarioSistema, 'id'>, id: string | null): void {
  const lista = ler();
  gravar(CHAVE, JSON.stringify(id ? lista.map((u) => (u.id === id ? { ...dados, id } : u)) : [...lista, { ...dados, id: crypto.randomUUID() }]));
}

export function apagarUsuario(id: string): void {
  gravar(CHAVE, JSON.stringify(ler().filter((u) => u.id !== id)));
}
