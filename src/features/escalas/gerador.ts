import { deISO, diaDoFuncionario, diasDaSemana, horarioDoFuncionario, horasLiquidas, pausaDoDia, NOMES_DIA_CURTO, paraISO, segundaDaSemana, somarDias } from './calculations';
import { feriadoDaData } from './feriados';
import type { ContextoEscala, Funcionario, Setor } from './types';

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
  /** Problemas que o sorteio não conseguiu evitar (setor abaixo do mínimo etc.). */
  avisos: string[];
  /** Horas líquidas totais do mês por funcionário — pra conferir se ficaram equilibradas. */
  horasPorFuncionario: Map<string, number>;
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

/**
 * Sorteia as folgas do mês, semana a semana. Cada funcionário sem folga travada recebe, em cada semana, as
 * folgas que faltam pra fechar os dias de trabalho das regras (5x2: dias fechados já contam como folga).
 * Critérios — duros: respeitar mínimo/máximo do setor e nunca folgar em dia "sem folga"; leves: variar o dia
 * da folga de uma semana pra outra, folgas coladas, e equilibrar as horas do mês entre todos.
 * Faz várias tentativas aleatórias e fica com a de menor custo.
 */
export function gerarEscalaMes(ano: number, mes0: number, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala, congeladoAte: string | null = null, tentativas = 200): ResultadoGeracao {
  const semanas = semanasDoMes(ano, mes0);
  const ativos = funcionarios.filter((f) => f.ativo);
  const setorPorId = new Map(setores.map((s) => [s.id, s]));

  let melhor: Tentativa | null = null;
  for (let t = 0; t < tentativas; t++) {
    const tentativa = executarTentativa(semanas, ativos, setorPorId, ctx, congeladoAte);
    if (!melhor || tentativa.custo < melhor.custo) melhor = tentativa;
    if (melhor.custo < 1) break;
  }
  const escolhida = melhor ?? { custo: 0, folgas: [], avisos: [], horas: new Map() };
  return { ano, mes0, semanas, congeladoAte, folgas: escolhida.folgas, avisos: escolhida.avisos, horasPorFuncionario: escolhida.horas };
}

function executarTentativa(semanas: Date[], ativos: Funcionario[], setorPorId: Map<string, Setor>, ctx: ContextoEscala, congeladoAte: string | null): Tentativa {
  const p = ctx.parametros;
  const folgas: FolgaGerada[] = [];
  const avisos: string[] = [];
  let custo = 0;
  // Histórico por funcionário dentro desta tentativa: dias da semana da última folga e quantas vezes cada dia já foi folga.
  const ultima = new Map<string, Set<number>>();
  const uso = new Map<string, number[]>();
  const horas = new Map<string, number>();
  ativos.forEach((f) => {
    uso.set(f.id, [0, 0, 0, 0, 0, 0, 0]);
    horas.set(f.id, 0);
  });

  for (const segunda of semanas) {
    const datas = diasDaSemana(segunda);
    const isos = datas.map(paraISO);
    const aberto = datas.map((d, i) => {
      const fer = feriadoDaData(isos[i], ctx.feriados);
      return !p.diasSemExpediente.includes(d.getDay()) && fer?.tratamento !== 'fechado';
    });
    const disponivel = (f: Funcionario, i: number) =>
      aberto[i] && !ctx.afastamentos.some((a) => a.funcionarioId === f.id && isos[i] >= a.dataInicio && isos[i] <= a.dataFim);

    // Dias já cumpridos: valem como estão na escala atual (inclusive ajustes e faltas), o sorteio não mexe neles.
    const fixo = isos.map((s) => congeladoAte !== null && s <= congeladoAte);
    const cumprido = (f: Funcionario, i: number) => diaDoFuncionario(f, datas[i], ctx);

    // Quantos de cada setor estão trabalhando em cada dia (começa com todo mundo disponível; as folgas vão tirando).
    const contagem = new Map<string, number[]>();
    const chaveSetor = (f: Funcionario) => f.setorId ?? '';
    ativos.forEach((f) => {
      const c = contagem.get(chaveSetor(f)) ?? [0, 0, 0, 0, 0, 0, 0];
      datas.forEach((_, i) => {
        const folgaFixa = f.folgaTravada && f.folgas.includes(datas[i].getDay());
        if (fixo[i] ? cumprido(f, i).trabalha : disponivel(f, i) && !folgaFixa) c[i]++;
      });
      contagem.set(chaveSetor(f), c);
    });

    const folgaDoDia = (f: Funcionario) => datas.map((d, i) => (fixo[i] ? !cumprido(f, i).trabalha : !disponivel(f, i) || (f.folgaTravada && f.folgas.includes(d.getDay()))));
    const semanaFolgas = new Map<string, Set<number>>();
    const mediaHoras = [...horas.values()].reduce((a, b) => a + b, 0) / Math.max(1, ativos.length);

    // Quem tem folga travada só entra nas contas (já descontado acima); os demais são sorteados em ordem aleatória.
    const livres = ativos.filter((f) => !f.folgaTravada).sort(() => Math.random() - 0.5);
    for (const f of livres) {
      const disp = datas.map((_, i) => disponivel(f, i));
      const nDisp = disp.filter(Boolean).length;
      const jaFolgou = datas.filter((_, i) => fixo[i] && disp[i] && cumprido(f, i).status === 'folga').length;
      const k = Math.max(0, nDisp - p.diasTrabalhoSemana - jaFolgou);
      const candidatos = datas.map((_, i) => i).filter((i) => !fixo[i] && disp[i] && !p.diasSemFolga.includes(datas[i].getDay()));
      const escolher = Math.min(k, candidatos.length);
      if (escolher < k) avisos.push(`${f.nome}: semana de ${paraISO(segunda).split('-').reverse().slice(0, 2).join('/')} sem dias livres suficientes pra todas as folgas (dias "sem folga").`);

      const setor = f.setorId ? setorPorId.get(f.setorId) : undefined;
      const cont = contagem.get(chaveSetor(f))!;
      const ult = ultima.get(f.id) ?? new Set<number>();
      const usoF = uso.get(f.id)!;
      const horasDia = datas.map((d, i) => {
        if (fixo[i]) return cumprido(f, i).horas;
        const h = horarioDoFuncionario(f, p, d.getDay());
        return horasLiquidas(h.inicio, h.fim, pausaDoDia(f, p, d.getDay()));
      });
      const base = folgaDoDia(f);

      let melhorCombo: number[] = [];
      let melhorCusto = Infinity;
      for (const combo of combinacoes(candidatos, escolher)) {
        let c = Math.random() * 4;
        const off = base.map((v, i) => v || combo.includes(i));
        for (const i of combo) {
          const dow = datas[i].getDay();
          if (setor) {
            const depois = cont[i] - 1;
            if (depois < setor.minimo) c += 1000 * (setor.minimo - depois);
            if (setor.maximo !== null && cont[i] > setor.maximo) c -= 400;
            c -= (cont[i] - setor.minimo) * 3;
          }
          if (ult.has(dow)) c += 40;
          c += usoF[dow] * 6;
        }
        if (p.folgasConsecutivas) {
          for (const i of combo) {
            const colada = (i > 0 && off[i - 1]) || (i < 6 && off[i + 1]);
            if (!colada) c += 25;
          }
        }
        // Horas da semana: nunca passar do limite; e quem está com menos horas no mês prefere a semana mais carregada.
        const horasSemana = disp.reduce((s, ok, i) => s + (ok && !off[i] ? horasDia[i] : 0), 0);
        if (horasSemana > p.horasSemanais + 0.001) c += 1000 * (horasSemana - p.horasSemanais);
        c += 0.1 * ((horas.get(f.id) ?? 0) - mediaHoras) * horasSemana;
        if (c < melhorCusto) {
          melhorCusto = c;
          melhorCombo = combo;
        }
      }

      custo += Math.max(0, melhorCusto);
      semanaFolgas.set(f.id, new Set(melhorCombo.map((i) => datas[i].getDay())));
      for (const i of melhorCombo) {
        if (setor) cont[i]--;
        usoF[datas[i].getDay()]++;
        folgas.push({ funcionarioId: f.id, data: isos[i] });
      }
    }

    // Fecha a semana: horas de cada um + verificação de mínimo/máximo por setor e dia.
    for (const f of ativos) {
      const off = folgaDoDia(f);
      const dias = semanaFolgas.get(f.id);
      let total = 0;
      datas.forEach((d, i) => {
        const folgouGerada = dias?.has(d.getDay()) && !off[i];
        if (fixo[i]) total += cumprido(f, i).horas;
        else if (!off[i] && !folgouGerada) {
          const h = horarioDoFuncionario(f, p, d.getDay());
          total += horasLiquidas(h.inicio, h.fim, pausaDoDia(f, p, d.getDay()));
        }
      });
      horas.set(f.id, (horas.get(f.id) ?? 0) + total);
      ultima.set(f.id, dias ?? new Set());
    }
    for (const [setorId, cont] of contagem) {
      const setor = setorPorId.get(setorId);
      if (!setor) continue;
      cont.forEach((n, i) => {
        if (!aberto[i] || fixo[i]) return;
        const dataFmt = `${NOMES_DIA_CURTO[datas[i].getDay()]} ${String(datas[i].getDate()).padStart(2, '0')}/${String(datas[i].getMonth() + 1).padStart(2, '0')}`;
        if (n < setor.minimo) {
          avisos.push(`${setor.nome} — ${dataFmt}: ${n} presente(s), mínimo ${setor.minimo}.`);
          custo += 1000;
        } else if (setor.maximo !== null && n > setor.maximo) {
          avisos.push(`${setor.nome} — ${dataFmt}: ${n} presentes, máximo ${setor.maximo}.`);
          custo += 1000;
        }
      });
    }
  }

  // Diferença de horas entre quem mais e quem menos trabalhou no mês.
  const totais = [...horas.values()];
  if (totais.length > 1) custo += 20 * (Math.max(...totais) - Math.min(...totais));
  return { custo, folgas, avisos, horas };
}

export function formatarDataCurta(iso: string): string {
  return deISO(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
