/**
 * Cria, altera, bloqueia e apaga usuários (roda no servidor da Vercel). Usa a chave secreta do Supabase, que nunca vai
 * pro navegador: SUPABASE_SERVICE_ROLE_KEY nas variáveis de ambiente. Só atende o administrador.
 */
import { createClient } from '@supabase/supabase-js';

const ADMIN = 'marciordcosta@gmail.com';
const DOMINIO = 'cearasementes.com';
const NOME_VALIDO = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/;
const MODULOS = ['/escalas', '/precificacao', '/fretes', '/arquivos', '/conciliacao', '/', '/uploads', '/vendas'];
const TABELAS = ['catalogo', 'revenda', 'revenda_pi', 'vendedor', 'vendedor_pi']; // uma por token do ERP; '_pi' = fora do estado

class Recusa extends Error {}

function conferir({ error }) {
  if (!error) return;
  if (error.code === '23505' || /already (been )?registered/i.test(error.message)) throw new Recusa('Esse nome de usuário ou funcionário já está em uso.');
  throw new Recusa(error.message);
}

function cadastro({ usuario, funcionarioId, modulos, admin, codigoVendedor, tabelas, descontos }) {
  if (typeof usuario !== 'string' || usuario.length < 3 || !NOME_VALIDO.test(usuario)) throw new Recusa('Nome de usuário inválido.');
  if (!Array.isArray(modulos) || !modulos.length || modulos.some((m) => !MODULOS.includes(m))) throw new Recusa('Marque pelo menos um módulo.');
  const codigo = Number(codigoVendedor) || null;
  if (codigo !== null && !(Number.isInteger(codigo) && codigo > 0 && codigo < 1e6)) throw new Recusa('Código de vendedor inválido.');
  if (modulos.includes('/vendas') && !codigo) throw new Recusa('Informe o código de vendedor, pra ele usar o Catálogo de vendas.');
  const liberadas = modulos.includes('/vendas') && Array.isArray(tabelas) ? TABELAS.filter((t) => tabelas.includes(t)) : [];
  if (modulos.includes('/vendas') && !liberadas.length) throw new Recusa('Marque pelo menos uma tabela do Catálogo de vendas.');
  // null = não altera valores no catálogo · objeto = pode (acréscimo até 50%), com o desconto máximo (%) de cada tabela liberada (tabela fora do objeto = sem desconto)
  let limites = null;
  if (modulos.includes('/vendas') && descontos && typeof descontos === 'object') {
    limites = {};
    for (const t of liberadas) {
      const n = Math.round((Number(descontos[t]) || 0) * 100) / 100;
      if (!(n >= 0 && n <= 90)) throw new Recusa('O limite de desconto precisa ficar entre 0% e 90%.');
      if (n > 0) limites[t] = n;
    }
  }
  return { usuario, funcionario_id: funcionarioId || null, modulos, admin: !!admin && modulos.includes('/escalas'), codigo_vendedor: codigo, tabelas: liberadas, descontos: limites };
}

function senhaValida(senha) {
  if (typeof senha !== 'string' || senha.length < 6) throw new Recusa('A senha precisa de pelo menos 6 caracteres.');
  return senha;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const url = process.env.VITE_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return res.status(500).json({ erro: 'Falta configurar SUPABASE_SERVICE_ROLE_KEY na Vercel (e publicar de novo).' });

  const banco = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const { data: quem } = await banco.auth.getUser(token);
  if (quem?.user?.email?.toLowerCase() !== ADMIN) return res.status(403).json({ erro: 'Só o administrador gerencia usuários.' });

  try {
    const { acao, id, ...dados } = req.body ?? {};
    if (acao === 'criar') {
      const linha = cadastro(dados);
      const novo = await banco.auth.admin.createUser({ email: `${linha.usuario}@${DOMINIO}`, password: senhaValida(dados.senha), email_confirm: true });
      conferir(novo);
      const gravado = await banco.from('usuarios').insert({ id: novo.data.user.id, ...linha });
      if (gravado.error) await banco.auth.admin.deleteUser(novo.data.user.id);
      conferir(gravado);
      return res.status(200).json({ ok: true });
    }

    // As demais ações só valem pra quem está na tabela de usuários (nunca a conta do administrador).
    const { data: atual } = await banco.from('usuarios').select('*').eq('id', id).maybeSingle();
    if (!atual) throw new Recusa('Usuário não encontrado.');
    if (acao === 'alterar') {
      const linha = cadastro(dados);
      if (linha.usuario !== atual.usuario) conferir(await banco.auth.admin.updateUserById(id, { email: `${linha.usuario}@${DOMINIO}`, email_confirm: true }));
      conferir(await banco.from('usuarios').update(linha).eq('id', id));
    } else if (acao === 'senha') {
      conferir(await banco.auth.admin.updateUserById(id, { password: senhaValida(dados.senha) }));
      conferir(await banco.from('usuarios').update({ sessao_desde: new Date().toISOString() }).eq('id', id)); // o catálogo de vendas pede a senha nova
    } else if (acao === 'bloquear') {
      conferir(await banco.auth.admin.updateUserById(id, { ban_duration: dados.bloqueado ? '876000h' : 'none' }));
      conferir(await banco.from('usuarios').update({ bloqueado: !!dados.bloqueado }).eq('id', id));
    } else if (acao === 'apagar') {
      conferir(await banco.auth.admin.deleteUser(id));
    } else throw new Recusa('Ação desconhecida.');
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(e instanceof Recusa ? 400 : 500).json({ erro: e.message });
  }
}
