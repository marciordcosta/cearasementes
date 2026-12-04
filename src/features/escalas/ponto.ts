/**
 * Controle de horas: compara o horário lançado pelo administrador com o previsto na escala.
 * É apoio gerencial — não é registro eletrônico de ponto nem folha de pagamento.
 */
import { deISO, diaDoFuncionario, empresaFechada, formatarHoras, horarioDoFuncionario, horasLiquidas, minutosDe, paraISO, pausaDoDia, segundaDaSemana, somarDias } from './calculations';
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
  /** Atraso ou saída antecipada coberto pela tolerância: não desconta e aparece no extrato. */
  tolerado: number;
  /** Qual dia de tolerância do mês foi usado (1, 2, …); 0 = nenhum. */
  diaDeTolerancia: number;
  /** Caberia na tolerância, mas os dias do mês já tinham acabado: descontado. */
  toleranciaEsgotada: boolean;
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

/**
 * Pouco tempo a mais não vira extra (CLT art. 58 §1º): até metade da tolerância por marcação e a tolerância no dia.
 * Tempo a menos não passa por aqui: só o atraso na entrada é tolerado.
 */
function sobraIgnorada(r: RegistroPonto, dia: DiaEscala, diferencaMin: number, p: EscalaParametros): boolean {
  if (diferencaMin <= 0 || !dia.inicio || !dia.fim || !r.entrada || !r.saida || r.saidas.length > 0) return false;
  const chegada = minutosDe(dia.inicio) - minutosDe(r.entrada);
  const saida = minutosDe(r.saida) - minutosDe(dia.fim);
  const intervalo = diferencaMin - chegada - saida;
  const porMarcacao = p.toleranciaMinutos / 2;
  return Math.max(chegada, saida, intervalo) <= porMarcacao && Math.abs(chegada) + Math.abs(saida) + Math.abs(intervalo) <= p.toleranciaMinutos;
}

/** Feriado em que se trabalha com as horas somando a 100% (tratamento 'compensatoria' no banco). */
export const feriadoEm100 = (data: string, ctx: ContextoEscala) => feriadoDaData(data, ctx.feriados)?.tratamento === 'compensatoria';

/**
 * Horas de atraso na entrada que a tolerância cobre (0 = nada a tolerar). Saída antecipada, intervalo maior e saída no
 * meio do dia descontam. Falta, atraso já abonado ou compensado no mesmo dia não gastam tolerância.
 */
function atrasoToleravel(f: Funcionario, data: string, ctx: ContextoEscala): number {
  const registro = ctx.pontos.get(`${f.id}|${data}`);
  if (!registro?.entrada || registro.abonado || !f.calculaPonto || feriadoEm100(data, ctx)) return 0;
  const d = deISO(data);
  const dia = diaDoFuncionario(f, d, ctx);
  const trabalhadas = horasTrabalhadas(registro);
  if (trabalhadas === null || !dia.inicio || !dia.trabalha || dia.extra || empresaFechada(d, ctx)) return 0;
  const atraso = minutosDe(registro.entrada) - minutosDe(dia.inicio);
  if (atraso <= 0 || atraso > ctx.parametros.toleranciaMinutos) return 0;
  return Math.max(0, Math.min(atraso, Math.round((dia.horas - trabalhadas) * 60))) / 60;
}

/** Quantos dias do mês, antes de `data`, tiveram algo a tolerar. */
function toleranciasAntes(f: Funcionario, data: string, ctx: ContextoEscala): number {
  let n = 0;
  for (let d = 1; d < Number(data.slice(8)); d++) if (atrasoToleravel(f, `${data.slice(0, 8)}${String(d).padStart(2, '0')}`, ctx) > 0) n++;
  return n;
}

/** Horas que faltaram na jornada, sem compensar com o que passou: atraso, saída antes, intervalo maior e saídas no meio. */
function horasEmAtraso(r: RegistroPonto, dia: DiaEscala, pausaPrevista: number): number {
  if (!dia.inicio || !dia.fim || !r.entrada || !r.saida || dia.fim < dia.inicio) return 0;
  const minutos = Math.max(0, minutosDe(r.entrada) - minutosDe(dia.inicio)) + Math.max(0, minutosDe(dia.fim) - minutosDe(r.saida)) + Math.max(0, r.pausaMinutos - pausaPrevista) + minutosFora(r);
  return Math.min(minutos / 60, dia.horas);
}

/**
 * Horas da escala que passam do limite semanal e caem nesse dia: somando de segunda em diante, o que ultrapassa acumula
 * como extra. Dia extra, dia fechado e feriado a 100% já são pagos à parte e não entram na soma.
 */
function excedenteDaSemana(f: Funcionario, data: string, ctx: ContextoEscala): number {
  const limite = ctx.parametros.horasSemanais;
  if (!f.calculaPonto || !(limite > 0)) return 0;
  const horasDe = (d: Date) => {
    const dia = diaDoFuncionario(f, d, ctx);
    return dia.trabalha && !dia.extra && !empresaFechada(d, ctx) && !feriadoEm100(paraISO(d), ctx) ? dia.horas : 0;
  };
  const hoje = deISO(data);
  const doDia = horasDe(hoje);
  if (doDia === 0) return 0;
  let antes = 0;
  for (let d = segundaDaSemana(hoje); paraISO(d) < data; d = somarDias(d, 1)) antes += horasDe(d);
  const passa = Math.min(doDia, antes + doDia - limite);
  return passa > 0.001 ? passa : 0;
}

/** Quanto a escala dos dias dados manda pro banco de horas, cumprida como está. */
export const saldoDaEscala = (f: Funcionario, datas: Date[], ctx: ContextoEscala) => datas.reduce((s, d) => s + excedenteDaSemana(f, paraISO(d), ctx), 0);

export function apurarDia(f: Funcionario, data: string, ctx: ContextoEscala): Apuracao {
  const a = apurarJornada(f, data, ctx);
  // Só vale com o dia cumprido: horário lançado, ou o dia já passou.
  if (a.trabalhadas === null && data >= paraISO(new Date())) return a;
  const semana = excedenteDaSemana(f, data, ctx);
  return semana ? { ...a, semana, extra: a.extra + semana } : a;
}

/** O dia isolado: o horário lançado contra o previsto. */
function apurarJornada(f: Funcionario, data: string, ctx: ContextoEscala): Apuracao {
  const p = ctx.parametros;
  const d = deISO(data);
  const dia = diaDoFuncionario(f, d, ctx);
  const registro = ctx.pontos.get(`${f.id}|${data}`) ?? null;
  const emDobro = feriadoEm100(data, ctx);
  const adicionalCheio = d.getDay() === 0 || emDobro || feriadoDaData(data, ctx.feriados)?.tratamento === 'fechado';
  // Escala criada em dia fechado não é jornada prevista: tudo o que for lançado nela é hora extra.
  const fechada = empresaFechada(d, ctx);
  const base: Apuracao = { dia, registro, previstas: fechada || dia.extra || emDobro ? 0 : dia.horas, trabalhadas: null, extra: 0, debito: 0, abonado: 0, tolerado: 0, diaDeTolerancia: 0, toleranciaEsgotada: false, adicionalCheio, semana: 0 };

  if (dia.status === 'falta') {
    const h = horarioDoFuncionario(f, p, d.getDay());
    const previstas = horasLiquidas(h.inicio, h.fim, pausaDoDia(f, p, d.getDay()));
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
  let diferenca = trabalhadas - (prevista ? dia.horas : 0);
  let { tolerado, diaDeTolerancia, toleranciaEsgotada } = base;
  let ignorado = false;
  let coberto = 0;
  const toleravel = atrasoToleravel(f, data, ctx);
  if (toleravel > 0) {
    const uso = toleranciasAntes(f, data, ctx) + 1;
    if (p.toleranciaDiasMes > 0 && uso > p.toleranciaDiasMes) toleranciaEsgotada = true;
    else {
      tolerado = coberto = toleravel;
      diaDeTolerancia = uso;
    }
  } else if (prevista && sobraIgnorada(registro, dia, Math.round(diferenca * 60), p)) ignorado = true;
  if (ignorado) diferenca = 0;
  // O atraso e o que passou do horário aparecem cada um no seu lado; a diferença entre eles é o saldo do dia.
  const ausente = ignorado ? 0 : Math.max(0, -diferenca, prevista ? horasEmAtraso(registro, dia, pausaDoDia(f, p, d.getDay())) : 0);
  const extra = Math.max(0, diferenca + ausente);
  const faltou = Math.max(0, ausente - coberto);
  return { ...base, trabalhadas, extra, debito: registro.abonado ? 0 : faltou, abonado: registro.abonado ? faltou : 0, tolerado, diaDeTolerancia, toleranciaEsgotada };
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
  /** Depois de compensar atrasos e folgas: o que sobra pra pagar (por faixa) ou descontar. */
  pagar: number;
  pagarCheio: number;
  descontar: number;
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
  const prefixo = `${ano}-${String(mes0 + 1).padStart(2, '0')}`;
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

  // Atrasos e folgas consomem primeiro as extras comuns e depois as de domingo/feriado.
  const compensar = r.debito + r.folgas;
  const pagar = Math.max(0, r.extra - compensar);
  const resto = Math.max(0, compensar - r.extra);
  return {
    ...r,
    saldo: r.extra + r.extraCheio - compensar,
    pagar,
    pagarCheio: Math.max(0, r.extraCheio - resto),
    descontar: Math.max(0, resto - r.extraCheio),
  };
}

/** Divisor e adicionais que valem no mês (`yyyy-mm`): a mudança programada mais recente até ele, senão os valores base. */
export function taxasDoMes(p: EscalaParametros, mes: string) {
  const mudanca = p.mudancasHora.filter((m) => m.desde && m.desde <= mes).sort((a, b) => b.desde.localeCompare(a.desde))[0];
  const { divisorHoras, adicionalExtra, adicionalDomingo } = mudanca ?? p;
  return { divisorHoras, adicionalExtra, adicionalDomingo };
}

export const formatarReais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
