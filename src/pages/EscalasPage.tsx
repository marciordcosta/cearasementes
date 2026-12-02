import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import {
  alternarFuncionarioAtivo,
  apagarExcecao,
  apagarFuncionario,
  atualizarFuncionario,
  fetchEscalaParametros,
  fetchExcecoes,
  fetchFuncionarios,
  inserirFuncionario,
  salvarEscalaParametros,
  salvarExcecao,
  type ExcecaoInput,
  type FuncionarioInput,
} from '@/features/escalas/api';
import { PARAMETROS_PADRAO, segundaDaSemana, somarDias } from '@/features/escalas/calculations';
import { DiaModal } from '@/features/escalas/components/DiaModal';
import { EscalaTable } from '@/features/escalas/components/EscalaTable';
import { FuncionarioModal } from '@/features/escalas/components/FuncionarioModal';
import { FuncionariosTable } from '@/features/escalas/components/FuncionariosTable';
import { ParametrosPanel } from '@/features/escalas/components/ParametrosPanel';
import type { DiaEscala, EscalaParametros, Funcionario } from '@/features/escalas/types';
import { mensagemDeErro } from '@/lib/errors';

function formatarSemana(segunda: Date): string {
  const fim = somarDias(segunda, 6);
  const f = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${f(segunda)} a ${f(fim)}/${fim.getFullYear()}`;
}

export function EscalasPage() {
  const queryClient = useQueryClient();
  const { data: parametros = PARAMETROS_PADRAO } = useQuery({ queryKey: ['escalas', 'parametros'], queryFn: fetchEscalaParametros });
  const { data: funcionarios = [] } = useQuery({ queryKey: ['escalas', 'funcionarios'], queryFn: fetchFuncionarios });
  const { data: excecoes = [] } = useQuery({ queryKey: ['escalas', 'excecoes'], queryFn: fetchExcecoes });

  const [segunda, setSegunda] = useState(() => segundaDaSemana(new Date()));
  const [mostrarConfiguracao, setMostrarConfiguracao] = useState(false);
  const [modalFuncionarioAberto, setModalFuncionarioAberto] = useState(false);
  const [funcionarioEditando, setFuncionarioEditando] = useState<Funcionario | null>(null);
  const [funcionarioParaApagar, setFuncionarioParaApagar] = useState<Funcionario | null>(null);
  const [diaEditando, setDiaEditando] = useState<{ funcionario: Funcionario; dia: DiaEscala } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const ativos = funcionarios.filter((f) => f.ativo);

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
      mostrarParametrizacao
      onAbrirParametrizacao={() => setMostrarConfiguracao(true)}
      actions={
        <Button variant="navy" onClick={() => setSegunda(segundaDaSemana(new Date()))}>
          Hoje
        </Button>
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
          <p className="text-xs text-[var(--color-text-soft)]">
            Regras: {parametros.diasTrabalhoSemana}x{7 - parametros.diasTrabalhoSemana} · até {parametros.horasSemanais}h/semana · {parametros.horarioInicio}–{parametros.horarioFim} · pausa de {parametros.pausaMinutos} min
          </p>
        </div>

        <EscalaTable
          funcionarios={ativos}
          excecoes={excecoes}
          parametros={parametros}
          segunda={segunda}
          onClicarDia={(funcionario, dia) => setDiaEditando({ funcionario, dia })}
        />
      </div>

      <Modal open={mostrarConfiguracao} title="Parametrização — Escalas de Trabalho" onClose={() => setMostrarConfiguracao(false)} widthClassName="max-w-[95vw]">
        <div className="space-y-6">
          <ParametrosPanel
            parametros={parametros}
            onSalvar={(p: EscalaParametros) => executar(() => salvarEscalaParametros(p), 'Falha ao salvar as regras da escala.')}
          />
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
              onToggleAtivo={(id, ativo) => executar(() => alternarFuncionarioAtivo(id, ativo), 'Falha ao atualizar funcionário.')}
              onEditar={setFuncionarioEditando}
              onApagar={setFuncionarioParaApagar}
            />
          </div>
        </div>
      </Modal>

      <FuncionarioModal
        open={modalFuncionarioAberto || funcionarioEditando !== null}
        funcionario={funcionarioEditando}
        parametros={parametros}
        onSalvar={onSalvarFuncionario}
        onClose={fecharModalFuncionario}
      />

      <DiaModal
        open={diaEditando !== null}
        funcionario={diaEditando?.funcionario ?? null}
        dia={diaEditando?.dia ?? null}
        parametros={parametros}
        onSalvar={onSalvarDia}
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
    </AppShell>
  );
}
