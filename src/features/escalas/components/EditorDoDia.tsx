import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import type { PontoInput } from '../api';
import { deISO, formatarHoras, horarioDoFuncionario, paraISO, pausaDoDia } from '../calculations';
import { minimoDoIntervalo, situacaoDoIntervalo } from '../intervalo';
import { apurarDia, formatarSaldo, type Apuracao } from '../ponto';
import { PREFIXO_SUBSTITUICAO } from '../solicitacoes';
import type { ContextoEscala, DiaEscala, Funcionario, SaidaAvulsa } from '../types';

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
  /** Abre o mês pra passar uma folga do funcionário pra esse dia. */
  onSubstituirFolga: () => void;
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
  onRegistrarFalta: () => void;
  onDesfazerFalta: (excecaoId: string) => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';
const tituloClasse = 'text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]';

function Resultado({ a, calcula }: { a: Apuracao; calcula: boolean }) {
  if (a.trabalhadas === null) return <p className="text-xs text-[var(--color-text-soft)]">Falta a entrada ou a saída pra calcular.</p>;
  const saldo = a.extra - a.debito;
  return (
    <p className="num text-sm text-[var(--color-text)]">
      Trabalhou <strong>{formatarHoras(a.trabalhadas)}</strong> · previsto {formatarHoras(a.previstas)}
      {calcula ? (
        <>
          {' · '}
          <strong className={saldo > 0 ? 'text-good' : saldo < 0 ? 'text-bad' : ''}>{saldo === 0 ? 'sem diferença' : formatarSaldo(saldo)}</strong>
          {a.registro?.abonado && <span className="text-[var(--color-text-soft)]"> (abonado)</span>}
          {a.adicionalCheio && a.extra > 0 && <span className="text-[var(--color-text-soft)]"> (domingo/feriado)</span>}
        </>
      ) : (
        <span className="text-[var(--color-text-soft)]"> · só registro</span>
      )}
    </p>
  );
}

/** Campos do horário realizado. */
function useHorarioRealizado({ funcionario, dia, ctx }: EditorDoDiaProps) {
  const salvo = ctx.pontos.get(`${funcionario.id}|${dia.data}`);
  const diaSemana = deISO(dia.data).getDay();
  const padrao = horarioDoFuncionario(funcionario, ctx.parametros, diaSemana);
  const falta = dia.status === 'falta';
  const [entrada, setEntrada] = useState(salvo ? (salvo.entrada ?? '') : (dia.inicio ?? padrao.inicio));
  const [saida, setSaida] = useState(salvo ? (salvo.saida ?? '') : (dia.fim ?? padrao.fim));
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
  // Só dá pra lançar horário de hoje pra trás.
  const disponivel = dia.data <= paraISO(new Date());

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
          <input type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} className={campoClasse} />
        </div>
        <div>
          <label className={rotuloClasse}>Saída</label>
          <input type="time" value={saida} onChange={(e) => setSaida(e.target.value)} className={campoClasse} />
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
      {!falta && <Resultado a={previa} calcula={funcionario.calculaPonto} />}
      {/* Linha sempre reservada: os avisos aparecem e somem sem a janela pular. */}
      {!falta && (
        <p data-aviso-horas className={`min-h-4 text-xs ${saidaInvalida ? 'text-bad' : 'text-warn'}`}>
          {saidaInvalida ? 'Preencha saída e volta (a volta depois da saída) ou remova a linha.' : previa.extra > 2 ? 'Mais de 2h extras no dia: acima do limite comum da CLT.' : ''}
        </p>
      )}
    </div>
  );

  const mudou = !!disponivel && campos_ !== original;
  return { horarios, detalhes, salvo, ponto: mudou ? input : null, invalido: mudou && (saidaInvalida || pausaCurta || (!falta && !entrada)) };
}

/** Parte do administrador na janela do dia: horário realizado e os botões do rodapé. */
export function EditorDoDia(p: EditorDoDiaProps) {
  const { funcionario, dia, ctx } = p;
  const horario = useHorarioRealizado(p);
  const hoje = paraISO(new Date());
  const faltou = dia.status === 'falta';
  const podeRegistrarFalta = dia.trabalha && dia.data <= hoje;
  const cronometrado = !!ctx.intervalos.get(`${funcionario.id}|${dia.data}`)?.periodos.length;
  const temOQueRedefinir = !!horario.salvo || !!dia.excecao || cronometrado;
  // Folga só entra no lugar de um dia de trabalho, e sem horário digitado por salvar (a janela fecha).
  const semFolga = !dia.trabalha ? 'Só dá pra dar folga em dia de trabalho' : p.pendente ? 'Há um pedido aguardando aprovação nesse dia' : horario.ponto ? 'Salve as alterações antes' : undefined;

  function redefinir() {
    const troca = p.vindoDeTroca
      ? '\n\nAtenção: este dia tem uma troca de folga. O dia do colega NÃO volta junto.'
      : dia.excecao?.observacao.startsWith(PREFIXO_SUBSTITUICAO)
        ? '\n\nAtenção: este dia tem uma folga substituída. O outro dia da substituição NÃO volta junto.'
        : '';
    if (window.confirm(`Redefinir o dia de ${funcionario.nome}? Apaga o horário lançado, as alterações da escala, a falta e o cronômetro. A observação do funcionário continua.${troca}`)) p.onRedefinir();
  }

  return (
    <>
      {horario.horarios}
      {p.observacaoDoFuncionario}
      {horario.detalhes}
      {p.acoes}
      <div data-rodape className="grid grid-cols-4 gap-2 border-t border-[var(--color-line)] pt-3">
        <Button variant="primary" disabled={!horario.ponto || horario.invalido} onClick={() => p.onSalvarHorario(horario.ponto!)}>
          Salvar
        </Button>
        <Button className="!bg-[var(--color-surface)]" disabled={!temOQueRedefinir} onClick={redefinir}>
          Redefinir
        </Button>
        <Button className="!border-transparent !bg-[#2563eb] !text-white hover:brightness-110" disabled={!!semFolga} title={semFolga} onClick={p.onSubstituirFolga}>
          Folga
        </Button>
        {faltou && dia.excecao ? (
          <Button variant="danger" title="Desfazer a falta" onClick={() => p.onDesfazerFalta(dia.excecao!.id)}>
            Desfazer
          </Button>
        ) : (
          <Button variant="danger" disabled={!podeRegistrarFalta} title={podeRegistrarFalta ? undefined : 'Só dá pra registrar falta em dia de trabalho que já começou'} onClick={p.onRegistrarFalta}>
            Falta
          </Button>
        )}
      </div>
    </>
  );
}
