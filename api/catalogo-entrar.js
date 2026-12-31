/**
 * Entrada do CATÁLOGO DO USUÁRIO da loja com o usuário e a senha do ERP (roda no servidor da Vercel).
 *   POST { usuario, senha } -> { passe, nome, cod, tabelas }     confere a senha
 *   POST { passe }          -> { passe, nome, cod, tabelas }     confere o cadastro e renova a validade
 * (tabelas = as liberadas, uma a uma: catalogo, revenda, revenda_pi, vendedor, vendedor_pi)
 *   GET ?indicado=código    -> { nome }  primeiro nome do vendedor do link compartilhado (público; 404 = código sem vendedor ativo)
 * 401 = sem acesso (o catálogo volta para a tela de entrada) · 5xx = falha do servidor (o catálogo não derruba ninguém)
 */
import { criarBanco, criarPasse, vendedorDoCodigo, vendedorDoPasse, vendedorDoUsuario } from './_sessao.js';

const DOMINIO = 'cearasementes.com';
const ORIGENS = ['https://www.cearasementes.com.br', 'https://cearasementes.com.br'];
const ORIGEM_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const TENTATIVAS = new Map(); // ip+usuário -> senhas erradas nos últimos 10 minutos (por instância; o Supabase tem o limite dele)

export default async function handler(req, res) {
  const origem = req.headers.origin || '';
  if (ORIGENS.includes(origem) || ORIGEM_LOCAL.test(origem)) res.setHeader('Access-Control-Allow-Origin', origem);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET' && req.query.indicado) {
    try {
      const v = await vendedorDoCodigo(criarBanco(), req.query.indicado);
      return v ? res.status(200).json({ nome: v.nome.split(/\s+/)[0] }) : res.status(404).json({ erro: 'Vendedor não encontrado.' });
    } catch (e) { console.error('catalogo-entrar indicado', e?.message); return res.status(502).json({ erro: 'Sem resposta.' }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  try {
    let quem;
    if (b.passe) quem = await vendedorDoPasse(criarBanco(), b.passe);
    else {
      const usuario = String(b.usuario || '').trim().toLowerCase().split('@')[0], senha = String(b.senha || '');
      if (!usuario || !senha) return res.status(400).json({ erro: 'Informe o usuário e a senha.' });
      const chave = `${String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()} ${usuario}`, agora = Date.now();
      const erradas = (TENTATIVAS.get(chave) || []).filter((t) => agora - t < 600000);
      if (erradas.length >= 8) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' });
      // cliente separado: depois do login ele passa a falar como o usuário, e o cadastro é lido com a chave do servidor
      const { data, error } = await criarBanco().auth.signInWithPassword({ email: `${usuario}@${DOMINIO}`, password: senha });
      if (error || !data?.user) {
        if (error?.status === 429) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' });
        if (!error?.status || error.status >= 500) throw new Error(error?.message || 'login sem resposta');
        TENTATIVAS.set(chave, [...erradas, agora]);
        return res.status(401).json({ erro: error.code === 'user_banned' ? 'Usuário bloqueado. Fale com o administrador.' : 'Usuário ou senha incorretos.' });
      }
      TENTATIVAS.delete(chave);
      quem = await vendedorDoUsuario(criarBanco(), data.user.id);
    }
    if (quem.recusa) return res.status(401).json({ erro: quem.recusa });
    return res.status(200).json({ passe: criarPasse(quem.id), nome: quem.nome, cod: quem.cod, tabelas: quem.tabelas, descontos: quem.descontos });
  } catch (e) {
    console.error('catalogo-entrar', e?.message);
    return res.status(502).json({ erro: 'Não consegui conferir o acesso agora. Tente de novo em instantes.' });
  }
}
