import { MarcaAdiantamento } from './Adiantamentos';
import { ArrowLeftRight } from 'lucide-react';
import { diaDoFuncionario, formatarHoras, paraISO, segundaDaSemana, somarDias, diasDaSemana, horasDaEscala } from '../calculations';
import { semanasDoMes } from '../gerador';
import { agruparPorSetor, rotuloDoDia } from '../compartilhar';
import type { ContextoEscala, DiaEscala, Funcionario, Setor, Solicitacao } from '../types';
import { folgaDeTroca, marcaDaTroca, avisoDeSenior, niveisDoDia } from '../solicitacoes';
import { apurarDia, fecharMes, formatarSaldo } from '../ponto';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { extratoSoDoMes } from '../resumo';
import { Linha } from './ResumoDoFuncionario';
import { SaldoDoDia } from './SaldoDoDia';
import { ResumoFolgas } from './ResumoFolgas';
import { GradeEmLinha, contaNoDia, QUADRO_BASE, QUADRO_DE_FERIADO, QUADRO_DE_TRABALHO } from './GradeEmLinha';
import { COR_AFASTAMENTO, DIA_MARCADO, textoPendente, type DiaPendente, Advertencia } from './visual';

interface EscalaMesProps {
  /** Clique no nome. */
  onAbrirFuncionario?: (funcionario: Funcionario) => void;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  admin: boolean;
  solicitacoes: Solicitacao[];
  ano: number;
  mes0: number;
  pendentes: Map<string, DiaPendente>;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
  /** Botão direito (só o administrador): marca a folga ou a falta que vai mudar de dia. */
  onMarcar?: (funcionario: Funcionario, dia: DiaEscala) => void;
  /** Dia marcado (`funcionarioId|yyyy-mm-dd`). */
  marcada?: string;
}

function marca(dia: DiaEscala, hoje: string): [string, string] {
  // Dia trabalhado é o normal: quase em branco, pra folga e ausências saltarem aos olhos.
  if (dia.extra) return ['E', `bg-[#f97316] text-white${dia.data < hoje ? ' opacity-70' : ''}`];
  if (dia.trabalha) return ['', QUADRO_DE_TRABALHO];
  if (dia.status === 'folga' || dia.status === 'fechado') return ['', `bg-[#2563eb]${dia.data < hoje ? ' opacity-60' : ''}`];
  if (dia.status === 'feriado') return ['', `${QUADRO_DE_FERIADO}${dia.data < hoje ? ' opacity-60' : ''}`];
  if (dia.status === 'falta') return ['X', 'bg-bad text-white'];
  if (dia.status === 'afastamento') return [dia.afastamento === 'ferias' ? 'Fé' : 'At', COR_AFASTAMENTO[dia.afastamento ?? 'outro']];
  if (dia.status === 'sem_escala') return ['', 'border border-dashed border-[var(--color-line)]'];
  return ['–', 'text-[var(--color-text-soft)]'];
}

const CONTORNO = `${QUADRO_DE_TRABALHO} outline outline-2 -outline-offset-2`;
/** Legenda do mês: o quadradinho como aparece na grade e um nome curto. */
const LEGENDA: [string, string, string][] = [
  ['Trabalha', QUADRO_DE_TRABALHO, ''],
  ['Folga', 'bg-[#2563eb]', ''],
  ['Feriado', QUADRO_DE_FERIADO, ''],
  ['Falta', 'bg-bad text-white', 'X'],
  ['Extra', 'bg-[#f97316] text-white', 'E'],
  ['Atestado', COR_AFASTAMENTO.atestado, 'At'],
  ['Férias', COR_AFASTAMENTO.ferias, 'Fé'],
  ['Sem escala', 'border border-dashed border-[var(--color-text-soft)]', ''],
  ['Troca com colega', `${CONTORNO} outline-[#2563eb]`, ''],
  ['Falta trocada por folga', `${CONTORNO} outline-bad`, ''],
  ['Aviso do funcionário', 'rounded-full bg-warn text-white', '!'],
  ['Adiantamento', QUADRO_DE_TRABALHO, 'R$'],
  ['Dia sem sênior', QUADRO_DE_TRABALHO, '⚠'],
  ['Saldo do dia', QUADRO_DE_TRABALHO, '+/−'],
];

function Legenda({ admin }: { admin: boolean }) {
  return (
    <ul data-legenda className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-soft)]">
      {LEGENDA.map(([nome, classe, letra]) => (
        <li key={nome} className="flex items-center gap-1.5">
          <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${classe}`}>
            {letra}
          </span>
          {nome}
        </li>
      ))}
      {admin && <li className="italic">Botão direito na folga ou falta: mudar de dia</li>}
    </ul>
  );
}

export function EscalaMes({ funcionarios, setores, ctx, admin, ano, mes0, pendentes, onClicarDia, onAbrirFuncionario, onMarcar, marcada, solicitacoes }: EscalaMesProps) {
  const hoje = paraISO(new Date());
  const [extrato, setExtrato] = useState<Funcionario | null>(null);
  // Semanas completas (segunda a domingo): os dias dos meses vizinhos aparecem apagados e não entram no total.
  const primeiro = segundaDaSemana(new Date(ano, mes0, 1));
  const fimDaGrade = somarDias(segundaDaSemana(new Date(ano, mes0 + 1, 0)), 6);
  const datas: Date[] = [];
  for (let d = primeiro; d <= fimDaGrade; d = somarDias(d, 1)) datas.push(d);
  const foraDoMes = (d: Date) => d.getMonth() !== mes0;

  const semanas = Array.from({ length: datas.length / 7 }, (_, i) => datas.slice(i * 7, i * 7 + 7));
  const ordenados = agruparPorSetor(funcionarios, setores).flatMap((g) => g.membros);

  /** Mesma conta da prévia: as semanas da escala do mês (as da quinta nele), só as que já têm escala. */
  const mediaSemanal = (f: Funcionario) => {
    const semanasDaEscala = semanasDoMes(ano, mes0)
      .map((s) => diasDaSemana(s).map((d) => diaDoFuncionario(f, d, ctx)))
      .filter((dias) => dias.some((d) => d.status !== 'sem_escala' && d.status !== 'fechado' && d.status !== 'feriado'));
    if (!semanasDaEscala.length) return '—';
    const media = semanasDaEscala.flat().reduce((s, d) => s + horasDaEscala(d), 0) / semanasDaEscala.length;
    return <span className={media > ctx.parametros.horasSemanais + 0.001 ? 'text-bad' : ''}>{formatarHoras(media)}</span>;
  };

  const mes = paraISO(new Date(ano, mes0, 1)).slice(0, 7);
  /** Só o que o mês gerou; o acumulado fica na janela Horas. Clicando, abre o extrato. */
  const saldoDoMes = (f: Funcionario) => {
    if (!f.calculaPonto) return '—';
    const { saldo } = fecharMes(f, ano, mes0, ctx, solicitacoes);
    const zero = Math.round(saldo * 60) === 0;
    return (
      <button type="button" title="Ver o extrato do mês" onClick={() => setExtrato(f)} className={`cursor-pointer font-semibold hover:underline ${zero ? 'text-[var(--color-text-soft)]' : saldo > 0 ? 'text-[#2563eb]' : 'text-bad'}`}>
        {zero ? '0h' : formatarSaldo(saldo)}
      </button>
    );
  };
  const secao = extrato && extratoSoDoMes(extrato, mes, ctx, solicitacoes);

  return (
    <div className="space-y-2">
      <GradeEmLinha
        semanas={semanas}
        funcionarios={ordenados}
        apagado={foraDoMes}
        nome={
          onAbrirFuncionario &&
          ((f) => (
            <button type="button" title="Ver a escala" onClick={() => onAbrirFuncionario(f)} className="font-semibold cursor-pointer hover:text-[var(--color-accent)] hover:underline">
              {f.nome}
            </button>
          ))
        }
        contagem={admin ? { nome: (id) => setores.find((s) => s.id === id)?.nome ?? 'Sem setor', trabalha: (f, d) => contaNoDia(diaDoFuncionario(f, d, ctx)), dica: niveisDoDia } : undefined}
        colunas={admin ? [{ titulo: 'Média semanal', valor: mediaSemanal }, { titulo: 'Saldo do mês', valor: saldoDoMes }] : undefined}
        quadro={(f, d) => {
          const dia = diaDoFuncionario(f, d, ctx);
          const [letra, classe] = marca(dia, hoje);
          const pendente = pendentes.get(`${f.id}|${dia.data}`);
          const aviso = ctx.justificativas.get(`${f.id}|${dia.data}`);
          const troca = marcaDaTroca(dia, f.id, ctx, solicitacoes);
          const advertencia = admin ? avisoDeSenior(ctx, f, dia.data) : null;
          return (
            <button
              type="button"
              onClick={() => onClicarDia(f, dia)}
              onContextMenu={onMarcar && ((e) => { e.preventDefault(); onMarcar(f, dia); })}
              disabled={f.semHorario}
              title={f.semHorario && !aviso ? troca?.texto : `${rotuloDoDia(dia, f.semHorario)}${dia.feriado ? ` · ${dia.feriado}` : ''}${pendente ? ` · ${textoPendente(pendente, dia.trabalha)} (aguardando aprovação)` : ''}${aviso ? ` · aviso: ${aviso}` : ''}${troca ? ` · ${troca.texto}` : ''}`}
              className={`${QUADRO_BASE} flex-col ${f.semHorario ? 'cursor-default hover:!ring-0' : ''} ${classe} ${pendente ? 'ring-2 ring-warn' : ''} ${foraDoMes(d) ? 'opacity-40' : ''} ${troca?.classe ?? ''} ${marcada === `${f.id}|${dia.data}` ? DIA_MARCADO : ''}`}
            >
              {pendente?.com || folgaDeTroca(dia) ? <ArrowLeftRight data-troca size={14} strokeWidth={2.5} className={dia.trabalha ? 'text-warn' : 'text-white'} /> : letra}
              {!f.semHorario && <SaldoDoDia a={apurarDia(f, dia.data, ctx)} className="!flex-nowrap flex-col items-center whitespace-nowrap text-[8px] !font-semibold leading-[9px] tracking-tighter" />}
              <MarcaAdiantamento ctx={ctx} funcionarioId={f.id} data={dia.data} className="absolute bottom-0 right-0 !px-0.5 !text-[7px] !leading-[10px]" />
              {advertencia && <Advertencia texto={advertencia} className="absolute -left-1 -top-1" />}
              {aviso && <span data-alerta className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-warn text-[8px] font-bold text-white">!</span>}
            </button>
          );
        }}
      />
      <Legenda admin={admin} />
      <ResumoFolgas funcionarios={ordenados} ctx={ctx} ano={ano} mes0={mes0} />
      {extrato && secao && (
        <Modal open title={`${extrato.nome} — ${mes.split('-').reverse().join('/')}`} onClose={() => setExtrato(null)} widthClassName="max-w-[480px]">
          <div data-extrato className="num text-sm text-[var(--color-text)]">
            <div className="divide-y divide-[var(--color-line)]">
              {secao.itens.map((item, i) => (
                <Linha key={i} item={item} />
              ))}
            </div>
            {secao.totais?.map((item) => (
              <Linha key={item.texto} item={item} total />
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
