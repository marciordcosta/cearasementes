import type { DiaEscala, EscalaParametros, Excecao, Funcionario } from './types';

export const PARAMETROS_PADRAO: EscalaParametros = {
  horasSemanais: 40,
  diasTrabalhoSemana: 5,
  pausaMinutos: 60,
  horarioInicio: '08:00',
  horarioFim: '17:00',
  descansoMinimoHoras: 11,
  folgasConsecutivas: true,
  domingoFolgaMinimo: 1,
};

export const NOMES_DIA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const NOMES_DIA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function minutosDe(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Horas líquidas entre início e fim, descontada a pausa. Fim antes do início = vira a meia-noite. */
export function horasLiquidas(inicio: string, fim: string, pausaMinutos: number): number {
  let dur = minutosDe(fim) - minutosDe(inicio);
  if (dur < 0) dur += 24 * 60;
  return Math.max(0, dur - pausaMinutos) / 60;
}

export function formatarHoras(h: number): string {
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return mm === 0 ? `${hh}h` : `${hh}h${String(mm).padStart(2, '0')}`;
}

export function paraISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function deISO(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}

/** Segunda-feira da semana de `d` (a semana da escala vai de segunda a domingo). */
export function segundaDaSemana(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7));
  return r;
}

export function somarDias(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() + n);
  return r;
}

/** As 7 datas (segunda → domingo) da semana que começa em `segunda`. */
export function diasDaSemana(segunda: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
}

export function horarioDoFuncionario(f: Funcionario, p: EscalaParametros): { inicio: string; fim: string } {
  return { inicio: f.horarioInicio ?? p.horarioInicio, fim: f.horarioFim ?? p.horarioFim };
}

/** Resolve o que o funcionário faz em uma data: folga fixa, ou a exceção cadastrada pra aquele dia. */
export function diaDoFuncionario(f: Funcionario, data: Date, p: EscalaParametros, excecoes: Excecao[]): DiaEscala {
  const iso = paraISO(data);
  const diaSemana = data.getDay();
  const excecao = excecoes.find((e) => e.funcionarioId === f.id && e.data === iso) ?? null;
  const padrao = horarioDoFuncionario(f, p);

  const trabalha = excecao ? excecao.tipo === 'trabalho' : !f.folgas.includes(diaSemana);
  if (!trabalha) return { data: iso, diaSemana, trabalha: false, inicio: null, fim: null, horas: 0, excecao };

  const inicio = excecao?.horarioInicio ?? padrao.inicio;
  const fim = excecao?.horarioFim ?? padrao.fim;
  return { data: iso, diaSemana, trabalha: true, inicio, fim, horas: horasLiquidas(inicio, fim, p.pausaMinutos), excecao };
}

export interface Alerta {
  tipo: 'erro' | 'aviso';
  texto: string;
}

export interface ResumoSemana {
  dias: DiaEscala[];
  horasTotais: number;
  diasTrabalhados: number;
  alertas: Alerta[];
}

/** Confere a semana (segunda → domingo) de um funcionário contra as regras de Parametrização. */
export function resumirSemana(f: Funcionario, segunda: Date, p: EscalaParametros, excecoes: Excecao[]): ResumoSemana {
  const dias = diasDaSemana(segunda).map((d) => diaDoFuncionario(f, d, p, excecoes));
  const trabalhados = dias.filter((d) => d.trabalha);
  const horasTotais = trabalhados.reduce((s, d) => s + d.horas, 0);
  const alertas: Alerta[] = [];

  if (horasTotais > p.horasSemanais + 0.001)
    alertas.push({ tipo: 'erro', texto: `${formatarHoras(horasTotais)} na semana — passa do limite de ${formatarHoras(p.horasSemanais)}.` });
  if (trabalhados.length > p.diasTrabalhoSemana)
    alertas.push({ tipo: 'erro', texto: `${trabalhados.length} dias trabalhados — o máximo é ${p.diasTrabalhoSemana}.` });

  if (p.folgasConsecutivas && 7 - trabalhados.length >= 2) {
    const folga = dias.map((d) => !d.trabalha);
    // Domingo + segunda da virada de semana também contam como par de folgas seguidas.
    const temPar = folga.some((v, i) => i < 6 && v && folga[i + 1]) || (folga[6] && folga[0]);
    if (!temPar) alertas.push({ tipo: 'aviso', texto: 'As folgas não são em dias seguidos.' });
  }

  if (p.domingoFolgaMinimo > 0 && dias[6].trabalha) alertas.push({ tipo: 'aviso', texto: 'Trabalha no domingo.' });

  for (let i = 0; i < 6; i++) {
    const a = dias[i];
    const b = dias[i + 1];
    if (!a.trabalha || !b.trabalha || !a.inicio || !a.fim || !b.inicio) continue;
    let descansoMin = minutosDe(b.inicio) + 24 * 60 - minutosDe(a.fim);
    if (minutosDe(a.fim) < minutosDe(a.inicio)) descansoMin -= 24 * 60; // turno que virou a meia-noite
    if (descansoMin / 60 < p.descansoMinimoHoras - 0.001)
      alertas.push({
        tipo: 'aviso',
        texto: `Descanso de ${formatarHoras(descansoMin / 60)} entre ${NOMES_DIA_CURTO[a.diaSemana]} e ${NOMES_DIA_CURTO[b.diaSemana]} (mínimo ${formatarHoras(p.descansoMinimoHoras)}).`,
      });
  }

  return { dias, horasTotais, diasTrabalhados: trabalhados.length, alertas };
}
