import { useState } from 'react';
import { CircleCheck, Clock, MessageCircle, Square, Trash2, X } from 'lucide-react';
import { diaDoFuncionario, paraISO } from '../calculations';
import { linkWhatsApp, mensagemDoIntervalo, minimoDoIntervalo, periodosEmTexto, relogio, SEGUNDOS_PARA_AVISAR, SEGUNDOS_PARA_CANCELAR, situacaoDoIntervalo } from '../intervalo';
import type { ContextoEscala, Funcionario, Intervalo } from '../types';
import { useAgora } from '../useAgora';

interface IntervaloIconesProps {
  funcionario: Funcionario;
  admin: boolean;
  ctx: ContextoEscala;
  onSalvar: (i: Intervalo, acao: string) => Promise<unknown>;
}

function Botao({ titulo, desligado, cor, onClick, children }: { titulo: string; desligado?: boolean; cor: string; onClick: () => void; children: React.ReactNode }) {
  return (
    // O span guarda a dica mesmo com o botão desligado.
    <span title={titulo} className="inline-flex">
      <button type="button" aria-label={titulo} disabled={desligado} onClick={onClick} className={`rounded p-1 hover:bg-[var(--color-line)]/60 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent ${cor}`}>
        {children}
      </button>
    </span>
  );
}

/**
 * Cronômetro do intervalo de HOJE, ao lado do nome: relógio pra iniciar, contagem e botões em ícone.
 * Não mexe no banco de horas.
 */
export function IntervaloIcones({ funcionario, admin, ctx, onSalvar }: IntervaloIconesProps) {
  const hoje = paraISO(new Date());
  const aberto = !!ctx.intervalos.get(`${funcionario.id}|${hoje}`)?.periodos.some((p) => !p.fim);
  const agora = useAgora(aberto);
  const [salvando, setSalvando] = useState(false);
  const s = situacaoDoIntervalo(funcionario, hoje, ctx, agora);
  const periodos = s.registro?.periodos ?? [];
  const temRegistro = periodos.length > 0;
  const trabalhaHoje = diaDoFuncionario(funcionario, new Date(), ctx).trabalha && s.limiteMin > 0;
  if (!temRegistro && !trabalhaHoje) return null;

  const base: Intervalo = s.registro ?? { funcionarioId: funcionario.id, data: hoje, periodos: [] };

  async function enviar(novos: Intervalo['periodos'], acao: string) {
    setSalvando(true);
    try {
      await onSalvar({ ...base, periodos: novos }, acao);
    } finally {
      setSalvando(false);
    }
  }

  const iniciar = () => enviar([...periodos, { inicio: new Date().toISOString(), fim: null }], 'Iniciou o intervalo');
  const parar = () => enviar(periodos.map((p) => (p.fim ? p : { ...p, fim: new Date().toISOString() })), 'Encerrou o intervalo');
  const cancelar = () => enviar(periodos.filter((p) => p.fim), 'Cancelou o intervalo');
  const prazo = SEGUNDOS_PARA_CANCELAR - s.periodoSeg;
  // Parar só libera depois do mínimo usado.
  const faltaParaParar = Math.max(0, minimoDoIntervalo(s.limiteMin, ctx) * 60 - s.usadoSeg);
  // Contagem sempre vermelha; no último minuto (e depois de estourar) pisca.
  const acabando = s.rodando && s.restanteSeg <= 60;
  const whatsapp = admin && s.rodando && s.restanteSeg <= SEGUNDOS_PARA_AVISAR ? linkWhatsApp(funcionario.telefone, mensagemDoIntervalo(funcionario.nome, s.limiteMin, s.restanteSeg)) : null;
  // Não tem pausa: parou, encerrou o intervalo do dia.
  const encerrado = temRegistro && !s.rodando;
  const detalhe = temRegistro ? `Intervalo ${periodosEmTexto(s.periodos)} · usado ${Math.floor(s.usadoSeg / 60)} de ${s.limiteMin} min` : '';

  return (
    <span data-intervalo={funcionario.id} className="flex shrink-0 items-center gap-0.5">
      {s.rodando && (
        <span title={detalhe} data-relogio className={`num mr-0.5 text-[15px] font-bold text-[#f50000] ${acabando ? 'animate-[pulse_0.8s_ease-in-out_infinite]' : ''}`}>
          {relogio(s.restanteSeg)}
        </span>
      )}
      {encerrado && (
        <span title={detalhe} data-feito className="inline-flex p-1 text-[var(--color-text-soft)]">
          <CircleCheck size={16} />
        </span>
      )}
      {!temRegistro && (
        <Botao titulo={`Iniciar intervalo (${s.limiteMin} min)`} desligado={salvando} cor="text-[var(--color-accent)]" onClick={iniciar}>
          <Clock size={17} />
        </Botao>
      )}
      {s.rodando && (
        <Botao titulo={faltaParaParar > 0 ? `Encerrar libera em ${relogio(faltaParaParar)}` : 'Encerrar intervalo'} desligado={salvando || faltaParaParar > 0} cor="text-[#f50000]" onClick={parar}>
          <Square size={11} fill="currentColor" />
        </Botao>
      )}
      {s.rodando && (admin || prazo > 0) && (
        <Botao
          titulo={prazo > 0 ? `Cancelar (${prazo}s)` : 'Cancelar (administrador)'}
          desligado={salvando}
          cor="text-[var(--color-text-soft)]"
          // Passado o primeiro minuto, só o administrador cancela. Dele, sempre pede confirmação, contra clique por engano.
          onClick={() => ((!admin && prazo > 0) || window.confirm(`Cancelar o intervalo em andamento de ${funcionario.nome}?`)) && cancelar()}
        >
          <X size={16} />
        </Botao>
      )}
      {whatsapp && (
        <a data-whatsapp href={whatsapp} target="_blank" rel="noreferrer" title="Avisar no WhatsApp" aria-label="Avisar no WhatsApp" className="rounded p-1 text-[var(--color-accent)] hover:bg-[var(--color-line)]/60">
          <MessageCircle size={16} />
        </a>
      )}
      {/* Rodando, o X já resolve; a lixeira é pra apagar o que ficou. */}
      {admin && encerrado && (
        <Botao titulo="Apagar o cronômetro de hoje" desligado={salvando} cor="text-[var(--color-text-soft)]" onClick={() => window.confirm(`Apagar o intervalo de hoje de ${funcionario.nome}?`) && enviar([], 'Apagou o intervalo')}>
          <Trash2 size={14} />
        </Botao>
      )}
    </span>
  );
}
