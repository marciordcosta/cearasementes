import { useState, type ReactNode } from 'react';
import { ArrowLeftRight, CalendarDays, Check, CirclePlus, RotateCcw, Stethoscope, Undo2, UserX } from 'lucide-react';
import type { PontoInput } from '../api';
import { deISO, formatarHoras, horarioDoFuncionario, paraISO, pausaDoDia } from '../calculations';
import { minimoDoIntervalo, situacaoDoIntervalo } from '../intervalo';
import { apurarDia, formatarSaldo, type Apuracao } from '../ponto';
import { PREFIXO_SUBSTITUICAO } from '../solicitacoes';
import type { ContextoEscala, DiaEscala, Funcionario, SaidaAvulsa } from '../types';
import { BotaoIcone } from './BotaoIcone';

/** O que a janela do dia precisa saber além do próprio dia. */
export interface DadosDoDia {
  ctx: ContextoEscala;
  /** Observação do funcionário nesse dia. */
  justificativa: string;
  /** O dia tem uma troca de folga já aprovada. */
  vindoDeTroca: boolean;
  onSalvarHorario: (p: PontoInput) => void;
  /** Volta o dia ao padrão. A observação do funcionário fica. */
  onRedefinir: () => void;
  onJustificar: (texto: string) => void;
  /** Abre o mês pra passar uma folga pra esse dia, ou (numa folga) pra mudar o dia dela. */
  onSubstituirFolga: () => void;
  /** Abre o atestado a partir desse dia. */
  onAtestado: () => void;
  /** Abre o lançamento de adiantamento em dinheiro. */
  onAdiantamento: () => void;
}

interface EditorDoDiaProps extends DadosDoDia {
  funcionario: Funcionario;
  dia: DiaEscala;
  /** Há pedido aguardando aprovação nesse dia. */
  pendente: boolean;
  /** Observação do funcionário: fica logo abaixo dos horários. */
  observacaoDoFuncionario: ReactNode;
  /** Pedidos e botões de troca/folga: ficam acima do rodapé. */
  acoes: ReactNode;
  /** Banco de horas: logo abaixo do saldo do dia. */
  banco: ReactNode;
  /** Atalhos que dependem do dia: trocar folga, virar extra. */
  podeTrocar: boolean;
  podeExtra: boolean;
  onTrocar: () => void;
  onExtra: () => void;
  onDesfazerExtra: () => void;
  onRegistrarFalta: () => void;
  onDesfazerFalta: (excecaoId: string) => void;
}

const branco = '!bg-[var(--color-surface)]';
const laranja = '!border-transparent !bg-[#f97316] !text-white hover:!bg-[#ea6a0c]';
const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';
const tituloClasse = 'text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]';

/** Resumo do dia: o que faltou, o que passou e a diferença entre eles. */
function Resultado({ a, calcula }: { a: Apuracao; calcula: boolean }) {
  if (a.trabalhadas === null) return <p className="text-xs text-[var(--color-text-soft)]">Falta a entrada ou a saída pra calcular.</p>;
  if (!calcula)
    return (
      <p className="num text-sm text-[var(--color-text)]">
        Trabalhou <strong>{formatarHoras(a.trabalhadas)}</strong> <span className="text-[var(--color-text-soft)]">· só registro</span>
      </p>
    );
  const abono = a.abonado + a.tolerado;
  const saldo = a.extra - a.debito;
  const linhas = [
    { rotulo: 'Atrasos e saídas', valor: -(a.debito + abono), cor: 'text-bad' },
    { rotulo: a.adicionalCheio && a.extra > 0.001 ? 'Banco de horas (domingo/feriado)' : 'Banco de horas', valor: a.extra, cor: 'text-[#2563eb]' },
    ...(abono > 0.001 ? [{ rotulo: a.tolerado > 0.001 ? 'Tolerado' : 'Abonado', valor: abono, cor: 'text-[#6b7280]' }] : []),
  ];
  const valor = (v: number, cor: string) => <strong className={Math.round(v * 60) === 0 ? 'text-[var(--color-text-soft)]' : cor}>{Math.round(v * 60) === 0 ? '—' : formatarSaldo(v)}</strong>;
  return (
    <div data-resultado className="num text-sm text-[var(--color-text)]">
      {linhas.map((l) => (
        <p key={l.rotulo} className="flex justify-between py-0.5">
          <span>{l.rotulo}</span>
          {valor(l.valor, l.cor)}
        </p>
      ))}
      <p className="mt-1 flex justify-between border-t border-[var(--color-line)] pt-1.5 font-bold">
        <span>Saldo do dia</span>
        {valor(saldo, saldo > 0 ? 'text-[#2563eb]' : 'text-bad')}
      </p>
    </div>
  );
}

/** Campos do horário realizado. */
function useHorarioRealizado(props: EditorDoDiaProps) {
  const { funcionario, dia, ctx } = props;
  const salvo = ctx.pontos.get(`${funcionario.id}|${dia.data}`);
  const diaSemana = deISO(dia.data).getDay();
  const padrao = horarioDoFuncionario(funcionario, ctx.parametros, diaSemana);
  const falta = dia.status === 'falta';
  // Dia sem jornada (folga, fechado) começa em branco: salvar só uma observação não pode lançar um dia inteiro de extra.
  const [entrada, setEntrada] = useState(salvo ? (salvo.entrada ?? '') : dia.trabalha ? (dia.inicio ?? padrao.inicio) : '');
  const [saida, setSaida] = useState(salvo ? (salvo.saida ?? '') : dia.trabalha ? (dia.fim ?? padrao.fim) : '');
  const [pausa, setPausa] = useState(salvo?.pausaMinutos ?? pausaDoDia(funcionario, ctx.parametros, diaSemana));
  const [saidas, setSaidas] = useState<SaidaAvulsa[]>(salvo?.saidas ?? []);
  const [abonado, setAbonado] = useState(salvo?.abonado ?? false);
  const [observacao, setObservacao] = useState(salvo?.observacao ?? '');

  const campos_ = JSON.stringify([entrada, saida, pausa, saidas, abonado, observacao.trim()]);
  const [original] = useState(campos_);
  const input: PontoInput = {
    funcionarioId: funcionario.id,
    data: dia.data,
    entrada: falta ? null : entrada || null,
    saida: falta ? null : saida || null,
    pausaMinutos: pausa,
    saidas: falta ? [] : saidas.filter((s) => s.inicio && s.fim && s.fim > s.inicio),
    abonado,
    observacao: observacao.trim(),
  };
  const previa = apurarDia(funcionario, dia.data, { ...ctx, pontos: new Map(ctx.pontos).set(`${funcionario.id}|${dia.data}`, { ...input, id: 'previa' }) });
  const mudar = (i: number, campo: keyof SaidaAvulsa, v: string) => setSaidas(saidas.map((s, j) => (j === i ? { ...s, [campo]: v } : s)));
  const saidaInvalida = saidas.some((s) => !s.inicio || !s.fim || s.fim <= s.inicio);
  const cronometro = situacaoDoIntervalo(funcionario, dia.data, ctx);
  // Dia com intervalo não aceita menos que o mínimo.
  const minimo = minimoDoIntervalo(pausaDoDia(funcionario, ctx.parametros, diaSemana), ctx);
  const marcado = Math.floor(cronometro.usadoSeg / 60);
  const pausaCurta = !falta && pausa < minimo;
  const noturno = !!entrada && !!saida && (entrada < '05:00' || saida > '22:00' || saida < entrada);
  // Só dá pra lançar horário de hoje pra trás.
  const disponivel = dia.data <= paraISO(new Date()) && dia.status !== 'afastamento';

  const horarios = disponivel && !falta && (
    <div className="space-y-2">
      {/* Aviso ao lado do título: aparece e some sem ocupar linha nem empurrar a janela. */}
      <div className="flex min-h-4 items-center justify-between gap-2">
        <p className={tituloClasse}>Horário realizado</p>
        <div data-aviso-intervalo className="whitespace-nowrap text-xs">
          {pausaCurta ? (
            <p className="text-bad">O intervalo mínimo é de {minimo} min.</p>
          ) : (
            cronometro.periodos.length > 0 &&
            !cronometro.rodando &&
            marcado >= minimo &&
            marcado !== pausa && (
              <button type="button" onClick={() => setPausa(marcado)} className="font-semibold text-[var(--color-accent)] hover:underline">
                Usar o tempo do cronômetro ({marcado} min)
              </button>
            )
          )}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={rotuloClasse}>Entrada</label>
          <input type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} className={`${campoClasse} ${dia.extra ? '!font-bold !text-[#2563eb]' : ''}`} />
        </div>
        <div>
          <label className={rotuloClasse}>Saída</label>
          <input type="time" value={saida} onChange={(e) => setSaida(e.target.value)} className={`${campoClasse} ${dia.extra ? '!font-bold !text-[#2563eb]' : ''}`} />
        </div>
        <div>
          <label className={rotuloClasse}>Intervalo (min)</label>
          <input type="number" min={minimo} step="1" value={pausa} onChange={(e) => setPausa(parseInt(e.target.value) || 0)} className={`num ${campoClasse}`} />
        </div>
      </div>
    </div>
  );

  const detalhes = disponivel && (
    <div className="space-y-2">
      {!falta && (
        <>
          {saidas.map((s, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input type="time" value={s.inicio} onChange={(e) => mudar(i, 'inicio', e.target.value)} className={`${campoClasse} !w-28`} title="Saiu" />
              <input type="time" value={s.fim} onChange={(e) => mudar(i, 'fim', e.target.value)} className={`${campoClasse} !w-28`} title="Voltou" />
              <input value={s.motivo} onChange={(e) => mudar(i, 'motivo', e.target.value)} placeholder="Motivo da saída" className={`${campoClasse} min-w-0 flex-1`} />
              <button type="button" onClick={() => setSaidas(saidas.filter((_, j) => j !== i))} title="Remover" className="px-1 text-[var(--color-text-soft)] hover:text-bad">
                ✕
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setSaidas([...saidas, { inicio: '', fim: '', motivo: '' }])} className="text-xs font-semibold text-[var(--color-accent)] hover:underline">
            + Saída não programada
          </button>
        </>
      )}
      {funcionario.calculaPonto && (
        <label className="flex items-center gap-2 text-xs text-[var(--color-text)]">
          <input type="checkbox" checked={abonado} onChange={(e) => setAbonado(e.target.checked)} />
          Abonar {falta ? 'a falta' : 'atraso/saída'} (não desconta)
        </label>
      )}
      <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação do administrador (opcional)" className={campoClasse} />
      {!falta && (dia.trabalha || entrada || saida) && <Resultado a={previa} calcula={funcionario.calculaPonto} />}
      {props.banco}
      {/* Linha sempre reservada: os avisos aparecem e somem sem a janela pular. */}
      {!falta && (
        <p data-aviso-horas className={`min-h-4 text-xs ${saidaInvalida ? 'text-bad' : 'text-warn'}`}>
          {saidaInvalida ? 'Preencha saída e volta (a volta depois da saída) ou remova a linha.' : previa.extra - previa.semana > 2 && previa.previstas > 0 ? 'Mais de 2h além da jornada no dia: acima do limite comum da CLT.' : noturno ? 'Trabalho entre 22h e 5h: o adicional noturno não é calculado aqui, lançar na folha.' : ''}
        </p>
      )}
    </div>
  );

  const mudou = !!disponivel && campos_ !== original;
  return { horarios, detalhes, salvo, ponto: mudou ? input : null, invalido: mudou && (saidaInvalida || pausaCurta || (!falta && (dia.trabalha ? !entrada : !entrada !== !saida))) };
}

/** Parte do administrador na janela do dia: horário realizado e os botões do rodapé. */
export function EditorDoDia(p: EditorDoDiaProps) {
  const { funcionario, dia, ctx } = p;
  const horario = useHorarioRealizado(p);
  const hoje = paraISO(new Date());
  const faltou = dia.status === 'falta';
  const podeRegistrarFalta = dia.trabalha && !dia.extra && dia.data <= hoje;
  const cronometrado = !!ctx.intervalos.get(`${funcionario.id}|${dia.data}`)?.periodos.length;
  // Falta, atestado e extra não se redefinem: cada um tem o seu botão de voltar.
  const temOQueRedefinir = !!horario.salvo || (!!dia.excecao && dia.excecao.tipo !== 'falta' && dia.excecao.tipo !== 'extra' && !dia.compensatoria) || cronometrado;
  // Numa folga o botão muda o dia dela; num dia de trabalho ou numa falta, traz uma folga pra ele. Sem horário digitado por salvar (a janela fecha).
  const ehFolga = dia.status === 'folga' && !dia.compensatoria;
  const semFolga = dia.extra ? 'Dia extra: desfaça o extra antes' : !dia.trabalha && !ehFolga && !faltou ? 'Só vale em dia de trabalho, falta ou folga' : p.pendente ? 'Há um pedido aguardando aprovação nesse dia' : horario.ponto ? 'Salve as alterações antes' : undefined;

  // Atestado só se lança em dia que já chegou; um já lançado segue editável pelos dias seguintes.
  const semAtestado = dia.afastamento === 'ferias' ? 'Dia de férias' : dia.data > hoje && dia.status !== 'afastamento' ? 'Não dá pra lançar atestado a partir de um dia futuro' : undefined;

  function redefinir() {
    const troca = p.vindoDeTroca
      ? '\n\nAtenção: este dia tem uma troca de folga. O dia do colega NÃO volta junto.'
      : dia.excecao?.observacao.startsWith(PREFIXO_SUBSTITUICAO)
        ? '\n\nAtenção: este dia tem uma folga substituída. O outro dia da substituição NÃO volta junto.'
        : '';
    const continua = faltou ? 'A falta continua.' : dia.status === 'afastamento' ? 'O atestado ou afastamento continua.' : dia.extra ? 'O dia continua extra.' : '';
    const apaga = faltou ? 'Apaga o abono, a observação do administrador e o cronômetro.' : dia.extra ? 'Apaga o horário lançado e o cronômetro.' : 'Apaga o horário lançado, as alterações da escala e o cronômetro.';
    if (window.confirm(`Redefinir o dia de ${funcionario.nome}? ${apaga} ${continua} A observação do funcionário continua.${troca}`)) p.onRedefinir();
  }

  return (
    <>
      {horario.horarios}
      {p.observacaoDoFuncionario}
      {horario.detalhes}
      {/* Dia sem lançamento (futuro, afastamento): o banco vem sozinho. */}
      {!horario.detalhes && p.banco}
      {p.acoes}
      <div data-rodape className="flex gap-1.5 border-t border-[var(--color-line)] pt-3">
        <BotaoIcone rotulo="Salvar" variant="primary" disabled={!horario.ponto || horario.invalido} onClick={() => p.onSalvarHorario(horario.ponto!)}>
          <Check size={20} />
        </BotaoIcone>
        {temOQueRedefinir && (
          <BotaoIcone rotulo="Redefinir" className={branco} onClick={redefinir}>
            <RotateCcw size={19} />
          </BotaoIcone>
        )}
        {p.podeTrocar && (
          <BotaoIcone rotulo="Trocar folga com colega do setor" className={branco} onClick={p.onTrocar}>
            <ArrowLeftRight size={19} />
          </BotaoIcone>
        )}
        <BotaoIcone rotulo={ehFolga ? 'Alterar o dia da folga' : faltou ? 'Trocar a falta por folga' : 'Folga'} dica={semFolga} className={branco} disabled={!!semFolga} onClick={p.onSubstituirFolga}>
          <CalendarDays size={19} />
        </BotaoIcone>
        {p.podeExtra && (
          <BotaoIcone rotulo="Extra" dica="Extra: vira dia de trabalho e as horas vão pro banco" className={laranja} onClick={p.onExtra}>
            <CirclePlus size={20} />
          </BotaoIcone>
        )}
        {dia.extra && (
          <BotaoIcone rotulo="Desfazer extra" dica="Desfazer extra: o dia volta a ser de descanso" className={laranja} onClick={p.onDesfazerExtra}>
            <Undo2 size={19} />
          </BotaoIcone>
        )}
        <BotaoIcone rotulo="Adiantamento" dica="Adiantamento em dinheiro" className={branco} onClick={p.onAdiantamento}>
          <span className="text-sm font-bold">R$</span>
        </BotaoIcone>
        <BotaoIcone rotulo="Atestado" dica={semAtestado} className={branco} disabled={!!semAtestado} onClick={p.onAtestado}>
          <Stethoscope size={19} />
        </BotaoIcone>
        {faltou && dia.excecao ? (
          <BotaoIcone rotulo="Desfazer a falta" variant="danger" onClick={() => p.onDesfazerFalta(dia.excecao!.id)}>
            <Undo2 size={19} />
          </BotaoIcone>
        ) : (
          <BotaoIcone rotulo="Falta" dica={podeRegistrarFalta ? undefined : 'Só dá pra registrar falta em dia de trabalho que já começou'} variant="danger" disabled={!podeRegistrarFalta} onClick={p.onRegistrarFalta}>
            <UserX size={19} />
          </BotaoIcone>
        )}
      </div>
    </>
  );
}
