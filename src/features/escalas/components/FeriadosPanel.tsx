import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import type { FeriadoInput } from '../apiBanco';
import { deISO, NOMES_DIA, paraISO } from '../calculations';
import { feriadoDaData } from '../feriados';
import type { EscalaParametros, FeriadoSalvo, TratamentoFeriado } from '../types';
import { CalendarioDoMes } from './CalendarioDoMes';

interface FeriadosPanelProps {
  salvos: FeriadoSalvo[];
  parametros: EscalaParametros;
  onSalvar: (input: FeriadoInput) => void;
  onApagar: (id: string) => void;
}

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';

type Opcao = TratamentoFeriado | 'coletiva';

const ROTULO_TRATAMENTO: Record<Opcao, string> = {
  fechado: 'Fechado (ninguém trabalha)',
  trabalha: 'Trabalha (dia normal)',
  compensatoria: 'Trabalha (horas a 100%)',
  coletiva: 'Folga coletiva',
};
const COR: Record<Opcao, string> = {
  fechado: 'bg-bad text-white',
  trabalha: 'bg-warn-soft text-warn ring-1 ring-warn/50',
  compensatoria: 'bg-[#2563eb] text-white',
  coletiva: 'bg-[#7c3aed] text-white',
};
const opcaoDe = (f: { tratamento: TratamentoFeriado; coletiva?: boolean }): Opcao => (f.coletiva ? 'coletiva' : f.tratamento);
const ROTULO_ORIGEM = { nacional: 'Nacional', facultativo: 'Ponto facultativo', local: 'Local' };

/** Janela do dia clicado: edita o feriado dele ou cadastra um local. */
function EditorDoFeriado({ data, salvos, parametros, onSalvar, onApagar, onClose }: FeriadosPanelProps & { data: string; onClose: () => void }) {
  const feriado = feriadoDaData(data, salvos);
  const local = !feriado || feriado.origem === 'local';
  const [nome, setNome] = useState(feriado?.nome ?? '');
  const [opcao, setOpcao] = useState<Opcao>(feriado ? opcaoDe(feriado) : 'fechado');
  const tratamento: TratamentoFeriado = opcao === 'coletiva' ? 'fechado' : opcao;
  // Folga coletiva não vale em feriado nacional, em dia sem expediente nem em data que já passou.
  const semColetiva = feriado?.coletiva
    ? ''
    : feriado?.origem === 'nacional'
      ? 'é feriado nacional'
      : parametros.diasSemExpediente.includes(deISO(data).getDay())
        ? 'dia sem expediente'
        : data < paraISO(new Date())
          ? 'essa data já passou'
          : '';
  const nomeFinal = nome.trim() || (opcao === 'coletiva' ? ROTULO_TRATAMENTO.coletiva : '');
  const [proprio, setProprio] = useState(!!feriado?.horarioInicio);
  const doDia = parametros.horariosDia[deISO(data).getDay()];
  const [inicio, setInicio] = useState(feriado?.horarioInicio ?? doDia?.inicio ?? parametros.horarioInicio);
  const [fim, setFim] = useState(feriado?.horarioFim ?? doDia?.fim ?? parametros.horarioFim);
  const [pausa, setPausa] = useState(feriado?.pausaMinutos ?? doDia?.pausaMinutos ?? parametros.pausaMinutos);
  const comHorario = tratamento !== 'fechado' && proprio;

  function salvar() {
    onSalvar({
      data,
      nome: nomeFinal,
      tratamento,
      local,
      coletiva: opcao === 'coletiva',
      // A data da marcação decide quais folgas da semana ainda podem virar trabalho.
      ...(opcao === 'coletiva' && !feriado?.coletiva && { criadoEm: new Date().toISOString() }),
      horarioInicio: comHorario ? inicio : null,
      horarioFim: comHorario ? fim : null,
      pausaMinutos: comHorario ? pausa : null,
    });
    onClose();
  }

  return (
    <Modal
      open
      title={`${NOMES_DIA[deISO(data).getDay()]}, ${deISO(data).toLocaleDateString('pt-BR')}`}
      onClose={onClose}
      widthClassName="max-w-[420px]"
      footer={
        <>
          {feriado?.idSalvo && (
            <Button variant={local ? 'danger' : 'action'} className="mr-auto" onClick={() => (onApagar(feriado.idSalvo!), onClose())}>
              {local ? 'Excluir' : 'Voltar ao padrão'}
            </Button>
          )}
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={!nomeFinal || (comHorario && (!inicio || !fim))} onClick={salvar}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {local ? (
          <div>
            <label className={rotuloClasse}>{opcao === 'coletiva' ? 'Nome (opcional)' : feriado ? 'Nome do feriado' : 'Novo feriado local'}</label>
            <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: Aniversário da cidade)" className={campoClasse} />
          </div>
        ) : (
          <p className="text-sm text-[var(--color-text)]">
            <strong>{feriado!.nome}</strong> <span className="text-xs text-[var(--color-text-soft)]">· {ROTULO_ORIGEM[feriado!.origem]}</span>
          </p>
        )}
        <div>
          <label className={rotuloClasse}>Nesse dia a empresa</label>
          <select value={opcao} onChange={(e) => setOpcao(e.target.value as Opcao)} className={campoClasse}>
            {(Object.keys(ROTULO_TRATAMENTO) as Opcao[]).map((t) => (
              <option key={t} value={t} disabled={t === 'coletiva' && !!semColetiva}>
                {ROTULO_TRATAMENTO[t]}
                {t === 'coletiva' && semColetiva ? ` (indisponível: ${semColetiva})` : ''}
              </option>
            ))}
          </select>
        </div>
        {opcao === 'coletiva' && <p className="text-xs text-[var(--color-text-soft)]">Ninguém trabalha. É o descanso da semana: a folga sorteada nela vira dia de trabalho (folga fixa continua).</p>}
        {tratamento !== 'fechado' && (
          <>
            <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
              <input type="checkbox" checked={proprio} onChange={(e) => setProprio(e.target.checked)} className="accent-[var(--color-navy)]" />
              Horário diferente nesse dia
            </label>
            {proprio && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={rotuloClasse}>Início</label>
                  <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} className={`num ${campoClasse}`} />
                </div>
                <div>
                  <label className={rotuloClasse}>Fim</label>
                  <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} className={`num ${campoClasse}`} />
                </div>
                <div>
                  <label className={rotuloClasse}>Intervalo (min)</label>
                  <input type="number" min="0" step="5" value={pausa} onChange={(e) => setPausa(Math.max(0, parseInt(e.target.value) || 0))} className={`num ${campoClasse}`} />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

export function FeriadosPanel(props: FeriadosPanelProps) {
  const { salvos, parametros } = props;
  const [ano, setAno] = useState(new Date().getFullYear());
  const [aberto, setAberto] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Button onClick={() => setAno(ano - 1)}>‹</Button>
          <p className="num min-w-[60px] text-center text-sm font-bold text-[var(--color-text)]">{ano}</p>
          <Button onClick={() => setAno(ano + 1)}>›</Button>
        </div>
        {(Object.keys(ROTULO_TRATAMENTO) as Opcao[]).map((t) => (
          <span key={t} className="flex items-center gap-1.5 text-xs text-[var(--color-text-soft)]">
            <span className={`h-3 w-3 rounded ${COR[t]}`} />
            {ROTULO_TRATAMENTO[t]}
          </span>
        ))}
        <span className="text-xs text-[var(--color-text-soft)]">Clique num feriado pra editar, ou num dia comum pra cadastrar um local ou uma folga coletiva.</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
        {Array.from({ length: 12 }, (_, mes) => (
          <Card key={`${ano}-${mes}`} className={`p-3 ${`${ano}-${String(mes + 1).padStart(2, '0')}` < paraISO(new Date()).slice(0, 7) ? '!bg-[var(--color-page)]' : ''}`}>
            <CalendarioDoMes base={new Date(ano, mes, 1)}>
              {(d, iso) => {
                const f = feriadoDaData(iso, salvos);
                return (
                  <button
                    key={iso}
                    type="button"
                    data-data={iso}
                    title={f ? `${f.nome} — ${ROTULO_TRATAMENTO[opcaoDe(f)]}${f.horarioInicio ? ` · ${f.horarioInicio}–${f.horarioFim}` : ''}` : undefined}
                    onClick={() => setAberto(iso)}
                    className={`num rounded py-1 text-xs ${f ? `font-bold ${COR[opcaoDe(f)]}` : `hover:bg-[var(--color-line)]/60 ${parametros.diasSemExpediente.includes(d.getDay()) ? 'text-[var(--color-text-soft)]' : 'text-[var(--color-text)]'}`}`}
                  >
                    {d.getDate()}
                  </button>
                );
              }}
            </CalendarioDoMes>
            {/* Os nomes à vista: no celular não há como passar o mouse. */}
            <ul className="mt-2 space-y-0.5 text-xs text-[var(--color-text-soft)]">
              {Array.from({ length: new Date(ano, mes + 1, 0).getDate() }, (_, i) => feriadoDaData(`${ano}-${String(mes + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`, salvos)).map(
                (f) =>
                  f && (
                    <li key={f.data}>
                      <button type="button" onClick={() => setAberto(f.data)} className="text-left hover:underline">
                        <strong className="num text-[var(--color-text)]">{f.data.slice(8)}</strong> {f.nome}
                      </button>
                    </li>
                  ),
              )}
            </ul>
          </Card>
        ))}
      </div>
      {aberto && <EditorDoFeriado key={aberto} {...props} data={aberto} onClose={() => setAberto(null)} />}
    </div>
  );
}
