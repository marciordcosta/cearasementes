/**
 * Cronômetro do intervalo (almoço). É só registro: não mexe no banco de horas — quando precisar, o administrador
 * lança o tempo do intervalo no horário do dia. Passado o tempo ele fica negativo como aviso; esquecido aberto,
 * encerra sozinho no fim do expediente.
 */
import { deISO, diaDoFuncionario, pausaDoDia } from './calculations';
import type { ContextoEscala, Funcionario, Intervalo } from './types';

/** Depois disso o período não pode mais ser cancelado, só parado. */
export const SEGUNDOS_PARA_CANCELAR = 60;
/** O botão do WhatsApp aparece quando falta isso (ou menos) pra voltar. */
export const SEGUNDOS_PARA_AVISAR = 5 * 60;

export interface SituacaoIntervalo {
  registro: Intervalo | null;
  /** Intervalo do dia, em minutos (0 = o dia não tem intervalo). */
  limiteMin: number;
  /** Tempo que conta, limitado ao intervalo do dia. */
  usadoSeg: number;
  /** Limite − tempo marcado; negativo = passou (não desconta). */
  restanteSeg: number;
  /** Períodos como valem: o que ficou aberto termina sozinho no fim do expediente. */
  periodos: Intervalo['periodos'];
  rodando: boolean;
  /** Segundos desde o início do período em andamento. */
  periodoSeg: number;
}

/**
 * O intervalo lançado difere do padrão do dia, ou seja, o administrador mexeu.
 * Só nesse caso quem não administra vê o intervalo.
 */
export const intervaloAlterado = (f: Funcionario, data: string, pausaMinutos: number, ctx: ContextoEscala) => pausaMinutos !== pausaDoDia(f, ctx.parametros, deISO(data).getDay());

/** Mínimo de intervalo: antes disso não dá pra parar o cronômetro, nem lançar menos no horário do dia. */
export const minimoDoIntervalo = (limiteMin: number, ctx: ContextoEscala) => Math.min(ctx.parametros.intervaloMinimoMinutos, limiteMin);

export function situacaoDoIntervalo(f: Funcionario, data: string, ctx: ContextoEscala, agora = new Date()): SituacaoIntervalo {
  const registro = ctx.intervalos.get(`${f.id}|${data}`) ?? null;
  const limiteMin = pausaDoDia(f, ctx.parametros, deISO(data).getDay());
  const fimDoExpediente = Date.parse(`${data}T${diaDoFuncionario(f, deISO(data), ctx).fim ?? '23:59'}:00`);
  let marcado = 0;
  let rodando = false;
  let periodoSeg = 0;
  const periodos = (registro?.periodos ?? []).map((p) => {
    const inicio = Date.parse(p.inicio);
    const ate = p.fim ? Date.parse(p.fim) : agora.getTime();
    // Aberto: encerra sozinho no fim do expediente, nunca antes de completar o tempo do intervalo.
    const corte = Math.max(fimDoExpediente, inicio + Math.max(0, limiteMin * 60 - marcado) * 1000);
    marcado += Math.max(0, (p.fim ? ate : Math.min(ate, corte)) - inicio) / 1000;
    if (p.fim) return p;
    if (ate >= corte) return { ...p, fim: new Date(corte).toISOString() };
    rodando = true;
    periodoSeg = Math.floor(Math.max(0, ate - inicio) / 1000);
    return p;
  });
  const usadoSeg = Math.floor(Math.min(marcado, limiteMin * 60));

  return { registro, limiteMin, usadoSeg, restanteSeg: limiteMin * 60 - Math.floor(marcado), periodos, rodando, periodoSeg };
}

/** `mm:ss` (ou `h:mm:ss`); negativo ganha o sinal. */
export function relogio(seg: number): string {
  const t = Math.floor(Math.abs(seg));
  const h = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  return `${seg <= -1 ? '−' : ''}${h ? `${h}:` : ''}${mm}:${ss}`;
}

export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export const periodosEmTexto = (periodos: Intervalo['periodos']) => periodos.map((p) => `${horaDe(p.inicio)}–${p.fim ? horaDe(p.fim) : '…'}`).join(', ');

/** Link que abre a conversa com a mensagem pronta (a pessoa ainda precisa enviar). null = número incompleto. */
export function linkWhatsApp(telefone: string, texto: string): string | null {
  let n = telefone.replace(/\D/g, '');
  if (n.length === 10 || n.length === 11) n = `55${n}`;
  if (n.length < 12 || n.length > 13) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

export function mensagemDoIntervalo(nome: string, limiteMin: number, restanteSeg: number): string {
  const primeiro = nome.trim().split(/\s+/)[0];
  if (restanteSeg > 0) {
    const min = Math.ceil(restanteSeg / 60);
    return `${primeiro}, ${min === 1 ? 'falta 1 minuto' : `faltam ${min} minutos`} do seu intervalo.`;
  }
  const passou = Math.floor(-restanteSeg / 60);
  return `${primeiro}, seu intervalo de ${limiteMin} min terminou${passou > 0 ? ` há ${passou} min` : ''}.`;
}
