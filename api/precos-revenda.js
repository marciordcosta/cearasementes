/**
 * Preços das revendas para o catálogo da loja (cearasementes.com.br) puxar sozinho do ERP360 (roda no servidor da Vercel).
 * SÓ LÊ: chama GET .../API/Ren9veCommerce/ProdutosAll (esse método NÃO marca "última integração", ao contrário do /Produtos).
 * O token de cada revenda fica nas variáveis de ambiente da Vercel e nunca vai pro navegador nem pra resposta.
 *
 * Uso:  GET /api/precos-revenda?tabela=revenda | vendedor | revenda_pi   (opcional: &limite=5 para testar)
 * Variáveis na Vercel:
 *   ERP_URL            (opcional) padrão https://s25.elevor.cloud/CearaSementes/ERP360
 *   ERP_TOKEN_REVENDA, ERP_TOKEN_VENDEDOR, ERP_TOKEN_REVENDA_PI   (token da integração tipo API de cada revenda, gerado no ERP)
 * Cada integração no ERP tem a SUA "Tabela de Preço": o campo Preco que a API devolve é o dessa tabela.
 * Tabela do vendedor (vendedor, vendedor_pi): só com login. POST { tabela, passe } do catálogo do usuário (api/catalogo-entrar.js); 401 = entrar de novo, 403 = tabela não liberada.
 */
import { criarBanco, podeTabela, tabelaFechada, vendedorDoPasse } from './_sessao.js';

const ERP_PADRAO = 'https://s25.elevor.cloud/CearaSementes/ERP360';
const TABELAS = { revenda: 'ERP_TOKEN_REVENDA', vendedor: 'ERP_TOKEN_VENDEDOR', vendedor_pi: 'ERP_TOKEN_VENDEDOR_PI', revenda_pi: 'ERP_TOKEN_REVENDA_PI', catalogo: 'ERP_TOKEN_CATALOGO', catalogo_pi: 'ERP_TOKEN_CATALOGO_PI' }; // (18/12) catalogo = catálogo padrão (tabela do balcão)
const ORIGENS = ['https://www.cearasementes.com.br', 'https://cearasementes.com.br'];
const ORIGEM_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/; // prévia do assistente (localhost:8080...)

const GUARDADO = new Map(); // tabela do vendedor -> { t, corpo }: os mesmos 5 minutos das outras, na memória do servidor

function liberar(req, res) {
  const origem = req.headers.origin || '';
  if (ORIGENS.includes(origem) || ORIGEM_LOCAL.test(origem)) res.setHeader('Access-Control-Allow-Origin', origem);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function pedirAoERP(base, token, metodo = 'ProdutosAll') {
  const url = `${base.replace(/\/+$/, '')}/API/Ren9veCommerce/${metodo}`;
  // o manual cita "Basic" no texto e "Bearer" na figura do ProdutosGruposECommerce: tenta Basic e, se der 401, Bearer
  for (const esquema of ['Basic', 'Bearer']) {
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json', Authorization: `${esquema} ${token}` }, signal: AbortSignal.timeout(25000) });
    // (18/12) o ERP às vezes manda acentos em Windows-1252 (ex.: VERDÃO virava VERD�O): lê os bytes e, se não for UTF-8 válido, decodifica como Windows-1252
    const buf = await r.arrayBuffer();
    let txt = new TextDecoder('utf-8').decode(buf);
    if (txt.includes('\uFFFD')) { try { txt = new TextDecoder('windows-1252').decode(buf); } catch (e) {} }
    let j = null; try { j = JSON.parse(txt); } catch (e) {}
    const codigo = j?.Codigo ?? r.status;
    if (codigo === 401 && esquema === 'Basic') continue;
    return { codigo, mensagem: j?.Mensagem, lista: Array.isArray(j?.Objeto) ? j.Objeto : [] };
  }
  return { codigo: 401, mensagem: 'Não autorizado', lista: [] };
}

export default async function handler(req, res) {
  liberar(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });

  const b = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
  const tabela = String(b.tabela || req.query.tabela || '').toLowerCase();
  const variavel = TABELAS[tabela];
  if (!variavel) return res.status(400).json({ erro: 'Use ?tabela=revenda, revenda_pi, vendedor, vendedor_pi, catalogo ou catalogo_pi.' });
  const token = process.env[variavel] || (tabela === 'catalogo_pi' ? process.env.ERP_TOKEN_CATALOGO : ''); // (21/12) catálogo Padrão fora do estado: a MESMA tabela (só não calcula frete)
  if (!token) return res.status(500).json({ erro: `Falta configurar ${variavel} na Vercel (e publicar de novo).` });

  const fechada = tabelaFechada(tabela);
  if (fechada) {
    res.setHeader('Cache-Control', 'no-store'); // nunca no cache público da Vercel
    let quem;
    try { quem = await vendedorDoPasse(criarBanco(), b.passe); }
    catch (e) { console.error('precos-revenda passe', e?.message); return res.status(502).json({ erro: 'Não consegui conferir o seu acesso agora. Tente de novo em instantes.' }); }
    if (quem.recusa) return res.status(401).json({ erro: quem.recusa, entrar: true });
    if (!podeTabela(quem, tabela)) return res.status(403).json({ erro: 'Esta tabela não está liberada para o seu usuário.' });
    const g = GUARDADO.get(tabela);
    if (g && Date.now() - g.t < 300000 && !req.query.campos && !req.query.limite) return res.status(200).json(g.corpo);
  }

  const limite = Math.max(0, parseInt(String(req.query.limite || '0'), 10) || 0);
  try {
    const r = await pedirAoERP(process.env.ERP_URL || ERP_PADRAO, token);
    if (r.codigo !== 200) throw new Error(`ERP respondeu ${r.codigo} ${r.mensagem || ''}`.trim());
    // (18/12) teste só de leitura: ?campos=1 mostra os NOMES dos campos que o ERP manda (e quantos produtos têm cada um preenchido). Não mostra token nem preços.
    if (req.query.campos) {
      const cont = {}; const exemplo = {};
      for (const p of r.lista) for (const [k, v] of Object.entries(p)) { if (v !== null && v !== '' && v !== 0 && v !== false) { cont[k] = (cont[k] || 0) + 1; if (exemplo[k] === undefined && /marca|fabric|fornec|fantasia|grupo|categoria/i.test(k)) exemplo[k] = v; } }
      return res.status(200).json({ total: r.lista.length, camposPreenchidos: cont, exemplosMarcaGrupo: exemplo });
    }
    let itens = r.lista
      .filter((p) => p.Ativo !== false)
      .map((p) => ({
        cod: p.Cod,
        nome: String(p.Descricao || '').trim(),
        preco: Number(p.Preco) || 0,
        promocao: Number(p.PrecoPromocao) || 0,
        avista: Number(p.PrecoAvista) || 0,
        estoque: Number(p.Estoque) || 0,
        un: p.UnidadeMedida || '',
        ean: p.cEAN || '',
        peso: Number(p.PesoBruto) || 0, // (18/12) peso (kg) do cadastro no ERP: base do frete por peso
        marca: String(p.Marca || '').trim(), // (18/12) marca/fornecedor cadastrada no ERP (aparece discreta no canto do produto no catálogo)
        grupo: p.CodProdutosGrupos ?? null, // (18/12) grupo do produto no ERP (para as seções do catálogo)
      }));
    // (18/12) nomes dos grupos (só leitura). Se falhar, os preços seguem normalmente, só sem grupos.
    let grupos = []; // nomes dos grupos (só funciona se o suporte do ERP vincular os grupos à integração; senão o ERP responde 400 e a lista fica vazia: o catálogo usa catalogoGrupos)
    try {
      const g = await pedirAoERP(process.env.ERP_URL || ERP_PADRAO, token, 'ProdutosGruposECommerce');
      if (g.codigo === 200) grupos = g.lista.map((x) => ({ cod: x.Cod ?? x.Codigo ?? x.CodProdutosGrupos, nome: String(x.Descricao ?? x.Nome ?? x.Grupo ?? '').trim(), pai: x.CodPai ?? x.CodGrupoPai ?? null })).filter((x) => x.cod != null);
    } catch (e) { console.error('precos-revenda grupos', e?.message); }
    if (limite) itens = itens.slice(0, limite);
    const corpo = { tabela, geradoEm: new Date().toISOString(), total: itens.length, grupos, itens };
    // 5 minutos: a tabela de preço muda e o preço velho não pode ficar no ar (sem "stale-while-revalidate")
    if (fechada) { if (!limite) GUARDADO.set(tabela, { t: Date.now(), corpo }); }
    else res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(200).json(corpo);
  } catch (e) {
    // ERP fora do ar: erro de verdade (a página mostra o aviso); NUNCA devolve o último preço guardado
    console.error('precos-revenda', tabela, e?.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ erro: 'Não consegui ler os preços do ERP agora.' });
  }
}
