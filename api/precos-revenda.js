/**
 * Preços das revendas para o catálogo da loja (cearasementes.com.br) puxar sozinho do ERP360 (roda no servidor da Vercel).
 * SÓ LÊ: chama GET .../API/Ren9veCommerce/ProdutosAll (esse método NÃO marca "última integração", ao contrário do /Produtos).
 * O token de cada revenda fica nas variáveis de ambiente da Vercel e nunca vai pro navegador nem pra resposta.
 *
 * Uso:  GET /api/precos-revenda?tabela=revenda | revenda2 | revenda_pi   (opcional: &limite=5 para testar)
 * Variáveis na Vercel:
 *   ERP_URL            (opcional) padrão https://s25.elevor.cloud/CearaSementes/ERP360
 *   ERP_TOKEN_REVENDA, ERP_TOKEN_REVENDA2, ERP_TOKEN_REVENDA_PI   (token da integração tipo API de cada revenda, gerado no ERP)
 * Cada integração no ERP tem a SUA "Tabela de Preço": o campo Preco que a API devolve é o dessa tabela.
 */

const ERP_PADRAO = 'https://s25.elevor.cloud/CearaSementes/ERP360';
const TABELAS = { revenda: 'ERP_TOKEN_REVENDA', revenda2: 'ERP_TOKEN_REVENDA2', revenda_pi: 'ERP_TOKEN_REVENDA_PI' };
const ORIGENS = ['https://www.cearasementes.com.br', 'https://cearasementes.com.br'];
const ORIGEM_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/; // prévia do assistente (localhost:8080...)
const ultimoBom = {}; // reserva na memória: se o ERP cair, devolve o último resultado bom (marcado "obsoleto")

function liberar(req, res) {
  const origem = req.headers.origin || '';
  if (ORIGENS.includes(origem) || ORIGEM_LOCAL.test(origem)) res.setHeader('Access-Control-Allow-Origin', origem);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
}

async function pedirAoERP(base, token) {
  const url = `${base.replace(/\/+$/, '')}/API/Ren9veCommerce/ProdutosAll`;
  // o manual cita "Basic" no texto e "Bearer" na figura do ProdutosGruposECommerce: tenta Basic e, se der 401, Bearer
  for (const esquema of ['Basic', 'Bearer']) {
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json', Authorization: `${esquema} ${token}` }, signal: AbortSignal.timeout(25000) });
    const j = await r.json().catch(() => null);
    const codigo = j?.Codigo ?? r.status;
    if (codigo === 401 && esquema === 'Basic') continue;
    return { codigo, mensagem: j?.Mensagem, lista: Array.isArray(j?.Objeto) ? j.Objeto : [] };
  }
  return { codigo: 401, mensagem: 'Não autorizado', lista: [] };
}

export default async function handler(req, res) {
  liberar(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ erro: 'Método não permitido.' });

  const tabela = String(req.query.tabela || '').toLowerCase();
  const variavel = TABELAS[tabela];
  if (!variavel) return res.status(400).json({ erro: 'Use ?tabela=revenda, revenda2 ou revenda_pi.' });
  const token = process.env[variavel];
  if (!token) return res.status(500).json({ erro: `Falta configurar ${variavel} na Vercel (e publicar de novo).` });

  const limite = Math.max(0, parseInt(String(req.query.limite || '0'), 10) || 0);
  try {
    const r = await pedirAoERP(process.env.ERP_URL || ERP_PADRAO, token);
    if (r.codigo !== 200) throw new Error(`ERP respondeu ${r.codigo} ${r.mensagem || ''}`.trim());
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
      }));
    if (limite) itens = itens.slice(0, limite);
    const corpo = { tabela, geradoEm: new Date().toISOString(), total: itens.length, itens };
    if (!limite) ultimoBom[tabela] = corpo;
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(corpo);
  } catch (e) {
    console.error('precos-revenda', tabela, e?.message);
    if (ultimoBom[tabela]) {
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(200).json({ ...ultimoBom[tabela], obsoleto: true });
    }
    return res.status(502).json({ erro: 'Não consegui ler os preços do ERP agora.' });
  }
}
