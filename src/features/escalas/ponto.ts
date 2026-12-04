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
  /** Extra com adicional de domingo/feriado. */
  adicionalCheio: boolean;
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

/** Pequenas variações de marcação não contam (CLT art. 58 §1º: até 5 min por marcação, 10 min no dia). */
function dentroDaTolerancia(r: RegistroPonto, dia: DiaEscala, diferencaMin: number, p: EscalaParametros): boolean {
  if (!dia.inicio || !dia.fim || !r.entrada || !r.saida || r.saidas.length > 0) return false;
  const porMarcacao = p.toleranciaMinutos / 2;
  return Math.abs(minutosDe(r.entrada) - minutosDe(dia.inicio)) <= porMarcacao && Math.abs(minutosDe(r.saida) - minutosDe(dia.fim)) <= porMarcacao && Math.abs(diferencaMin) <= p.toleranciaMinutos;
}

export function apurarDia(f: Funcionario, data: string, ctx: ContextoEscala): Apuracao {
  const p = ctx.parametros;
  const d = deISO(data);
  const dia = diaDoFuncionario(f, d, ctx);
  const registro = ctx.pontos.get(`${f.id}|${data}`) ?? null;
  const adicionalCheio = d.getDay() === 0 || feriadoDaData(data, ctx.feriados)?.tratamento === 'fechado';
  // Escala criada em dia fechado não é jornada prevista: tudo o que for lançado nela é hora extra.
  const fechada = empresaFechada(d, ctx);
  const base: Apuracao = { dia, registro, previstas: fechada ? 0 : dia.horas, trabalhadas: null, extra: 0, debito: 0, adicionalCheio };

  if (dia.status === 'falta') {
    const h = horarioDoFuncionario(f, p, d.getDay());
    const previstas = horasLiquidas(h.inicio, h.fim, pausaDoDia(f, p, d.getDay()));
    return { ...base, previstas, trabalhadas: 0, debito: f.calculaPonto && !registro?.abonado ? previstas : 0 };
  }
  const trabalhadas = registro ? horasTrabalhadas(registro) : null;
  if (!registro || trabalhadas === null) return base;
  if (!f.calculaPonto) return { ...base, trabalhadas };

  let diferenca = trabalhadas - (dia.trabalha && !fechada ? dia.horas : 0);
  if (dia.trabalha && !fechada && dentroDaTolerancia(registro, dia, Math.round(diferenca * 60), p)) diferenca = 0;
  return { ...base, trabalhadas, extra: Math.max(0, diferenca), debito: diferenca < 0 && !registro.abonado ? -diferenca : 0 };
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
  /** Parte do débito que é falta; o resto são atrasos e saídas. */
  faltas: number;
  /** Descansos semanais (DSR) perdidos por falta não abonada: um por semana. */
  dsr: number;
  /** Horas trocadas por folga compensatória no mês. */
  folgas: number;
  /** extra + extraCheio − débito − folgas. */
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

export function fecharMes(f: Funcionario, ano: number, mes0: number, ctx: ContextoEscala, solicitacoes: Solicitacao[]): Fechamento {
  const hoje = paraISO(new Date());
  const r = { previstas: 0, trabalhadas: 0, diasLancados: 0, semLancamento: 0, extra: 0, extraCheio: 0, debito: 0, faltas: 0, dsr: 0, folgas: 0 };
  const ultimo = new Date(ano, mes0 + 1, 0).getDate();
  const prefixo = `${ano}-${String(mes0 + 1).padStart(2, '0')}`;
  for (let n = 1; n <= ultimo; n++) {
    const data = `${prefixo}-${String(n).padStart(2, '0')}`;
    const a = apurarDia(f, data, ctx);
    r.previstas += a.previstas;
    if (a.registro && a.trabalhadas !== null) {
      r.trabalhadas += a.trabalhadas;
      r.diasLancados++;
    } else if (a.dia.trabalha && data < hoje) r.semLancamento++;
    if (a.adicionalCheio) r.extraCheio += a.extra;
    else r.extra += a.extra;
    r.debito += a.debito;
    if (a.dia.status === 'falta') r.faltas += a.debito;
    if (perdeDsr(f, data, ctx)) r.dsr++;
  }
  r.folgas = solicitacoes
    .filter((s) => s.funcionarioId === f.id && s.status === 'aprovada' && s.horas !== null && s.dataA.startsWith(prefixo))
    .reduce((s, x) => s + (x.horas ?? 0), 0);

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

export function valores(f: Fechamento, salario: number, p: EscalaParametros, mes: string) {
  const t = taxasDoMes(p, mes);
  const hora = t.divisorHoras > 0 ? salario / t.divisorHoras : 0;
  const extras = hora * (f.pagar * (1 + t.adicionalExtra / 100) + f.pagarCheio * (1 + t.adicionalDomingo / 100));
  // DSR de mensalista: um dia de salário (1/30). É perdido mesmo que as horas da falta sejam compensadas por extras.
  const dsr = (salario / 30) * f.dsr;
  return { hora, extras, dsr, desconto: hora * f.descontar + dsr };
}

export const formatarReais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
