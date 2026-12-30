/**
 * Sessão do CATÁLOGO DO USUÁRIO da loja (não é rota: o "_" tira da Vercel). O catálogo entra com o usuário e a senha do ERP
 * e guarda no aparelho um passe assinado aqui; a cada uso o cadastro é lido de novo, então bloquear, tirar a permissão
 * ou trocar a senha corta o acesso na hora.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const MODULO = '/vendas';
const TABELAS = ['catalogo', 'revenda', 'vendedor'];
const VALIDADE = 60 * 24 * 3600 * 1000; // 60 dias sem usar

export function criarBanco() {
  const url = process.env.VITE_SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error('Falta configurar SUPABASE_SERVICE_ROLE_KEY na Vercel.');
  return createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}

const assinar = (texto) => createHmac('sha256', `catalogo-vendas:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).update(texto).digest('base64url');

export function criarPasse(id) {
  const corpo = Buffer.from(JSON.stringify({ id, em: Date.now() })).toString('base64url');
  return `${corpo}.${assinar(corpo)}`;
}

function lerPasse(passe) {
  const [corpo, assinatura] = String(passe || '').split('.');
  if (!corpo || !assinatura) return null;
  const certa = Buffer.from(assinar(corpo)), veio = Buffer.from(assinatura);
  if (certa.length !== veio.length || !timingSafeEqual(certa, veio)) return null;
  const p = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
  return Date.now() - p.em < VALIDADE ? p : null;
}

/** Cadastro de quem pode vender: { id, nome, cod, tabelas } ou { recusa: motivo }. Erro do banco sobe como exceção (não é recusa). */
export async function vendedorDoUsuario(banco, id, desde = null) {
  const { data: u, error } = await banco.from('usuarios').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!u || u.bloqueado || !u.modulos.includes(MODULO)) return { recusa: 'Seu usuário não tem acesso ao catálogo de vendas. Fale com o administrador.' };
  if (desde && u.sessao_desde && desde < Date.parse(u.sessao_desde)) return { recusa: 'A senha foi trocada. Entre de novo.' };
  if (!(u.codigo_vendedor > 0)) return { recusa: 'Falta o código de vendedor no seu cadastro. Fale com o administrador.' };
  const tabelas = TABELAS.filter((t) => (u.tabelas || []).includes(t));
  if (!tabelas.length) return { recusa: 'Nenhuma tabela foi liberada para o seu usuário. Fale com o administrador.' };
  let nome = '';
  if (u.funcionario_id) {
    const f = await banco.from('escala_funcionarios').select('nome').eq('id', u.funcionario_id).maybeSingle();
    nome = String(f.data?.nome || '').trim();
  }
  return { id: u.id, nome: nome || u.usuario, cod: u.codigo_vendedor, tabelas, somenteLocal: !!u.somente_local }; // somenteLocal: só entrega no estado (o catálogo mostra o estado e não deixa trocar)
}

/** A tabela do vendedor só abre com login; as outras são públicas (/pagina/catalogo e /pagina/revenda). */
export const tabelaFechada = (tabela) => /^vendedor/.test(tabela);
/** 'revenda_pi' (fora do estado) segue a permissão de 'revenda'; usuário só do estado e a tabela do vendedor (sempre só no estado, por ora) não usam as tabelas '_pi'. */
export const podeTabela = (quem, tabela) => quem.tabelas.includes(tabela.replace(/_pi$/, '')) && !(/_pi$/.test(tabela) && (quem.somenteLocal || /^vendedor/.test(tabela)));

export async function vendedorDoPasse(banco, passe) {
  const p = lerPasse(passe);
  return p ? vendedorDoUsuario(banco, p.id, p.em) : { recusa: 'Entre com o seu usuário e senha.' };
}
