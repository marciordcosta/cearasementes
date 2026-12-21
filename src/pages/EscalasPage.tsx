import { Bell, BellOff, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAlertaDeIntervalo, useSomDoIntervalo } from '@/features/escalas/alertaIntervalo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { TabToggle } from '@/components/ui/TabToggle';
import {
  alternarBancoDoFuncionario,
  alternarFuncionarioAtivo,
  apagarAfastamento,
  apagarAnexo,
  apagarQuitacao,
  fetchAdiantamentos,
  inserirAdiantamento,
  apagarAdiantamento,
  fetchQuitacoes,
  inserirQuitacao,
  definirAnexo,
  enviarAnexo,
  apagarExcecao,
  apagarFeriado,
  apagarFuncionario,
  apagarPonto,
  apagarSetor,
  aplicarGeracao,
  atualizarFuncionario,
  atualizarSetor,
  fetchAfastamentos,
  fetchEscalaParametros,
  fetchExcecoes,
  fetchFeriadosSalvos,
  fetchFolgasGeradas,
  fetchFuncionarios,
  fetchGeracoes,
    fetchJustificativas,
  fetchIntervalos,
  fetchPontos,
  fetchSalarios,
  fetchSetores,
  fetchSolicitacoes,
  inserirAfastamento,
  inserirFuncionario,
  inserirSetor,
  inserirSolicitacao,
  registrarHistorico,
  resolverSolicitacao,
  salvarEscalaParametros,
  salvarExcecao,
  fetchMesesFechados,
  fecharMeses,
  reabrirMes,
  salvarFeriado,
  salvarJustificativa,
  salvarIntervalo,
  salvarPonto,
  salvarSalario,
  type ExcecaoInput,
  type PontoInput,
  type FuncionarioInput,
} from '@/features/escalas/api';
import { aceitarTroca } from '@/features/escalas/apiBanco';
import { AvisarWhatsApp, type Aviso } from '@/features/escalas/components/AvisarWhatsApp';
import { salarioNoMes } from '@/features/escalas/acerto';
import { carregarExemplo, descartarRascunho } from '@/features/escalas/apiLocal';
import { comSetor, chaveMesDaSemana, deISO, diaDoFuncionario, PARAMETROS_PADRAO, paraISO, segundaDaSemana, somarDias } from '@/features/escalas/calculations';
import { AgendaFuncionario } from '@/features/escalas/components/AgendaFuncionario';
import { AfastamentoModal } from '@/features/escalas/components/AfastamentoModal';
import { AvisosEquipe } from '@/features/escalas/components/AvisosEquipe';
import { CompartilharModal } from '@/features/escalas/components/CompartilharModal';
import { baixarMinhaEscala, type Periodo } from '@/features/escalas/compartilhar';
import { DiaModal } from '@/features/escalas/components/DiaModal';
import { EscalaDia } from '@/features/escalas/components/EscalaDia';
import { EscalaMes } from '@/features/escalas/components/EscalaMes';
import { EscalaSemana } from '@/features/escalas/components/EscalaSemana';
import { FechamentoModal } from '@/features/escalas/components/FechamentoModal';
import { apurarDia, formatarReais } from '@/features/escalas/ponto';
import { AdiantamentoModal } from '@/features/escalas/components/AdiantamentoModal';
import { DescontarDoBancoModal, LinhaDoBanco } from '@/features/escalas/components/BancoDeHoras';
import { FeriadosPanel } from '@/features/escalas/components/FeriadosPanel';
import { FuncionarioModal } from '@/features/escalas/components/FuncionarioModal';
import { FuncionariosTable } from '@/features/escalas/components/FuncionariosTable';
import { GerarEscalaModal } from '@/features/escalas/components/GerarEscalaModal';
import { ParametrosPanel } from '@/features/escalas/components/ParametrosPanel';
import { PedidosModal } from '@/features/escalas/components/PedidosModal';
import { SetoresPanel } from '@/features/escalas/components/SetoresPanel';
import { TrocaModal } from '@/features/escalas/components/TrocaModal';
import { bloqueioDeSorteio, gerarEscalaMes, mesIniciado, semanasDoMes, type ResultadoGeracao } from '@/features/escalas/gerador';
import { definirRascunho, emRascunho, RASCUNHO_DISPONIVEL } from '@/features/escalas/modo';
import { ajustesDaFolga, ajustesDaSubstituicao, ajustesDaTroca, comTrocasPendentes, dataCurta, diasSemSenior, excessoDeFolgas, folgaNoLugarDeFalta, folgaTrocavel, folgasDosPedidos, obsDaFolgaQueSaiu, impacto, pedidosDoDia, planejarFolga, problemaDaTroca, simular, MOTIVO_BANCO_ZERADO } from '@/features/escalas/solicitacoes';
import type { FeriadoSalvo, ContextoEscala, DiaEscala, EscalaParametros, Excecao, Funcionario, Intervalo, Setor, Solicitacao } from '@/features/escalas/types';
import { ehAdministrador } from '@/features/auth/allowedEmails';
import { useAuth } from '@/features/auth/AuthProvider';
import { definirVerComo, DOMINIO_USUARIOS, useUsuarios, useVerComo } from '@/features/usuarios/store';
import { mensagemDeErro } from '@/lib/errors';

type Visao = 'dia' | 'semana' | 'mes';
type Aba = 'regras' | 'calendario' | 'setores' | 'funcionarios';

const campoClasse = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-text)]';

const diaMes = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

function rotuloPeriodo(visao: Visao, ref: Date): string {
  if (visao === 'dia') return ref.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  if (visao === 'mes') return ref.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const segunda = segundaDaSemana(ref);
  const fim = somarDias(segunda, 6);
  return `${diaMes(segunda)} a ${diaMes(fim)}/${fim.getFullYear()}`;
}

/** Lugar da escala enquanto os dados chegam, pra tela não pular. */
function EscalaCarregando() {
  return (
    <Card className="overflow-hidden p-0">
      <div role="status" aria-label="Carregando a escala" className="animate-pulse">
        <div className="h-14 bg-[var(--color-navy)]/80" />
        {Array.from({ length: 11 }, (_, i) => (
          <div key={i} className="flex h-11 items-center gap-6 border-b border-[var(--color-line)] px-4 last:border-b-0">
            <span className="h-3 w-24 shrink-0 rounded bg-[var(--color-line)]" />
            <span className="h-6 flex-1 rounded bg-[var(--color-line)]/60" />
          </div>
        ))}
      </div>
    </Card>
  );
}

function Indicador({ rotulo, valor, destaque, onClick }: { rotulo: string; valor: number | string; destaque?: string; onClick?: () => void }) {
  return (
    <Card className={`px-4 py-2.5 ${onClick ? 'cursor-pointer hover:ring-2 hover:ring-[var(--color-accent)]' : ''}`} onClick={onClick}>
      <p className={`num text-2xl font-bold leading-tight ${destaque ?? 'text-[var(--color-text)]'}`}>{valor}</p>
      <p className="text-xs text-[var(--color-text-soft)]">{rotulo}</p>
    </Card>
  );
}

export function EscalasPage() {
  const queryClient = useQueryClient();
  const { session, perfil } = useAuth();
  const email = session?.user.email ?? '';
  const [rascunho, setRascunho] = useState(emRascunho);
  const usuarios = useUsuarios();
  const simulado = useVerComo();
  // Só no rascunho: a tela como um usuário criado no módulo Usuários veria.
  const logado = rascunho ? simulado : perfil;
  // Usuário marcado como administrador: vê e opera como o administrador, menos as configurações.
  const gestor = !!logado?.admin;
  /** Preenchido só pra quem tem a visão restrita de funcionário. */
  const usuario = gestor ? null : logado;
  // Sem sessão só se chega aqui pela prévia local (ver App.tsx), que é do próprio administrador.
  const admin = !usuario && (gestor || !session || ehAdministrador(email));
  const configura = admin && !gestor;
  const quem = logado ? `${logado.usuario}@${DOMINIO_USUARIOS}` : email || 'prévia local';

  const chave = ['escalas', rascunho ? 'rascunho' : 'banco'];
  const consultaFuncionarios = useQuery({ queryKey: [...chave, 'funcionarios'], queryFn: fetchFuncionarios });
  const { data: parametros = PARAMETROS_PADRAO } = useQuery({ queryKey: [...chave, 'parametros'], queryFn: fetchEscalaParametros });
  const { data: excecoes = [] } = useQuery({ queryKey: [...chave, 'excecoes'], queryFn: fetchExcecoes });
  const { data: setores = [] } = useQuery({ queryKey: [...chave, 'setores'], queryFn: fetchSetores });
  const funcionarios = useMemo(() => (consultaFuncionarios.data ?? []).map((f) => comSetor(f, setores)), [consultaFuncionarios.data, setores]);
  const { data: feriados = [] } = useQuery({ queryKey: [...chave, 'feriados'], queryFn: fetchFeriadosSalvos });
  const { data: afastamentos = [] } = useQuery({ queryKey: [...chave, 'afastamentos'], queryFn: fetchAfastamentos });
  const { data: folgasGeradas = [] } = useQuery({ queryKey: [...chave, 'folgas'], queryFn: fetchFolgasGeradas });
  const { data: geracoes = [] } = useQuery({ queryKey: [...chave, 'geracoes'], queryFn: fetchGeracoes });
  const { data: solicitacoes = [] } = useQuery({ queryKey: [...chave, 'solicitacoes'], queryFn: fetchSolicitacoes });
  const { data: pontos = [] } = useQuery({ queryKey: [...chave, 'pontos'], queryFn: fetchPontos });
  const { data: justificativas = [] } = useQuery({ queryKey: [...chave, 'justificativas'], queryFn: fetchJustificativas });
  // Relê sozinho: o intervalo iniciado num computador aparece nos outros.
  const { data: intervalos = [] } = useQuery({ queryKey: [...chave, 'intervalos'], queryFn: fetchIntervalos, refetchInterval: 15000, refetchIntervalInBackground: true, refetchOnWindowFocus: true });
  const { data: salariosLidos = [] } = useQuery({ queryKey: [...chave, 'salarios'], queryFn: fetchSalarios, enabled: admin });
  const { data: quitacoes = [] } = useQuery({ queryKey: [...chave, 'quitacoes'], queryFn: fetchQuitacoes });
  const { data: mesesFechados = [] } = useQuery({ queryKey: [...chave, 'fechamentos'], queryFn: fetchMesesFechados });
  const { data: adiantamentosLidos = [] } = useQuery({ queryKey: [...chave, 'adiantamentos'], queryFn: fetchAdiantamentos });
  // Fora do administrador nem o que já estiver em memória aparece.
  const salarios = admin ? salariosLidos : [];

  const [visao, setVisao] = useState<Visao>('mes');
  const [ref, setRef] = useState(() => new Date());
  const [filtroSetor, setFiltroSetor] = useState('');
  const [filtroFuncionario, setFiltroFuncionario] = useState('');
  /** Visão em que a pessoa estava antes de abrir a escala de alguém, pra voltar pra ela. */
  const [visaoDaEquipe, setVisaoDaEquipe] = useState<typeof visao | null>(null);
  const [mostrarConfiguracao, setMostrarConfiguracao] = useState(false);
  const [abaConfig, setAbaConfig] = useState<Aba>('regras');
  const [afastando, setAfastando] = useState<{ funcionario: Funcionario; tipo: 'ferias' | 'atestado'; dia?: string } | null>(null);
  const [setorParaApagar, setSetorParaApagar] = useState<Setor | null>(null);
  const [modalFuncionarioAberto, setModalFuncionarioAberto] = useState(false);
  const [funcionarioEditando, setFuncionarioEditando] = useState<Funcionario | null>(null);
  const [funcionarioParaApagar, setFuncionarioParaApagar] = useState<Funcionario | null>(null);
  const [diaEditando, setDiaEditando] = useState<{ funcionario: Funcionario; dia: DiaEscala } | null>(null);
  const [gerarAberto, setGerarAberto] = useState(false);
  const [pedidosAberto, setPedidosAberto] = useState(false);
  const [compartilharAberto, setCompartilharAberto] = useState(false);
  const [trocando, setTrocando] = useState<{ funcionario: Funcionario; dia: DiaEscala } | null>(null);
  /** Folga ou falta marcada com o botão direito: o próximo clique na linha dela escolhe o outro dia. */
  const [movendo, setMovendo] = useState<{ funcionario: Funcionario; data: string } | null>(null);
  const [fechamentoAberto, setFechamentoAberto] = useState(false);
  const [descontando, setDescontando] = useState<{ funcionario: Funcionario; dia: DiaEscala } | null>(null);
  const [adiantando, setAdiantando] = useState<{ funcionario: Funcionario; data: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const ativos = funcionarios.filter((f) => f.ativo);
  // Usuário funcionário: vê a escala da equipe toda, mas pedidos, horas e ações são só os dele.
  const meuId = usuario ? (usuario.funcionarioId ?? '') : undefined;
  // Dos colegas, sem horários nem apuração de ponto: o cartão só diz se está escalado, de folga, em falta etc.
  const equipe = usuario ? ativos.map((f) => (f.id === meuId ? f : { ...f, calculaPonto: false, semHorario: true })) : ativos;
  const meus = usuario ? ativos.filter((f) => f.id === usuario.funcionarioId) : ativos;
  const meusPedidos = usuario ? solicitacoes.filter((s) => s.funcionarioId === usuario.funcionarioId || s.colegaId === usuario.funcionarioId) : solicitacoes;
  const doSetor = usuario ? equipe : filtroSetor ? ativos.filter((f) => f.setorId === filtroSetor) : ativos;
  const escolhido = usuario ? null : (doSetor.find((f) => f.id === filtroFuncionario) ?? null);
  const visiveis = escolhido ? [escolhido] : doSetor;
  const mesesGerados = useMemo(() => new Set(geracoes.map((g) => `${g.ano}-${String(g.mes).padStart(2, '0')}`)), [geracoes]);
  const ctx: ContextoEscala = useMemo(
    () => ({
      equipe: { funcionarios, setores },
      parametros,
      excecoes,
      feriados,
      afastamentos,
      folgasGeradas: new Set(folgasGeradas.map((f) => `${f.funcionarioId}|${f.data}`)),
      mesesGerados,
      fechados: new Map(mesesFechados.map((m) => [`${m.funcionarioId}|${m.mes}`, m.dias])),
      // O funcionário recebe só os dele.
      adiantamentos: admin ? adiantamentosLidos : adiantamentosLidos.filter((a) => a.funcionarioId === meuId),
      ...folgasDosPedidos(solicitacoes),
      pontos: new Map(pontos.map((p) => [`${p.funcionarioId}|${p.data}`, p])),
      justificativas: new Map(justificativas.filter((j) => j.texto).map((j) => [`${j.funcionarioId}|${j.data}`, j.texto])),
      intervalos: new Map(intervalos.map((i) => [`${i.funcionarioId}|${i.data}`, i])),
    }),
    [funcionarios, setores, parametros, excecoes, feriados, afastamentos, folgasGeradas, mesesGerados, solicitacoes, pontos, justificativas, intervalos, admin, adiantamentosLidos, meuId, mesesFechados],
  );

  // Nem o horário que o colega realizou (é o que revela atraso e extra).
  const ctxVisto = useMemo(() => (meuId === undefined ? ctx : { ...ctx, pontos: new Map([...ctx.pontos].filter(([chave]) => chave.startsWith(`${meuId}|`))), excecoes: ctx.excecoes.map((e) => (e.tipo === 'extra' && e.funcionarioId !== meuId ? { ...e, tipo: 'trabalho' as const } : e)), afastamentos: ctx.afastamentos.map((a) => (a.funcionarioId === meuId ? a : { ...a, observacao: '', anexo: null })) }), [ctx, meuId]);

  const pedidosPendentes = meusPedidos.filter((s) => s.status === 'pendente');
  /** O que espera uma resposta de quem está na tela: a troca é do colega; a folga, do administrador. */
  const paraResponder = pedidosPendentes.filter((s) => (s.tipo === 'troca' ? meuId !== undefined && s.colegaId === meuId : admin));
  // Os dias presos valem pra equipe toda, pra ninguém pedir troca sobre um dia que já está em outro pedido.
  const diasPendentes = new Map(
    solicitacoes.filter((s) => s.status === 'pendente').flatMap((s) => {
      if (s.tipo === 'folga') return [[`${s.funcionarioId}|${s.dataA}`, { com: null as string | null }] as const];
      const lados = [
        [s.funcionarioId, s.colegaId],
        [s.colegaId, s.funcionarioId],
      ];
      return lados.flatMap(([id, outro]) => [s.dataA, s.dataB].map((data) => [`${id}|${data}`, { com: (funcionarios.find((x) => x.id === outro)?.nome ?? '—').trim().split(/\s+/)[0] as string | null }] as const));
    }),
  );

  const segunda = segundaDaSemana(ref);
  const mesVisto = visao === 'mes' ? `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}` : chaveMesDaSemana(ref);
  const [anoVisto, mes1Visto] = mesVisto.split('-');
  const semEscala = ativos.some((f) => !f.folgaTravada) && !mesesGerados.has(mesVisto);
  const hojeDias = visiveis.map((f) => diaDoFuncionario(f, new Date(), ctx));

  /** Para quem não administra, a folga que dá pra trocar abre direto a troca; a janela do dia só entra se houver o que ver. */
  function abrirDia(funcionario: Funcionario, dia: DiaEscala) {
    // O dia do colega é só pra olhar.
    if (meuId !== undefined && funcionario.id !== meuId) return;
    if (admin && movendo) {
      if (movendo.funcionario.id === funcionario.id) {
        if (movendo.data === dia.data) setMovendo(null);
        else moverPara(dia.data);
        return;
      }
      setMovendo(null);
    }
    const chaveDoDia = `${funcionario.id}|${dia.data}`;
    const direto = !admin && folgaTrocavel(dia) && !ctx.adiantamentos?.some((a) => a.funcionarioId === funcionario.id && a.data === dia.data) && !pedidosDoDia(solicitacoes, funcionario.id, dia.data).length && !ctx.justificativas.has(chaveDoDia) && !ctx.pontos.get(chaveDoDia)?.entrada;
    (direto ? setTrocando : setDiaEditando)({ funcionario, dia });
  }

  function navegar(passo: number) {
    if (visao === 'mes') setRef(new Date(ref.getFullYear(), ref.getMonth() + passo, 1));
    else setRef(somarDias(ref, passo * (visao === 'semana' ? 7 : 1)));
  }

  function irParaMes(valor: string) {
    if (!valor) return;
    const [ano, mes1] = valor.split('-').map(Number);
    setRef(visao === 'semana' ? semanasDoMes(ano, mes1 - 1)[0] : new Date(ano, mes1 - 1, 1));
  }

  function invalidar() {
    return queryClient.invalidateQueries({ queryKey: ['escalas'] });
  }

  /** Executa uma gravação, anota no histórico e recarrega. */
  async function executar(acao: () => Promise<void>, falha: string, registro?: string): Promise<boolean> {
    setAviso(null);
    try {
      await acao();
    } catch (e) {
      setErro(mensagemDeErro(e, falha));
      await invalidar();
      return false;
    }
    // O histórico é acessório: se falhar, a alteração já foi salva.
    if (registro) await registrarHistorico(quem, registro).catch(() => setAviso('A alteração foi salva, mas não entrou no histórico.'));
    await invalidar();
    return true;
  }

  const [somLigado, alternarSom] = useSomDoIntervalo();
  useAlertaDeIntervalo(meus, ctx, somLigado, setAviso);

  const nomeDe = (id: string | null) => funcionarios.find((f) => f.id === id)?.nome ?? '—';

  /** Mudança em mês já quitado recalcula o que foi acertado: confirma antes. */
  function podeMudar(funcionarioId: string, ...datas: string[]): boolean {
    const fechada = datas.find((d) => ctx.fechados?.has(`${funcionarioId}|${d.slice(0, 7)}`));
    if (fechada) {
      window.alert(`${fechada.slice(0, 7).split('-').reverse().join('/')} está fechado. Para mudar, reabra o mês na janela Horas.`);
      return false;
    }
    const quitado = quitacoes.filter((q) => q.funcionarioId === funcionarioId).map((q) => q.mes).sort().at(-1);
    if (!quitado || !datas.some((d) => d.slice(0, 7) <= quitado)) return true;
    return window.confirm(`O acerto de ${nomeDe(funcionarioId)} já foi quitado até ${quitado.split('-').reverse().join('/')}.\nEssa mudança recalcula o saldo desse período.\n\nContinuar?`);
  }

  /** O cronômetro reage no clique: grava por trás e relê só os intervalos (se falhar, a releitura desfaz). */
  async function onSalvarIntervalo(i: Intervalo, acao: string) {
    const chaveDosIntervalos = [...chave, 'intervalos'];
    setAviso(null);
    await queryClient.cancelQueries({ queryKey: chaveDosIntervalos });
    queryClient.setQueryData<Intervalo[]>(chaveDosIntervalos, (atuais = []) => [...atuais.filter((x) => x.funcionarioId !== i.funcionarioId || x.data !== i.data), i]);
    try {
      await salvarIntervalo(i);
      await registrarHistorico(quem, `${acao}: ${nomeDe(i.funcionarioId)}, ${dataCurta(i.data)}`).catch(() => setAviso('O intervalo foi salvo, mas não entrou no histórico.'));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Falha ao gravar o intervalo.'));
    }
    await queryClient.invalidateQueries({ queryKey: chaveDosIntervalos });
  }

  /** Mudança feita pelo administrador, de hoje em diante: oferece avisar quem foi afetado. */
  const [avisosDeMudanca, setAvisosDeMudanca] = useState<Aviso[]>([]);
  function oferecerAviso(datas: string[], ...avisos: Aviso[]) {
    if (admin && datas.some((d) => d >= paraISO(new Date()))) setAvisosDeMudanca(avisos);
  }
  const avisosDaTroca = (a: Funcionario, b: Funcionario, dataA: string, dataB: string): Aviso[] => [
    { funcionario: a, texto: `troca de folga com ${b.nome}: você folga ${dataCurta(dataB)} e trabalha ${dataCurta(dataA)}.` },
    { funcionario: b, texto: `troca de folga com ${a.nome}: você folga ${dataCurta(dataA)} e trabalha ${dataCurta(dataB)}.` },
  ];

  async function gravarAjustes(ajustes: ExcecaoInput[]) {
    for (const a of ajustes) await salvarExcecao(a);
  }

  function fecharModalFuncionario() {
    setModalFuncionarioAberto(false);
    setFuncionarioEditando(null);
  }

  async function onSalvarFuncionario(input: FuncionarioInput, salario: number | null, desde: string) {
    const editando = funcionarioEditando;
    await executar(
      async () => {
        let id = editando?.id;
        if (id) await atualizarFuncionario(id, input);
        else id = await inserirFuncionario(input, funcionarios.reduce((max, f) => Math.max(max, f.ordem), -1) + 1);
        if (salario !== salarioNoMes(salarios, id, '9999-12')) await salvarSalario(id, salario, desde);
        fecharModalFuncionario();
      },
      'Falha ao salvar funcionário.',
      `${editando ? 'Alterou' : 'Cadastrou'} o funcionário ${input.nome}`,
    );
  }

  async function onSalvarDia(input: ExcecaoInput, ponto?: PontoInput | null) {
    if (!podeMudar(input.funcionarioId, input.data)) return;
    const rotulo = input.tipo === 'falta' ? 'Registrou falta' : input.tipo === 'extra' ? 'Marcou dia extra' : input.tipo === 'folga' ? 'Marcou folga' : 'Ajustou o dia (trabalha)';
    const ok = await executar(
      async () => {
        await salvarExcecao(input);
        if (ponto) await salvarPonto(ponto);
        setDiaEditando(null);
      },
      'Falha ao salvar o ajuste do dia.',
      `${rotulo}: ${nomeDe(input.funcionarioId)}, ${dataCurta(input.data)}`,
    );
    const funcionario = funcionarios.find((f) => f.id === input.funcionarioId);
    if (ok && funcionario && input.tipo !== 'falta')
      oferecerAviso([input.data], { funcionario, texto: `${input.tipo === 'folga' ? 'você terá folga' : input.tipo === 'extra' ? 'você tem um dia extra' : 'você vai trabalhar'} em ${dataCurta(input.data)}.` });
  }

  function onExtra(ponto: PontoInput | null) {
    if (!diaEditando) return;
    const { funcionario, dia } = diaEditando;
    onSalvarDia({ funcionarioId: funcionario.id, data: dia.data, tipo: 'extra', horarioInicio: null, horarioFim: null, observacao: '' }, ponto);
  }

  async function onDesfazerExtra() {
    if (!diaEditando) return;
    const { funcionario, dia } = diaEditando;
    const ajuste = excecoes.find((e) => e.funcionarioId === funcionario.id && e.data === dia.data);
    if (!ajuste) return;
    // Se sem o ajuste o dia seria de trabalho, o descanso vinha de uma troca ou mudança: grava a folga de volta.
    if (diaDoFuncionario(funcionario, deISO(dia.data), { ...ctx, excecoes: excecoes.filter((e) => e !== ajuste) }).trabalha)
      await onSalvarDia({ funcionarioId: funcionario.id, data: dia.data, tipo: 'folga', horarioInicio: null, horarioFim: null, observacao: '' });
    else await desfazerAjuste(ajuste.id);
  }

  function desfazerAjuste(id: string) {
    const e = excecoes.find((x) => x.id === id);
    if (e && !podeMudar(e.funcionarioId, e.data)) return;
    return executar(
      async () => {
        await apagarExcecao(id);
        setDiaEditando(null);
      },
      'Falha ao desfazer o ajuste.',
      e ? `Desfez ajuste: ${nomeDe(e.funcionarioId)}, ${dataCurta(e.data)}` : undefined,
    );
  }

  async function onTroca(t: { colega: Funcionario; dataA: string; dataB: string; motivo: string }) {
    if (!trocando) return;
    const f = trocando.funcionario;
    if (admin && !(podeMudar(f.id, t.dataA, t.dataB) && podeMudar(t.colega.id, t.dataA, t.dataB))) return;
    const descricao = `troca de folga entre ${f.nome} (${dataCurta(t.dataA)}) e ${t.colega.nome} (${dataCurta(t.dataB)})`;
    const ok = await executar(
      async () => {
        const problema = problemaDaTroca(f, t.colega, t.dataA, t.dataB, ctx) ?? excessoDeFolgas(f, t.colega, t.dataA, t.dataB, comTrocasPendentes(ctx, solicitacoes, funcionarios));
        if (problema) throw new Error(problema);
        if (admin) await gravarAjustes(ajustesDaTroca(f, t.colega, t.dataA, t.dataB));
        await inserirSolicitacao({
          tipo: 'troca',
          status: admin ? 'aprovada' : 'pendente',
          funcionarioId: f.id,
          colegaId: t.colega.id,
          dataA: t.dataA,
          dataB: t.dataB,
          compensatoria: false,
          horas: null,
          motivo: t.motivo,
          criadoPor: quem,
        });
      },
      'Falha ao salvar a troca de folga.',
      `${admin ? 'Fez' : 'Pediu'} ${descricao}`,
    );
    if (ok) {
      setTrocando(null);
      oferecerAviso([t.dataA, t.dataB], ...avisosDaTroca(f, t.colega, t.dataA, t.dataB));
      if (!admin) setAviso(`Pedido de troca enviado. A escala só muda quando ${t.colega.nome} aprovar.`);
    }
  }

  async function onSalvarHorario(ponto: PontoInput) {
    if (!diaEditando) return;
    const { funcionario, dia } = diaEditando;
    if (!podeMudar(funcionario.id, dia.data)) return;
    const horario = ponto.entrada ? ` (${ponto.entrada}–${ponto.saida ?? '…'})` : '';
    const ok = await executar(() => salvarPonto(ponto), 'Falha ao salvar o horário do dia.', `Lançou horário${horario}: ${funcionario.nome}, ${dataCurta(dia.data)}`);
    if (ok) setDiaEditando(null);
  }

  /** Botão direito: marca a folga (de hoje em diante) ou a falta que vai mudar de dia; de novo, desmarca. */
  function marcarDia(funcionario: Funcionario, { data }: DiaEscala) {
    if (movendo?.funcionario.id === funcionario.id && movendo.data === data) return setMovendo(null);
    const dia = diaDoFuncionario(funcionario, deISO(data), ctx);
    const folga = dia.status === 'folga' && !dia.compensatoria;
    if (!folga && dia.status !== 'falta') return;
    setErro(null);
    if (folga && data < paraISO(new Date())) return setErro('Folga que já passou não muda.');
    if (diasPendentes.has(`${funcionario.id}|${data}`)) return setErro('Há um pedido aguardando resposta nesse dia.');
    setMovendo({ funcionario, data });
  }

  /** O segundo clique: a folga vai pra um dia de trabalho, ou a falta pega uma folga. Dia que já passou não entra. */
  async function moverPara(data: string) {
    if (!movendo) return;
    const { funcionario } = movendo;
    const origem = diaDoFuncionario(funcionario, deISO(movendo.data), ctx);
    const destino = diaDoFuncionario(funcionario, deISO(data), ctx);
    const eraFalta = origem.status === 'falta';
    const serve = eraFalta ? destino.status === 'folga' && !destino.compensatoria : destino.trabalha && !destino.extra;
    setErro(null);
    if (data < paraISO(new Date())) return setErro('Dia que já passou não entra na mudança.');
    if (diasPendentes.has(`${funcionario.id}|${data}`)) return setErro('Há um pedido aguardando resposta nesse dia.');
    if (!serve) return setErro(eraFalta ? 'Pra cobrir a falta, clique numa folga.' : 'Clique num dia de trabalho.');

    const [novaFolga, folgaAntiga] = eraFalta ? [origem.data, data] : [data, origem.data];
    const ajustes = ajustesDaSubstituicao(funcionario, novaFolga, folgaAntiga, eraFalta);
    const avisos = impacto(ctx, simular(ctx, ajustes), [funcionario], [novaFolga, folgaAntiga]);
    // Na falta ninguém trabalhou: horário que tenha ficado no dia é descartado, não vira banco.
    if (!eraFalta && ctx.pontos.get(`${funcionario.id}|${novaFolga}`)?.entrada) avisos.push(`${dataCurta(novaFolga)} já tem horário lançado: com a folga, essas horas passam pro banco de horas.`);
    // Sem nada a avisar, a folga muda na hora; a falta sempre confirma, porque deixa de existir.
    if ((eraFalta || avisos.length) && !window.confirm(`${funcionario.nome} folga ${dataCurta(novaFolga)} e trabalha ${dataCurta(folgaAntiga)}.${avisos.length ? `\n\n${avisos.join('\n')}` : ''}\n\nConfirmar?`)) return;

    if (!podeMudar(funcionario.id, novaFolga, folgaAntiga)) return;

    const registro = ctx.pontos.get(`${funcionario.id}|${origem.data}`);
    setMovendo(null);
    // A tela muda na hora; a gravação segue por trás e, se falhar, a releitura desfaz.
    const chaveDosAjustes = [...chave, 'excecoes'];
    await queryClient.cancelQueries({ queryKey: chaveDosAjustes });
    queryClient.setQueryData<Excecao[]>(chaveDosAjustes, (atuais = []) => [
      ...atuais.filter((e) => !ajustes.some((a) => a.funcionarioId === e.funcionarioId && a.data === e.data)),
      ...ajustes.map((a) => ({ ...a, id: `salvando-${a.funcionarioId}-${a.data}` })),
    ]);
    const ok = await executar(
      async () => {
        await gravarAjustes(ajustes);
        // O horário, o abono e a observação eram da falta, que deixou de existir.
        if (eraFalta && registro) await apagarPonto(registro.id);
      },
      'Falha ao mudar a folga.',
      eraFalta
        ? `Trocou a falta de ${funcionario.nome} (${dataCurta(novaFolga)}) por folga; passa a trabalhar ${dataCurta(folgaAntiga)}`
        : `Passou a folga de ${funcionario.nome} de ${dataCurta(folgaAntiga)} para ${dataCurta(novaFolga)}`,
    );
    if (ok)
      oferecerAviso([novaFolga, folgaAntiga], {
        funcionario,
        texto: eraFalta ? `a falta de ${dataCurta(novaFolga)} virou folga e você passa a trabalhar ${dataCurta(folgaAntiga)}.` : `sua folga mudou: você folga ${dataCurta(novaFolga)} e trabalha ${dataCurta(folgaAntiga)}.`,
      });
  }

  /** Volta o dia ao padrão: apaga horário, ajuste/falta e cronômetro. A observação do funcionário fica. */
  async function onRedefinirDia() {
    if (!diaEditando) return;
    const { funcionario, dia } = diaEditando;
    if (!podeMudar(funcionario.id, dia.data)) return;
    const chave = `${funcionario.id}|${dia.data}`;
    const ponto = ctx.pontos.get(chave);
    const ajuste = excecoes.find((e) => e.funcionarioId === funcionario.id && e.data === dia.data);
    const ok = await executar(
      async () => {
        // Sob uma folga pelo banco o ajuste fica guardado: volta a valer se a folga for desfeita.
        const doBanco = ctx.folgasCompensatorias.has(chave);
        if (folgaNoLugarDeFalta(dia)) {
          // Desfaz a troca inteira: aqui volta a falta, e o outro dia volta a ser a folga.
          await salvarExcecao({ funcionarioId: funcionario.id, data: dia.data, tipo: 'falta', horarioInicio: null, horarioFim: null, observacao: 'Falta' });
          const outro = excecoes.find((e) => e.funcionarioId === funcionario.id && e.tipo === 'trabalho' && e.observacao === obsDaFolgaQueSaiu(dia.data));
          if (outro) {
            const semEle = diaDoFuncionario(funcionario, deISO(outro.data), { ...ctx, excecoes: ctx.excecoes.filter((e) => e.id !== outro.id) });
            if (semEle.status === 'folga') await apagarExcecao(outro.id);
            else await salvarExcecao({ funcionarioId: funcionario.id, data: outro.data, tipo: 'folga', horarioInicio: null, horarioFim: null, observacao: '' });
          }
        } else if (ajuste && ajuste.tipo !== 'extra' && ajuste.tipo !== 'falta' && !doBanco) await apagarExcecao(ajuste.id);
        if (ponto) await apagarPonto(ponto.id);
        if (ctx.intervalos.get(chave)?.periodos.length) await salvarIntervalo({ funcionarioId: funcionario.id, data: dia.data, periodos: [] });
      },
      'Falha ao redefinir o dia.',
      `Redefiniu o dia: ${funcionario.nome}, ${dataCurta(dia.data)}`,
    );
    if (ok) setDiaEditando(null);
  }

  async function onDescontarDoBanco(horas: number, motivo: string) {
    if (!descontando) return;
    const f = descontando.funcionario;
    const data = descontando.dia.data;
    if (!podeMudar(f.id, data)) return;
    const ok = await executar(
      async () => {
        await inserirSolicitacao({ tipo: 'folga', status: 'aprovada', funcionarioId: f.id, colegaId: null, dataA: data, dataB: null, compensatoria: true, horas, motivo, criadoPor: quem });
      },
      'Falha ao dar a folga.',
      `Deu folga pelo banco de horas${motivo === MOTIVO_BANCO_ZERADO ? ' (saldo zerado)' : ''}: ${f.nome}, ${dataCurta(data)}`,
    );
    if (ok) {
      setDescontando(null);
      oferecerAviso([data], { funcionario: f, texto: `você terá folga em ${dataCurta(data)} pelo banco de horas.` });
    }
  }

  async function onAprovar(s: Solicitacao, reposicao: string | null) {
    const f = funcionarios.find((x) => x.id === s.funcionarioId);
    if (!f) return;
    const colega = funcionarios.find((x) => x.id === s.colegaId);
    const ok = await executar(
      async () => {
        if (s.tipo === 'troca') {
          const problema = colega && s.dataB ? problemaDaTroca(f, colega, s.dataA, s.dataB, ctx) : 'Troca incompleta.';
          if (problema) throw new Error(problema);
          // O colega não grava na escala: o banco aplica a troca por ele.
          if (!admin && !rascunho) return await aceitarTroca(s.id);
          await gravarAjustes(ajustesDaTroca(f, colega!, s.dataA, s.dataB!));
        } else {
          const plano = planejarFolga(f, s.dataA, s.compensatoria, ctx, funcionarios);
          if (plano.problema) throw new Error(plano.problema);
          if (!s.compensatoria && !plano.aguardaGeracao) {
            if (!reposicao) throw new Error('Escolha o dia de reposição.');
            await gravarAjustes(ajustesDaFolga(f, s.dataA, reposicao));
          }
        }
        await resolverSolicitacao(s.id, 'aprovada', '', quem);
      },
      'Falha ao aprovar o pedido.',
      `Aprovou ${s.tipo === 'troca' ? `troca de folga entre ${f.nome} e ${nomeDe(s.colegaId)}` : `folga de ${f.nome} em ${dataCurta(s.dataA)}`}`,
    );
    if (!ok) return;
    if (s.tipo === 'troca') oferecerAviso([s.dataA, s.dataB!], ...avisosDaTroca(f, colega!, s.dataA, s.dataB!));
    else oferecerAviso([s.dataA], { funcionario: f, texto: `seu pedido de folga em ${dataCurta(s.dataA)} foi aprovado.${reposicao && !s.compensatoria ? ` Você trabalha ${dataCurta(reposicao)}.` : ''}` });
  }

  async function onRecusar(s: Solicitacao, resposta: string) {
    await executar(() => resolverSolicitacao(s.id, 'recusada', resposta, quem), 'Falha ao recusar o pedido.', `Recusou pedido de ${nomeDe(s.funcionarioId)} (${dataCurta(s.dataA)})`);
  }

  async function onExcluirPedido(s: Solicitacao) {
    const ok = await executar(() => resolverSolicitacao(s.id, 'cancelada', '', quem), 'Falha ao excluir o pedido.', `Excluiu pedido de ${s.tipo === 'troca' ? `troca entre ${nomeDe(s.funcionarioId)} e ${nomeDe(s.colegaId)}` : `folga de ${nomeDe(s.funcionarioId)}`} (${dataCurta(s.dataA)})`);
    if (ok) {
      setDiaEditando(null);
      setAviso('Pedido excluído.');
    }
  }

  async function onCancelar(s: Solicitacao) {
    if (!podeMudar(s.funcionarioId, s.dataA)) return;
    await executar(() => resolverSolicitacao(s.id, 'cancelada', '', quem), 'Falha ao cancelar o pedido.', `Cancelou folga aprovada de ${nomeDe(s.funcionarioId)} (${dataCurta(s.dataA)})`);
  }

  /** Grava o sorteio. Em mês já iniciado, os ajustes manuais existentes são mantidos. */
  function gravarGeracao(r: ResultadoGeracao, registro: string, ajustes: ExcecaoInput[] = [], decididos: FeriadoSalvo[] = []) {
    const inicio = paraISO(r.semanas[0]);
    const fim = paraISO(somarDias(r.semanas[r.semanas.length - 1], 6));
    return executar(
      async () => {
        const bloqueio = bloqueioDeSorteio(r.ano, r.mes0, mesesGerados);
        if (bloqueio) throw new Error(bloqueio);
        for (const { data, nome, tratamento, local, coletiva } of decididos) await salvarFeriado({ data, nome, tratamento, local, coletiva: !!coletiva });
        await aplicarGeracao({ ano: r.ano, mes: r.mes0 + 1, inicio, fim, folgas: r.folgas, manterAjustes: mesIniciado(r.ano, r.mes0) });
        await gravarAjustes(ajustes);
      },
      'Falha ao salvar a escala gerada.',
      `${registro} a escala de ${String(r.mes0 + 1).padStart(2, '0')}/${r.ano}`,
    );
  }

  async function onAplicarGeracao(r: ResultadoGeracao, ajustes: ExcecaoInput[], decididos: FeriadoSalvo[]) {
    const refeita = mesesGerados.has(`${r.ano}-${String(r.mes0 + 1).padStart(2, '0')}`);
    if (await gravarGeracao(r, refeita ? 'Gerou novamente' : 'Gerou', ajustes, decididos)) {
      setGerarAberto(false);
      setRef(r.semanas[0]);
    }
  }

  // Começou um mês sem escala: o sistema gera sozinho no primeiro acesso do administrador. Só com todos os dados
  // carregados; a primeiríssima escala é manual (a equipe ainda pode estar sendo cadastrada); e a prévia local
  // apontada pro banco real nunca grava sozinha.
  const buscando = useIsFetching({ queryKey: chave });
  const carregado = ['funcionarios', 'parametros', 'excecoes', 'setores', 'feriados', 'afastamentos', 'folgas', 'geracoes', 'solicitacoes'].every((n) => queryClient.getQueryState([...chave, n])?.status === 'success');
  /** Primeira carga: até chegar tudo que muda o desenho da tela. */
  const montando = !consultaFuncionarios.error && (consultaFuncionarios.isPending || (buscando > 0 && !(carregado && ['pontos', 'justificativas'].every((n) => queryClient.getQueryState([...chave, n])?.status === 'success'))));
  const tentados = useRef(new Set<string>());
  useEffect(() => {
    if (!admin || !carregado || buscando > 0 || (import.meta.env.DEV && !rascunho)) return;
    const mes = chaveMesDaSemana(new Date());
    const id = `${chave[1]}|${mes}`;
    if (tentados.current.has(id) || mesesGerados.has(mes) || geracoes.length === 0 || !ativos.some((f) => !f.folgaTravada)) return;
    tentados.current.add(id);
    const [ano, mes1] = mes.split('-').map(Number);
    const r = gerarEscalaMes(ano, mes1 - 1, ativos, setores, ctx);
    gravarGeracao(r, 'Gerou automaticamente').then((ok) => {
      if (ok) setAviso(`A escala de ${mes.slice(5)}/${ano} foi gerada automaticamente${r.avisos.length ? ` — ${r.avisos.length} limite(s) não puderam ser cumpridos, confira os avisos` : ''}.`);
    });
  });

  function trocarFonte(paraRascunho: boolean) {
    definirRascunho(paraRascunho);
    setRascunho(paraRascunho);
    setDiaEditando(null);
    setTrocando(null);
    setMovendo(null);
  }

  function reiniciarRascunho(comExemplo: boolean) {
    const pergunta = comExemplo ? 'Substituir o rascunho deste PC por uma equipe de exemplo?' : 'Descartar o rascunho deste PC e copiar o banco de novo?';
    if (!window.confirm(pergunta)) return;
    if (comExemplo) carregarExemplo();
    else descartarRascunho();
    queryClient.resetQueries({ queryKey: ['escalas'] });
  }

  /** Dias sem sênior no período que está na tela, de hoje em diante (só o administrador). */
  const diasNaTela =
    visao === 'dia'
      ? [paraISO(ref)]
      : visao === 'semana'
        ? Array.from({ length: 7 }, (_, i) => paraISO(somarDias(segunda, i)))
        : Array.from({ length: new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate() }, (_, i) => paraISO(new Date(ref.getFullYear(), ref.getMonth(), i + 1)));
  const semSenior = admin ? diasSemSenior(ctx, diasNaTela.filter((d) => d >= paraISO(new Date()))) : [];

  /** O que o PDF e o compartilhamento levam: o mês na visão Mês, senão a semana. */
  const periodoNaTela: Periodo = visao === 'mes' ? { tipo: 'mes', ano: ref.getFullYear(), mes0: ref.getMonth() } : { tipo: 'semana', segunda };

  /** Mês que o PDF do funcionário leva: o da visão Mês, senão o da semana na tela (o da quinta-feira). */
  const mesNaTela = visao === 'mes' ? ref : somarDias(segunda, 3);

  /** Clique no nome: abre a escala completa da pessoa no mês. Não vale na visão de um funcionário. */
  const abrirFuncionario = usuario
    ? undefined
    : (f: Funcionario) => {
        setFiltroFuncionario(f.id);
        setVisaoDaEquipe(visao);
        if (visao !== 'mes') setRef(new Date(Number(anoVisto), Number(mes1Visto) - 1, 1));
        setVisao('mes');
      };

  // Quem já tem registro trabalhista ou de dinheiro não se exclui, só se inativa.
  const temHistorico =
    !!funcionarioParaApagar &&
    [pontos, afastamentos, quitacoes, adiantamentosLidos, excecoes.filter((e) => e.tipo === 'falta' || e.tipo === 'extra')].some((lista) => lista.some((x) => x.funcionarioId === funcionarioParaApagar.id));

  return (
    <AppShell
      topbarNavy
      rolagemEstavel
      title="Escalas"
      mostrarParametrizacao={configura}
      onAbrirParametrizacao={() => setMostrarConfiguracao(true)}
      actions={
        <div className="flex gap-2">
          <Button variant="navy" onClick={alternarSom} title={somLigado ? 'Som do intervalo ligado neste computador' : 'Som do intervalo desligado neste computador'} aria-label="Som do intervalo" aria-pressed={somLigado}>
            {somLigado ? <Bell size={16} /> : <BellOff size={16} />}
          </Button>
          <Button variant="navy" onClick={() => setPedidosAberto(true)}>
            Trocas{paraResponder.length > 0 && <span className="ml-1.5 rounded-full bg-warn px-1.5 text-xs">{paraResponder.length}</span>}
          </Button>
          <Button variant="navy" onClick={() => setFechamentoAberto(true)}>
            Horas
          </Button>
          {usuario && meus.length > 0 && (
            <Button variant="navy" onClick={() => baixarMinhaEscala(meus[0], visiveis, setores, ctxVisto, mesNaTela.getFullYear(), mesNaTela.getMonth())}>
              Salvar PDF
            </Button>
          )}
          {admin && (
            <>
              <Button variant="navy" onClick={() => setCompartilharAberto(true)}>
                Compartilhar
              </Button>
            </>
          )}
          {admin && (
            <Button variant="navy" className="hidden sm:block" onClick={() => setGerarAberto(true)}>
              Gerar escala
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {RASCUNHO_DISPONIVEL && (
          <div className={`flex flex-wrap items-center gap-3 rounded-lg border p-2.5 text-xs ${rascunho ? 'border-warn/40 bg-warn-soft text-warn' : 'border-bad/40 bg-bad-soft text-bad'}`}>
            {rascunho ? (
              <>
                <span className="font-bold">Modo rascunho: tudo fica salvo só neste PC.</span>
                <label className="flex items-center gap-1.5">
                  Ver como
                  <select
                    aria-label="Ver como"
                    value={logado?.id ?? ''}
                    onChange={(e) => {
                      definirVerComo(e.target.value);
                      setDiaEditando(null);
                      setTrocando(null);
                      setMovendo(null);
                      setMostrarConfiguracao(false);
                    }}
                    className="rounded border border-warn/40 bg-[var(--color-surface)] px-1.5 py-1 text-xs text-[var(--color-text)]"
                  >
                    <option value="">Administrador (você)</option>
                    {usuarios
                      .filter((u) => !u.bloqueado)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.usuario}
                        </option>
                      ))}
                  </select>
                </label>
                <button type="button" onClick={() => reiniciarRascunho(true)} className="font-semibold underline">
                  Equipe de exemplo
                </button>
                {session ? (
                  <>
                    <button type="button" onClick={() => reiniciarRascunho(false)} className="font-semibold underline">
                      Copiar do banco de novo
                    </button>
                    <button type="button" onClick={() => trocarFonte(false)} className="ml-auto font-semibold underline">
                      Usar o banco real
                    </button>
                  </>
                ) : (
                  <span className="ml-auto">Prévia sem login: não acessa o banco.</span>
                )}
              </>
            ) : (
              <>
                <span className="font-bold">Banco REAL: o que você salvar aqui vale de verdade.</span>
                <button type="button" onClick={() => trocarFonte(true)} className="ml-auto font-semibold underline">
                  Voltar ao rascunho
                </button>
              </>
            )}
          </div>
        )}

        {(erro || consultaFuncionarios.error) && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-bad/40 bg-bad-soft p-3 text-sm text-[#8F2E2E]">
            <span>{erro ?? mensagemDeErro(consultaFuncionarios.error, 'Falha ao carregar a escala.')}</span>
            {erro && (
              <button type="button" onClick={() => setErro(null)} className="font-semibold hover:underline">
                Fechar
              </button>
            )}
          </div>
        )}
        {aviso && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-good/30 bg-good-soft p-3 text-sm text-good">
            <span>{aviso}</span>
            <button type="button" onClick={() => setAviso(null)} className="font-semibold hover:underline">
              Fechar
            </button>
          </div>
        )}

        {admin && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Trabalhando hoje" valor={montando ? '–' : hojeDias.filter((d) => d.trabalha).length} destaque="text-good" onClick={() => (setVisao('dia'), setRef(new Date()))} />
            <Indicador rotulo="De folga hoje" valor={montando ? '–' : hojeDias.filter((d) => d.status === 'folga').length} />
            <Indicador rotulo="Faltas e afastados hoje" valor={montando ? '–' : hojeDias.filter((d) => d.status === 'falta' || d.status === 'afastamento').length} destaque={hojeDias.some((d) => d.status === 'falta') ? 'text-bad' : undefined} />
            <Indicador rotulo="Trocas aguardando" valor={montando ? '–' : pedidosPendentes.length} destaque={pedidosPendentes.length ? 'text-warn' : undefined} onClick={() => setPedidosAberto(true)} />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <TabToggle
            value={visao}
            onChange={setVisao}
            options={[
              { value: 'mes', label: 'Mês' },
              { value: 'semana', label: 'Semana' },
              { value: 'dia', label: 'Dia' },
            ]}
          />
          <Button className="!bg-[var(--color-surface)]" onClick={() => setRef(new Date())}>Hoje</Button>
          {/* As setas abraçam o período; a largura mínima evita que a da direita fique pulando. */}
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => navegar(-1)} title="Anterior" aria-label="Anterior" className="cursor-pointer rounded-md p-1 text-[var(--color-text-soft)] hover:text-[var(--color-text)]">
              <ChevronLeft size={24} />
            </button>
            <p className="num min-w-[12rem] text-center text-base font-bold text-[var(--color-text)] first-letter:uppercase">{rotuloPeriodo(visao, ref)}</p>
            <button type="button" onClick={() => navegar(1)} title="Próximo" aria-label="Próximo" className="cursor-pointer rounded-md p-1 text-[var(--color-text-soft)] hover:text-[var(--color-text)]">
              <ChevronRight size={24} />
            </button>
          </div>
          <div className={`ml-auto flex flex-wrap items-center gap-2 ${usuario ? 'hidden' : ''}`}>
            {escolhido && (
              <Button variant="primary" onClick={() => (setFiltroFuncionario(''), visaoDaEquipe && setVisao(visaoDaEquipe), setVisaoDaEquipe(null))}>
                ‹ Voltar pra equipe
              </Button>
            )}
            <select aria-label="Setor" value={filtroSetor} onChange={(e) => (setFiltroSetor(e.target.value), setFiltroFuncionario(''))} className={`${campoClasse} w-52`}>
              <option value="">Todos os setores</option>
              {setores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
            {admin && <input type="month" value={mesVisto} onChange={(e) => irParaMes(e.target.value)} title="Ir pra um mês (histórico)" className={campoClasse} />}
          </div>
        </div>

        {montando ? (
          <EscalaCarregando />
        ) : (
          <>
        <AvisosEquipe funcionarios={visiveis} ctx={ctxVisto} onClicarDia={abrirDia} />

        {semSenior.length > 0 && (
          <details data-sem-senior className="rounded-xl border border-warn/50 bg-warn-soft px-3 py-2 text-xs text-[var(--color-text)]">
            <summary className="cursor-pointer font-bold uppercase tracking-wide text-warn">⚠ {semSenior.length} aviso(s) de dia sem sênior</summary>
            <ul className="mt-1 max-h-40 overflow-auto">
              {semSenior.map((a) => (
                <li key={a} className="px-1 py-0.5">{a}</li>
              ))}
            </ul>
          </details>
        )}

        {usuario && meus.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[var(--color-text-soft)]">Este usuário não está ligado a um funcionário ativo.</Card>
        ) : ativos.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[var(--color-text-soft)]">
            Nenhum funcionário ativo. Cadastre na engrenagem (Parametrização){rascunho ? ' ou clique em "Equipe de exemplo" pra experimentar' : ''}.
          </Card>
        ) : visao === 'semana' ? (
          <EscalaSemana solicitacoes={solicitacoes} onAbrirFuncionario={abrirFuncionario} meuId={meuId} onSalvarIntervalo={onSalvarIntervalo} funcionarios={visiveis} setores={setores} ctx={ctxVisto} admin={admin} segunda={segunda} pendentes={diasPendentes} onClicarDia={abrirDia} onMarcar={admin ? marcarDia : undefined} marcada={movendo ? `${movendo.funcionario.id}|${movendo.data}` : undefined} />
        ) : visao === 'mes' && usuario ? (
          <>
            <AgendaFuncionario
              funcionario={meus[0]}
              funcionarios={funcionarios}
              setores={setores}
              ctx={ctxVisto}
              solicitacoes={meusPedidos}
              admin={admin}
              ano={ref.getFullYear()}
              mes0={ref.getMonth()}
              pendentes={diasPendentes}
              onClicarDia={abrirDia} onMarcar={admin ? marcarDia : undefined} marcada={movendo ? `${movendo.funcionario.id}|${movendo.data}` : undefined}
            />
            <EscalaMes solicitacoes={solicitacoes} funcionarios={visiveis} setores={setores} ctx={ctxVisto} admin={admin} ano={ref.getFullYear()} mes0={ref.getMonth()} pendentes={diasPendentes} onClicarDia={abrirDia} onMarcar={admin ? marcarDia : undefined} marcada={movendo ? `${movendo.funcionario.id}|${movendo.data}` : undefined} />
          </>
        ) : visao === 'mes' && escolhido ? (
          <AgendaFuncionario
            funcionario={escolhido}
            funcionarios={funcionarios}
            setores={setores}
            ctx={ctx}
            solicitacoes={meusPedidos}
            admin={admin}
            ano={ref.getFullYear()}
            mes0={ref.getMonth()}
            pendentes={diasPendentes}
            onClicarDia={abrirDia} onMarcar={admin ? marcarDia : undefined} marcada={movendo ? `${movendo.funcionario.id}|${movendo.data}` : undefined}
          />
        ) : visao === 'mes' ? (
          <EscalaMes solicitacoes={solicitacoes} onAbrirFuncionario={abrirFuncionario} funcionarios={visiveis} setores={setores} ctx={ctx} admin={admin} ano={ref.getFullYear()} mes0={ref.getMonth()} pendentes={diasPendentes} onClicarDia={abrirDia} onMarcar={admin ? marcarDia : undefined} marcada={movendo ? `${movendo.funcionario.id}|${movendo.data}` : undefined} />
        ) : (
          <EscalaDia onAbrirFuncionario={abrirFuncionario} meuId={meuId} onSalvarIntervalo={onSalvarIntervalo} funcionarios={visiveis} setores={setores} ctx={ctxVisto} admin={admin} data={ref} pendentes={diasPendentes} onClicarDia={abrirDia} />
        )}

        {semEscala && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-warn/40 bg-warn-soft p-3 text-sm text-warn">
            <span>
              A escala de {mes1Visto}/{anoVisto} ainda não foi gerada — as folgas são montadas pelo sistema.
            </span>
            {admin && !bloqueioDeSorteio(Number(anoVisto), Number(mes1Visto) - 1, mesesGerados) && (
              <Button variant="primary" onClick={() => setGerarAberto(true)}>
                Gerar escala
              </Button>
            )}
          </div>
        )}

        {admin && (
          <p className="text-xs text-[var(--color-text-soft)]">
            Regras: {parametros.diasTrabalhoSemana}x{7 - parametros.diasTrabalhoSemana} · até {parametros.horasSemanais}h por semana · {parametros.horarioInicio}–{parametros.horarioFim} · pausa de {parametros.pausaMinutos} min
          </p>
        )}
          </>
        )}
      </div>

      <Modal open={configura && mostrarConfiguracao} title="Parametrização — Escalas de Trabalho" onClose={() => setMostrarConfiguracao(false)} widthClassName="max-w-[95vw]">
        <div className="space-y-5">
          <TabToggle
            className="flex-wrap"
            value={abaConfig}
            onChange={setAbaConfig}
            options={[
              { value: 'regras', label: 'Regras' },
              { value: 'calendario', label: 'Feriados' },
              { value: 'setores', label: 'Setores' },
              { value: 'funcionarios', label: 'Funcionários' },
            ]}
          />
          {abaConfig === 'regras' && (
            <ParametrosPanel parametros={parametros} funcionarios={funcionarios} setores={setores} onSalvar={(p: EscalaParametros) => executar(() => salvarEscalaParametros(p), 'Falha ao salvar as regras da escala.', 'Alterou as regras da escala')} />
          )}
          {abaConfig === 'calendario' && (
            <FeriadosPanel
              salvos={feriados}
              parametros={parametros}
              onSalvar={(input) => executar(() => salvarFeriado(input), 'Falha ao salvar o feriado.', `Definiu o feriado ${input.nome} (${dataCurta(input.data)}): ${input.tratamento}`)}
              onApagar={(id) => executar(() => apagarFeriado(id), 'Falha ao excluir o feriado.', 'Excluiu um feriado')}
            />
          )}
          {abaConfig === 'setores' && (
            <SetoresPanel
              setores={setores}
              funcionarios={funcionarios}
              parametros={parametros}
              onAdicionar={(nome) => executar(() => inserirSetor(nome, setores.reduce((max, s) => Math.max(max, s.ordem), -1) + 1), 'Falha ao criar o setor.', `Criou o setor ${nome}`)}
              onAtualizar={async (id, campos) => {
                // Muda na tela na hora; se o banco recusar, a recarga desfaz.
                const lista = [...chave, 'setores'];
                await queryClient.cancelQueries({ queryKey: lista });
                queryClient.setQueryData<typeof setores>(lista, (atual) => atual?.map((s) => (s.id === id ? { ...s, ...campos } : s)));
                await executar(() => atualizarSetor(id, campos), 'Falha ao atualizar o setor.', `Alterou o setor ${setores.find((s) => s.id === id)?.nome ?? ''}`);
              }}
              onApagar={setSetorParaApagar}
              onSalvarPadrao={(p) => executar(() => salvarEscalaParametros(p), 'Falha ao salvar o horário padrão.', 'Alterou o horário padrão')}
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
                afastamentos={afastamentos}
                onFerias={(f) => setAfastando({ funcionario: f, tipo: 'ferias' })}
                onToggleAtivo={(id, ativo) => executar(() => alternarFuncionarioAtivo(id, ativo), 'Falha ao atualizar funcionário.', `${ativo ? 'Ativou' : 'Desativou'} ${nomeDe(id)}`)}
                onToggleBanco={(id, calcula) => executar(() => alternarBancoDoFuncionario(id, calcula), 'Falha ao atualizar funcionário.', `${calcula ? 'Ligou' : 'Desligou'} o banco de horas de ${nomeDe(id)}`)}
                onEditar={setFuncionarioEditando}
                onApagar={setFuncionarioParaApagar}
              />
            </div>
          )}
        </div>
      </Modal>

      <FuncionarioModal
        open={modalFuncionarioAberto || funcionarioEditando !== null}
        funcionario={funcionarioEditando}
        parametros={parametros}
        setores={setores}
        salario={salarioNoMes(salarios, funcionarioEditando?.id ?? '', '9999-12')}
        onSalvar={onSalvarFuncionario}
        onClose={fecharModalFuncionario}
      />

      {avisosDeMudanca.length > 0 && <AvisarWhatsApp key={avisosDeMudanca.map((a) => a.funcionario.id + a.texto).join()} avisos={avisosDeMudanca} onFechar={() => setAvisosDeMudanca([])} />}

      {movendo && (
        <div data-movendo className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-lg border border-[#1d4ed8] bg-[var(--color-surface)] px-4 py-2 text-sm text-[var(--color-text)] shadow-lg">
          <span>
            <strong>{movendo.funcionario.nome}</strong>, {dataCurta(movendo.data)}: clique {diaDoFuncionario(movendo.funcionario, deISO(movendo.data), ctx).status === 'falta' ? 'na folga que cobre a falta' : 'no novo dia da folga'}.
          </span>
          <Button onClick={() => setMovendo(null)}>Cancelar</Button>
        </div>
      )}

      <DiaModal
        open={diaEditando !== null}
        funcionario={diaEditando?.funcionario ?? null}
        dia={diaEditando ? diaDoFuncionario(diaEditando.funcionario, deISO(diaEditando.dia.data), ctx) : null}
        admin={admin}
        onSalvar={onSalvarDia}
        onExtra={onExtra}
        onDesfazerExtra={onDesfazerExtra}
        onTrocar={() => {
          setTrocando(diaEditando);
          setDiaEditando(null);
        }}
        pedidos={diaEditando ? pedidosDoDia(solicitacoes, diaEditando.funcionario.id, diaEditando.dia.data) : []}
        nomeDe={nomeDe}
        onExcluirPedido={onExcluirPedido}
        ponto={{
          ctx,
          justificativa: diaEditando ? (ctx.justificativas.get(`${diaEditando.funcionario.id}|${diaEditando.dia.data}`) ?? '') : '',
          vindoDeTroca: !!diaEditando && solicitacoes.some((s) => s.tipo === 'troca' && s.status === 'aprovada' && (s.funcionarioId === diaEditando.funcionario.id || s.colegaId === diaEditando.funcionario.id) && (s.dataA === diaEditando.dia.data || s.dataB === diaEditando.dia.data)),
          onSalvarHorario,
          onAtestado: () => {
            if (diaEditando) setAfastando({ funcionario: diaEditando.funcionario, tipo: 'atestado', dia: diaEditando.dia.data });
            setDiaEditando(null);
          },
          onAdiantamento: () => {
            if (diaEditando) setAdiantando({ funcionario: diaEditando.funcionario, data: diaEditando.dia.data });
            setDiaEditando(null);
          },
          onRedefinir: onRedefinirDia,
          onJustificar: (texto) => {
            if (diaEditando) executar(() => salvarJustificativa({ funcionarioId: diaEditando.funcionario.id, data: diaEditando.dia.data, texto }), 'Falha ao salvar a observação.', `${texto ? 'Observação' : 'Removeu a observação'}: ${diaEditando.funcionario.nome}, ${dataCurta(diaEditando.dia.data)}`);
          },
        }}
        onRestaurar={desfazerAjuste}
        banco={
          diaEditando && (
            <LinhaDoBanco
              funcionario={diaEditando.funcionario}
              dia={diaDoFuncionario(diaEditando.funcionario, deISO(diaEditando.dia.data), ctx)}
              ctx={ctx}
              solicitacoes={solicitacoes}
              quitacoes={quitacoes}
              admin={admin}
              pendente={pedidosDoDia(solicitacoes, diaEditando.funcionario.id, diaEditando.dia.data).length > 0}
              onDescontar={() => {
                setDescontando({ funcionario: diaEditando.funcionario, dia: diaDoFuncionario(diaEditando.funcionario, deISO(diaEditando.dia.data), ctx) });
                setDiaEditando(null);
              }}
              onDesfazer={async (folga) => {
                if (!window.confirm('Desfazer a folga? O dia volta a ser de trabalho e as horas voltam pro banco.')) return;
                await onCancelar(folga);
                setDiaEditando(null);
              }}
            />
          )
        }
        onClose={() => setDiaEditando(null)}
      />

      {admin && afastando && (
        <AfastamentoModal
          {...afastando}
          ctx={ctx}
          onSalvar={async (input, substitui, arquivo) =>
            podeMudar(input.funcionarioId, input.dataInicio, afastamentos.find((a) => a.id === substitui)?.dataInicio ?? input.dataInicio) &&
            executar(
              async () => {
                const antigo = afastamentos.find((a) => a.id === substitui)?.anexo;
                const anexo = arquivo ? await enviarAnexo(arquivo) : input.anexo;
                try {
                  await inserirAfastamento({ ...input, anexo });
                } catch (e) {
                  if (arquivo && anexo) await apagarAnexo(anexo.caminho).catch(() => {});
                  throw e;
                }
                if (substitui) await apagarAfastamento(substitui);
                if (antigo && antigo.caminho !== anexo?.caminho) await apagarAnexo(antigo.caminho).catch(() => {});
                setAfastando(null);
              },
              'Falha ao salvar.',
              `Lançou ${input.tipo} de ${nomeDe(input.funcionarioId)} (${dataCurta(input.dataInicio)} a ${dataCurta(input.dataFim)})`,
            )
          }
          onApagar={async (id) =>
            podeMudar(afastando.funcionario.id, afastamentos.find((a) => a.id === id)?.dataInicio ?? '9999') &&
            executar(
              async () => {
                const anexo = afastamentos.find((a) => a.id === id)?.anexo;
                await apagarAfastamento(id);
                if (anexo) await apagarAnexo(anexo.caminho).catch(() => {});
                setAfastando(null);
              },
              'Falha ao excluir.',
              `Excluiu ${afastando.tipo} de ${afastando.funcionario.nome}`,
            )
          }
          onClose={() => setAfastando(null)}
        />
      )}

      <TrocaModal
        open={trocando !== null}
        funcionario={trocando?.funcionario ?? null}
        dia={trocando?.dia ?? null}
        funcionarios={funcionarios}
        ctx={ctx}
        ctxPendentes={comTrocasPendentes(ctx, solicitacoes, funcionarios)}
        pendentes={diasPendentes}
        direto={admin}
        solicitacoes={meusPedidos}
        nomeDe={nomeDe}
        onResolver={() => {
          setTrocando(null);
          setPedidosAberto(true);
        }}
        onConfirmar={onTroca}
        onClose={() => setTrocando(null)}
      />

      <PedidosModal
        open={pedidosAberto}
        solicitacoes={meusPedidos}
        funcionarios={funcionarios}
        setores={setores}
        ctx={ctx}
        admin={admin}
        meuId={meuId}
        onAprovar={onAprovar}
        onRecusar={onRecusar}
        onCancelar={onCancelar}
        onExcluir={onExcluirPedido}
        onClose={() => setPedidosAberto(false)}
      />

      {fechamentoAberto && (
        <FechamentoModal
          funcionarios={meus}
          ctx={ctx}
          solicitacoes={meusPedidos}
          salarios={salarios}
          quitacoes={quitacoes}
          onQuitar={(q) => executar(() => inserirQuitacao({ ...q, quem }), 'Falha ao quitar.', `Quitou ${formatarReais(Math.abs(q.valor))} de ${nomeDe(q.funcionarioId)} (${q.mes.split('-').reverse().join('/')})`)}
          onDesfazerQuitacao={(q) => executar(() => apagarQuitacao(q.id), 'Falha ao desfazer a quitação.', `Desfez quitação de ${formatarReais(Math.abs(q.valor))} de ${nomeDe(q.funcionarioId)}`)}
          admin={admin}
          // Na semana, o mês é o da escala (o da quinta): a de 30/11 a 06/12 é de dezembro.
          mesInicial={visao === 'semana' ? chaveMesDaSemana(ref) : paraISO(ref).slice(0, 7)}
          onFecharMes={(mes) => {
            const [ano, mes1] = mes.split('-').map(Number);
            const datas = Array.from({ length: new Date(ano, mes1, 0).getDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
            const linhas = meus.map((f) => ({ funcionarioId: f.id, mes, dias: Object.fromEntries(datas.map((d) => [d, apurarDia(f, d, ctx)])) }));
            return executar(() => fecharMeses(linhas, quem), 'Falha ao fechar o mês.', `Fechou o mês ${mes.split('-').reverse().join('/')}`);
          }}
          onReabrirMes={(mes) => executar(() => reabrirMes(mes), 'Falha ao reabrir o mês.', `Reabriu o mês ${mes.split('-').reverse().join('/')}`)}
          onAnexar={(afastamento, arquivo) =>
            executar(
              async () => {
                const novo = arquivo ? await enviarAnexo(arquivo) : null;
                try {
                  await definirAnexo(afastamento.id, novo);
                } catch (e) {
                  if (novo) await apagarAnexo(novo.caminho).catch(() => {});
                  throw e;
                }
                if (afastamento.anexo) await apagarAnexo(afastamento.anexo.caminho).catch(() => {});
              },
              'Falha ao salvar o arquivo.',
              `${arquivo ? 'Anexou' : 'Removeu'} o arquivo do atestado de ${nomeDe(afastamento.funcionarioId)} (${dataCurta(afastamento.dataInicio)})`,
            )
          }
          onClose={() => setFechamentoAberto(false)}
        />
      )}

      {admin && adiantando && (
        <AdiantamentoModal
          {...adiantando}
          lista={adiantamentosLidos}
          onSalvar={(a) => executar(() => inserirAdiantamento({ ...a, quem }), 'Falha ao lançar o adiantamento.', `Lançou adiantamento de ${formatarReais(a.valor)}${a.parcelas > 1 ? ` em ${a.parcelas}x` : ''} para ${nomeDe(a.funcionarioId)}`)}
          onApagar={(a) => executar(() => apagarAdiantamento(a.id), 'Falha ao excluir o adiantamento.', `Excluiu adiantamento de ${formatarReais(a.valor)} de ${nomeDe(a.funcionarioId)}`)}
          onClose={() => setAdiantando(null)}
        />
      )}

      {admin && descontando && (
        <DescontarDoBancoModal
          {...descontando}
          ctx={ctx}
          solicitacoes={solicitacoes}
          quitacoes={quitacoes}
          onConfirmar={onDescontarDoBanco}
          onClose={() => setDescontando(null)}
        />
      )}

      <CompartilharModal open={compartilharAberto} periodo={periodoNaTela} equipe={ativos} funcionarios={visiveis} setores={setores} ctx={ctx} onClose={() => setCompartilharAberto(false)} />

      <GerarEscalaModal
        open={admin && gerarAberto}
        funcionarios={funcionarios}
        setores={setores}
        ctx={ctx}
        mesesGerados={mesesGerados}
        onAplicar={onAplicarGeracao}
        onClose={() => setGerarAberto(false)}
      />

      <Modal
        open={funcionarioParaApagar !== null}
        title="Excluir funcionário"
        onClose={() => setFuncionarioParaApagar(null)}
        footer={
          <>
            <Button onClick={() => setFuncionarioParaApagar(null)}>{temHistorico ? 'Fechar' : 'Cancelar'}</Button>
            {!temHistorico && <Button
              variant="danger"
              onClick={() =>
                executar(
                  async () => {
                    if (funcionarioParaApagar) await apagarFuncionario(funcionarioParaApagar.id);
                    setFuncionarioParaApagar(null);
                  },
                  'Falha ao excluir funcionário.',
                  `Excluiu o funcionário ${funcionarioParaApagar?.nome}`,
                )
              }
            >
              Excluir
            </Button>}
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)]">
          {temHistorico ? (
            <>
              <strong>{funcionarioParaApagar?.nome}</strong> tem ponto, falta, afastamento ou valores lançados, que a lei manda guardar. Pra tirar da escala, desmarque "Ativo" no cadastro.
            </>
          ) : (
            <>
              Excluir <strong>{funcionarioParaApagar?.nome}</strong> e as folgas registradas?
            </>
          )}
        </p>
      </Modal>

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
                executar(
                  async () => {
                    if (setorParaApagar) await apagarSetor(setorParaApagar.id);
                    setSetorParaApagar(null);
                  },
                  'Falha ao excluir setor.',
                  `Excluiu o setor ${setorParaApagar?.nome}`,
                )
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
