import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TabToggle } from '@/components/ui/TabToggle';
import {
  alternarFuncionarioAtivo,
  apagarAfastamento,
  apagarExcecao,
  apagarFeriado,
  apagarFuncionario,
  aplicarGeracao,
  apagarSetor,
  atualizarFuncionario,
  atualizarSetor,
  fetchAfastamentos,
  fetchEscalaParametros,
  fetchExcecoes,
  fetchFeriadosSalvos,
  fetchFolgasGeradas,
  fetchGeracoes,
  fetchFuncionarios,
  fetchSetores,
  inserirAfastamento,
  inserirFuncionario,
  inserirSetor,
  salvarEscalaParametros,
  salvarExcecao,
  salvarFeriado,
  type ExcecaoInput,
  type FuncionarioInput,
} from '@/features/escalas/api';
import { chaveMesDaSemana, deISO, PARAMETROS_PADRAO, paraISO, segundaDaSemana, somarDias } from '@/features/escalas/calculations';
import { GerarEscalaModal } from '@/features/escalas/components/GerarEscalaModal';
import { TrocaModal } from '@/features/escalas/components/TrocaModal';
import type { ResultadoGeracao } from '@/features/escalas/gerador';
import { AjustesPanel } from '@/features/escalas/components/AjustesPanel';
import { AfastamentosPanel } from '@/features/escalas/components/AfastamentosPanel';
import { DiaModal } from '@/features/escalas/components/DiaModal';
import { EscalaTable } from '@/features/escalas/components/EscalaTable';
import { FeriadosPanel } from '@/features/escalas/components/FeriadosPanel';
import { FuncionarioModal } from '@/features/escalas/components/FuncionarioModal';
import { FuncionariosTable } from '@/features/escalas/components/FuncionariosTable';
import { ParametrosPanel } from '@/features/escalas/components/ParametrosPanel';
import { SetoresPanel } from '@/features/escalas/components/SetoresPanel';
import type { ContextoEscala, DiaEscala, EscalaParametros, Funcionario, Setor } from '@/features/escalas/types';
import { ehAdministrador } from '@/features/auth/allowedEmails';
import { useAuth } from '@/features/auth/AuthProvider';
import { mensagemDeErro } from '@/lib/errors';

function formatarSemana(segunda: Date): string {
  const fim = somarDias(segunda, 6);
  const f = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${f(segunda)} a ${f(fim)}/${fim.getFullYear()}`;
}

export function EscalasPage() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const admin = ehAdministrador(session?.user.email);
  const { data: parametros = PARAMETROS_PADRAO } = useQuery({ queryKey: ['escalas', 'parametros'], queryFn: fetchEscalaParametros });
  const { data: funcionarios = [] } = useQuery({ queryKey: ['escalas', 'funcionarios'], queryFn: fetchFuncionarios });
  const { data: excecoes = [] } = useQuery({ queryKey: ['escalas', 'excecoes'], queryFn: fetchExcecoes });
  const { data: setores = [] } = useQuery({ queryKey: ['escalas', 'setores'], queryFn: fetchSetores });
  const { data: feriados = [] } = useQuery({ queryKey: ['escalas', 'feriados'], queryFn: fetchFeriadosSalvos });
  const { data: afastamentos = [] } = useQuery({ queryKey: ['escalas', 'afastamentos'], queryFn: fetchAfastamentos });
  const { data: folgasGeradas = [] } = useQuery({ queryKey: ['escalas', 'folgas'], queryFn: fetchFolgasGeradas });
  const { data: geracoes = [] } = useQuery({ queryKey: ['escalas', 'geracoes'], queryFn: fetchGeracoes });

  const [segunda, setSegunda] = useState(() => segundaDaSemana(new Date()));
  const [mostrarConfiguracao, setMostrarConfiguracao] = useState(false);
  const [abaConfig, setAbaConfig] = useState<'regras' | 'calendario' | 'setores' | 'funcionarios' | 'afastamentos' | 'ajustes'>('regras');
  const [setorParaApagar, setSetorParaApagar] = useState<Setor | null>(null);
  const [modalFuncionarioAberto, setModalFuncionarioAberto] = useState(false);
  const [funcionarioEditando, setFuncionarioEditando] = useState<Funcionario | null>(null);
  const [funcionarioParaApagar, setFuncionarioParaApagar] = useState<Funcionario | null>(null);
  const [diaEditando, setDiaEditando] = useState<{ funcionario: Funcionario; dia: DiaEscala } | null>(null);
  const [gerarAberto, setGerarAberto] = useState(false);
  const [trocando, setTrocando] = useState<{ funcionario: Funcionario; dia: DiaEscala } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const ativos = funcionarios.filter((f) => f.ativo);
  const mesesGerados = useMemo(() => new Set(geracoes.map((g) => `${g.ano}-${String(g.mes).padStart(2, '0')}`)), [geracoes]);
  const ctx: ContextoEscala = useMemo(
    () => ({
      parametros,
      excecoes,
      feriados,
      afastamentos,
      folgasGeradas: new Set(folgasGeradas.map((f) => `${f.funcionarioId}|${f.data}`)),
      mesesGerados,
    }),
    [parametros, excecoes, feriados, afastamentos, folgasGeradas, mesesGerados],
  );
  const semanaSemEscala = ativos.some((f) => !f.folgaTravada) && !mesesGerados.has(chaveMesDaSemana(segunda));
  const [anoSemana, mesSemana] = chaveMesDaSemana(segunda).split('-');

  async function onAplicarGeracao(r: ResultadoGeracao) {
    const inicio = r.semanas[0];
    // Em mês já cumprido em parte, só apaga/grava de amanhã em diante.
    const aPartirDe = r.congeladoAte ? paraISO(somarDias(deISO(r.congeladoAte), 1)) : paraISO(inicio);
    const fim = somarDias(r.semanas[r.semanas.length - 1], 6);
    try {
      await aplicarGeracao({ ano: r.ano, mes: r.mes0 + 1, inicio: aPartirDe > paraISO(inicio) ? aPartirDe : paraISO(inicio), fim: paraISO(fim), folgas: r.folgas });
      invalidar();
      setGerarAberto(false);
      setSegunda(inicio);
    } catch (e) {
      setErro(mensagemDeErro(e, 'Falha ao salvar a escala gerada.'));
    }
  }

  async function onConfirmarTroca(ajustes: ExcecaoInput[]) {
    try {
      for (const a of ajustes) await salvarExcecao(a);
      invalidar();
      setTrocando(null);
    } catch (e) {
      setErro(mensagemDeErro(e, 'Falha ao salvar a troca de folga.'));
    }
  }

  function invalidar() {
    queryClient.invalidateQueries({ queryKey: ['escalas'] });
  }

  async function executar(acao: () => Promise<void>, falha: string) {
    try {
      await acao();
      invalidar();
    } catch (e) {
      setErro(mensagemDeErro(e, falha));
    }
  }

  function fecharModalFuncionario() {
    setModalFuncionarioAberto(false);
    setFuncionarioEditando(null);
  }

  async function onSalvarFuncionario(input: FuncionarioInput) {
    const editando = funcionarioEditando;
    await executar(async () => {
      if (editando) await atualizarFuncionario(editando.id, input);
      else await inserirFuncionario(input, funcionarios.reduce((max, f) => Math.max(max, f.ordem), -1) + 1);
      fecharModalFuncionario();
    }, 'Falha ao salvar funcionário.');
  }

  async function onSalvarDia(input: ExcecaoInput) {
    await executar(async () => {
      await salvarExcecao(input);
      setDiaEditando(null);
    }, 'Falha ao salvar o ajuste do dia.');
  }

  return (
    <AppShell
      topbarNavy
      title="Escalas de Trabalho"
      mostrarParametrizacao={admin}
      onAbrirParametrizacao={() => setMostrarConfiguracao(true)}
      actions={
        <div className="flex gap-2">
          <Button variant="navy" onClick={() => setSegunda(segundaDaSemana(new Date()))}>
            Hoje
          </Button>
          {admin && (
            <Button variant="navy" onClick={() => setGerarAberto(true)}>
              Gerar escala
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {erro && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-bad/40 bg-bad-soft p-3 text-sm text-[#8F2E2E]">
            <span>{erro}</span>
            <button type="button" onClick={() => setErro(null)} className="font-semibold hover:underline">
              Fechar
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setSegunda(somarDias(segunda, -7))} title="Semana anterior">
            ‹
          </Button>
          <p className="num min-w-[190px] text-center text-sm font-bold text-[var(--color-text)]">{formatarSemana(segunda)}</p>
          <Button onClick={() => setSegunda(somarDias(segunda, 7))} title="Próxima semana">
            ›
          </Button>
          <input
            type="month"
            value={`${anoSemana}-${mesSemana}`}
            onChange={(e) => e.target.value && setSegunda(segundaDaSemana(new Date(Number(e.target.value.slice(0, 4)), Number(e.target.value.slice(5, 7)) - 1, 1)))}
            title="Ir pra um mês (histórico)"
            className="rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]"
          />
          <p className="text-xs text-[var(--color-text-soft)]">
            Regras: {parametros.diasTrabalhoSemana}x{7 - parametros.diasTrabalhoSemana} · até {parametros.horasSemanais}h/semana · {parametros.horarioInicio}–{parametros.horarioFim} · pausa de {parametros.pausaMinutos} min
          </p>
        </div>

        {semanaSemEscala && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-warn/40 bg-warn-soft p-3 text-sm text-warn">
            <span>A escala de {mesSemana}/{anoSemana} ainda não foi gerada — as folgas são montadas pelo sistema.</span>
            {admin && (
              <Button variant="primary" onClick={() => setGerarAberto(true)}>
                Gerar escala
              </Button>
            )}
          </div>
        )}

        <EscalaTable
          funcionarios={ativos}
          setores={setores}
          ctx={ctx}
          segunda={segunda}
          onClicarDia={(funcionario, dia) => setDiaEditando({ funcionario, dia })}
        />
      </div>

      <Modal open={admin && mostrarConfiguracao} title="Parametrização — Escalas de Trabalho" onClose={() => setMostrarConfiguracao(false)} widthClassName="max-w-[95vw]">
        <div className="space-y-5">
          <TabToggle
            value={abaConfig}
            onChange={setAbaConfig}
            options={[
              { value: 'regras', label: 'Regras' },
              { value: 'calendario', label: 'Feriados' },
              { value: 'setores', label: 'Setores' },
              { value: 'funcionarios', label: 'Funcionários' },
              { value: 'afastamentos', label: 'Férias e atestados' },
              { value: 'ajustes', label: 'Ajustes de dia' },
            ]}
          />
          {abaConfig === 'regras' && (
            <ParametrosPanel
              parametros={parametros}
              onSalvar={(p: EscalaParametros) => executar(() => salvarEscalaParametros(p), 'Falha ao salvar as regras da escala.')}
            />
          )}
          {abaConfig === 'calendario' && (
            <FeriadosPanel
              salvos={feriados}
              onSalvar={(input) => executar(() => salvarFeriado(input), 'Falha ao salvar o feriado.')}
              onApagar={(id) => executar(() => apagarFeriado(id), 'Falha ao excluir o feriado.')}
            />
          )}
          {abaConfig === 'setores' && (
            <SetoresPanel
              setores={setores}
              funcionarios={funcionarios}
              onAdicionar={(nome) => executar(() => inserirSetor(nome, setores.reduce((max, s) => Math.max(max, s.ordem), -1) + 1), 'Falha ao criar o setor.')}
              onAtualizar={(id, campos) => executar(() => atualizarSetor(id, campos), 'Falha ao atualizar o setor.')}
              onApagar={setSetorParaApagar}
            />
          )}
          {abaConfig === 'funcionarios' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-soft)]">Cadastro de Funcionários</p>
                <Button variant="primary" onClick={() => setModalFuncionarioAberto(true)}>
                  + Novo Funcionário
                </Button>
              </div>
              <FuncionariosTable
                funcionarios={funcionarios}
                parametros={parametros}
                setores={setores}
                onToggleAtivo={(id, ativo) => executar(() => alternarFuncionarioAtivo(id, ativo), 'Falha ao atualizar funcionário.')}
                onEditar={setFuncionarioEditando}
                onApagar={setFuncionarioParaApagar}
              />
            </div>
          )}
          {abaConfig === 'ajustes' && (
            <AjustesPanel
              funcionarios={ativos}
              excecoes={excecoes}
              parametros={parametros}
              onSalvar={(input) => executar(() => salvarExcecao(input), 'Falha ao salvar o ajuste do dia.')}
              onApagar={(id) => executar(() => apagarExcecao(id), 'Falha ao desfazer o ajuste.')}
            />
          )}
          {abaConfig === 'afastamentos' && (
            <AfastamentosPanel
              funcionarios={ativos}
              afastamentos={afastamentos}
              onAdicionar={(input) => executar(() => inserirAfastamento(input), 'Falha ao salvar o afastamento.')}
              onApagar={(id) => executar(() => apagarAfastamento(id), 'Falha ao excluir o afastamento.')}
            />
          )}
        </div>
      </Modal>

      <FuncionarioModal
        open={modalFuncionarioAberto || funcionarioEditando !== null}
        funcionario={funcionarioEditando}
        parametros={parametros}
        setores={setores}
        onSalvar={onSalvarFuncionario}
        onClose={fecharModalFuncionario}
      />

      <DiaModal
        open={diaEditando !== null}
        funcionario={diaEditando?.funcionario ?? null}
        dia={diaEditando?.dia ?? null}
        admin={admin}
        parametros={parametros}
        onSalvar={onSalvarDia}
        onTrocar={() => {
          setTrocando(diaEditando);
          setDiaEditando(null);
        }}
        onRestaurar={(id) =>
          executar(async () => {
            await apagarExcecao(id);
            setDiaEditando(null);
          }, 'Falha ao restaurar o dia.')
        }
        onClose={() => setDiaEditando(null)}
      />

      <Modal
        open={funcionarioParaApagar !== null}
        title="Excluir funcionário"
        onClose={() => setFuncionarioParaApagar(null)}
        footer={
          <>
            <Button onClick={() => setFuncionarioParaApagar(null)}>Cancelar</Button>
            <Button
              variant="danger"
              onClick={() =>
                executar(async () => {
                  if (funcionarioParaApagar) await apagarFuncionario(funcionarioParaApagar.id);
                  setFuncionarioParaApagar(null);
                }, 'Falha ao excluir funcionário.')
              }
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)]">
          Excluir <strong>{funcionarioParaApagar?.nome}</strong> e todos os ajustes de dia dele? Pra só tirar da escala sem perder o histórico, desmarque "Ativo".
        </p>
      </Modal>

      <GerarEscalaModal
        open={admin && gerarAberto}
        funcionarios={funcionarios}
        setores={setores}
        ctx={ctx}
        mesesGerados={mesesGerados}
        onAplicar={onAplicarGeracao}
        onClose={() => setGerarAberto(false)}
      />

      <TrocaModal
        open={trocando !== null}
        funcionario={trocando?.funcionario ?? null}
        dia={trocando?.dia ?? null}
        funcionarios={funcionarios}
        setores={setores}
        ctx={ctx}
        onConfirmar={onConfirmarTroca}
        onClose={() => setTrocando(null)}
      />

      <Modal
        open={setorParaApagar !== null}
        title="Excluir setor"
        onClose={() => setSetorParaApagar(null)}
        footer={
          <>
            <Button onClick={() => setSetorParaApagar(null)}>Cancelar</Button>
            <Button
              variant="danger"
              onClick={() =>
                executar(async () => {
                  if (setorParaApagar) await apagarSetor(setorParaApagar.id);
                  setSetorParaApagar(null);
                }, 'Falha ao excluir setor.')
              }
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)]">
          Excluir o setor <strong>{setorParaApagar?.nome}</strong>? Os funcionários dele ficam "Sem setor".
        </p>
      </Modal>
    </AppShell>
  );
}
