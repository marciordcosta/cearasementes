import { Fragment, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import type { ExcecaoInput } from '../api';
import { horarioNaData, deISO, diaDoFuncionario, formatarHoras, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO, segundaDaSemana, horasDaEscala } from '../calculations';
import { bloqueioDeSorteio, formatarDataCurta, gerarEscalaMes, historicoAnterior, mesIniciado, semanasDoMes, type Metas, type Reforco, type ResultadoGeracao } from '../gerador';
import { dividirEquipe } from '../reforco';
import { feriadoDaData } from '../feriados';
import { FeriadosDaGeracao } from './FeriadosDaGeracao';
import { EquipePorDia } from './EquipePorDia';
import { conferirPrevia, DIFERENCA_DE_HORAS, montarPrevia } from '../previa';
import { formatarSaldo } from '../ponto';
import { diasComFolga, folgasPorDia } from '../saldos';
import { impacto } from '../solicitacoes';
import { agruparPorSetor } from '../compartilhar';
import type { ContextoEscala, DiaEscala, FeriadoDoMes, FeriadoSalvo, Funcionario, Setor } from '../types';
import { GradeEmLinha, QUADRO_BASE, QUADRO_DE_TRABALHO } from './GradeEmLinha';
import { COR_AFASTAMENTO, ROTULO_AFASTAMENTO } from './visual';

interface GerarEscalaModalProps {
  open: boolean;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  /** Meses já gerados (`yyyy-mm`): depois de iniciados não podem ser sorteados de novo. */
  mesesGerados: Set<string>;
  /** `ajustes`: o que foi mudado à mão na prévia e precisa virar ajuste de dia. `feriados`: os que mudaram de decisão. */
  onAplicar: (resultado: ResultadoGeracao, ajustes: ExcecaoInput[], feriados: FeriadoSalvo[]) => Promise<void>;
  onClose: () => void;
}

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const FOLGA_NA_PREVIA = 'bg-[#2563eb] text-white';
/** Folga marcada pra mudar de dia. */
const FOLGA_MARCADA = 'border-2 border-dashed border-[#1d4ed8] bg-[#d6e4ff]';
const barraClasse = 'flex min-h-[58px] flex-wrap items-center gap-2 rounded-lg border bg-[var(--color-surface)] p-2.5 text-sm text-[var(--color-text)]';

/** Quantidade que não se digita. */
const CAMPO_FIXO = 'num w-14 cursor-not-allowed rounded-md border border-[var(--color-line)] bg-[var(--color-page)] px-1.5 py-1 text-center text-[var(--color-text-soft)]';

const soma = (n: number[]) => n.reduce((s, x) => s + x, 0);

/** Uma folga marcada por funcionário em cada semana. */
const chaveDaSemana = (funcionarioId: string, data: string) => `${funcionarioId}|${paraISO(segundaDaSemana(new Date(`${data}T12:00`)))}`;

/** O mês atual, se ainda dá pra sortear; senão o seguinte. */
function mesSugerido(mesesGerados: Set<string>): string {
  const d = new Date();
  if (bloqueioDeSorteio(d.getFullYear(), d.getMonth(), mesesGerados)) d.setMonth(d.getMonth() + 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Horário de um dia ainda na prévia. Folga não se cria aqui: ela só muda de dia pelo "Mudar". */
function AjusteNaPrevia({ funcionario, dia, ctx, onSalvar, onVoltarSemana, onFechar }: { funcionario: Funcionario; dia: DiaEscala; ctx: ContextoEscala; onSalvar: (a: ExcecaoInput) => void; onVoltarSemana: (() => void) | null; onFechar: () => void }) {
  const padrao = horarioNaData(funcionario, ctx, deISO(dia.data));
  const [inicio, setInicio] = useState(dia.inicio ?? padrao.inicio);
  const [fim, setFim] = useState(dia.fim ?? padrao.fim);
  const personalizado = inicio !== padrao.inicio || fim !== padrao.fim;

  return (
    <div data-ajuste className={`${barraClasse} border-[var(--color-accent)]`}>
      <strong>
        {funcionario.nome} · {NOMES_DIA_CURTO[dia.diaSemana]} {formatarDataCurta(dia.data)}
      </strong>
      <input type="time" aria-label="Entrada" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campoClasse} />
      <input type="time" aria-label="Saída" value={fim} onChange={(e) => setFim(e.target.value)} className={campoClasse} />
      <div className="ml-auto flex flex-wrap gap-2">
        {onVoltarSemana && <Button onClick={onVoltarSemana}>Voltar a semana ao sorteado</Button>}
        <Button onClick={onFechar}>Cancelar</Button>
        <Button
          variant="primary"
          onClick={() => onSalvar({ funcionarioId: funcionario.id, data: dia.data, tipo: 'trabalho', horarioInicio: personalizado ? inicio : null, horarioFim: personalizado ? fim : null, observacao: 'Ajuste na prévia' })}
        >
          {dia.trabalha ? 'Ajustar horário' : 'Pôr pra trabalhar'}
        </Button>
      </div>
    </div>
  );
}

export function GerarEscalaModal({ open, funcionarios, setores, ctx: salvo, mesesGerados, onAplicar, onClose }: GerarEscalaModalProps) {
  const [escolhido, setMes] = useState('');
  const [resultado, setResultado] = useState<ResultadoGeracao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ajustes, setAjustes] = useState<ExcecaoInput[]>([]);
  const [selecionado, setSelecionado] = useState<{ funcionarioId: string; data: string } | null>(null);

  /** Folgas marcadas pra mudar: chave funcionário+semana → data. */
  const [marcadas, setMarcadas] = useState<Map<string, string>>(new Map());
  /** O que a última mudança feita à mão passou a infringir. */
  const [alertas, setAlertas] = useState<string[]>([]);
  /** Nome de quem teve uma quantidade digitada que nenhuma semana comporta. */
  const [semTroca, setSemTroca] = useState('');
  /** Quantidades digitadas numa linha cujo total ainda não fechou: a escala só muda quando fechar. */
  const [metas, setMetas] = useState<Metas>(new Map());

  const ativos = useMemo(() => funcionarios.filter((f) => f.ativo), [funcionarios]);
  const mes = escolhido || mesSugerido(mesesGerados);
  const [ano, mes1] = mes.split('-').map(Number);
  const jaGerado = mesesGerados.has(mes);
  const bloqueio = bloqueioDeSorteio(ano, mes1 - 1, mesesGerados);
  const iniciado = mesIniciado(ano, mes1 - 1);
  /** Feriados em que a resposta mudou: chave = data. Só são gravados ao aplicar a escala. */
  const [decisoes, setDecisoes] = useState<Map<string, FeriadoSalvo>>(new Map());
  const ctx = useMemo(() => ({ ...salvo, feriados: [...salvo.feriados.filter((f) => !decisoes.has(f.data)), ...decisoes.values()] }), [salvo, decisoes]);
  const periodo = semanasDoMes(ano, mes1 - 1).flatMap((s) => Array.from({ length: 7 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)));
  const feriados = periodo.flatMap((d) => (ctx.parametros.diasSemExpediente.includes(d.getDay()) ? [] : (feriadoDaData(paraISO(d), ctx.feriados) ?? []))).filter((f) => {
    // Folga geral marcada na agenda num dia comum já está decidida: não é perguntada.
    const marcado = feriadoDaData(f.data, salvo.feriados);
    return !marcado?.coletiva || marcado.origem !== 'local';
  });
  function decidir(f: FeriadoDoMes, folga: boolean) {
    if (ajustes.length > 0 && !window.confirm('Mudar o feriado descarta os ajustes feitos nesta prévia. Continuar?')) return;
    const original = feriadoDaData(f.data, salvo.feriados)!;
    const novas = new Map(decisoes);
    if ((original.tratamento === 'fechado') === folga) novas.delete(f.data);
    else novas.set(f.data, { id: original.idSalvo ?? `previa-${f.data}`, data: f.data, nome: f.nome, tratamento: folga ? 'fechado' : f.facultativo ? 'trabalha' : 'compensatoria', local: f.origem === 'local', coletiva: folga && f.facultativo, horarioInicio: original.horarioInicio, horarioFim: original.horarioFim, pausaMinutos: original.pausaMinutos });
    setDecisoes(novas);
    setResultado(null);
    limparAjustes();
  }
  /** Dias com menos gente escolhidos em cada setor. */
  const [reforco, setReforco] = useState<Reforco>(new Map());
  const equipe = open ? dividirEquipe(semanasDoMes(ano, mes1 - 1), ativos, setores, ctx, reforco) : [];
  const faltaEscolher = equipe.some((s) => s.escolhidos.length < s.quantos);

  function limparAjustes() {
    setAjustes([]);
    setSelecionado(null);
    setMarcadas(new Map());
    setAlertas([]);
    setSemTroca('');
  }

  /** Descarta o que foi mexido à mão e ainda não virou escala. */
  function redefinir() {
    setMetas(new Map());
    limparAjustes();
  }

  function gerar() {
    if (bloqueio || faltaEscolher) return;
    if (ajustes.length > 0 && !window.confirm('Isso descarta os ajustes feitos nesta prévia. Continuar?')) return;
    limparAjustes();
    setResultado(gerarEscalaMes(ano, mes1 - 1, ativos, setores, ctx, null, undefined, new Map(), new Map(equipe.map((s) => [s.setor.id, s.escolhidos]))));
    setMetas(new Map());
  }

  // Contexto só da prévia: o sorteio mais os ajustes feitos à mão, como se já estivesse aplicado.
  const previa = resultado ? montarPrevia(resultado, ajustes, ativos, ctx, iniciado) : null;
  const ctxPrevia = previa?.ctx ?? null;
  const conferencia = resultado && ctxPrevia ? conferirPrevia(resultado, ctxPrevia, ativos, setores) : null;
  const desiguais = conferencia?.medias.filter((m) => m.diferenca > DIFERENCA_DE_HORAS + 0.001) ?? [];
  // Pedidos que o sorteio não conseguiu atender.
  const doSorteio = ajustes.length === 0 ? (resultado?.avisos ?? []) : [];
  const erros = [...doSorteio, ...(conferencia?.erros ?? [])];

  const datas = resultado ? resultado.semanas.flatMap((s) => Array.from({ length: 7 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i))) : [];
  /** Folgas por dia da semana de cada um na prévia. */
  const naPrevia = (f: Funcionario) => folgasPorDia(f, datas, ctxPrevia!);
  /** Descansos que não se mexem: os dias sem expediente (um domingo por semana) e os feriados com folga. */
  const descansos = (f: Funcionario) => datas.map((d) => diaDoFuncionario(f, d, ctxPrevia!)).filter((d) => d.status === 'fechado' || d.status === 'feriado');
  const colunasFixas = ctxPrevia
    ? [
        ...ORDEM_DIAS.filter((dia) => ctx.parametros.diasSemExpediente.includes(dia)).map((dia) => ({ nome: NOMES_DIA_CURTO[dia], conta: (f: Funcionario) => descansos(f).filter((d) => d.status === 'fechado' && d.diaSemana === dia).length })),
        ...(ativos.some((f) => descansos(f).some((d) => d.status === 'feriado')) ? [{ nome: 'Feriado', conta: (f: Funcionario) => descansos(f).filter((d) => d.status === 'feriado').length }] : []),
      ]
    : [];
  /** Dia em que o setor do funcionário fica completo: ninguém folga nele, então não se digita quantidade. */
  const equipeCompleta = (f: Funcionario, dia: number) => equipe.some((s) => s.setor.id === f.setorId && s.dias.some((d) => d.dia === dia && d.pessoas === s.pessoas));
  /** Mudar os dias do setor desfaz a prévia e o que foi digitado pra quem é dele. */
  function escolherDias(setorId: string, dias: number[]) {
    if (ajustes.length > 0 && !window.confirm('Mudar os dias descarta os ajustes feitos nesta prévia. Continuar?')) return;
    setReforco(new Map(reforco).set(setorId, dias));
    setResultado(null);
    limparAjustes();
    setMetas(new Map([...metas].filter(([id]) => ativos.find((f) => f.id === id)?.setorId !== setorId)));
  }
  /** Linha com o total fechado muda a escala na hora, movendo as folgas só dessa pessoa. */
  function pedir(f: Funcionario, dia: number, valor: number) {
    const atual = naPrevia(f);
    const n = [...(metas.get(f.id) ?? atual)];
    n[dia] = Math.max(0, valor);
    const resto = new Map(metas);
    resto.delete(f.id);
    setSemTroca('');
    if (n.every((x, d) => x === atual[d])) return setMetas(resto);
    if (soma(n) !== soma(atual)) return setMetas(new Map(metas).set(f.id, n));
    setMetas(resto);
    const troca = trocasPara(f, n);
    if (troca) mudar(troca.ajustes, f, troca.datas);
    else setSemTroca(f.nome);
  }

  /** Move uma folga por vez, dentro da própria semana, até bater com `pedido`. `null`: nenhuma semana comporta. */
  function trocasPara(f: Funcionario, pedido: number[]): { ajustes: ExcecaoInput[]; datas: string[] } | null {
    if (!resultado) return null;
    let novos = ajustes;
    const mexidas: string[] = [];
    for (let passo = 0; passo < datas.length; passo++) {
      const agora = montarPrevia(resultado, novos, ativos, ctx, iniciado).ctx;
      const atual = folgasPorDia(f, datas, agora);
      if (pedido.every((x, d) => x === atual[d])) return { ajustes: novos, datas: mexidas };
      const opcoes = resultado.semanas.flatMap((_, s) => {
        const semana = datas.slice(s * 7, s * 7 + 7).map((d) => diaDoFuncionario(f, d, agora));
        const saem = semana.filter((d) => d.status === 'folga' && !d.compensatoria && atual[d.diaSemana] > pedido[d.diaSemana]);
        const entram = semana.filter((d) => d.trabalha && atual[d.diaSemana] < pedido[d.diaSemana]);
        return saem.flatMap((de) => entram.map((para) => ({ de: de.data, para: para.data })));
      });
      if (opcoes.length === 0) return null;
      // Prefere a semana em que a troca não cria infração.
      const limpa = opcoes.find((o) => impacto(agora, montarPrevia(resultado, comFolgaMovida(novos, f, o.de, o.para), ativos, ctx, iniciado).ctx, [f], [o.de, o.para]).length === 0);
      const { de, para } = limpa ?? opcoes[0];
      novos = comFolgaMovida(novos, f, de, para);
      mexidas.push(de, para);
    }
    return null;
  }

  async function aplicar() {
    if (!resultado || !previa) return;
    if (erros.length + desiguais.length > 0) {
      const partes = [erros.length ? `${erros.length} advertência(s)` : '', desiguais.length ? `diferença de horas em ${desiguais.map((m) => m.setor).join(', ')}` : ''].filter(Boolean);
      if (!window.confirm(`Ainda há ${partes.join(' e ')}. Gerar a escala mesmo assim?`)) return;
    }
    setSalvando(true);
    try {
      await onAplicar({ ...resultado, folgas: previa.folgas }, previa.excecoes, [...decisoes.values()]);
      setDecisoes(new Map());
      setResultado(null);
      limparAjustes();
    } finally {
      setSalvando(false);
    }
  }

  const alvo = selecionado ? ativos.find((f) => f.id === selecionado.funcionarioId) : undefined;
  const ajustadoEm = (funcionarioId: string, data: string) => ajustes.find((a) => a.funcionarioId === funcionarioId && a.data === data);
  const semAjusteEm = (funcionarioId: string, data: string) => ajustes.filter((a) => a.funcionarioId !== funcionarioId || a.data !== data);
  function marcar(chave: string, data: string | null) {
    const novas = new Map(marcadas);
    if (data) novas.set(chave, data);
    else novas.delete(chave);
    setMarcadas(novas);
  }

  /** Aplica os ajustes da prévia e mostra o que essa mudança causa (dias e folgas). */
  function mudar(novos: ExcecaoInput[], f: Funcionario, dias: string[]) {
    if (resultado && ctxPrevia) setAlertas(impacto(ctxPrevia, montarPrevia(resultado, novos, ativos, ctx, iniciado).ctx, [f], dias));
    setAjustes(novos);
  }

  /** A folga sai de `de` (vira trabalho) e vai pra `para`. O que voltar a ficar como no sorteio deixa de ser ajuste. */
  function comFolgaMovida(base: ExcecaoInput[], f: Funcionario, de: string, para: string): ExcecaoInput[] {
    const sorteado = montarPrevia(resultado!, [], ativos, ctx, iniciado).ctx;
    const novos = base.filter((a) => a.funcionarioId !== f.id || (a.data !== de && a.data !== para));
    for (const [data, tipo] of [[de, 'trabalho'], [para, 'folga']] as const) {
      if (diaDoFuncionario(f, new Date(`${data}T12:00`), sorteado).trabalha !== (tipo === 'trabalho'))
        novos.push({ funcionarioId: f.id, data, tipo, horarioInicio: null, horarioFim: null, observacao: 'Ajuste na prévia' });
    }
    return novos;
  }

  function moverFolga(f: Funcionario, de: string, para: string) {
    if (!resultado) return;
    setSemTroca('');
    setMetas(new Map([...metas].filter(([id]) => id !== f.id)));
    mudar(comFolgaMovida(ajustes, f, de, para), f, [de, para]);
  }

  function clicarDia(f: Funcionario, dia: DiaEscala) {
    const chave = chaveDaSemana(f.id, dia.data);
    const marcada = marcadas.get(chave);
    if (marcada === dia.data) {
      marcar(chave, null);
      setSelecionado(null);
    } else if (marcada && dia.trabalha) {
      moverFolga(f, marcada, dia.data);
      marcar(chave, null);
      setSelecionado(null);
    } else setSelecionado({ funcionarioId: f.id, data: dia.data });
  }

  /** Horário igual ao do sorteio não vira ajuste; dia que só é de trabalho por causa da troca continua ajustado. */
  function salvarHorario(a: ExcecaoInput) {
    if (!resultado) return;
    const f = ativos.find((x) => x.id === a.funcionarioId);
    const sorteado = f && diaDoFuncionario(f, new Date(`${a.data}T12:00`), montarPrevia(resultado, [], ativos, ctx, iniciado).ctx);
    const igual = !!sorteado?.trabalha && a.horarioInicio === null;
    if (f) mudar([...semAjusteEm(a.funcionarioId, a.data), ...(igual ? [] : [a])], f, [a.data]);
    setSelecionado(null);
  }

  function voltarSemana() {
    setAjustes(ajustes.filter((a) => !ajustesDaSemana.includes(a)));
    setAlertas([]);
    marcar(semanaSelecionada, null);
    setSelecionado(null);
  }

  const diaSelecionado = selecionado && alvo && ctxPrevia ? diaDoFuncionario(alvo, new Date(`${selecionado.data}T12:00`), ctxPrevia) : null;
  const semanaSelecionada = selecionado ? chaveDaSemana(selecionado.funcionarioId, selecionado.data) : '';
  const ajustesDaSemana = ajustes.filter((a) => chaveDaSemana(a.funcionarioId, a.data) === semanaSelecionada);

  return (
    <Modal
      open={open}
      title="Gerar escala do mês"
      onClose={onClose}
      widthClassName="max-w-[95vw]"
      footer={
        <>
          <Button onClick={onClose}>Fechar</Button>
          {resultado && (
            <Button disabled={metas.size === 0 && ajustes.length === 0 && marcadas.size === 0} onClick={redefinir}>
              Redefinir
            </Button>
          )}
          {resultado && (
            <Button disabled={faltaEscolher} onClick={() => gerar()}>
              Novo sorteio
            </Button>
          )}
          {resultado && (
            <Button variant="primary" disabled={salvando || metas.size > 0} title={metas.size > 0 ? 'Há linha com o total sem fechar' : undefined} onClick={aplicar}>
              {salvando ? 'Salvando…' : 'Gerar escala'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input type="month" value={mes} onChange={(e) => (setMes(e.target.value), setResultado(null), setMetas(new Map()), setReforco(new Map()), setDecisoes(new Map()), limparAjustes())} className={campoClasse} />
          {!resultado && (
            <Button variant="action" onClick={() => gerar()} disabled={ativos.length === 0 || !!bloqueio || faltaEscolher}>
              Gerar prévia
            </Button>
          )}
          <p className="text-xs text-[var(--color-text-soft)]">
            Considera dias sem expediente, feriados, férias/atestados, setores, folgas travadas e o horário de cada dia. A semana pertence ao mês da quinta-feira dela.
          </p>
        </div>

        {bloqueio && <p className="rounded-md border border-[var(--color-line)] bg-[var(--color-page)] p-2.5 text-xs text-[var(--color-text-soft)]">{bloqueio}</p>}

        {!bloqueio && jaGerado && (
          <p className="rounded-md border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
            Este mês já tem escala gerada, mas ainda não começou: gerar uma nova <strong>substitui as folgas e apaga ajustes e trocas</strong> dele.
          </p>
        )}

        {!bloqueio && iniciado && (
          <p className="rounded-md border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
            Este mês já começou: depois de gerar, a escala <strong>não pode ser sorteada de novo</strong>.
          </p>
        )}

        {!bloqueio && <FeriadosDaGeracao feriados={feriados} onEscolher={decidir} />}

        {!bloqueio && <EquipePorDia setores={equipe} onEscolher={escolherDias} />}

        {resultado && ctxPrevia && (
          <>
            <p data-resumo className={`rounded-md border p-2.5 text-xs font-semibold ${erros.length || desiguais.length ? 'border-warn/40 bg-warn-soft text-warn' : 'border-good/30 bg-good-soft text-good'}`}>
              {erros.length || desiguais.length ? `${erros.length} advertência(s)${desiguais.length ? ` · horas desiguais em ${desiguais.length} setor(es)` : ''}. Ajuste os dias ou sorteie de novo.` : '✓ Sem advertências.'}
              <span className="font-normal"> Clique numa folga pra mudar de dia; nada vale antes de gerar a escala.</span>
              {ajustes.length > 0 && <span className="font-normal"> {ajustes.length} ajuste(s) nesta prévia.</span>}
            </p>

            <div data-metas className="space-y-2">
              <p className="text-sm font-bold text-[var(--color-text)]">
                Folgas por dia nesta escala
                {metas.size > 0 && <span className="text-xs font-normal text-bad"> · a escala muda quando o total da linha fechar</span>}
              </p>
              {semTroca && <p className="text-xs font-semibold text-bad">Não há semana em que dê pra fazer essa troca de {semTroca}. Mude direto na escala abaixo.</p>}
              <div className="overflow-x-auto rounded-lg border border-[var(--color-line)]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[var(--color-navy)] text-white">
                      <th className="px-3 py-2 text-left font-medium">Funcionário</th>
                      {diasComFolga(ctx).map((d) => (
                        <th key={d} className="px-1 py-2 text-center font-medium">
                          {NOMES_DIA_CURTO[d]}
                        </th>
                      ))}
                      {colunasFixas.map((c) => (
                        <th key={c.nome} className="px-1 py-2 text-center font-medium">
                          {c.nome}
                        </th>
                      ))}
                      <th data-total className="w-24 px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agruparPorSetor(ativos, setores).map((g, i, grupos) => {
                      const quantos = g.membros.length;
                      // Soma do setor, já com o que está sendo digitado.
                      const linhas = g.membros.map((f) => {
                        const atual = naPrevia(f);
                        const fixas = colunasFixas.map((c) => c.conta(f));
                        return { dias: metas.get(f.id) ?? atual, fixas, total: soma(metas.get(f.id) ?? atual) + soma(fixas), devido: soma(atual) + soma(fixas) };
                      });
                      const total = soma(linhas.map((l) => l.total));
                      const devido = soma(linhas.map((l) => l.devido));
                      return (
                        <Fragment key={g.setor?.id ?? 'sem'}>
                          {g.membros.map((f) => {
                          const atual = naPrevia(f);
                          const pedido = metas.get(f.id);
                          const antes = historicoAnterior(ano, mes1 - 1, ctx).get(f.id)?.porDia;
                          const fixas = colunasFixas.map((c) => c.conta(f));
                          const total = soma(pedido ?? atual) + soma(fixas);
                          const devido = soma(atual) + soma(fixas);
                          return (
                            <tr key={f.id} data-meta={f.id} className="num border-b border-[var(--color-line)] text-[var(--color-text)]">
                              <td className="whitespace-nowrap px-3 py-1.5 font-semibold">{f.nome}</td>
                              {diasComFolga(ctx).map((d) => (
                                <td key={d} className="whitespace-nowrap px-1 py-1 text-center" title={`${(antes?.[d] ?? 0) + atual[d]} nos 12 meses anteriores + este`}>
                                  {f.folgaTravada ? (
                                    atual[d] || '–'
                                  ) : equipeCompleta(f, d) ? (
                                    <input type="number" disabled aria-label={`${f.nome} ${NOMES_DIA_CURTO[d]}`} title="Equipe completa nesse dia" value={atual[d]} className={CAMPO_FIXO} />
                                  ) : (
                                    <input
                                      type="number"
                                      min="0"
                                      aria-label={`${f.nome} ${NOMES_DIA_CURTO[d]}`}
                                      value={(pedido ?? atual)[d]}
                                      onChange={(e) => pedir(f, d, parseInt(e.target.value) || 0)}
                                      className={`num w-14 rounded-md border bg-[var(--color-surface)] px-1.5 py-1 text-center ${pedido && pedido[d] !== atual[d] ? 'border-[var(--color-accent)] font-bold' : 'border-[var(--color-line)]'}`}
                                    />
                                  )}
                                </td>
                              ))}
                              {fixas.map((n, i) => (
                                <td key={colunasFixas[i].nome} className="whitespace-nowrap px-1 py-1 text-center">
                                  <input type="number" disabled aria-label={`${f.nome} ${colunasFixas[i].nome}`} value={n} className={CAMPO_FIXO} />
                                </td>
                              ))}
                              <td className={`whitespace-nowrap px-3 py-1.5 text-right font-semibold ${total !== devido ? 'text-bad' : ''}`}>{total !== devido ? `${total} de ${devido}` : total}</td>
                            </tr>
                          );
                          })}
                          <tr data-soma={g.setor?.nome ?? 'Sem setor'} className={`num bg-[var(--color-page)] font-bold text-[var(--color-text)] ${i < grupos.length - 1 ? 'border-b-[3px] border-[#8c9bb2]' : ''}`}>
                            <td className="whitespace-nowrap px-3 py-1.5">
                              {g.setor?.nome ?? 'Sem setor'} · {quantos} funcionário{quantos === 1 ? '' : 's'}
                            </td>
                            {diasComFolga(ctx).map((d) => (
                              <td key={d} className="px-1 py-1.5 text-center">
                                {soma(linhas.map((l) => l.dias[d]))}
                              </td>
                            ))}
                            {colunasFixas.map((c, n) => (
                              <td key={c.nome} className="px-1 py-1.5 text-center">
                                {soma(linhas.map((l) => l.fixas[n]))}
                              </td>
                            ))}
                            <td className={`whitespace-nowrap px-3 py-1.5 text-right ${total !== devido ? 'text-bad' : ''}`}>{total !== devido ? `${total} de ${devido}` : total}</td>
                          </tr>
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {selecionado && alvo && diaSelecionado?.status === 'folga' ? (
              <div data-ajuste className={`${barraClasse} border-[var(--color-accent)]`}>
                <strong>
                  {alvo.nome} · {NOMES_DIA_CURTO[diaSelecionado.diaSemana]} {formatarDataCurta(diaSelecionado.data)}
                </strong>
                <Button
                  variant="primary"
                  onClick={() => {
                    marcar(semanaSelecionada, diaSelecionado.data);
                    setSelecionado(null);
                  }}
                >
                  Mudar
                </Button>
                <div className="ml-auto flex gap-2">
                  {ajustesDaSemana.length > 0 && (
                    <Button onClick={voltarSemana}>Voltar a semana ao sorteado</Button>
                  )}
                  <Button onClick={() => setSelecionado(null)}>Cancelar</Button>
                </div>
              </div>
            ) : selecionado && alvo && diaSelecionado ? (
              <AjusteNaPrevia
                key={`${selecionado.funcionarioId}-${selecionado.data}`}
                funcionario={alvo}
                dia={diaSelecionado}
                ctx={ctxPrevia}
                onSalvar={salvarHorario}
                onVoltarSemana={ajustesDaSemana.length > 0 ? voltarSemana : null}
                onFechar={() => setSelecionado(null)}
              />
            ) : (
              <div className={`${barraClasse} border-[var(--color-line)] !text-xs text-[var(--color-text-soft)]`}>
                {marcadas.size > 0 ? (
                  <>
                    <span>
                      {marcadas.size} folga(s) marcada(s). Toque no novo dia, na mesma linha e semana.
                    </span>
                    <Button className="ml-auto" onClick={() => setMarcadas(new Map())}>
                      Desmarcar
                    </Button>
                  </>
                ) : (
                  'Toque numa folga (azul) e em "Mudar". Dá pra marcar uma por semana de cada funcionário.'
                )}
              </div>
            )}

            {alertas.length > 0 && (
              <div data-alertas className="rounded-md border border-bad/40 bg-bad-soft p-2.5 text-xs text-[#8F2E2E]">
                <p className="font-semibold">Atenção, essa mudança causa:</p>
                <ul className="list-disc pl-4">
                  {alertas.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            <GradeEmLinha
              semanas={resultado.semanas.map((_, n) => datas.slice(n * 7, n * 7 + 7))}
              funcionarios={agruparPorSetor(ativos, setores).flatMap((g) => g.membros)}
              apagado={(d) => d.getMonth() !== mes1 - 1}
              nome={(f) => (
                <>
                  {f.nome}
                  {f.folgaTravada && <span title="Folga travada"> 🔒</span>}
                </>
              )}
              coluna={{
                titulo: 'Média semanal',
                valor: (f) => {
                  const media = datas.reduce((s, d) => s + horasDaEscala(diaDoFuncionario(f, d, ctxPrevia)), 0) / resultado.semanas.length;
                  return <span className={media > ctx.parametros.horasSemanais + 0.001 ? 'text-bad' : ''}>{formatarHoras(media)}</span>;
                },
              }}
              quadro={(f, d) => {
                const dia = diaDoFuncionario(f, d, ctxPrevia);
                const classe = dia.trabalha
                  ? QUADRO_DE_TRABALHO
                  : dia.status === 'fechado' || dia.status === 'feriado'
                    ? FOLGA_NA_PREVIA
                    : dia.status === 'folga'
                    ? marcadas.get(chaveDaSemana(f.id, dia.data)) === dia.data
                      ? FOLGA_MARCADA
                      : FOLGA_NA_PREVIA
                    : dia.status === 'afastamento'
                      ? COR_AFASTAMENTO[dia.afastamento ?? 'outro']
                      : 'text-[var(--color-text-soft)]';
                const letra = dia.trabalha || dia.status === 'folga' || dia.status === 'fechado' || dia.status === 'feriado' ? '' : dia.status === 'afastamento' ? (dia.afastamento === 'ferias' ? 'Fé' : 'At') : '–';
                return (
                  <button
                    type="button"
                    data-celula={`${f.id}|${dia.data}`}
                    onClick={() => clicarDia(f, dia)}
                    title={`${dia.trabalha ? `${dia.inicio}–${dia.fim}` : dia.status === 'folga' ? 'Folga' : dia.status === 'afastamento' ? ROTULO_AFASTAMENTO[dia.afastamento ?? 'outro'] : 'Fechado'}${dia.feriado ? ` · ${dia.feriado}` : ''}${ajustadoEm(f.id, dia.data) ? ' · ajustado' : ''}`}
                    className={`${QUADRO_BASE} ${classe} ${selecionado?.funcionarioId === f.id && selecionado.data === dia.data ? 'ring-2 ring-[var(--color-accent)]' : ajustadoEm(f.id, dia.data) ? 'ring-2 ring-[var(--color-navy)]' : ''}`}
                  >
                    {letra}
                  </button>
                );
              }}
            />
            <p className="text-xs text-[var(--color-text-soft)]">
              Quadro claro = trabalha · azul = folga, feriado e dia sem expediente · tracejado = folga marcada pra mudar · At atestado · Fé férias · contorno escuro = ajustado. Período: {formatarDataCurta(paraISO(datas[0]))} a {formatarDataCurta(paraISO(datas[datas.length - 1]))}.
            </p>

            {conferencia && conferencia.medias.length > 0 && (
              <div data-medias className="space-y-2">
                <p className="text-sm font-bold text-[var(--color-text)]">
                  Média semanal de horas
                </p>
                <div className="flex flex-wrap items-start gap-2">
                  {conferencia.medias.map((m) => {
                    const desigual = m.diferenca > DIFERENCA_DE_HORAS + 0.001;
                    return (
                      <div key={m.setor} data-media={m.setor} className="w-full overflow-hidden rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] sm:w-[280px]">
                        <table className="num w-full text-xs text-[var(--color-text)]">
                          <thead>
                            <tr className="bg-[var(--color-navy)] text-white">
                              <th className="px-3 py-1.5 text-left font-bold">{m.setor}</th>
                              <th className="px-1 py-1.5 text-right font-medium">Média</th>
                              <th className="w-20 px-3 py-1.5 text-right font-medium">p/ {formatarHoras(ctx.parametros.horasSemanais)}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {m.pessoas.map((p) => {
                              const minutos = Math.round((p.media - ctx.parametros.horasSemanais) * 60);
                              return (
                                <tr key={p.id} className="border-b border-[var(--color-line)]">
                                  <td className="px-3 py-1.5 font-semibold">
                                    {p.nome}
                                    {p.diasAfastado > 0 && <span className="font-normal text-[var(--color-text-soft)]"> ({p.diasAfastado} dia(s) afastado)</span>}
                                  </td>
                                  <td className="whitespace-nowrap px-1 py-1.5 text-right">{formatarHoras(p.media)}</td>
                                  <td className={`whitespace-nowrap px-3 py-1.5 text-right font-bold ${minutos > 0 ? 'text-[#2563eb]' : minutos < 0 ? 'text-bad' : ''}`}>{formatarSaldo(minutos / 60)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <p className={`px-3 py-1.5 text-xs font-semibold ${desigual ? 'bg-warn-soft text-warn' : 'text-[var(--color-text-soft)]'}`}>
                          {desigual ? '⚠ ' : ''}Diferença entre colegas: {m.diferenca < 0.001 ? '0h' : formatarHoras(m.diferenca)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {erros.length > 0 && (
              <div data-erros className="max-h-56 overflow-auto rounded-md border border-bad/40 bg-bad-soft p-3 text-xs text-[#8F2E2E]">
                <p className="mb-1 font-semibold">Advertências ({erros.length})</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {erros.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            {conferencia && conferencia.avisos.length > 0 && (
              <details className="rounded-md border border-[var(--color-line)] p-3 text-xs text-[var(--color-text-soft)]">
                <summary className="cursor-pointer font-semibold text-[var(--color-text)]">Avisos ({conferencia.avisos.length})</summary>
                <ul className="mt-1 max-h-56 list-disc space-y-0.5 overflow-auto pl-4">
                  {conferencia.avisos.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

