import type { FeriadoDoMes, FeriadoSalvo } from './types';

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function somar(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

interface Base {
  data: string;
  nome: string;
  origem: 'nacional' | 'facultativo';
}

const cache = new Map<number, Base[]>();

/** Feriados nacionais do ano (fixos + os que dependem da Páscoa) e os pontos facultativos mais comuns. */
export function feriadosNacionais(ano: number): Base[] {
  const guardado = cache.get(ano);
  if (guardado) return guardado;
  const p = pascoa(ano);
  const fixo = (m: number, d: number, nome: string): Base => ({ data: `${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, nome, origem: 'nacional' });
  const lista: Base[] = ([
    fixo(1, 1, 'Confraternização Universal'),
    { data: iso(somar(p, -48)), nome: 'Carnaval (segunda)', origem: 'facultativo' },
    { data: iso(somar(p, -47)), nome: 'Carnaval (terça)', origem: 'facultativo' },
    { data: iso(somar(p, -2)), nome: 'Sexta-feira Santa', origem: 'nacional' },
    fixo(4, 21, 'Tiradentes'),
    fixo(5, 1, 'Dia do Trabalho'),
    { data: iso(somar(p, 60)), nome: 'Corpus Christi', origem: 'facultativo' },
    fixo(9, 7, 'Independência do Brasil'),
    fixo(10, 12, 'Nossa Senhora Aparecida'),
    fixo(11, 2, 'Finados'),
    fixo(11, 15, 'Proclamação da República'),
    fixo(11, 20, 'Consciência Negra'),
    fixo(12, 25, 'Natal'),
  ] as Base[]).sort((x, y) => x.data.localeCompare(y.data));
  cache.set(ano, lista);
  return lista;
}

/** Feriado de uma data (nacional/facultativo calculado, ou cadastrado), já com o tratamento escolhido. */
export function feriadoDaData(data: string, salvos: FeriadoSalvo[]): FeriadoDoMes | null {
  const salvo = salvos.find((s) => s.data === data);
  const horario = { coletiva: salvo?.coletiva, horarioInicio: salvo?.horarioInicio, horarioFim: salvo?.horarioFim, pausaMinutos: salvo?.pausaMinutos };
  const base = feriadosNacionais(Number(data.slice(0, 4))).find((b) => b.data === data);
  if (!salvo && !base) return null;
  const facultativo = salvo ? salvo.tratamento === 'trabalha' || !!salvo.coletiva : base!.origem === 'facultativo';
  if (base) {
    return {
      data,
      nome: base.nome,
      origem: base.origem,
      facultativo,
      tratamento: salvo ? salvo.tratamento : base.origem === 'nacional' ? 'fechado' : 'trabalha',
      idSalvo: salvo?.id ?? null,
      ...horario,
    };
  }
  return { data, nome: salvo!.nome, origem: 'local', facultativo, tratamento: salvo!.tratamento, idSalvo: salvo!.id, ...horario };
}

/** Todos os feriados de um mês (mes0 = 0 a 11), nacionais + locais, em ordem de data. */
export function feriadosDoMes(ano: number, mes0: number, salvos: FeriadoSalvo[]): FeriadoDoMes[] {
  const prefixo = `${ano}-${String(mes0 + 1).padStart(2, '0')}-`;
  const datas = new Set<string>();
  feriadosNacionais(ano).forEach((b) => b.data.startsWith(prefixo) && datas.add(b.data));
  salvos.forEach((s) => s.data.startsWith(prefixo) && datas.add(s.data));
  return [...datas]
    .sort()
    .map((d) => feriadoDaData(d, salvos))
    .filter((f): f is FeriadoDoMes => f !== null);
}
