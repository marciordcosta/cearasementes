import { feriadoDaData } from './feriados';
import type { ContextoEscala, DiaEscala, EscalaParametros, Excecao, Funcionario, Setor, Horarios, Turno } from './types';

export const PARAMETROS_PADRAO: EscalaParametros = {
  horasSemanais: 40,
  bancoSemanal: true,
  // Escala 5x2 fixa (EC 141/2026: dois descansos por semana); não tem campo na tela.
  diasTrabalhoSemana: 5,
  pausaMinutos: 60,
  horarioInicio: '08:00',
  horarioFim: '17:00',
  descansoMinimoHoras: 11,
  maxFolgasSemana: 2,
  diasSemExpediente: [0],
  horariosDia: {},
  maxHorasDia: 8,
  maxDiasSeguidos: 6,
  divisorHoras: 210,
  adicionalExtra: 50,
  adicionalDomingo: 100,
  mudancasHora: [],
};

/** Limites da lei, conferidos sem campo na tela: descanso entre uma jornada e outra, e jornada de um dia. */
const DESCANSO_ENTRE_JORNADAS = 11;
const MAXIMO_HORAS_DIA = 10;

export const NOMES_DIA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const NOMES_DIA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Segunda → domingo, na ordem em que a semana aparece nas telas. */
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];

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

/** Segundas-feiras das semanas que pertencem ao mês (mês da quinta-feira). */
export function semanasDoMes(ano: number, mes0: number): Date[] {
  const resultado: Date[] = [];
  let segunda = segundaDaSemana(new Date(ano, mes0, 1));
  for (let i = 0; i < 7; i++) {
    const quinta = somarDias(segunda, 3);
    if (quinta.getFullYear() === ano && quinta.getMonth() === mes0) resultado.push(segunda);
    segunda = somarDias(segunda, 7);
  }
  return resultado;
}

/** Horas que contam pra jornada da escala: o dia extra é pago ou compensado à parte. */
export const horasDaEscala = (d: DiaEscala) => (d.extra ? 0 : d.horas);

/** Folga que mudou de dia (substituição, cobertura de falta ou troca com colega). */
const MUDOU_DE_DIA = /^(Folga substituída|Troca de folga com)/;

/** Folga que passou de uma semana pra outra não cria nem tira horas: na conta do limite, a semana vale como foi gerada. */
function excecoesDaSemana(f: Funcionario, data: Date, ctx: ContextoEscala): Excecao[] {
  const de = paraISO(segundaDaSemana(data));
  const ate = paraISO(somarDias(segundaDaSemana(data), 6));
  const mudancas = ctx.excecoes.filter((e) => e.funcionarioId === f.id && e.data >= de && e.data <= ate && (e.tipo === 'folga' || e.tipo === 'trabalho') && MUDOU_DE_DIA.test(e.observacao));
  const entraramOuSairam = mudancas.reduce((s, e) => s + (e.tipo === 'folga' ? 1 : -1), 0);
  return entraramOuSairam ? ctx.excecoes.filter((e) => !mudancas.includes(e)) : ctx.excecoes;
}

/**
 * Horas do dia que entram na soma do limite, pela escala: falta, atestado e folga pelo banco são contados por fora; dia
 * extra, dia fechado e feriado a 100% já são pagos à parte.
 */
export function horasNoLimite(f: Funcionario, data: Date, ctx: ContextoEscala): number {
  if (empresaFechada(data, ctx) || feriadoDaData(paraISO(data), ctx.feriados)?.tratamento === 'compensatoria') return 0;
  const dia = diaDoFuncionario(f, data, { ...ctx, excecoes: excecoesDaSemana(f, data, ctx), afastamentos: [], folgasCompensatorias: new Set() });
  if (dia.status !== 'falta') return horasDaEscala(dia);
  const h = horarioNaData(f, ctx, data);
  return horasLiquidas(h.inicio, h.fim, h.pausa);
}

/**
 * Semana que conta pro limite: tem escala, é de depois do cadastro e não pega férias (nelas o sorteio não dá a folga
 * normal) nem é toda de afastamento. Semana cheia sem folga sorteada nem ajuste é de quem ainda não estava na escala.
 */
export function semanaNaMedia(f: Funcionario, segunda: Date, ctx: ContextoEscala): boolean {
  const datas = diasDaSemana(segunda);
  if (f.criadoEm && paraISO(datas[6]) < f.criadoEm) return false;
  const dias = datas.map((d) => diaDoFuncionario(f, d, ctx));
  if (dias.some((d) => d.afastamento === 'ferias') || dias.every((d) => ['sem_escala', 'fechado', 'feriado', 'afastamento'].includes(d.status))) return false;
  const foraDoSorteio = !f.folgaTravada && dias.filter((d) => d.trabalha).length > ctx.parametros.diasTrabalhoSemana && dias.every((d) => !d.excecao && !ctx.folgasGeradas.has(`${f.id}|${d.data}`));
  return !foraDoSorteio;
}

/**
 * Média semanal da escala COMO FOI GERADA (orientação): o que veio depois (mudança de folga, falta, atestado, férias,
 * folga pelo banco) não muda o número. null = nenhuma semana com escala.
 */
export function mediaDaEscala(f: Funcionario, segundas: Date[], ctx: ContextoEscala): number | null {
  const gerada = { ...ctx, excecoes: ctx.excecoes.filter((e) => e.observacao === 'Ajuste na prévia'), afastamentos: [], folgasCompensatorias: new Set<string>() };
  let total = 0;
  let semanas = 0;
  for (const segunda of segundas) {
    const datas = diasDaSemana(segunda);
    const dias = datas.map((d) => diaDoFuncionario(f, d, gerada));
    if (dias.every((d) => ['sem_escala', 'fechado', 'feriado'].includes(d.status))) continue;
    // Férias já lançadas no sorteio: a semana saiu sem folga e não é uma semana normal.
    if (!dias.some((d) => d.status === 'folga') && datas.some((d) => diaDoFuncionario(f, d, ctx).afastamento === 'ferias')) continue;
    total += dias.reduce((s, d) => s + horasDaEscala(d), 0);
    semanas++;
  }
  return semanas ? total / semanas : null;
}

export interface JornadaSimulada {
  /** Dias em que a empresa abre, com o horário e as horas líquidas de cada um. */
  dias: { dia: number; inicio: string; fim: string; pausa: number; horas: number }[];
  /** Semana menos e mais carregada, conforme os dias em que a folga cai. */
  menor: number;
  maior: number;
  /** Com uma folga só entre os dias abertos: quanto a semana soma conforme o dia dela. */
  porFolga: { horas: number; dias: number[] }[];
  /** Média por semana, com a folga se revezando por igual. */
  media: number;
  /** Média por semana num mês de 4 semanas com 0, 1 e 2 folgas no sábado (null: sábado fechado ou não muda a conta). */
  porSabados: [number, number, number] | null;
}

/**
 * Estimativa das horas pelas regras, com o horário geral e o de cada dia: a folga se revezando por igual entre os
 * dias abertos. Não considera feriados, afastamentos nem horário próprio.
 */
export function simularJornada(p: EscalaParametros): JornadaSimulada {
  const dias = ORDEM_DIAS.filter((d) => !p.diasSemExpediente.includes(d)).map((d) => {
    const h = p.horariosDia[d] ?? { inicio: p.horarioInicio, fim: p.horarioFim };
    const pausa = p.horariosDia[d]?.pausaMinutos ?? p.pausaMinutos;
    return { dia: d, inicio: h.inicio, fim: h.fim, pausa, horas: horasLiquidas(h.inicio, h.fim, pausa) };
  });
  const folgas = Math.max(0, dias.length - p.diasTrabalhoSemana);
  const soma = (v: number[]) => v.reduce((s, x) => s + x, 0);
  const total = soma(dias.map((d) => d.horas));
  const horas = dias.map((d) => d.horas).sort((a, b) => a - b);
  const porFolga: JornadaSimulada['porFolga'] = [];
  if (folgas === 1) {
    for (const d of dias) {
      const semana = total - d.horas;
      const grupo = porFolga.find((g) => Math.abs(g.horas - semana) < 0.001);
      if (grupo) grupo.dias.push(d.dia);
      else porFolga.push({ horas: semana, dias: [d.dia] });
    }
  }
  const semanaSemSabado = dias.filter((d) => d.dia !== 6).map((d) => total - d.horas);
  const sabado = dias.find((d) => d.dia === 6);
  let porSabados: JornadaSimulada['porSabados'] = null;
  if (folgas === 1 && sabado && semanaSemSabado.length > 0) {
    const comum = soma(semanaSemSabado) / semanaSemSabado.length;
    const noSabado = total - sabado.horas;
    const mes = (n: number) => (n * noSabado + (4 - n) * comum) / 4;
    if (Math.abs(noSabado - comum) > 0.001) porSabados = [mes(0), mes(1), mes(2)];
  }
  return {
    dias,
    porSabados,
    menor: total - soma(horas.slice(horas.length - folgas)),
    maior: total - soma(horas.slice(0, folgas)),
    porFolga,
    media: total - (folgas ? (folgas * soma(horas)) / horas.length : 0),
  };
}

/** Horário vem do setor (sem setor, o das regras). Banco de horas só calcula com o setor e o cadastro marcados. */
export function comSetor(f: Funcionario, setores: Setor[]): Funcionario {
  const s = setores.find((x) => x.id === f.setorId);
  const doCadastro = f.bancoNoCadastro ?? f.calculaPonto;
  return { ...f, horarios: s?.horarios ?? null, bancoNoCadastro: doCadastro, calculaPonto: doCadastro && (s?.calculaPonto ?? true) };
}

/** Turno do horário próprio que vale no dia da semana (sem dia informado, o de segunda a sexta). */
const turnoDoDia = (h: Horarios | null | undefined, diaSemana?: number): Turno | null => (diaSemana === 0 ? h?.domingo : diaSemana === 6 ? h?.sabado : h?.semana) ?? null;

/** O horário padrão visto como os três blocos (o de segunda a sexta é o do primeiro dia útil aberto). */
export function horariosPadrao(p: EscalaParametros): Horarios {
  const turno = (d: number): Turno => ({ inicio: p.horariosDia[d]?.inicio ?? p.horarioInicio, fim: p.horariosDia[d]?.fim ?? p.horarioFim, pausaMinutos: p.horariosDia[d]?.pausaMinutos ?? p.pausaMinutos });
  const aberto = (d: number) => !p.diasSemExpediente.includes(d);
  return { semana: turno([1, 2, 3, 4, 5].find(aberto) ?? 1), sabado: aberto(6) ? turno(6) : null, domingo: aberto(0) ? turno(0) : null };
}

/** Grava os três blocos nas regras; sábado ou domingo sem horário vira dia sem expediente. */
export function comHorariosPadrao(p: EscalaParametros, h: Horarios): EscalaParametros {
  const fechado = (d: number) => (d === 6 ? !h.sabado : d === 0 ? !h.domingo : p.diasSemExpediente.includes(d));
  return {
    ...p,
    horarioInicio: h.semana.inicio,
    horarioFim: h.semana.fim,
    pausaMinutos: h.semana.pausaMinutos,
    horariosDia: Object.fromEntries(([[6, h.sabado], [0, h.domingo]] as const).flatMap(([d, turno]) => (turno ? [[d, turno]] : []))),
    diasSemExpediente: ORDEM_DIAS.filter(fechado),
  };
}

/** Ex.: `Seg–Sex 07:30–17:00 · Sáb 07:30–13:00`. */
export function resumoDosHorarios(h: Horarios): string {
  const blocos: [string, Turno | null][] = [['Seg–Sex', h.semana], ['Sáb', h.sabado], ['Dom', h.domingo]];
  return blocos.flatMap(([nome, t]) => (t ? [`${nome} ${t.inicio}–${t.fim}`] : [])).join(' · ');
}

/** Horário do dia: o do setor (se tiver próprio) → o específico do dia da semana (ex.: sábado) → o geral. */
export function horarioDoFuncionario(f: Funcionario, p: EscalaParametros, diaSemana?: number): { inicio: string; fim: string } {
  const proprio = turnoDoDia(f.horarios, diaSemana);
  if (proprio) return { inicio: proprio.inicio, fim: proprio.fim };
  const doDia = diaSemana === undefined ? undefined : p.horariosDia[diaSemana];
  return doDia ? { inicio: doDia.inicio, fim: doDia.fim } : { inicio: p.horarioInicio, fim: p.horarioFim };
}

/** Mês (chave `yyyy-mm`) a que a semana de `d` pertence: o mês da quinta-feira dela. */
export function chaveMesDaSemana(d: Date): string {
  const quinta = somarDias(segundaDaSemana(d), 3);
  return `${quinta.getFullYear()}-${String(quinta.getMonth() + 1).padStart(2, '0')}`;
}

/** Pausa do dia: a do horário do setor, senão a do dia da semana (ex.: sábado sem intervalo), senão a geral. */
export function pausaDoDia(f: Funcionario, p: EscalaParametros, diaSemana: number): number {
  return turnoDoDia(f.horarios, diaSemana)?.pausaMinutos ?? p.horariosDia[diaSemana]?.pausaMinutos ?? p.pausaMinutos;
}

/** Folga coletiva na semana: ela é o descanso, então a folga sorteada de lá vira dia de trabalho. */
export function trocadaPorColetiva(data: Date, ctx: ContextoEscala): boolean {
  const segunda = segundaDaSemana(data);
  const de = paraISO(segunda);
  const ate = paraISO(somarDias(segunda, 6));
  const dia = paraISO(data);
  return ctx.feriados.some((f) => f.coletiva && f.data >= de && f.data <= ate && dia >= (f.criadoEm ? paraISO(new Date(f.criadoEm)) : ''));
}

/** Horário e intervalo previstos na data: o do feriado (quando tem um próprio), senão o de sempre. */
export function horarioNaData(f: Funcionario, ctx: ContextoEscala, data: Date): { inicio: string; fim: string; pausa: number } {
  const feriado = feriadoDaData(paraISO(data), ctx.feriados);
  if (feriado?.horarioInicio && feriado.horarioFim) return { inicio: feriado.horarioInicio, fim: feriado.horarioFim, pausa: feriado.pausaMinutos ?? 0 };
  const dia = data.getDay();
  return { ...horarioDoFuncionario(f, ctx.parametros, dia), pausa: pausaDoDia(f, ctx.parametros, dia) };
}

/** A empresa não abre nesse dia (dia sem expediente ou feriado fechado); só trabalha quem o administrador escalar. */
export function empresaFechada(data: Date, ctx: ContextoEscala): boolean {
  return ctx.parametros.diasSemExpediente.includes(data.getDay()) || feriadoDaData(paraISO(data), ctx.feriados)?.tratamento === 'fechado';
}

/**
 * Resolve o que o funcionário faz em uma data. Ordem de prioridade:
 * férias/atestado → folga/falta ajustada → folga compensatória → ajuste manual do dia → dia da semana sem expediente →
 * feriado fechado → folga (fixa se travada; senão a gerada pro mês) → trabalho.
 */
export function diaDoFuncionario(f: Funcionario, data: Date, ctx: ContextoEscala): DiaEscala {
  const p = ctx.parametros;
  const iso = paraISO(data);
  const diaSemana = data.getDay();
  const excecao = ctx.excecoes.find((e) => e.funcionarioId === f.id && e.data === iso) ?? null;
  const feriado = feriadoDaData(iso, ctx.feriados);
  const base = { data: iso, diaSemana, excecao, feriado: feriado?.nome ?? null, compensatoria: false, extra: false, afastamento: null };
  const semTrabalho = (status: DiaEscala['status'], afastamento: DiaEscala['afastamento'] = null): DiaEscala => ({
    ...base,
    status,
    afastamento,
    trabalha: false,
    inicio: null,
    fim: null,
    horas: 0,
  });

  // Férias e atestado valem sobre tudo (ex.: a falta registrada antes de o atestado chegar).
  const afastamento = ctx.afastamentos.find((a) => a.funcionarioId === f.id && iso >= a.dataInicio && iso <= a.dataFim);
  if (afastamento) return semTrabalho('afastamento', afastamento.tipo);
  if (excecao?.tipo === 'folga') return semTrabalho('folga');
  if (excecao?.tipo === 'falta') return semTrabalho('falta');
  // Vale sobre um ajuste de trabalho que já existia no dia: desfeita a folga, o ajuste volta a valer.
  if ((!excecao || excecao.tipo === 'trabalho') && ctx.folgasCompensatorias.has(`${f.id}|${iso}`)) return { ...semTrabalho('folga'), compensatoria: true };

  if (!excecao) {
    if (p.diasSemExpediente.includes(diaSemana)) return semTrabalho('fechado');
    if (feriado?.tratamento === 'fechado') return semTrabalho('feriado');
    if (f.folgaTravada) {
      if (f.folgas.includes(diaSemana)) return semTrabalho('folga');
    } else if (!ctx.mesesGerados.has(chaveMesDaSemana(data))) {
      return semTrabalho('sem_escala');
    } else if (ctx.folgasGeradas.has(`${f.id}|${iso}`) && !trocadaPorColetiva(data, ctx)) {
      return semTrabalho('folga');
    }
  }

  const padrao = horarioNaData(f, ctx, data);
  const inicio = excecao?.horarioInicio ?? padrao.inicio;
  const fim = excecao?.horarioFim ?? padrao.fim;
  return {
    ...base,
    status: 'trabalho',
    trabalha: true,
    inicio,
    fim,
    horas: horasLiquidas(inicio, fim, padrao.pausa),
    extra: excecao?.tipo === 'extra',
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

  const extras = trabalhados.filter((d) => d.extra).length;
  // Com o banco semanal, o que a escala passa do limite em cada semana acumula. No mensal só a média do mês conta. O dia extra é à parte.
  const daEscala = semanaNaMedia(f, segunda, ctx) ? diasDaSemana(segunda).reduce((s, d) => s + horasNoLimite(f, d, ctx), 0) : 0;
  if (p.bancoSemanal && daEscala > p.horasSemanais + 0.001) {
    const passa = formatarHoras(daEscala - p.horasSemanais);
    alertas.push({ tipo: 'aviso', texto: `${formatarHoras(daEscala)} na semana — ${passa} acima de ${formatarHoras(p.horasSemanais)}${f.calculaPonto ? ', vai pro banco de horas' : ''}.` });
  }
  if (trabalhados.length - extras > p.diasTrabalhoSemana) alertas.push({ tipo: 'erro', texto: `${trabalhados.length - extras} dias trabalhados — o máximo é ${p.diasTrabalhoSemana}.` });
  if (extras > 0) alertas.push({ tipo: 'aviso', texto: `${extras} dia(s) extra na semana: ${trabalhados.length} dias trabalhados.` });

  // Dia sem expediente conta como folga; feriado, compensatória, férias, atestado e falta não.
  const folgas = dias.filter((d) => (d.status === 'folga' && !d.compensatoria) || d.status === 'fechado').length;
  if (folgas > p.maxFolgasSemana) alertas.push({ tipo: 'erro', texto: `${folgas} folgas — o máximo é ${p.maxFolgasSemana}.` });

  for (let i = 0; i < 6; i++) {
    const a = dias[i];
    const b = dias[i + 1];
    if (!a.trabalha || !b.trabalha || !a.inicio || !a.fim || !b.inicio) continue;
    let descansoMin = minutosDe(b.inicio) + 24 * 60 - minutosDe(a.fim);
    if (minutosDe(a.fim) < minutosDe(a.inicio)) descansoMin -= 24 * 60; // turno que virou a meia-noite
    if (descansoMin / 60 < DESCANSO_ENTRE_JORNADAS - 0.001)
      alertas.push({
        tipo: 'aviso',
        texto: `Descanso de ${formatarHoras(descansoMin / 60)} entre ${NOMES_DIA_CURTO[a.diaSemana]} e ${NOMES_DIA_CURTO[b.diaSemana]} (mínimo ${formatarHoras(DESCANSO_ENTRE_JORNADAS)}).`,
      });
  }

  const longos = trabalhados.filter((d) => d.horas > MAXIMO_HORAS_DIA + 0.001);
  if (longos.length > 0)
    alertas.push({ tipo: 'aviso', texto: `${longos.map((d) => `${NOMES_DIA_CURTO[d.diaSemana]} ${formatarHoras(d.horas)}`).join(', ')}: acima de ${formatarHoras(MAXIMO_HORAS_DIA)} por dia.` });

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
