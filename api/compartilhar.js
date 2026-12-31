/**
 * Link de compartilhamento (WhatsApp, Facebook...) das tabelas da loja, com um ÍCONE pequeno (256x256: tabela + nome) e título próprios.
 * A loja (Loja Integrada) só entrega a logo larga e cortada; aqui a página tem as tags de pré-visualização (og:) certas
 * e, para quem clica, o navegador leva direto para a página de verdade (só por JavaScript: os robôs de prévia não seguem e leem as tags daqui).
 *
 * Links para mandar:  /l/padrao   /l/revenda   /l/usuario   (/l/catalogo e /l/vendedor: links antigos, continuam abrindo)   (rota em vercel.json; nome desconhecido vai para a loja, nunca para o login do ERP)
 */
const LOJA = 'https://www.cearasementes.com.br';
const SITE = 'https://cearasementes.vercel.app';
const PAGINAS = {
  usuario: { destino: '/pagina/catalogo-usuario.html', titulo: 'Catálogo de vendas | Ceará Sementes', texto: 'Preços e estoque atualizados.' },
  padrao: { destino: '/pagina/catalogo.html', titulo: 'Catálogo de sementes | Ceará Sementes', texto: 'Preços e estoque atualizados. Monte seu pedido e envie pelo WhatsApp.' },
  catalogo: { destino: '/pagina/catalogo.html', titulo: 'Catálogo de sementes | Ceará Sementes', texto: 'Preços e estoque atualizados. Monte seu pedido e envie pelo WhatsApp.' },
  revenda: { destino: '/pagina/revenda.html', titulo: 'Tabela de revenda | Ceará Sementes', texto: 'Preços e estoque atualizados para revendas. Monte seu pedido e envie pelo WhatsApp.' },
  vendedor: { destino: '/pagina/vendedor.html', titulo: 'Tabela de preços | Ceará Sementes', texto: 'Preços e estoque atualizados. Monte seu pedido e envie pelo WhatsApp.' }, // (31/12) tabela do vendedor aberta (o vendedor manda ao cliente)
};

export default function handler(req, res) {
  const chave = String(req.query.p || '').toLowerCase();
  const p = Object.hasOwn(PAGINAS, chave) ? PAGINAS[chave] : null;
  if (!p) return res.redirect(302, LOJA);
  const v = /^\d{1,9}$/.test(String(req.query.v || '')) ? `?v=${req.query.v}` : ''; // (31/12) vendedor que enviou o link (só números)
  const destino = LOJA + p.destino + v, imagem = `${SITE}/compartilhar/icone.png`, link = `${SITE}/l/${chave}${v}`;
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>${p.titulo}</title>
<link rel="icon" type="image/png" href="${imagem}"><link rel="apple-touch-icon" href="${imagem}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${p.texto}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Ceará Sementes"><meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${p.titulo}"><meta property="og:description" content="${p.texto}">
<meta property="og:url" content="${link}">
<meta property="og:image" content="${imagem}"><meta property="og:image:width" content="256"><meta property="og:image:height" content="256">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${p.titulo}"><meta name="twitter:description" content="${p.texto}"><meta name="twitter:image" content="${imagem}">
<link rel="canonical" href="${link}">
</head><body style="font-family:Arial,sans-serif;text-align:center;padding:40px">
<p>Abrindo <a href="${destino}">${p.titulo}</a>…</p>
<script>location.replace(${JSON.stringify(destino)})</script>
</body></html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(html);
}
