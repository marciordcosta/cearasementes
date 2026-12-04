import { feriadoDaData } from './feriados';
import type { ContextoEscala, DiaEscala, EscalaParametros, Funcionario } from './types';

export const PARAMETROS_PADRAO: EscalaParametros = {
  horasSemanais: 40,
  diasTrabalhoSemana: 5,
  pausaMinutos: 60,
  horarioInicio: '08:00',
  horarioFim: '17:00',
  descansoMinimoHoras: 11,
  folgasConsecutivas: true,
  maxFolgasSemana: 2,
  domingoFolgaMinimo: 1,
  diasSemExpediente: [0],
  diasSemFolga: [],
  horariosDia: {},
  maxHorasDia: 8,
  maxDiasSeguidos: 6,
  toleranciaMinutos: 10,
  intervaloMinimoMinutos: 30,
  divisorHoras: 210,
  adicionalExtra: 50,
  adicionalDomingo: 100,
  mudancasHora: [],
};

export const NOMES_DIA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const NOMES_DIA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Segunda → domingo, na ordem em que a semana aparece nas telas. */
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];

export function minutosDe(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** O limite de folgas por semana está acima do padrão: vale a média do mês (acordo/convenção). */
export function folgaPelaMedia(p: EscalaParametros): boolean {
  return p.maxFolgasSemana > 7 - p.diasTrabalhoSemana;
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
  // 10min, 8h, 1h30min.
  if (mm === 0) return `${hh}h`;
  return hh === 0 ? `${mm}min` : `${hh}h${String(mm).padStart(2, '0')}min`;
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

/** Horário do dia: horário próprio do funcionário (se tiver) → horário específico do dia da semana (ex.: sábado) → horário geral. */
export function horarioDoFuncionario(f: Funcionario, p: EscalaParametros, diaSemana?: number): { inicio: string; fim: string } {
  if (f.horarioInicio || f.horarioFim) return { inicio: f.horarioInicio ?? p.horarioInicio, fim: f.horarioFim ?? p.horarioFim };
  const doDia = diaSemana === undefined ? undefined : p.horariosDia[diaSemana];
  return doDia ?? { inicio: p.horarioInicio, fim: p.horarioFim };
}

/** Mês (chave `yyyy-mm`) a que a semana de `d` pertence: o mês da quinta-feira dela. */
export function chaveMesDaSemana(d: Date): string {
  const quinta = somarDias(segundaDaSemana(d), 3);
  return `${quinta.getFullYear()}-${String(quinta.getMonth() + 1).padStart(2, '0')}`;
}

/** Pausa do dia: a específica do dia da semana (ex.: sábado sem intervalo), senão a geral. Quem tem horário próprio usa a geral. */
export function pausaDoDia(f: Funcionario, p: EscalaParametros, diaSemana: number): number {
  if (f.horarioInicio || f.horarioFim) return p.pausaMinutos;
  return p.horariosDia[diaSemana]?.pausaMinutos ?? p.pausaMinutos;
}

/** A empresa não abre nesse dia (dia sem expediente ou feriado fechado); só trabalha quem o administrador escalar. */
export function empresaFechada(data: Date, ctx: ContextoEscala): boolean {
  return ctx.parametros.diasSemExpediente.includes(data.getDay()) || feriadoDaData(paraISO(data), ctx.feriados)?.tratamento === 'fechado';
}

/**
 * Resolve o que o funcionário faz em uma data. Ordem de prioridade:
 * ajuste manual do dia → afastamento (férias/atestado) → dia da semana sem expediente →
 * feriado fechado → folga (fixa se travada; senão a gerada pro mês) → trabalho.
 */
export function diaDoFuncionario(f: Funcionario, data: Date, ctx: ContextoEscala): DiaEscala {
  const p = ctx.parametros;
  const iso = paraISO(data);
  const diaSemana = data.getDay();
  const excecao = ctx.excecoes.find((e) => e.funcionarioId === f.id && e.data === iso) ?? null;
  const feriado = feriadoDaData(iso, ctx.feriados);
  const base = { data: iso, diaSemana, excecao, feriado: feriado?.nome ?? null, compensatoria: false, afastamento: null };
  const semTrabalho = (status: DiaEscala['status'], afastamento: DiaEscala['afastamento'] = null): DiaEscala => ({
    ...base,
    status,
    afastamento,
    trabalha: false,
    inicio: null,
    fim: null,
    horas: 0,
  });

  if (excecao?.tipo === 'folga') return semTrabalho('folga');
  if (excecao?.tipo === 'falta') return semTrabalho('falta');
  if (!excecao && ctx.folgasCompensatorias.has(`${f.id}|${iso}`)) return { ...semTrabalho('folga'), compensatoria: true };

  if (!excecao) {
    const afastamento = ctx.afastamentos.find((a) => a.funcionarioId === f.id && iso >= a.dataInicio && iso <= a.dataFim);
    if (afastamento) return semTrabalho('afastamento', afastamento.tipo);
    if (p.diasSemExpediente.includes(diaSemana)) return semTrabalho('fechado');
    if (feriado?.tratamento === 'fechado') return semTrabalho('feriado');
    if (f.folgaTravada) {
      if (f.folgas.includes(diaSemana)) return semTrabalho('folga');
    } else if (!ctx.mesesGerados.has(chaveMesDaSemana(data))) {
      return semTrabalho('sem_escala');
    } else if (ctx.folgasGeradas.has(`${f.id}|${iso}`)) {
      return semTrabalho('folga');
    }
  }

  const padrao = horarioDoFuncionario(f, p, diaSemana);
  const inicio = excecao?.horarioInicio ?? padrao.inicio;
  const fim = excecao?.horarioFim ?? padrao.fim;
  return {
    ...base,
    status: 'trabalho',
    trabalha: true,
    inicio,
    fim,
    horas: horasLiquidas(inicio, fim, pausaDoDia(f, p, diaSemana)),
    compensatoria: feriado?.tratamento === 'compensatoria',
  };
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
  /** Alguma folga da semana ainda não foi gerada (mês sem escala) — sem conferência. */
  semEscala: boolean;
}

/** Confere a semana (segunda → domingo) de um funcionário contra as regras de Parametrização. */
export function resumirSemana(f: Funcionario, segunda: Date, ctx: ContextoEscala): ResumoSemana {
  const p = ctx.parametros;
  const dias = diasDaSemana(segunda).map((d) => diaDoFuncionario(f, d, ctx));
  const trabalhados = dias.filter((d) => d.trabalha);
  const horasTotais = trabalhados.reduce((s, d) => s + d.horas, 0);
  const alertas: Alerta[] = [];
  const semEscala = dias.some((d) => d.status === 'sem_escala');
  if (semEscala) return { dias, horasTotais, diasTrabalhados: trabalhados.length, alertas, semEscala };

  const pelaMedia = folgaPelaMedia(p);
  // Pela média do mês, a semana pode passar do padrão (outra compensa); o que não pode é ficar sem descanso.
  if (horasTotais > p.horasSemanais + 0.001)
    alertas.push({ tipo: pelaMedia ? 'aviso' : 'erro', texto: `${formatarHoras(horasTotais)} na semana — passa de ${formatarHoras(p.horasSemanais)}${pelaMedia ? ' (compensar no mês)' : ''}.` });
  if (pelaMedia) {
    if (trabalhados.length === 7) alertas.push({ tipo: 'erro', texto: 'Semana sem nenhum dia de descanso.' });
  } else if (trabalhados.length > p.diasTrabalhoSemana) alertas.push({ tipo: 'erro', texto: `${trabalhados.length} dias trabalhados — o máximo é ${p.diasTrabalhoSemana}.` });

  for (const d of dias) {
    if (d.status === 'folga' && p.diasSemFolga.includes(d.diaSemana))
      alertas.push({ tipo: 'erro', texto: `Folga na ${NOMES_DIA[d.diaSemana].toLowerCase()}, que é dia sem folga.` });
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

  if (p.maxHorasDia > 0) {
    const longos = trabalhados.filter((d) => d.horas > p.maxHorasDia + 0.001);
    if (longos.length > 0)
      alertas.push({ tipo: 'aviso', texto: `${longos.map((d) => `${NOMES_DIA_CURTO[d.diaSemana]} ${formatarHoras(d.horas)}`).join(', ')}: acima de ${formatarHoras(p.maxHorasDia)} por dia.` });
  }

  if (p.maxDiasSeguidos > 0) {
    // Olha também o fim da semana anterior: a sequência sem folga atravessa a virada da semana.
    let seguidos = 0;
    for (let i = p.maxDiasSeguidos; i >= 1; i--) seguidos = diaDoFuncionario(f, somarDias(segunda, -i), ctx).trabalha ? seguidos + 1 : 0;
    let maior = 0;
    for (const d of dias) {
      seguidos = d.trabalha ? seguidos + 1 : 0;
      maior = Math.max(maior, seguidos);
    }
    if (maior > p.maxDiasSeguidos) alertas.push({ tipo: 'erro', texto: `${maior} dias seguidos sem folga (máximo ${p.maxDiasSeguidos}).` });
  }

  return { dias, horasTotais, diasTrabalhados: trabalhados.length, alertas, semEscala };
}
