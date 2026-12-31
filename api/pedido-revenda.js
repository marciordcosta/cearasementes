/**
 * Envio do PEDIDO dos catálogos de revenda para o ERP360 (roda no servidor da Vercel).
 * POST .../API/Ren9veCommerce/Pedidos com o token da MESMA integração da tabela (revenda, vendedor...): o ERP usa a
 * configuração dessa integração (empresa, tabela, vendedor, natureza, status, "Integra com: Pedido/Pré-venda").
 *
 * Uso:  POST /api/pedido-revenda   (JSON)
 *   { tabela: 'revenda'|'revenda_pi'|'vendedor'|'vendedor_pi'|'catalogo'|'catalogo_pi', itens: [{ cod: 2, q: 1 }], nome, cpf, obs, entrega, frete (texto), valorFrete (número) }
 *   frete: calculado na página (peso x valor do kg, frete mínimo) · vai em ValorFrete com TipoFrete EMITENTE (a loja entrega) · fora do estado = 0 (a combinar)
 *   ?simular=1  -> só monta e devolve o pedido (lê os preços, NÃO envia ao ERP)
 * Segurança: o PREÇO vem sempre do ERP (tabela do token); do navegador só entra o valor alterado (desconto ou acréscimo) por quem tem "Desconto e acréscimo", e dentro do limite dele.
 * Cliente: CPF/CNPJ válido -> o ERP procura o cliente com esse documento; se não achar (erro), reenvia no cliente padrão.
 * Variáveis na Vercel: os mesmos ERP_TOKEN_* do precos-revenda · ERP_CLIENTE_PADRAO (opcional, padrão 1 = Consumidor) ·
 *   ERP_STATUS_PEDIDO (opcional, padrão 5 = Orçamento; o ERP exige o status no pedido).
 * Catálogo do usuário: manda catalogoUsuario: true e o passe da entrada (api/catalogo-entrar.js); sem passe válido = 401. O vendedor é o do
 * cadastro de quem entrou, nunca o do navegador, e só valem as tabelas liberadas para ele. A tabela do vendedor só existe com passe.
 * Catálogo e revenda sem passe (páginas abertas): sem código de cliente · vendedor só se veio pelo link dele (indicacao: código; conferido no cadastro).
 */
import { criarBanco, podeTabela, tabelaFechada, vendedorDoCodigo, vendedorDoPasse } from './_sessao.js';

const ERP_PADRAO = 'https://s25.elevor.cloud/CearaSementes/ERP360';
const TABELAS = { revenda: 'ERP_TOKEN_REVENDA', vendedor: 'ERP_TOKEN_VENDEDOR', vendedor_pi: 'ERP_TOKEN_VENDEDOR_PI', revenda_pi: 'ERP_TOKEN_REVENDA_PI', catalogo: 'ERP_TOKEN_CATALOGO', catalogo_pi: 'ERP_TOKEN_CATALOGO_PI' }; // (18/12) catalogo = catálogo padrão (tabela do balcão)
const ORIGENS = ['https://www.cearasementes.com.br', 'https://cearasementes.com.br'];
const ORIGEM_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
// STATUS do pedido: o ERP exige e usa o que vier no pedido (ignora o da configuração da integração) · quem escolhe é o usuário,
// na PÁGINA da tabela no painel da loja: linhas "Status: 5" (no estado) e "Status fora: 5" (outros estados) · lido AQUI, da página
// pública da loja (o navegador não manda status: ninguém consegue trocar) · sem a linha ou sem resposta da loja = 5 (Orçamento)
const LOJA = 'https://www.cearasementes.com.br';
const PAGINA = { revenda: '/pagina/revenda.html', revenda_pi: '/pagina/revenda.html', vendedor: '/pagina/catalogo-usuario.html', vendedor_pi: '/pagina/catalogo-usuario.html', catalogo: '/pagina/catalogo.html', catalogo_pi: '/pagina/catalogo.html' };
let ULTIMO_DIAG = '';
const CACHE_STATUS = new Map(); // página -> { t, estado, fora } (1 minuto)
// (21/12) tabela do vendedor: o status está na página do catálogo do usuário · sem a linha lá, vale a página antiga dela (se ainda existir)
const RESERVA = { '/pagina/catalogo-usuario.html': '/pagina/revenda-vendedor.html' };
async function statusDaPagina(tabela, pag = PAGINA[tabela]) { // pag: (31/12) o pedido da página aberta do vendedor lê o status dela
  const agora = Date.now(), c = CACHE_STATUS.get(pag);
  let st = c && agora - c.t < 60000 ? c : null;
  if (!st) {
    st = { t: agora, estado: 0, fora: 0, diag: '' };
    try {
      const r = await fetch(LOJA + pag + '?nc=' + agora, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (catalogo-pedido)', Accept: 'text/html' } });
      const html = await r.text();
      st.diag = `HTTP ${r.status} ${html.length}b`;
      const txt = html.replace(/<[^>]+>/g, '\n').replace(/&nbsp;|\u00a0/g, ' ');
      const fora = txt.match(/(?:^|\n)\s*status\s*fora\s*[:=-]\s*(\d+)/i), est = txt.match(/(?:^|\n)\s*status\s*[:=-]\s*(\d+)/i);
      st.estado = est ? parseInt(est[1], 10) : 0; st.fora = fora ? parseInt(fora[1], 10) : 0;
      CACHE_STATUS.set(pag, st);
    } catch (e) { st.diag = 'erro ' + (e?.name || '') + ' ' + (e?.message || ''); } // loja sem resposta: fica o padrão
  }
  const padrao = parseInt(process.env.ERP_STATUS_PEDIDO || '5', 10) || 5;
  ULTIMO_DIAG = st.diag;
  if (!st.estado && !st.fora && RESERVA[pag]) return statusDaPagina(tabela, RESERVA[pag]);
  return (/_pi$/.test(tabela) ? st.fora : st.estado) || padrao;
}
export const config = { maxDuration: 60 }; // o ERP pode demorar (leitura de preços ~11 s + envio)
const LIMITE = new Map(); // ip -> envios recentes (freio simples contra abuso; vale por instância do servidor)

function liberar(req, res) {
  const origem = req.headers.origin || '';
  if (ORIGENS.includes(origem) || ORIGEM_LOCAL.test(origem)) res.setHeader('Access-Control-Allow-Origin', origem);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}

const so = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n);
const br = (v) => (Math.round(v * 100) / 100).toFixed(2).replace('.', ','); // o ERP recebe "197,91"

function cpfOk(c) {
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const t of [9, 10]) {
    let s = 0;
    for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== +c[t]) return false;
  }
  return true;
}
function cnpjOk(c) {
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +c[12] && dv(13) === +c[13];
}

async function erp(base, token, caminho, corpo, espera = 25000) {
  const url = `${base.replace(/\/+$/, '')}/API/Ren9veCommerce/${caminho}`;
  for (const esquema of ['Basic', 'Bearer']) {
    const r = await fetch(url, {
      method: corpo ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `${esquema} ${token}` },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(espera),
    });
    const texto = await r.text();
    let j = null; try { j = JSON.parse(texto); } catch (e) { /* resposta sem JSON */ }
    const codigo = j?.Codigo ?? r.status;
    if (codigo === 401 && esquema === 'Basic') continue;
    return { codigo, mensagem: j?.Mensagem || '', objeto: j?.Objeto ?? (j ? '' : texto.slice(0, 300)) };
  }
  return { codigo: 401, mensagem: 'Não autorizado', objeto: '' };
}

function hojeFortaleza() {
  const d = new Date(Date.now() - 3 * 3600 * 1000); // UTC-3
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

// (19/12) CONSULTA DE TESTE, só leitura (provisória): GET ?consulta=<número do pedido> ou ?desde=dd/mm/aaaa mostra os CAMPOS que o ERP devolve.
// A rota é pública: só saem os valores de número, status, datas e códigos de vendedor; o resto vira apenas o tipo (nada de cliente, valor ou documento).
const LIBERADO = /^(numeropedido|codstatus|status|situacao|codpedidos|codprevenda|codfuncionarios?|codvendedor|data\w*)$/i;
function mascarar(v, chave = '') {
  if (Array.isArray(v)) return { itens: v.length, exemplos: v.slice(0, 3).map((x) => mascarar(x, chave)) };
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mascarar(x, k)]));
  if (LIBERADO.test(chave)) return v;
  return v === null || v === '' ? '(vazio)' : `(${typeof v} preenchido)`;
}
async function consultar(req, res) {
  const token = process.env.ERP_TOKEN_VENDEDOR;
  const numero = String(req.query.consulta || '').replace(/\D/g, '');
  const desde = String(req.query.desde || '');
  const caminho = numero ? `Pedido/${numero}` : /^\d{2}\/\d{2}\/\d{4}$/.test(desde) ? `Pedido?data=${desde}` : '';
  if (!token || !caminho) return res.status(400).json({ erro: 'Use ?consulta=número ou ?desde=dd/mm/aaaa.' });
  try {
    const r = await erp(process.env.ERP_URL || ERP_PADRAO, token, caminho, null, 40000);
    return res.status(200).json({ codigo: r.codigo, mensagem: so(r.mensagem, 200), objeto: typeof r.objeto === 'string' ? `(texto com ${r.objeto.length} letras)` : mascarar(r.objeto) });
  } catch (e) {
    return res.status(502).json({ erro: 'Sem resposta do ERP.', tipo: e?.name || '' });
  }
}

export default async function handler(req, res) {
  liberar(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET' && (req.query.consulta || req.query.desde)) return consultar(req, res);
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });

  const b = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch (e) { return {}; } })() : (req.body || {});
  const tabela = String(b.tabela || '').toLowerCase();
  const variavel = TABELAS[tabela];
  if (!variavel) return res.status(400).json({ erro: 'Tabela inválida.' });
  const token = process.env[variavel] || (tabela === 'catalogo_pi' ? process.env.ERP_TOKEN_CATALOGO : ''); // (21/12) catálogo Padrão fora do estado: a MESMA tabela (só não calcula frete)
  if (!token) return res.status(500).json({ erro: `Falta configurar ${variavel} na Vercel.` });

  // itens: código do ERP + quantidade (o preço NÃO vem daqui)
  const pedidos = new Map(), pedidosPreco = new Map(); // (31/12) preco: só o valor ALTERADO (desconto ou acréscimo) por quem tem "Desconto e acréscimo" no cadastro (conferido abaixo com o preço do ERP)
  for (const x of Array.isArray(b.itens) ? b.itens.slice(0, 60) : []) {
    const cod = parseInt(x?.cod, 10), q = parseInt(x?.q, 10);
    if (cod > 0 && q > 0 && q <= 9999) {
      pedidos.set(cod, (pedidos.get(cod) || 0) + q);
      const v = Math.round((Number(x?.preco) || 0) * 100) / 100;
      if (v > 0 && v < 1e7) pedidosPreco.set(cod, v);
    }
  }
  if (!pedidos.size) return res.status(400).json({ erro: 'O pedido está sem produtos.' });

  const doc = String(b.cpf || '').replace(/\D/g, '');
  if (doc && !cpfOk(doc) && !cnpjOk(doc)) return res.status(400).json({ erro: 'CPF ou CNPJ inválido. Confira os números ou deixe em branco.' });
  const simular = String(req.query.simular || '') === '1';

  let quem = null;
  if (b.catalogoUsuario || b.passe || tabelaFechada(tabela)) {
    try { quem = await vendedorDoPasse(criarBanco(), b.passe); }
    catch (e) { console.error('pedido-revenda passe', e?.message); return res.status(502).json({ erro: 'Não consegui conferir o seu acesso agora. Tente de novo em instantes.' }); }
    if (quem.recusa) return res.status(401).json({ erro: quem.recusa, entrar: true });
    if (!podeTabela(quem, tabela)) return res.status(403).json({ erro: 'Esta tabela não está liberada para o seu usuário.' });
  }

  if (!simular) { // freio: até 6 pedidos por IP a cada 10 minutos (por instância)
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'sem-ip';
    const agora = Date.now(), lista = (LIMITE.get(ip) || []).filter((t) => agora - t < 600000);
    if (lista.length >= 6) return res.status(429).json({ erro: 'Muitos pedidos seguidos. Aguarde alguns minutos ou fale com a loja.' });
    lista.push(agora); LIMITE.set(ip, lista);
  }

  let indicado = null; // (31/12) link compartilhado pelo vendedor: sem conferir (falha no banco), o pedido segue sem vendedor
  if (!quem && b.indicacao) {
    try { indicado = await vendedorDoCodigo(criarBanco(), b.indicacao); }
    catch (e) { console.error('pedido-revenda indicacao', e?.message); }
  }

  const base = process.env.ERP_URL || ERP_PADRAO;
  try {
    const p = await erp(base, token, 'ProdutosAll');
    if (p.codigo !== 200 || !Array.isArray(p.objeto)) throw new Error(`ERP (produtos) respondeu ${p.codigo} ${p.mensagem}`);
    const precos = new Map(p.objeto.filter((x) => x.Ativo !== false).map((x) => [Number(x.Cod), { nome: so(x.Descricao, 120), preco: Number(x.Preco) || 0 }]));

    const itens = [];
    let total = 0;
    for (const [cod, q] of pedidos) {
      const pr = precos.get(cod);
      if (!pr || !(pr.preco > 0)) return res.status(409).json({ erro: `O produto ${cod} está sem preço nesta tabela agora. Atualize a página.` });
      let preco = pr.preco;
      const pedido = pedidosPreco.get(cod);
      if (pedido && Math.abs(pedido - pr.preco) > 0.004) { // desconto até o limite da tabela no cadastro · acréscimo até 50% (pedido)
        if (!quem || !quem.descontos) return res.status(403).json({ erro: 'O seu usuário não pode alterar valores. Atualize a página.' });
        const limite = Number(quem.descontos[tabela === 'catalogo_pi' ? 'catalogo' : tabela]) || 0;
        const minimo = Math.ceil(Math.round(pr.preco * (100 - limite) * 100) / 100) / 100;
        if (pedido < minimo - 0.004) return res.status(409).json({ erro: limite > 0 ? `O desconto em ${pr.nome} passou do seu limite de ${String(limite).replace('.', ',')}% (mínimo R$ ${br(minimo)}).` : `Sem desconto nesta tabela: ${pr.nome} não pode ficar abaixo de R$ ${br(pr.preco)}.` });
        const maximo = Math.floor(Math.round(pr.preco * 150 * 100) / 100) / 100;
        if (pedido > maximo + 0.004) return res.status(409).json({ erro: `O acréscimo em ${pr.nome} passou de 50% (máximo R$ ${br(maximo)}).` });
        preco = pedido;
      }
      const sub = Math.round(preco * q * 100) / 100;
      total += sub;
      itens.push({ cod, nome: pr.nome, q, preco, sub, ...(preco !== pr.preco ? { tabela: pr.preco } : {}) });
    }
    total = Math.round(total * 100) / 100;
    const valorFrete = Math.round((Number(b.valorFrete) || 0) * 100) / 100; // a rota não tem como recalcular o frete: aceita só um valor razoável
    if (valorFrete < 0 || valorFrete > Math.max(500, total * 0.3)) return res.status(400).json({ erro: 'Valor de frete fora do esperado. Atualize a página e tente de novo.' });

    const numero = String(Math.floor(Date.now() / 100) % 1e9).padStart(9, '0'); // número do pedido no e-commerce (o ERP guarda o dele também)
    const nome = so(b.nome, 80), obs = so(b.obs, 1200), entrega = so(b.entrega, 60), frete = so(b.frete, 120);
    const dTr = String(b.transportador || '').replace(/\D/g, ''), nTr = so(b.transportadorNome, 60); // transportador da tabela (linhas "Transportador: CNPJ Nome" da página) · só vai com frete
    const transportador = [11, 14].includes(dTr.length) ? dTr : String(process.env.ERP_TRANSPORTADOR_CNPJ || '').replace(/\D/g, ''); // sem o da tabela: o da variável da Vercel (se existir)
    const vendCod = quem ? quem.cod : indicado?.cod || 0; // CodFuncionarios (código do funcionário no ERP) de quem entrou ou de quem enviou o link
    const codCli = quem && !doc ? parseInt(String(b.codCliente || '').replace(/\D/g, '').slice(0, 8), 10) || 0 : 0; // (19/12) código do cliente no ERP (catálogo do usuário)
    const observacao = [
      `Pedido pelo catálogo (${tabela}).${entrega ? ' Entrega no: ' + entrega + '.' : ''}`, // (30/12, pedido) mantém a tabela; sem o nº interno do e-commerce e sem o CNPJ do transportador
      indicado && `Vendedor: ${indicado.nome} (pelo link).`,
      nome && `Nome: ${nome}.`,
      doc && `CPF/CNPJ: ${doc}.`,
      codCli > 0 && `Código do cliente: ${codCli}.`,
      frete && `Frete: ${frete}.`,
      itens.some((x) => x.tabela > x.preco) && 'Desconto aplicado.',
      itens.some((x) => x.tabela < x.preco) && 'Acréscimo aplicado.',
      obs && `Obs.: ${obs}`,
    ].filter(Boolean).join(' ').slice(0, 2000);

    const codStatus = await statusDaPagina(tabela, !quem && /^vendedor/.test(tabela) ? '/pagina/vendedor.html' : PAGINA[tabela]);
    const montar = (comDoc) => [{
      NumeroPedido: numero,
      DataEmissao: hojeFortaleza(),
      ValorTotal: br(total + valorFrete),
      ...(valorFrete > 0 ? { ValorFrete: br(valorFrete), TipoFrete: 'EMITENTE', ...(transportador ? { TransportadorCPF_CNPJ: transportador } : {}) } : {}), // transportador só quando há frete (CNPJ na variável ERP_TRANSPORTADOR_CNPJ da Vercel; vazia = não envia)
      ...(vendCod > 0 ? { CodFuncionarios: vendCod } : {}),
      Situacao: 'N',
      CodStatus: String(codStatus), // obrigatório na API: o da página da tabela (Status: / Status fora:) ou 5
      Observacao: observacao,
      ...(comDoc ? { CPFCNPJ: doc } : { CodClientes: codCli || parseInt(process.env.ERP_CLIENTE_PADRAO || '1', 10) || 1 }), // o código informado não cai no cliente padrão: se o ERP recusar, aparece o erro
      Itens: itens.map((x) => ({ CodProduto: String(x.cod), Quantidade: String(x.q), ValorUnitario: br(x.preco), ValorTotal: br(x.sub) })),
    }];

    let corpo = montar(!!doc);
    if (simular) return res.status(200).json({ simulado: true, numero, total, valorFrete, codStatus, statusDiag: ULTIMO_DIAG, itens, enviaria: corpo });

    // envia; se o ERP demorar além do limite, CONFERE se o pedido entrou (GET Pedido/número) antes de dar erro: nunca reenvia às cegas
    const enviar = async (c) => {
      try { return await erp(base, token, 'Pedidos', c, 40000); }
      catch (e) {
        const v = await erp(base, token, `Pedido/${numero}`, null, 12000).catch(() => null);
        if (v && v.codigo === 200 && v.objeto) return { codigo: 200, mensagem: 'OK', objeto: 'Pedido cadastrado (confirmado na consulta).' };
        throw Object.assign(new Error('sem resposta do ERP ao enviar'), { incerto: true });
      }
    };
    let r = await enviar(corpo);
    let clientePadrao = !doc;
    if (r.codigo !== 200 && doc) { // CPF/CNPJ sem cadastro no ERP (ou recusado): vai no cliente padrão, com o documento nas observações
      corpo = montar(false);
      r = await enviar(corpo);
      clientePadrao = true;
    }
    if (r.codigo !== 200) {
      console.error('pedido-revenda', tabela, r.codigo, r.mensagem, typeof r.objeto === 'string' ? r.objeto : JSON.stringify(r.objeto).slice(0, 300));
      return res.status(502).json({ erro: 'O ERP não aceitou o pedido.', numero, codigo: r.codigo, detalhe: so(r.mensagem + ' ' + (typeof r.objeto === 'string' ? r.objeto : JSON.stringify(r.objeto)), 400) });
    }
    const resposta = typeof r.objeto === 'string' ? r.objeto : JSON.stringify(r.objeto);
    // (18/12) tenta pegar o código do documento no ERP (CodPedidos / CodPreVenda do GET Pedido/número); se não vier, segue sem ele
    let documento = null;
    try {
      const v = await erp(base, token, `Pedido/${numero}`, null, 6000);
      const o = v && v.codigo === 200 ? v.objeto : null;
      documento = o ? (o.CodPedidos || o.CodPreVenda || null) : null;
    } catch (e) { /* sem o documento: o pedido já foi aceito */ }
    return res.status(200).json({ ok: true, numero, documento, erp: so(resposta, 400), clientePadrao, total, valorFrete, codStatus, itens, ...(indicado ? { vendedor: indicado.nome } : {}) });
  } catch (e) {
    console.error('pedido-revenda', tabela, e?.message);
    if (e?.incerto) return res.status(504).json({ erro: 'O ERP demorou a responder e não deu para confirmar o pedido. Não envie de novo: fale com a loja pelo WhatsApp.', incerto: true });
    return res.status(502).json({ erro: 'Não consegui falar com o ERP agora. Tente de novo em instantes.' });
  }
}
