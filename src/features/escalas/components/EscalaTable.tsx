import { Card } from '@/components/ui/Card';
import { diasDaSemana, formatarHoras, NOMES_DIA_CURTO, paraISO, resumirSemana } from '../calculations';
import type { ContextoEscala, DiaEscala, Funcionario, Setor } from '../types';

interface EscalaTableProps {
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  segunda: Date;
  onClicarDia: (funcionario: Funcionario, dia: DiaEscala) => void;
}

const ROTULO_AFASTAMENTO = { ferias: 'Férias', atestado: 'Atestado', outro: 'Afastado' };

function Celula({ dia, hoje, onClick }: { dia: DiaEscala; hoje: string; onClick: () => void }) {
  let classe = 'bg-[var(--color-line)]/50 text-[var(--color-text-soft)]';
  let conteudo;
  if (dia.trabalha) {
    // Dia que já passou = cinza; hoje = amarelo; de hoje pra frente = verde.
    classe = dia.data < hoje ? 'bg-[var(--color-line)] text-[var(--color-text-soft)]' : dia.data === hoje ? 'bg-warn-soft text-warn ring-1 ring-warn' : 'bg-good-soft text-good';
    conteudo = (
      <>
        <span className="num block font-semibold">
          {dia.inicio}–{dia.fim}
        </span>
        <span className="num block opacity-80">{dia.compensatoria ? `${formatarHoras(dia.horas)} · compens.` : dia.feriado ? `${formatarHoras(dia.horas)} · feriado` : formatarHoras(dia.horas)}</span>
      </>
    );
  } else if (dia.status === 'falta') {
    classe = 'bg-bad-soft text-bad';
    conteudo = <span className="block py-1 font-semibold">Falta</span>;
  } else if (dia.status === 'sem_escala') {
    conteudo = <span className="block py-1 font-semibold opacity-50">—</span>;
  } else if (dia.status === 'afastamento') {
    classe = 'bg-warn-soft text-warn';
    conteudo = <span className="block py-1 font-semibold">{ROTULO_AFASTAMENTO[dia.afastamento ?? 'outro']}</span>;
  } else if (dia.status === 'feriado') {
    conteudo = (
      <>
        <span className="block font-semibold">Feriado</span>
        <span className="block truncate opacity-80">{dia.feriado}</span>
      </>
    );
  } else if (dia.status === 'fechado') {
    conteudo = <span className="block py-1 font-semibold opacity-70">Fechado</span>;
  } else {
    conteudo = <span className="block py-1 font-semibold">Folga</span>;
  }

  const dica = dia.excecao
    ? `Ajustado manualmente${dia.excecao.observacao ? `: ${dia.excecao.observacao}` : ''}`
    : dia.feriado
      ? `${dia.feriado} — clique para ajustar este dia`
      : dia.status === 'sem_escala'
        ? 'Escala deste mês ainda não gerada'
        : 'Clique para ajustar este dia';

  return (
    <button
      type="button"
      onClick={onClick}
      title={dica}
      className={`relative w-full min-w-[78px] max-w-[96px] rounded-md px-1.5 py-1.5 text-xs leading-tight transition hover:ring-2 hover:ring-[var(--color-accent)] ${classe}`}
    >
      {conteudo}
      {dia.excecao && (
        <span className="absolute right-1 top-0.5 text-[9px]" aria-label="Ajuste manual">
          ●
        </span>
      )}
    </button>
  );
}

export function EscalaTable({ funcionarios, setores, ctx, segunda, onClicarDia }: EscalaTableProps) {
  const datas = diasDaSemana(segunda);
  const hoje = paraISO(new Date());
  const resumos = funcionarios.map((f) => ({ f, resumo: resumirSemana(f, segunda, ctx) }));
  const semEscala = resumos.some((r) => r.resumo.semEscala);

  // Cobertura por setor: quantos do setor trabalham em cada dia, contra o mínimo/máximo cadastrado.
  const grupos = [...setores.map((s) => ({ setor: s as Setor | null, id: s.id })), { setor: null, id: '' }].map((g) => ({
    ...g,
    contagem: datas.map((_, i) => resumos.filter(({ f, resumo }) => (f.setorId ?? '') === g.id && resumo.dias[i].trabalha).length),
    membros: funcionarios.filter((f) => (f.setorId ?? '') === g.id).length,
  }));

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--color-line)] bg-[var(--color-page)] text-left text-[var(--color-text-soft)]">
            <th className="px-4 py-2.5 font-medium">Funcionário</th>
            {datas.map((d) => (
              <th key={d.getTime()} className={`px-2 py-2.5 text-center font-medium ${paraISO(d) === hoje ? 'text-[var(--color-accent)]' : ''}`}>
                <div>{NOMES_DIA_CURTO[d.getDay()]}</div>
                <div className="num text-xs font-normal">
                  {String(d.getDate()).padStart(2, '0')}/{String(d.getMonth() + 1).padStart(2, '0')}
                </div>
              </th>
            ))}
            <th className="px-4 py-2.5 text-right font-medium">Total</th>
            <th className="px-4 py-2.5 font-medium">Conferência</th>
          </tr>
        </thead>
        <tbody>
          {resumos.map(({ f, resumo }) => {
            const temErro = resumo.alertas.some((a) => a.tipo === 'erro');
            const setorNome = setores.find((s) => s.id === f.setorId)?.nome;
            return (
              <tr key={f.id} className="border-b border-[var(--color-line)] last:border-b-0">
                <td className="px-4 py-2">
                  <div className="font-semibold text-[var(--color-text)]">
                    {f.nome}
                    {f.folgaTravada && <span title="Folga travada"> 🔒</span>}
                  </div>
                  {(f.cargo || setorNome) && <div className="text-xs text-[var(--color-text-soft)]">{[f.cargo, setorNome].filter(Boolean).join(' · ')}</div>}
                </td>
                {resumo.dias.map((dia) => (
                  <td key={dia.data} className="px-1 py-1.5 text-center">
                    <Celula dia={dia} hoje={hoje} onClick={() => onClicarDia(f, dia)} />
                  </td>
                ))}
                <td className={`num px-4 py-2 text-right font-semibold ${temErro ? 'text-bad' : 'text-[var(--color-text)]'}`}>
                  {resumo.semEscala ? '—' : formatarHoras(resumo.horasTotais)}
                  <div className="text-xs font-normal text-[var(--color-text-soft)]">{resumo.semEscala ? '' : `${resumo.diasTrabalhados} dias`}</div>
                </td>
                <td className="px-4 py-2 text-xs">
                  {resumo.semEscala ? (
                    <span className="text-[var(--color-text-soft)]">Escala do mês não gerada</span>
                  ) : resumo.alertas.length === 0 ? (
                    <span className="font-semibold text-good">✓ Dentro das regras</span>
                  ) : (
                    <ul className="space-y-0.5">
                      {resumo.alertas.map((a, i) => (
                        <li key={i} className={a.tipo === 'erro' ? 'font-semibold text-bad' : 'text-[var(--color-text-soft)]'}>
                          {a.tipo === 'erro' ? '✕' : '⚠'} {a.texto}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            );
          })}
          {funcionarios.length === 0 && (
            <tr>
              <td colSpan={10} className="px-4 py-8 text-center text-[var(--color-text-soft)]">
                Nenhum funcionário ativo. Cadastre na engrenagem (Parametrização) no menu lateral.
              </td>
            </tr>
          )}
        </tbody>
        {funcionarios.length > 0 && (
          <tfoot>
            {grupos
              .filter((g) => g.membros > 0)
              .map((g) => (
                <tr key={g.id || 'sem-setor'} className="border-t border-[var(--color-line)] bg-[var(--color-page)]">
                  <td className="px-4 py-2 text-xs font-semibold text-[var(--color-text-soft)]">
                    Presentes — {g.setor ? g.setor.nome : 'Sem setor'}
                    {g.setor && (
                      <span className="block font-normal">
                        mín {g.setor.minimo}
                        {g.setor.maximo !== null ? ` · máx ${g.setor.maximo}` : ''}
                      </span>
                    )}
                  </td>
                  {g.contagem.map((n, i) => {
                    const fora = !semEscala && g.setor !== null && (n < g.setor.minimo || (g.setor.maximo !== null && n > g.setor.maximo));
                    return (
                      <td
                        key={i}
                        title={fora ? (n < g.setor!.minimo ? 'Abaixo do mínimo do setor' : 'Acima do máximo do setor') : undefined}
                        className={`num px-2 py-2 text-center text-xs font-semibold ${fora ? 'text-bad' : 'text-[var(--color-text-soft)]'}`}
                      >
                        {fora ? '⚠ ' : ''}
                        {n}
                      </td>
                    );
                  })}
                  <td colSpan={2} />
                </tr>
              ))}
          </tfoot>
        )}
      </table>
    </Card>
  );
}
