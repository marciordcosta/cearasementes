/**
 * Controle de horas: compara o horário lançado pelo administrador com o previsto na escala.
 * É apoio gerencial — não é registro eletrônico de ponto nem folha de pagamento.
 */
import { horarioNaData, deISO, diaDoFuncionario, empresaFechada, formatarHoras, horasLiquidas, minutosDe, paraISO, segundaDaSemana, semanasDoMes, somarDias } from './calculations';
import { feriadoDaData } from './feriados';
import type { ContextoEscala, DiaEscala, EscalaParametros, Funcionario, RegistroPonto, Solicitacao } from './types';

export interface Apuracao {
  dia: DiaEscala;
  registro: RegistroPonto | null;
  /** Horas que a escala previa pro dia (na falta, as que deveria ter feito). */
  previstas: number;
  /** null = sem entrada e saída lançadas. */
  trabalhadas: number | null;
  extra: number;
  debito: number;
  /** Falta, atraso ou saída abonados: ficam registrados no extrato, fora da conta. */
  abonado: number;
  /** Atraso, saída antecipada ou intervalo maior coberto pela tolerância: não desconta e aparece no extrato. */
  tolerado: number;
  /** Extra com adicional de domingo/feriado. */
  adicionalCheio: boolean;
  /** Parte da extra que vem da própria escala: as horas da semana que passam do limite. */
  semana: number;
}

export function formatarSaldo(h: number): string {
  if (Math.round(Math.abs(h) * 60) === 0) return '0h';
  return `${h < 0 ? '−' : '+'}${formatarHoras(Math.abs(h))}`;
}

/** Minutos das saídas não programadas que caem dentro da jornada lançada. */
function minutosFora(r: RegistroPonto): number {
  if (!r.entrada || !r.saida) return 0;
  const ini = minutosDe(r.entrada);
  const fim = minutosDe(r.saida);
  return r.saidas.reduce((s, x) => s + Math.max(0, Math.min(fim, minutosDe(x.fim)) - Math.max(ini, minutosDe(x.inicio))), 0);
}

export function horasTrabalhadas(r: RegistroPonto): number | null {
  if (!r.entrada || !r.saida) return null;
  return Math.max(0, horasLiquidas(r.entrada, r.saida, r.pausaMinutos) - minutosFora(r) / 60);
}

/** Tolerância da lei (CLT art. 58 §1º): por marcação e no total do dia. */
export const TOLERANCIA_MARCACAO = 5;
export const TOLERANCIA_DIA = 10;

/**
 * Variações de até 5 min por marcação e 10 no dia não descontam nem viram extra. Passou de qualquer um dos limites,
 * conta tudo (TST, súmula 366). Saída no meio do dia não entra na tolerância.
 */
function dentroDaTolerancia(r: RegistroPonto, dia: DiaEscala, pausaPrevista: number): boolean {
  if (!dia.inicio || !dia.fim || !r.entrada || !r.saida || r.saidas.length > 0) return false;
  const variacoes = [minutosDe(r.entrada) - minutosDe(dia.inicio), minutosDe(r.saida) - minutosDe(dia.fim), r.pausaMinutos - pausaPrevista].map(Math.abs);
  return Math.max(...variacoes) <= TOLERANCIA_MARCACAO && variacoes.reduce((s, v) => s + v, 0) <= TOLERANCIA_DIA;
}

/** Feriado em que se trabalha com as horas somando a 100% (tratamento 'compensatoria' no banco). */
export const feriadoEm100 = (data: string, ctx: ContextoEscala) => feriadoDaData(data, ctx.feriados)?.tratamento === 'compensatoria';

/** Horas que faltaram na jornada, sem compensar com o que passou: atraso, saída antes, intervalo maior e saídas no meio. */
function horasEmAtraso(r: RegistroPonto, dia: DiaEscala, pausaPrevista: number): number {
  if (!dia.inicio || !dia.fim || !r.entrada || !r.saida || dia.fim < dia.inicio) return 0;
  const minutos = Math.max(0, minutosDe(r.entrada) - minutosDe(dia.inicio)) + Math.max(0, minutosDe(dia.fim) - minutosDe(r.saida)) + Math.max(0, r.pausaMinutos - pausaPrevista) + minutosFora(r);
  return Math.min(minutos / 60, dia.horas);
}

/** Horas do dia que entram na soma do limite: dia extra, dia fechado e feriado a 100% já são pagos à parte. */
function horasNoLimite(f: Funcionario, d: Date, ctx: ContextoEscala): number {
  const dia = diaDoFuncionario(f, d, ctx);
  return dia.trabalha && !dia.extra && !empresaFechada(d, ctx) && !feriadoEm100(paraISO(d), ctx) ? dia.horas : 0;
}

const sobrasDoMes = new WeakMap<ContextoEscala, WeakMap<Funcionario, Map<string, Map<string, number>>>>();

/**
 * Banco mensal: só vira extra o que a média das semanas do mês (as mesmas da coluna "Média semanal") passar do limite.
 * A sobra cai nos últimos dias trabalhados do mês.
 */
function excedenteDoMes(f: Funcionario, data: string, ctx: ContextoEscala): number {
  let porFuncionario = sobrasDoMes.get(ctx);
  if (!porFuncionario) sobrasDoMes.set(ctx, (porFuncionario = new WeakMap()));
  let porMes = porFuncionario.get(f);
  if (!porMes) porFuncionario.set(f, (porMes = new Map()));
  const mes = data.slice(0, 7);
  let dias = porMes.get(mes);
  if (!dias) {
    porMes.set(mes, (dias = new Map()));
    const d = deISO(data);
    const semanas = semanasDoMes(d.getFullYear(), d.getMonth())
      .map((segunda) => Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)))
      .filter((semana) => semana.some((x) => !['sem_escala', 'fechado', 'feriado'].includes(diaDoFuncionario(f, x, ctx).status)));
    const todos = semanas.flat();
    let sobra = todos.reduce((s, x) => s + horasNoLimite(f, x, ctx), 0) - ctx.parametros.horasSemanais * semanas.length;
    for (let i = todos.length - 1; i >= 0 && sobra > 0.001; i--) {
      const iso = paraISO(todos[i]);
      if (!iso.startsWith(mes)) continue;
      const parte = Math.min(sobra, horasNoLimite(f, todos[i], ctx));
      if (parte > 0) dias.set(iso, parte);
      sobra -= parte;
    }
  }
  return dias.get(data) ?? 0;
}

/**
 * Horas da escala que passam do limite semanal e caem nesse dia: somando de segunda em diante, o que ultrapassa acumula
 * como extra.
 */
function excedenteDaSemana(f: Funcionario, data: string, ctx: ContextoEscala): number {
  const limite = ctx.parametros.horasSemanais;
  if (!f.calculaPonto || !(limite > 0)) return 0;
  if (!ctx.parametros.bancoSemanal) return excedenteDoMes(f, data, ctx);
  const horasDe = (d: Date) => horasNoLimite(f, d, ctx);
  const hoje = deISO(data);
  const doDia = horasDe(hoje);
  if (doDia === 0) return 0;
  let antes = 0;
  for (let d = segundaDaSemana(hoje); paraISO(d) < data; d = somarDias(d, 1)) antes += horasDe(d);
  const passa = Math.min(doDia, antes + doDia - limite);
  return passa > 0.001 ? passa : 0;
}

export function apurarDia(f: Funcionario, data: string, ctx: ContextoEscala): Apuracao {
  const a = apurarJornada(f, data, ctx);
  // Só vale com o dia cumprido: horário lançado, ou o dia já passou.
  if (a.trabalhadas === null && data >= paraISO(new Date())) return a;
  const semana = excedenteDaSemana(f, data, ctx);
  return semana ? { ...a, semana, extra: a.extra + semana } : a;
}

/** O dia isolado: o horário lançado contra o previsto. */
function apurarJornada(f: Funcionario, data: string, ctx: ContextoEscala): Apuracao {
  const d = deISO(data);
  const dia = diaDoFuncionario(f, d, ctx);
  const registro = ctx.pontos.get(`${f.id}|${data}`) ?? null;
  const emDobro = feriadoEm100(data, ctx);
  const feriado = feriadoDaData(data, ctx.feriados);
  const adicionalCheio = d.getDay() === 0 || emDobro || (feriado?.tratamento === 'fechado' && !feriado.coletiva);
  // Escala criada em dia fechado não é jornada prevista: tudo o que for lançado nela é hora extra.
  const fechada = empresaFechada(d, ctx);
  const base: Apuracao = { dia, registro, previstas: fechada || dia.extra || emDobro ? 0 : dia.horas, trabalhadas: null, extra: 0, debito: 0, abonado: 0, tolerado: 0, adicionalCheio, semana: 0 };

  if (dia.status === 'falta') {
    const h = horarioNaData(f, ctx, d);
    const previstas = horasLiquidas(h.inicio, h.fim, h.pausa);
    const perdidas = f.calculaPonto ? previstas : 0;
    return { ...base, previstas, trabalhadas: 0, debito: registro?.abonado ? 0 : perdidas, abonado: registro?.abonado ? perdidas : 0 };
  }
  // Férias e atestado valem sobre o que já estava lançado: saída cedo pro médico não vira hora extra.
  if (dia.status === 'afastamento') return base;
  // Dia extra sem horário lançado: passado o dia, conta o horário padrão. Até lá o administrador pode informar o real.
  if ((dia.extra || (emDobro && dia.trabalha)) && !registro?.entrada && data < paraISO(new Date())) return { ...base, trabalhadas: dia.horas, extra: f.calculaPonto ? dia.horas : 0 };
  const trabalhadas = registro ? horasTrabalhadas(registro) : null;
  if (!registro || trabalhadas === null) return base;
  if (!f.calculaPonto) return { ...base, trabalhadas };

  const prevista = dia.trabalha && !fechada && !dia.extra && !emDobro;
  const pausaPrevista = horarioNaData(f, ctx, d).pausa;
  if (prevista && dentroDaTolerancia(registro, dia, pausaPrevista)) return { ...base, trabalhadas, tolerado: horasEmAtraso(registro, dia, pausaPrevista) };
  // O atraso e o que passou do horário aparecem cada um no seu lado; a diferença entre eles é o saldo do dia.
  const diferenca = trabalhadas - (prevista ? dia.horas : 0);
  const ausente = Math.max(0, -diferenca, prevista ? horasEmAtraso(registro, dia, pausaPrevista) : 0);
  const extra = Math.max(0, diferenca + ausente);
  return { ...base, trabalhadas, extra, debito: registro.abonado ? 0 : ausente, abonado: registro.abonado ? ausente : 0 };
}

export interface Fechamento {
  previstas: number;
  trabalhadas: number;
  diasLancados: number;
  /** Dias de trabalho já passados sem entrada e saída: contam como cumpridos no horário. */
  semLancamento: number;
  extra: number;
  extraCheio: number;
  debito: number;
  /** Dias de falta no mês e quantos deles foram abonados. Mensalista: falta desconta por dia, fora do saldo de horas. */
  faltas: number;
  faltasAbonadas: number;
  /** Todos os atrasos e saídas, inclusive os abonados e tolerados, e quanto deles não desconta. */
  ausencias: number;
  abonoAusencias: number;
  /** Descansos semanais (DSR) perdidos por falta não abonada: um por semana. */
  dsr: number;
  /** Horas trocadas por folga compensatória no mês. */
  folgas: number;
  /** Horas: extra + extraCheio − débito − folgas. */
  saldo: number;
}

/** Falta não abonada nesse dia faz perder o DSR da semana; só a primeira da semana conta (mesmo que a semana vire o mês). */
export function perdeDsr(f: Funcionario, data: string, ctx: ContextoEscala): boolean {
  const falta = (d: string) => {
    const a = apurarDia(f, d, ctx);
    return a.dia.status === 'falta' && a.debito > 0;
  };
  if (!falta(data)) return false;
  for (let d = segundaDaSemana(deISO(data)); paraISO(d) < data; d = somarDias(d, 1)) if (falta(paraISO(d))) return false;
  return true;
}

/**
 * Folgas pelo banco que de fato saem do saldo no período (`yyyy-mm`). Se o dia deixou de ser de trabalho por outro motivo
 * (atestado, férias, falta, folga ou feriado lançado depois), as horas não são cobradas.
 */
export function folgasDoBanco(f: Funcionario, prefixo: string, ctx: ContextoEscala, solicitacoes: Solicitacao[]): Solicitacao[] {
  return solicitacoes.filter((s) => {
    if (s.funcionarioId !== f.id || s.status !== 'aprovada' || s.horas === null || !s.dataA.startsWith(prefixo)) return false;
    const d = deISO(s.dataA);
    if (!diaDoFuncionario(f, d, ctx).compensatoria) return false;
    const semEla = diaDoFuncionario(f, d, { ...ctx, folgasCompensatorias: new Set([...ctx.folgasCompensatorias].filter((k) => k !== `${f.id}|${s.dataA}`)) });
    return semEla.trabalha || semEla.status === 'sem_escala';
  });
}

export function fecharMes(f: Funcionario, ano: number, mes0: number, ctx: ContextoEscala, solicitacoes: Solicitacao[]): Fechamento {
  const hoje = paraISO(new Date());
  const r = { previstas: 0, trabalhadas: 0, diasLancados: 0, semLancamento: 0, extra: 0, extraCheio: 0, debito: 0, faltas: 0, faltasAbonadas: 0, ausencias: 0, abonoAusencias: 0, dsr: 0, folgas: 0 };
  const ultimo = new Date(ano, mes0 + 1, 0).getDate();
  // `mes0` fora de 0–11 vira o ano vizinho (ex.: −1 = dezembro anterior).
  const prefixo = paraISO(new Date(ano, mes0, 1)).slice(0, 7);
  for (let n = 1; n <= ultimo; n++) {
    const data = `${prefixo}-${String(n).padStart(2, '0')}`;
    const a = apurarDia(f, data, ctx);
    r.previstas += a.previstas;
    if (a.registro && a.trabalhadas !== null) {
      r.trabalhadas += a.trabalhadas;
      r.diasLancados++;
    } else if (a.dia.trabalha && !a.dia.extra && data < hoje) r.semLancamento++;
    if (a.adicionalCheio) r.extraCheio += a.extra;
    else r.extra += a.extra;
    if (a.dia.status === 'falta') {
      r.faltas++;
      if (a.registro?.abonado) r.faltasAbonadas++;
    } else {
      r.debito += a.debito;
      r.ausencias += a.debito + a.abonado + a.tolerado;
      r.abonoAusencias += a.abonado + a.tolerado;
    }
    if (perdeDsr(f, data, ctx)) r.dsr++;
  }
  r.folgas = folgasDoBanco(f, prefixo, ctx, solicitacoes).reduce((s, x) => s + (x.horas ?? 0), 0);

  return { ...r, saldo: r.extra + r.extraCheio - r.debito - r.folgas };
}

/** Divisor e adicionais que valem no mês (`yyyy-mm`): a mudança programada mais recente até ele, senão os valores base. */
export function taxasDoMes(p: EscalaParametros, mes: string) {
  const mudanca = p.mudancasHora.filter((m) => m.desde && m.desde <= mes).sort((a, b) => b.desde.localeCompare(a.desde))[0];
  const { divisorHoras, adicionalExtra, adicionalDomingo } = mudanca ?? p;
  return { divisorHoras, adicionalExtra, adicionalDomingo };
}

export const formatarReais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
