import { horarioNaData, horasDaEscala, deISO, diaDoFuncionario, diasDaSemana, horasLiquidas, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO, somarDias, semanasDoMes } from './calculations';
import { feriadoDaData } from './feriados';
import type { ContextoEscala, Funcionario, Setor } from './types';

/** Quantidades pedidas pelo administrador: por funcionário, quantas folgas em cada dia da semana (índice 0 = domingo). */
export type Metas = Map<string, number[]>;

/** Peso de passar (ou ficar devendo) uma quantidade pedida: acima dos demais critérios. */
const PESO_META = 5000;
/** Peso de deixar um dia do setor com menos gente que a divisão igual prevê. */
const PESO_EQUILIBRIO = 4000;
/** Folga fora dos dias do setor: só quando não há outro jeito de dar a folga da semana. */
const PESO_FORA_DO_SETOR = 1_000_000;

export const podeFolgar = (diasFolga: number[] | undefined, dia: number) => !diasFolga?.length || diasFolga.includes(dia);

/**
 * Por setor, quantas pessoas o administrador quer em cada dia da semana (7 números, índice 0 = domingo; 0 = ninguém).
 * Lista menor é de prévia antiga: os dias que ficam com menos gente quando a divisão não é exata.
 */
export type Reforco = Map<string, number[]>;

const quantidadesDe = (escolha: number[] | undefined) => (escolha?.length === 7 ? escolha : null);

/** O que o sorteio precisa saber de uma semana: dias abertos, já cumpridos e quem conta em cada um. */
function lerSemana(segunda: Date, ctx: ContextoEscala, congeladoAte: string | null) {
  const p = ctx.parametros;
  const datas = diasDaSemana(segunda);
  const isos = datas.map(paraISO);
  const aberto = datas.map((d, i) => !p.diasSemExpediente.includes(d.getDay()) && feriadoDaData(isos[i], ctx.feriados)?.tratamento !== 'fechado');
  const feriadoSemEscala = datas.map((d, i) => {
    const feriado = feriadoDaData(isos[i], ctx.feriados);
    return !p.diasSemExpediente.includes(d.getDay()) && feriado?.tratamento === 'fechado' && !feriado.coletiva;
  });
  /** Feriado trabalhado (horas pro banco): o sorteio não põe folga nele. Facultativo sem folga coletiva é dia normal. */
  const semFolga = datas.map((_, i) => feriadoDaData(isos[i], ctx.feriados)?.tratamento === 'compensatoria');
  /** Dias já cumpridos: valem como estão na escala atual (inclusive ajustes e faltas), o sorteio não mexe neles. */
  const fixo = isos.map((s) => congeladoAte !== null && s <= congeladoAte);
  const cumprido = (f: Funcionario, i: number) => diaDoFuncionario(f, datas[i], ctx);
  const fora = (f: Funcionario, i: number) => ctx.afastamentos.find((a) => a.funcionarioId === f.id && isos[i] >= a.dataInicio && isos[i] <= a.dataFim);
  const disponivel = (f: Funcionario, i: number) => aberto[i] && !fora(f, i);
  /** Folga compensatória aprovada é folga EXTRA: o dia sai da escala sem contar nas folgas da semana. */
  const compensatoria = (f: Funcionario, i: number) => ctx.folgasCompensatorias.has(`${f.id}|${isos[i]}`);
  const folgaFixa = (f: Funcionario, i: number) => f.folgaTravada && f.folgas.includes(datas[i].getDay());
  /** Conta como presente na divisão do setor: atestado não se prevê, então não desconta. */
  const presente = (f: Funcionario, i: number) => {
    if (fixo[i]) return cumprido(f, i).trabalha;
    const a = fora(f, i);
    return aberto[i] && (!a || a.tipo === 'atestado') && !folgaFixa(f, i) && !compensatoria(f, i);
  };
  /** Folgas que o sorteio ainda deve dar a quem não tem folga travada. */
  const folgasDevidas = (f: Funcionario) => {
    // Feriado sem escala não substitui a folga da semana: conta como um dia dela, só não recebe a folga. Folga geral é
    // o próprio descanso da semana (sai da conta), e férias também tiram o dia. Atestado não é descanso semanal.
    const nDisp = datas.filter((_, i) => (aberto[i] || feriadoSemEscala[i]) && fora(f, i)?.tipo !== 'ferias').length;
    const jaFolgou = datas.filter((_, i) => fixo[i] && disponivel(f, i) && cumprido(f, i).status === 'folga' && !cumprido(f, i).compensatoria).length;
    const devidas = nDisp - p.diasTrabalhoSemana - jaFolgou;
    // Atestado cobrindo quase a semana toda: só há folga a dar se sobrar dia pra ela.
    const comAtestado = datas.some((_, i) => fora(f, i) && fora(f, i)!.tipo !== 'ferias');
    const cabem = datas.filter((_, i) => !fixo[i] && !semFolga[i] && disponivel(f, i) && !compensatoria(f, i)).length;
    return Math.max(0, comAtestado ? Math.min(devidas, cabem) : devidas);
  };
  return { datas, isos, aberto, semFolga, fixo, cumprido, fora, disponivel, compensatoria, folgaFixa, presente, folgasDevidas };
}

/** Reparte as folgas do setor: pelas quantidades pedidas ou, sem elas, deixando os dias o mais iguais possível. */
function equilibrar(s: ReturnType<typeof lerSemana>, membros: Funcionario[], reforco: number[], diasFolga: number[] | undefined): number[] {
  const alvo = s.datas.map((_, i) => membros.filter((f) => s.presente(f, i)).length);
  // Sem escolha (ou faltando), a folga que sobra vai pro fim da semana.
  const pedido = quantidadesDe(reforco);
  const preferencia = (i: number) => ORDEM_DIAS.indexOf(s.datas[i].getDay()) + (!pedido && reforco.includes(s.datas[i].getDay()) ? 7 : 0);
  // Quem recebe a próxima folga: primeiro o dia pedido sem ninguém, depois o que mais passa do pedido (ou o mais cheio).
  const sobra = (i: number) => (!pedido ? alvo[i] : pedido[s.datas[i].getDay()] === 0 ? 100 + alvo[i] : alvo[i] - pedido[s.datas[i].getDay()]);
  let folgas = membros.filter((f) => !f.folgaTravada).reduce((t, f) => t + s.folgasDevidas(f), 0);
  for (; folgas > 0; folgas--) {
    const dias = s.datas.map((_, i) => i).filter((i) => s.aberto[i] && !s.semFolga[i] && !s.fixo[i] && alvo[i] > 0);
    if (dias.length === 0) break;
    // Quantidade pedida abaixo do total vale mesmo fora dos dias de folga do setor.
    const doSetor = dias.filter((i) => podeFolgar(diasFolga, s.datas[i].getDay()) || (!!pedido && pedido[s.datas[i].getDay()] < membros.length));
    const escolhido = (doSetor.length ? doSetor : dias).reduce((m, i) => ((sobra(i) - sobra(m) || alvo[i] - alvo[m] || preferencia(i) - preferencia(m)) > 0 ? i : m));
    alvo[escolhido]--;
  }
  return alvo;
}

/** Quantas pessoas do setor ficam em cada dia aberto da semana (chave: dia da semana). */
export function equipeNaSemana(segunda: Date, membros: Funcionario[], ctx: ContextoEscala, reforco: number[], diasFolga?: number[]): { dia: number; pessoas: number; maximo: number }[] {
  const s = lerSemana(segunda, ctx, null);
  const alvo = equilibrar(s, membros, reforco, diasFolga);
  return s.datas.flatMap((d, i) => (s.aberto[i] ? [{ dia: d.getDay(), pessoas: alvo[i], maximo: membros.filter((f) => s.presente(f, i)).length }] : []));
}

export interface FolgaGerada {
  funcionarioId: string;
  data: string;
}

export interface ResultadoGeracao {
  ano: number;
  mes0: number;
  /** Segundas-feiras das semanas do mês (a semana pertence ao mês da quinta-feira dela). */
  semanas: Date[];
  folgas: FolgaGerada[];
  /** Até essa data (inclusive) nada foi mexido: dias já cumpridos de um mês que já tinha escala. */
  congeladoAte: string | null;
  /** Problemas que o sorteio não conseguiu evitar (folga fora dos dias do setor etc.). */
  avisos: string[];
  /** Horas líquidas totais do mês por funcionário — pra conferir se ficaram equilibradas. */
  horasPorFuncionario: Map<string, number>;
}

export { semanasDoMes };

/** A escala do mês começa na primeira segunda-feira dele (pode cair no fim do mês anterior). */
export function mesIniciado(ano: number, mes0: number, hoje = paraISO(new Date())): boolean {
  return hoje >= paraISO(semanasDoMes(ano, mes0)[0]);
}

/**
 * Por que não dá pra sortear o mês (null = pode). Depois de iniciado, escala gerada só muda por ajuste manual; mês
 * encerrado sem escala fica como está.
 */
export function bloqueioDeSorteio(ano: number, mes0: number, mesesGerados: Set<string>, hoje = paraISO(new Date())): string | null {
  const gerado = mesesGerados.has(`${ano}-${String(mes0 + 1).padStart(2, '0')}`);
  if (gerado && mesIniciado(ano, mes0, hoje)) return 'Este mês já começou: a escala não pode ser sorteada de novo. Mudanças só por ajuste manual (clicando no dia) ou troca de folga.';
  if (!gerado && hoje > paraISO(somarDias(semanasDoMes(ano, mes0).at(-1)!, 6))) return 'Este mês já terminou: não dá pra gerar escala pra ele.';
  return null;
}

function combinacoes(itens: number[], k: number): number[][] {
  if (k === 0) return [[]];
  if (itens.length < k) return [];
  const [primeiro, ...resto] = itens;
  return [...combinacoes(resto, k - 1).map((c) => [primeiro, ...c]), ...combinacoes(resto, k)];
}

interface Tentativa {
  custo: number;
  folgas: FolgaGerada[];
  avisos: string[];
  horas: Map<string, number>;
}

export interface HistoricoFolgas {
  /** Quantas folgas caíram em cada dia da semana (índice 0 = domingo), nos últimos 12 meses. */
  porDia: number[];
  /** Dias da semana de folga na última semana do mês anterior. */
  ultimaSemana: Set<number>;
}

/**
 * Varredura das folgas dos 12 meses anteriores, por funcionário. Olha só as folgas montadas pelo sorteio: trocas entre
 * colegas e ajustes manuais são acordos à parte e não contam.
 */
export function historicoAnterior(ano: number, mes0: number, ctx: ContextoEscala): Map<string, HistoricoFolgas> {
  const anterior = new Date(ano, mes0 - 12, 1);
  const inicio = paraISO(semanasDoMes(anterior.getFullYear(), anterior.getMonth())[0]);
  const primeira = semanasDoMes(ano, mes0)[0];
  const fim = paraISO(primeira);
  const ultimaDe = paraISO(somarDias(primeira, -7));
  const resultado = new Map<string, HistoricoFolgas>();
  for (const chave of ctx.folgasGeradas) {
    const [id, data] = chave.split('|');
    if (data < inicio || data >= fim) continue;
    const h = resultado.get(id) ?? { porDia: [0, 0, 0, 0, 0, 0, 0], ultimaSemana: new Set<number>() };
    const dia = deISO(data).getDay();
    h.porDia[dia]++;
    if (data >= ultimaDe) h.ultimaSemana.add(dia);
    resultado.set(id, h);
  }
  return resultado;
}

/**
 * Sorteia as folgas do mês, semana a semana. Cada funcionário sem folga travada recebe, em cada semana, as
 * folgas que faltam pra fechar os dias de trabalho das regras (5x2: o dia sem expediente e o feriado com folga contam
 * como descanso; em feriado trabalhado não entra folga).
 * Parte das folgas dos 12 meses anteriores, pra que ao longo do tempo cada um folgue em cada dia da semana em
 * quantidade parecida. Cada um deve ter pelo menos uma folga no sábado por mês; quando o setor não comporta
 * sábados iguais pra todos, quem teve menos até aqui tem a vez.
 * A folga só cai nos dias marcados no setor (pedido aprovado e quantidade pedida pelo administrador valem sobre isso).
 * Critério principal: cada setor com a mesma quantidade de gente em todos os dias (quando a divisão não é exata, o
 * administrador escolhe os dias que ficam com menos). Depois: variar o dia da folga de uma semana pra
 * outra, folgas coladas, e equilibrar as horas do mês entre todos.
 * Faz várias tentativas aleatórias e fica com a de menor custo.
 */
export function gerarEscalaMes(ano: number, mes0: number, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala, congeladoAte: string | null = null, tentativas = 200, metas: Metas = new Map(), reforco: Reforco = new Map()): ResultadoGeracao {
  const semanas = semanasDoMes(ano, mes0);
  const ativos = funcionarios.filter((f) => f.ativo);
  const setorPorId = new Map(setores.map((s) => [s.id, s]));

  const anterior = historicoAnterior(ano, mes0, ctx);
  let melhor: Tentativa | null = null;
  // Com quantidades pedidas o encaixe é mais apertado: vale insistir mais.
  for (let t = 0; t < (metas.size ? tentativas * 3 : tentativas); t++) {
    const tentativa = executarTentativa(semanas, ativos, setorPorId, ctx, congeladoAte, anterior, metas, reforco);
    if (!melhor || tentativa.custo < melhor.custo) melhor = tentativa;
    if (melhor.custo < 1) break;
  }
  const escolhida = melhor ?? { custo: 0, folgas: [], avisos: [], horas: new Map() };
  return { ano, mes0, semanas, congeladoAte, folgas: escolhida.folgas, avisos: escolhida.avisos, horasPorFuncionario: escolhida.horas };
}

function executarTentativa(semanas: Date[], ativos: Funcionario[], setorPorId: Map<string, Setor>, ctx: ContextoEscala, congeladoAte: string | null, anterior: Map<string, HistoricoFolgas>, metas: Metas, reforco: Reforco): Tentativa {
  const folgas: FolgaGerada[] = [];
  const avisos: string[] = [];
  let custo = 0;
  // Histórico por funcionário (mês anterior + esta tentativa): dias da semana da última folga e quantas vezes cada dia já foi folga.
  const ultima = new Map<string, Set<number>>();
  const uso = new Map<string, number[]>();
  const horas = new Map<string, number>();
  /** Folgas por dia da semana já postas neste mês. */
  const feitas = new Map(ativos.map((f) => [f.id, [0, 0, 0, 0, 0, 0, 0]]));
  ativos.forEach((f) => {
    const h = anterior.get(f.id);
    uso.set(f.id, h ? [...h.porDia] : [0, 0, 0, 0, 0, 0, 0]);
    if (h) ultima.set(f.id, h.ultimaSemana);
    horas.set(f.id, 0);
  });
  // Sábado de folga: quem pode ter um neste mês e quem já tem.
  const SABADO = 5;
  const podeSabado = new Set<string>();
  const comSabado = new Set<string>();

  for (const [n, segunda] of semanas.entries()) {
    const semana = lerSemana(segunda, ctx, congeladoAte);
    const { datas, isos, aberto, semFolga, fixo, cumprido, disponivel, compensatoria, presente, folgasDevidas } = semana;

    // Quantos de cada setor estão em cada dia (começa com todo mundo; as folgas vão tirando) e quantos devem ficar.
    const chaveSetor = (f: Funcionario) => f.setorId ?? '';
    const membrosDe = new Map<string, Funcionario[]>();
    ativos.forEach((f) => membrosDe.set(chaveSetor(f), [...(membrosDe.get(chaveSetor(f)) ?? []), f]));
    const contagem = new Map([...membrosDe].map(([id, m]) => [id, datas.map((_, i) => m.filter((f) => presente(f, i)).length)]));
    const alvos = new Map([...membrosDe].map(([id, m]) => [id, equilibrar(semana, m, reforco.get(id) ?? [], setorPorId.get(id)?.diasFolga)]));

    const folgaDoDia = (f: Funcionario) => datas.map((d, i) => (fixo[i] ? !cumprido(f, i).trabalha : !disponivel(f, i) || compensatoria(f, i) || (f.folgaTravada && f.folgas.includes(d.getDay()))));
    const semanaFolgas = new Map<string, Set<number>>();
    const mediaHoras = [...horas.values()].reduce((a, b) => a + b, 0) / Math.max(1, ativos.length);

    // Quem tem folga travada só entra nas contas (já descontado acima); os demais são sorteados em ordem aleatória.
    // Primeiro quem ainda não folgou num sábado neste mês e, entre esses, quem teve menos sábados.
    const livres = ativos
      .filter((f) => !f.folgaTravada)
      .map((f) => ({ f, vez: (comSabado.has(f.id) ? 1000 : 0) + uso.get(f.id)![6] + Math.random() }))
      .sort((a, b) => a.vez - b.vez)
      .map((x) => x.f);
    for (const f of livres) {
      const disp = datas.map((_, i) => disponivel(f, i));
      const k = folgasDevidas(f);
      // Pedidos de folga aprovados entram primeiro.
      const pedidos = datas.map((_, i) => i).filter((i) => !fixo[i] && disp[i] && !compensatoria(f, i) && ctx.folgasPedidas.has(`${f.id}|${isos[i]}`));
      const atendidos = pedidos.slice(0, k);
      if (pedidos.length > k) avisos.push(`${f.nome}: semana de ${formatarDataCurta(paraISO(segunda))} tem mais pedidos de folga que folgas.`);
      const candidatos = datas.map((_, i) => i).filter((i) => !fixo[i] && !semFolga[i] && disp[i] && !compensatoria(f, i) && !atendidos.includes(i));
      const escolher = Math.min(k - atendidos.length, candidatos.length);
      if (escolher < k - atendidos.length) avisos.push(`${f.nome}: semana de ${paraISO(segunda).split('-').reverse().slice(0, 2).join('/')} sem dias livres suficientes pra todas as folgas.`);

      const setor = f.setorId ? setorPorId.get(f.setorId) : undefined;
      const cont = contagem.get(chaveSetor(f))!;
      const ult = ultima.get(f.id) ?? new Set<number>();
      const usoF = uso.get(f.id)!;
      const horasDia = datas.map((d, i) => {
        if (fixo[i]) return horasDaEscala(cumprido(f, i));
        const h = horarioNaData(f, ctx, d);
        return horasLiquidas(h.inicio, h.fim, h.pausa);
      });
      const base = folgaDoDia(f);
      const temSabado = aberto[SABADO] && !semFolga[SABADO] && disp[SABADO] && podeFolgar(setor?.diasFolga, 6);
      if (temSabado) podeSabado.add(f.id);
      if (fixo[SABADO] && disp[SABADO] && cumprido(f, SABADO).status === 'folga') comSabado.add(f.id);
      const menosSabados = Math.min(...ativos.filter((x) => !x.folgaTravada && chaveSetor(x) === chaveSetor(f)).map((x) => uso.get(x.id)![6]));

      const meta = metas.get(f.id);
      const postas = feitas.get(f.id)!;
      const pedidoDoSetor = quantidadesDe(reforco.get(chaveSetor(f)));
      const noDiaDoSetor = (i: number) => podeFolgar(setor?.diasFolga, datas[i].getDay()) || (meta?.[datas[i].getDay()] ?? 0) > 0 || (!!pedidoDoSetor && pedidoDoSetor[datas[i].getDay()] < membrosDe.get(chaveSetor(f))!.length);
      const preferidos = candidatos.some(noDiaDoSetor) ? candidatos.filter(noDiaDoSetor) : candidatos;
      datas.forEach((d, i) => {
        if (fixo[i] && cumprido(f, i).status === 'folga' && !cumprido(f, i).compensatoria) postas[d.getDay()]++;
      });

      let melhorCombo: number[] = [];
      let melhorCusto = Infinity;
      const opcoes = combinacoes(candidatos, escolher).map((sorteadas) => {
        const combo = [...atendidos, ...sorteadas];
        const off = base.map((v, i) => v || combo.includes(i));
        return { combo, off, horasSemana: disp.reduce((s, ok, i) => s + (ok && !off[i] ? horasDia[i] : 0), 0) };
      });
      for (const { combo, horasSemana } of opcoes) {
        let c = Math.random() * 4;
        for (const i of combo) {
          const dow = datas[i].getDay();
          if (!noDiaDoSetor(i) && !atendidos.includes(i)) c += PESO_FORA_DO_SETOR;
          if (meta) {
            const falta = meta[dow] - postas[dow];
            // Entre os dias que ainda faltam, primeiro os que têm menos semanas pela frente pra acontecer.
            if (falta <= 0) c += PESO_META;
            else c -= (200 * falta) / (semanas.length - n);
          }
          if (setor) {
            const sobra = cont[i] - alvos.get(setor.id)![i];
            if (sobra <= 0) c += PESO_EQUILIBRIO * (1 - sobra);
            else c -= 30 * sobra;
          }
          if (ult.has(dow)) c += 40;
          // Quanto mais vezes já folgou nesse dia (acima do dia que menos teve), menor a chance de repetir.
          c += (usoF[dow] - Math.min(...preferidos.map((j) => usoF[datas[j].getDay()]))) * 14;
        }
        if (combo.includes(SABADO)) {
          // Sem sábado no mês ainda: fica mais urgente a cada semana. Já tendo um, cede pra quem teve menos.
          if (!comSabado.has(f.id)) c -= 40 + 30 * n;
          else c += 60;
          c += (usoF[6] - menosSabados) * 30;
        }
        // Quem está com menos horas no mês prefere a semana mais carregada. Passar do limite acumula como extra.
        c += 0.1 * ((horas.get(f.id) ?? 0) - mediaHoras) * horasSemana;
        if (c < melhorCusto) {
          melhorCusto = c;
          melhorCombo = combo;
        }
      }

      custo += Math.max(0, melhorCusto);
      for (const i of melhorCombo) if (!noDiaDoSetor(i) && !atendidos.includes(i)) avisos.push(`${f.nome}: folga em ${NOMES_DIA_CURTO[datas[i].getDay()]} ${formatarDataCurta(isos[i])}, fora dos dias do setor (não havia dia disponível).`);
      if (melhorCombo.includes(SABADO)) comSabado.add(f.id);
      semanaFolgas.set(f.id, new Set(melhorCombo.map((i) => datas[i].getDay())));
      for (const i of melhorCombo) {
        if (setor) cont[i]--;
        usoF[datas[i].getDay()]++;
        postas[datas[i].getDay()]++;
        folgas.push({ funcionarioId: f.id, data: isos[i] });
      }
    }

    // Fecha a semana: horas de cada um + equilíbrio de cada setor por dia.
    for (const f of ativos) {
      const off = folgaDoDia(f);
      const dias = semanaFolgas.get(f.id);
      let total = 0;
      datas.forEach((d, i) => {
        const folgouGerada = dias?.has(d.getDay()) && !off[i];
        if (fixo[i]) total += horasDaEscala(cumprido(f, i));
        else if (!off[i] && !folgouGerada) {
          const h = horarioNaData(f, ctx, d);
          total += horasLiquidas(h.inicio, h.fim, h.pausa);
        }
      });
      horas.set(f.id, (horas.get(f.id) ?? 0) + total);
      ultima.set(f.id, dias ?? new Set());
    }
    for (const [setorId, cont] of contagem) {
      if (!setorPorId.has(setorId)) continue;
      const pedido = quantidadesDe(reforco.get(setorId));
      cont.forEach((n, i) => {
        if (!aberto[i] || fixo[i]) return;
        if (pedido && n > pedido[datas[i].getDay()]) avisos.push(`${setorPorId.get(setorId)!.nome}, ${NOMES_DIA_CURTO[datas[i].getDay()]} ${formatarDataCurta(isos[i])}: ${n} trabalhando (você pediu ${pedido[datas[i].getDay()]}).`);
        custo += PESO_EQUILIBRIO * Math.max(0, alvos.get(setorId)![i] - n);
      });
    }
  }

  for (const f of ativos) {
    if (!podeSabado.has(f.id) || comSabado.has(f.id)) continue;
    avisos.push(`${f.nome}: sem folga no sábado neste mês.`);
    custo += 600;
  }

  for (const f of ativos) {
    const meta = metas.get(f.id);
    if (!meta || f.folgaTravada) continue;
    const postas = feitas.get(f.id)!;
    const diferentes = meta.flatMap((n, dow) => (n === postas[dow] ? [] : [`${NOMES_DIA_CURTO[dow]} ${postas[dow]} (pedido ${n})`]));
    if (diferentes.length === 0) continue;
    avisos.push(`${f.nome}: não deu pra cumprir as quantidades pedidas — ${diferentes.join(', ')}.`);
    custo += PESO_META * meta.reduce((s, n, dow) => s + Math.abs(n - postas[dow]), 0);
  }

  // Diferença de horas entre quem mais e quem menos trabalhou no mês.
  const totais = [...horas.values()];
  if (totais.length > 1) custo += 20 * (Math.max(...totais) - Math.min(...totais));
  return { custo, folgas, avisos, horas };
}

export function formatarDataCurta(iso: string): string {
  return deISO(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
