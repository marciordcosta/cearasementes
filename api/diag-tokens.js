// TEMPORÁRIO (30/12): só diz se os tokens do ERP são iguais entre si (sem mostrar valor nenhum). Apagar depois do teste.
const NOMES = ['ERP_TOKEN_CATALOGO', 'ERP_TOKEN_REVENDA', 'ERP_TOKEN_REVENDA_PI', 'ERP_TOKEN_VENDEDOR', 'ERP_TOKEN_VENDEDOR_PI'];
export default function handler(req, res) {
  const v = Object.fromEntries(NOMES.map((n) => [n, process.env[n] || '']));
  const r = { definidos: Object.fromEntries(NOMES.map((n) => [n, !!v[n]])), iguais: [] };
  for (let i = 0; i < NOMES.length; i++) for (let j = i + 1; j < NOMES.length; j++) if (v[NOMES[i]] && v[NOMES[i]] === v[NOMES[j]]) r.iguais.push(`${NOMES[i]} = ${NOMES[j]}`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(r);
}
