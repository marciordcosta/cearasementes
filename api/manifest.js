/**
 * Ficha de "aplicativo" (manifest) das tabelas da loja, para o celular INSTALAR de verdade (ícone próprio, sem o selo do Chrome).
 * A loja (Loja Integrada) não deixa publicar arquivos, e o Chrome não instala com a ficha montada dentro da página (data:).
 * A loja aponta para: /api/manifest?p=catalogo|revenda|vendedor|usuario&cor=003300   (ícones em public/app/)
 */
const LOJA = 'https://www.cearasementes.com.br';
const SITE = 'https://cearasementes.vercel.app';
const APPS = {
  catalogo: { nome: 'Catálogo', pagina: '/pagina/catalogo.html' },
  revenda: { nome: 'Revenda', pagina: '/pagina/revenda.html' },
  vendedor: { nome: 'Vendedor', pagina: '/pagina/revenda-vendedor.html' },
  usuario: { nome: 'Vendas', pagina: '/pagina/catalogo-usuario.html' },
};

export default function handler(req, res) {
  const k = String(req.query.p || '').toLowerCase();
  const a = Object.hasOwn(APPS, k) ? APPS[k] : null;
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (!a) return res.status(404).json({ erro: 'tabela desconhecida' });
  const cor = /^[0-9a-f]{6}$/i.test(String(req.query.cor || '')) ? `#${req.query.cor}` : '#003300';
  const url = LOJA + a.pagina;
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(JSON.stringify({
    id: url, name: `Ceará Sementes · ${a.nome}`, short_name: a.nome, description: 'Tabela de preços da Ceará Sementes',
    start_url: url, scope: `${LOJA}/pagina/`, display: 'standalone', orientation: 'portrait', lang: 'pt-BR',
    background_color: '#ffffff', theme_color: cor,
    icons: [192, 512].map((n) => ({ src: `${SITE}/app/${k}-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })),
  }));
}
