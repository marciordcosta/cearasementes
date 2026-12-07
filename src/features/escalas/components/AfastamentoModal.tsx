import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deISO, paraISO } from '../calculations';
import { dataCurta } from '../solicitacoes';
import type { Anexo, ContextoEscala, Funcionario, TipoAfastamento } from '../types';
import { CampoDoAnexo } from './CampoDoAnexo';
import { ROTULO_AFASTAMENTO } from './visual';

export interface AfastamentoInput {
  funcionarioId: string;
  tipo: TipoAfastamento;
  dataInicio: string;
  dataFim: string;
  observacao: string;
  /** Anexo já salvo que continua valendo. */
  anexo: Anexo | null;
}

interface AfastamentoModalProps {
  funcionario: Funcionario;
  tipo: 'ferias' | 'atestado';
  /** Dia clicado na escala (atestado): já vem preenchido, e se ele tiver atestado a janela abre pra editar. */
  dia?: string;
  ctx: ContextoEscala;
  /** `substitui`: id do lançamento que está sendo editado. */
  onSalvar: (input: AfastamentoInput, substitui: string | null, arquivo: File | null) => Promise<unknown>;
  onApagar: (id: string) => Promise<unknown>;
  onClose: () => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';

const periodo = (inicio: string, fim: string) => (inicio === fim ? dataCurta(inicio) : `${dataCurta(inicio)} a ${dataCurta(fim)}`);
const quantosDias = (inicio: string, fim: string) => Math.round((deISO(fim).getTime() - deISO(inicio).getTime()) / 86_400_000) + 1;

/** Férias (aberta no cadastro) ou atestado (aberto no dia da escala) de um funcionário. */
export function AfastamentoModal({ funcionario, tipo, dia, ctx, onSalvar, onApagar, onClose }: AfastamentoModalProps) {
  const doFuncionario = ctx.afastamentos.filter((a) => a.funcionarioId === funcionario.id);
  const [editando] = useState(() => (dia ? (doFuncionario.find((a) => a.tipo !== 'ferias' && dia >= a.dataInicio && dia <= a.dataFim) ?? null) : null));
  const [inicio, setInicio] = useState(editando?.dataInicio ?? dia ?? '');
  const [fim, setFim] = useState(editando?.dataFim ?? dia ?? '');
  const [observacao, setObservacao] = useState(editando?.observacao ?? '');
  const [salvando, setSalvando] = useState(false);
  const [anexo, setAnexo] = useState<Anexo | null>(editando?.anexo ?? null);
  const [arquivo, setArquivo] = useState<File | null>(null);

  // Atestado não começa no futuro (o fim pode passar de hoje).
  const maximoDoInicio = tipo === 'atestado' ? paraISO(new Date()) : undefined;
  const completo = !!inicio && !!fim && fim >= inicio && (!maximoDoInicio || inicio <= maximoDoInicio);
  const conflito = completo ? doFuncionario.find((a) => a.id !== editando?.id && inicio <= a.dataFim && fim >= a.dataInicio) : undefined;
  const lancados = completo
    ? [...ctx.pontos.values()].filter((r) => r.funcionarioId === funcionario.id && r.entrada && r.data >= inicio && r.data <= fim).map((r) => r.data).sort()
    : [];
  const ferias = doFuncionario.filter((a) => a.tipo === 'ferias').sort((a, b) => b.dataInicio.localeCompare(a.dataInicio));

  async function executar(acao: () => Promise<unknown>) {
    setSalvando(true);
    try {
      await acao();
    } finally {
      setSalvando(false);
    }
  }

  function excluir(id: string, texto: string) {
    if (window.confirm(`Excluir ${texto} de ${funcionario.nome}? Os dias voltam à escala.`)) executar(() => onApagar(id));
  }

  return (
    <Modal
      open
      title={`${tipo === 'ferias' ? 'Férias' : 'Atestado'} — ${funcionario.nome}`}
      onClose={onClose}
      widthClassName="max-w-[420px]"
      footer={
        <>
          {editando && (
            <Button variant="danger" disabled={salvando} onClick={() => excluir(editando.id, `o atestado de ${periodo(editando.dataInicio, editando.dataFim)}`)}>
              Excluir
            </Button>
          )}
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            disabled={!completo || !!conflito || salvando}
            onClick={() => executar(() => onSalvar({ funcionarioId: funcionario.id, tipo, dataInicio: inicio, dataFim: fim, observacao: observacao.trim(), anexo }, editando?.id ?? null, arquivo))}
          >
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div data-afastamento className="space-y-3">
        {tipo === 'ferias' && ferias.length > 0 && (
          <ul className="divide-y divide-[var(--color-line)] rounded-md border border-[var(--color-line)]">
            {ferias.map((a) => (
              <li key={a.id} className="num flex items-center justify-between gap-2 px-3 py-2 text-sm text-[var(--color-text)]">
                <span>
                  {periodo(a.dataInicio, a.dataFim)} <span className="text-[var(--color-text-soft)]">· {quantosDias(a.dataInicio, a.dataFim)} dias</span>
                </span>
                <button type="button" onClick={() => excluir(a.id, `as férias de ${periodo(a.dataInicio, a.dataFim)}`)} title="Excluir" className="text-[var(--color-text-soft)] hover:text-bad">
                  🗑
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={rotuloClasse}>Início</label>
            <input
              type="date"
              value={inicio}
              max={maximoDoInicio}
              onChange={(e) => {
                setInicio(e.target.value);
                if (!fim || fim < e.target.value) setFim(e.target.value);
              }}
              className={campoClasse}
            />
          </div>
          <div>
            <label className={rotuloClasse}>Fim</label>
            <input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className={campoClasse} />
          </div>
        </div>
        {tipo === 'atestado' && (
          <div>
            <label className={rotuloClasse}>Observação</label>
            <textarea rows={3} value={observacao} onChange={(e) => setObservacao(e.target.value)} className={`${campoClasse} resize-none`} />
          </div>
        )}
        {tipo === 'atestado' && (
          <div>
            <span className={rotuloClasse}>Atestado (foto ou PDF)</span>
            <CampoDoAnexo
              anexo={anexo}
              novo={arquivo}
              onEscolher={setArquivo}
              onRemover={() => {
                setArquivo(null);
                setAnexo(null);
              }}
            />
          </div>
        )}
        {/* Linha sempre reservada: o total e os avisos aparecem sem a janela pular. */}
        <p className={`min-h-4 text-xs ${conflito ? 'text-bad' : lancados.length ? 'text-warn' : 'text-[var(--color-text-soft)]'}`}>
          {conflito
            ? `Já há ${ROTULO_AFASTAMENTO[conflito.tipo].toLowerCase()} em ${periodo(conflito.dataInicio, conflito.dataFim)}.`
            : lancados.length
              ? `Há horário lançado em ${lancados.map(dataCurta).join(', ')}: deixa de contar nas horas.`
              : completo
                ? `${quantosDias(inicio, fim)} ${quantosDias(inicio, fim) === 1 ? 'dia' : 'dias'}`
                : ''}
        </p>
      </div>
    </Modal>
  );
}
