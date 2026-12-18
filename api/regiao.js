/**
 * Estado (UF) de quem está acessando, para o catálogo de revenda sugerir a região de entrega (roda no servidor da Vercel).
 * Usa o que a própria Vercel informa pelo IP (cabeçalhos x-vercel-ip-*): não pede permissão ao visitante e não guarda nada.
 * O IP mostra onde o aparelho está, não o destino da entrega: por isso a página só SUGERE e o cliente confirma/troca.
 * Uso: GET /api/regiao  ->  { uf: "CE", pais: "BR" }  (campos vazios se a Vercel não souber)
 */
const ORIGENS = ['https://www.cearasementes.com.br', 'https://cearasementes.com.br'];
const ORIGEM_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/; // prévia do assistente

export default function handler(req, res) {
  const origem = req.headers.origin || '';
  if (ORIGENS.includes(origem) || ORIGEM_LOCAL.test(origem)) res.setHeader('Access-Control-Allow-Origin', origem);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ erro: 'Método não permitido.' });
  res.setHeader('Cache-Control', 'no-store'); // depende de quem pede: nunca guardar
  return res.status(200).json({
    uf: String(req.headers['x-vercel-ip-country-region'] || '').toUpperCase(),
    pais: String(req.headers['x-vercel-ip-country'] || '').toUpperCase(),
  });
}
