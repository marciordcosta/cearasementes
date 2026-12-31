/** Usuários de verdade: a lista vem da tabela; criar e alterar passam pelo servidor (api/usuarios.js). */
import { supabase } from '@/lib/supabase';
import type { UsuarioSistema } from './store';

interface Linha {
  id: string;
  usuario: string;
  funcionario_id: string | null;
  modulos: string[];
  bloqueado: boolean;
  admin?: boolean;
  codigo_vendedor?: number | null;
  tabelas?: string[];
  descontos?: Record<string, number> | null;
}

const daLinha = (l: Linha): UsuarioSistema => ({ id: l.id, usuario: l.usuario, funcionarioId: l.funcionario_id, modulos: l.modulos, bloqueado: l.bloqueado, admin: !!l.admin, codigoVendedor: l.codigo_vendedor ?? null, tabelas: l.tabelas ?? [], descontos: l.descontos ?? null });

export async function fetchUsuarios(): Promise<UsuarioSistema[]> {
  const { data, error } = await supabase.from('usuarios').select('*').order('usuario');
  if (error) throw error;
  return (data as Linha[]).map(daLinha);
}

export async function fetchMeuCadastro(id: string): Promise<UsuarioSistema | null> {
  const { data, error } = await supabase.from('usuarios').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? daLinha(data as Linha) : null;
}

export async function noServidor(acao: 'criar' | 'alterar' | 'senha' | 'bloquear' | 'apagar', dados: Record<string, unknown>): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const resposta = await fetch('/api/usuarios', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify({ acao, ...dados }),
  });
  if (resposta.ok) return;
  const corpo = (await resposta.json().catch(() => null)) as { erro?: string } | null;
  throw new Error(corpo?.erro ?? 'O servidor de usuários não respondeu.');
}
