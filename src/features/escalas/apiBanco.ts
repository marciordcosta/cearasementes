import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';
import { PARAMETROS_PADRAO } from './calculations';
import type { Adiantamento, Afastamento, Anexo, Quitacao, EscalaParametros, Excecao, FeriadoSalvo, Funcionario, Intervalo, Justificativa, MesFechado, Registro, RegistroPonto, Salario, Setor, Solicitacao, StatusSolicitacao, TipoAfastamento } from './types';

type ParametrosRow = Database['public']['Tables']['escala_parametros']['Row'];
type FuncionarioRow = Database['public']['Tables']['escala_funcionarios']['Row'];
type ExcecaoRow = Database['public']['Tables']['escala_excecoes']['Row'];
type SetorRow = Database['public']['Tables']['escala_setores']['Row'];
type FeriadoRow = Database['public']['Tables']['escala_feriados']['Row'];
type AfastamentoRow = Database['public']['Tables']['escala_afastamentos']['Row'];

function funcionarioFromRow(r: FuncionarioRow): Funcionario {
  return {
    id: r.id,
    nome: r.nome,
    cargo: r.cargo,
    setorId: r.setor_id,
    folgas: r.folgas ?? [],
    folgaTravada: r.folga_travada,
    ativo: r.ativo,
    ordem: r.ordem,
    calculaPonto: r.calcula_ponto ?? true,
    telefone: r.telefone ?? '',
    nivel: r.nivel ?? 'padrao',
    criadoEm: r.criado_em?.slice(0, 10),
  };
}

function excecaoFromRow(r: ExcecaoRow): Excecao {
  return {
    id: r.id,
    funcionarioId: r.funcionario_id,
    data: r.data,
    tipo: r.tipo,
    horarioInicio: r.horario_inicio,
    horarioFim: r.horario_fim,
    observacao: r.observacao,
  };
}

export async function fetchEscalaParametros(): Promise<EscalaParametros> {
  const { data, error } = await supabase.from('escala_parametros').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  if (!data) return PARAMETROS_PADRAO;
  const r = data as ParametrosRow;
  return {
    horasSemanais: Number(r.horas_semanais),
    bancoSemanal: r.banco_semanal ?? true,
    diasTrabalhoSemana: PARAMETROS_PADRAO.diasTrabalhoSemana,
    pausaMinutos: r.pausa_minutos,
    horarioInicio: r.horario_inicio,
    horarioFim: r.horario_fim,
    descansoMinimoHoras: Number(r.descanso_minimo_horas),
    maxFolgasSemana: PARAMETROS_PADRAO.maxFolgasSemana,
    diasSemExpediente: r.dias_sem_expediente ?? [],
    horariosDia: Object.fromEntries(Object.entries(r.horarios_dia ?? {}).map(([k, v]) => [Number(k), v])),
    maxHorasDia: Number(r.max_horas_dia ?? PARAMETROS_PADRAO.maxHorasDia),
    maxDiasSeguidos: r.max_dias_seguidos ?? PARAMETROS_PADRAO.maxDiasSeguidos,
    divisorHoras: Number(r.divisor_horas ?? PARAMETROS_PADRAO.divisorHoras),
    adicionalExtra: Number(r.adicional_extra ?? PARAMETROS_PADRAO.adicionalExtra),
    adicionalDomingo: Number(r.adicional_domingo ?? PARAMETROS_PADRAO.adicionalDomingo),
    mudancasHora: r.mudancas_hora ?? [],
  };
}

export async function salvarEscalaParametros(p: EscalaParametros): Promise<void> {
  const linha = {
    id: 1,
    horas_semanais: p.horasSemanais,
    dias_trabalho_semana: p.diasTrabalhoSemana,
    pausa_minutos: p.pausaMinutos,
    horario_inicio: p.horarioInicio,
    horario_fim: p.horarioFim,
    descanso_minimo_horas: p.descansoMinimoHoras,
    max_folgas_semana: p.maxFolgasSemana,
    dias_sem_expediente: p.diasSemExpediente,
    horarios_dia: p.horariosDia,
    max_horas_dia: p.maxHorasDia,
    max_dias_seguidos: p.maxDiasSeguidos,
    divisor_horas: p.divisorHoras,
    adicional_extra: p.adicionalExtra,
    adicional_domingo: p.adicionalDomingo,
    mudancas_hora: p.mudancasHora,
    atualizado_em: new Date().toISOString(),
  };
  let { error } = await supabase.from('escala_parametros').upsert({ ...linha, banco_semanal: p.bancoSemanal });
  // Sem a coluna no banco (SQL 0113), salva o resto; desligar o banco semanal precisa dela.
  if (error?.code === 'PGRST204') {
    if (!p.bancoSemanal) throw new Error('Rode o SQL 0113 no Supabase para desligar o banco de horas semanal.');
    ({ error } = await supabase.from('escala_parametros').upsert(linha));
  }
  if (error) throw error;
}

/** Lê pela função que esconde dos usuários os dados pessoais dos colegas (SQL 0109); sem ela no banco, lê a tabela. */
async function lerDaEquipe<T>(funcao: string, tabela: 'escala_funcionarios' | 'escala_afastamentos', ordem: string[]): Promise<T[]> {
  type Consulta = { order: (coluna: string) => Consulta; range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: import('@supabase/supabase-js').PostgrestError | null }> };
  const ler = (inicio: () => unknown) => fetchAllRows<T>((from, to) => ordem.reduce((c, coluna) => c.order(coluna), inicio() as Consulta).range(from, to));
  try {
    return await ler(() => supabase.rpc(funcao as never));
  } catch (e) {
    if ((e as { code?: string }).code !== 'PGRST202') throw e;
    return ler(() => supabase.from(tabela).select('*'));
  }
}

export async function fetchFuncionarios(): Promise<Funcionario[]> {
  const rows = await lerDaEquipe<FuncionarioRow>('equipe_funcionarios', 'escala_funcionarios', ['ordem', 'nome']);
  return rows.map(funcionarioFromRow);
}

export interface FuncionarioInput {
  nome: string;
  cargo: string;
  setorId: string | null;
  folgas: number[];
  folgaTravada: boolean;
  calculaPonto: boolean;
  telefone: string;
  nivel?: Funcionario['nivel'];
}

function funcionarioParaRow(i: FuncionarioInput) {
  return {
    nome: i.nome,
    cargo: i.cargo,
    setor_id: i.setorId,
    folgas: i.folgas,
    folga_travada: i.folgaTravada,
    calcula_ponto: i.calculaPonto,
    telefone: i.telefone,
    nivel: i.nivel ?? 'padrao',
  };
}

/** Sem o SQL 0111 não há a coluna do nível: grava o resto, a não ser que um nível tenha sido escolhido. */
async function gravarFuncionario<R extends { error: { code: string } | null }>(input: FuncionarioInput, gravar: (linha: Partial<ReturnType<typeof funcionarioParaRow>>) => PromiseLike<R>): Promise<R> {
  const linha = funcionarioParaRow(input);
  const resposta = await gravar(linha);
  if (resposta.error?.code !== 'PGRST204') return resposta;
  if (linha.nivel !== 'padrao') throw new Error('Rode o SQL 0111 no Supabase antes de escolher o nível.');
  const { nivel: _, ...semNivel } = linha;
  return gravar(semNivel);
}

export async function inserirFuncionario(input: FuncionarioInput, ordem: number): Promise<string> {
  const { data, error } = await gravarFuncionario(input, (linha) => supabase.from('escala_funcionarios').insert({ ...linha, nome: input.nome, ativo: true, ordem }).select('id').single());
  if (error) throw error;
  return data!.id;
}

export async function atualizarFuncionario(id: string, input: FuncionarioInput): Promise<void> {
  const { error } = await gravarFuncionario(input, (linha) => supabase.from('escala_funcionarios').update(linha).eq('id', id));
  if (error) throw error;
}

export async function alternarBancoDoFuncionario(id: string, calcula: boolean): Promise<void> {
  const { error } = await supabase.from('escala_funcionarios').update({ calcula_ponto: calcula }).eq('id', id);
  if (error) throw error;
}

export async function alternarFuncionarioAtivo(id: string, ativo: boolean): Promise<void> {
  const { error } = await supabase.from('escala_funcionarios').update({ ativo }).eq('id', id);
  if (error) throw error;
}

export async function apagarFuncionario(id: string): Promise<void> {
  const { error } = await supabase.from('escala_funcionarios').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchExcecoes(): Promise<Excecao[]> {
  const rows = await fetchAllRows<ExcecaoRow>((from, to) => supabase.from('escala_excecoes').select('*').order('data').range(from, to));
  return rows.map(excecaoFromRow);
}

export interface ExcecaoInput {
  funcionarioId: string;
  data: string;
  tipo: Excecao['tipo'];
  horarioInicio: string | null;
  horarioFim: string | null;
  observacao: string;
}

export async function salvarExcecao(input: ExcecaoInput): Promise<void> {
  const { error } = await supabase.from('escala_excecoes').upsert(
    {
      funcionario_id: input.funcionarioId,
      data: input.data,
      tipo: input.tipo,
      horario_inicio: input.horarioInicio,
      horario_fim: input.horarioFim,
      observacao: input.observacao,
    },
    { onConflict: 'funcionario_id,data' },
  );
  if (error) throw error;
}

export async function apagarExcecao(id: string): Promise<void> {
  const { error } = await supabase.from('escala_excecoes').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Setores

export async function fetchSetores(): Promise<Setor[]> {
  const rows = await fetchAllRows<SetorRow>((from, to) => supabase.from('escala_setores').select('*').order('ordem').order('nome').range(from, to));
  return rows.map((r) => ({ id: r.id, nome: r.nome, ordem: r.ordem, diasFolga: r.dias_folga ?? [], horarios: r.horarios ?? null, calculaPonto: r.calcula_ponto ?? true }));
}

export async function inserirSetor(nome: string, ordem: number): Promise<void> {
  const { error } = await supabase.from('escala_setores').insert({ nome, minimo: 0, ordem });
  if (error) throw error;
}

export type SetorCampos = Partial<Omit<Setor, 'id' | 'ordem'>>;

export async function atualizarSetor(id: string, { diasFolga, calculaPonto, ...campos }: SetorCampos): Promise<void> {
  const { error } = await supabase
    .from('escala_setores')
    .update({
      ...campos,
      ...(diasFolga !== undefined && { dias_folga: diasFolga }),
      ...(calculaPonto !== undefined && { calcula_ponto: calculaPonto }),
    })
    .eq('id', id);
  if (error) throw error;
}

export async function apagarSetor(id: string): Promise<void> {
  const { error } = await supabase.from('escala_setores').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Feriados

export async function fetchFeriadosSalvos(): Promise<FeriadoSalvo[]> {
  const rows = await fetchAllRows<FeriadoRow>((from, to) => supabase.from('escala_feriados').select('*').order('data').range(from, to));
  return rows.map((r) => ({ id: r.id, data: r.data, nome: r.nome, tratamento: r.tratamento, local: r.local, coletiva: r.coletiva ?? false, criadoEm: r.criado_em, horarioInicio: r.horario_inicio ?? null, horarioFim: r.horario_fim ?? null, pausaMinutos: r.pausa_minutos ?? null }));
}

export type FeriadoInput = Omit<FeriadoSalvo, 'id'>;

export async function salvarFeriado({ horarioInicio, horarioFim, pausaMinutos, criadoEm, ...input }: FeriadoInput): Promise<void> {
  // Campo não informado fica como está no banco.
  const horario = { ...(horarioInicio !== undefined && { horario_inicio: horarioInicio }), ...(horarioFim !== undefined && { horario_fim: horarioFim }), ...(pausaMinutos !== undefined && { pausa_minutos: pausaMinutos }), ...(criadoEm !== undefined && { criado_em: criadoEm }) };
  const { error } = await supabase.from('escala_feriados').upsert({ ...input, ...horario }, { onConflict: 'data' });
  if (error) throw error;
}

export async function apagarFeriado(id: string): Promise<void> {
  const { error } = await supabase.from('escala_feriados').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Afastamentos (férias, atestados)

export async function fetchAfastamentos(): Promise<Afastamento[]> {
  const rows = await lerDaEquipe<AfastamentoRow>('equipe_afastamentos', 'escala_afastamentos', ['id']);
  rows.sort((a, b) => b.data_inicio.localeCompare(a.data_inicio));
  return rows.map((r) => ({ id: r.id, funcionarioId: r.funcionario_id, tipo: r.tipo, dataInicio: r.data_inicio, dataFim: r.data_fim, observacao: r.observacao, anexo: r.anexo_caminho ? { nome: r.anexo_nome, caminho: r.anexo_caminho } : null }));
}

export async function inserirAfastamento(input: { funcionarioId: string; tipo: TipoAfastamento; dataInicio: string; dataFim: string; observacao: string; anexo?: Anexo | null }): Promise<void> {
  const { error } = await supabase.from('escala_afastamentos').insert({
    funcionario_id: input.funcionarioId,
    tipo: input.tipo,
    data_inicio: input.dataInicio,
    data_fim: input.dataFim,
    observacao: input.observacao,
    ...(input.anexo ? { anexo_nome: input.anexo.nome, anexo_caminho: input.anexo.caminho } : {}),
  });
  if (error) throw error;
}

export async function definirAnexo(afastamentoId: string, anexo: Anexo | null): Promise<void> {
  const { error } = await supabase.from('escala_afastamentos').update({ anexo_nome: anexo?.nome ?? '', anexo_caminho: anexo?.caminho ?? '' }).eq('id', afastamentoId);
  if (error) throw error;
}

/** Bucket privado: o arquivo só abre por um link que vence em minutos. */
const BUCKET_ATESTADOS = 'atestados';

export async function enviarAnexo(arquivo: File): Promise<Anexo> {
  const extensao = arquivo.name.includes('.') ? arquivo.name.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
  const caminho = `${crypto.randomUUID()}.${extensao}`;
  const { error } = await supabase.storage.from(BUCKET_ATESTADOS).upload(caminho, arquivo, { contentType: arquivo.type || undefined });
  if (error) throw error;
  return { nome: arquivo.name, caminho };
}

export async function urlDoAnexo(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET_ATESTADOS).createSignedUrl(caminho, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function apagarAnexo(caminho: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET_ATESTADOS).remove([caminho]);
  if (error) throw error;
}

export async function apagarAfastamento(id: string): Promise<void> {
  const { error } = await supabase.from('escala_afastamentos').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Geração automática

export async function fetchFolgasGeradas(): Promise<{ funcionarioId: string; data: string }[]> {
  const rows = await fetchAllRows<{ id: string; funcionario_id: string; data: string }>((from, to) =>
    supabase.from('escala_folgas').select('*').order('data').range(from, to),
  );
  return rows.map((r) => ({ funcionarioId: r.funcionario_id, data: r.data }));
}

export async function fetchGeracoes(): Promise<{ ano: number; mes: number; geradoEm: string }[]> {
  const { data, error } = await supabase.from('escala_geracoes').select('*').order('ano', { ascending: false }).order('mes', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({ ano: r.ano, mes: r.mes, geradoEm: r.gerado_em }));
}

/**
 * Grava a escala gerada do mês: apaga as folgas e os ajustes manuais do período (a escala nova substitui a anterior),
 * insere as novas folgas e marca o mês como gerado.
 */
export async function aplicarGeracao(input: { ano: number; mes: number; inicio: string; fim: string; folgas: { funcionarioId: string; data: string }[]; manterAjustes?: boolean }): Promise<void> {
  const del1 = await supabase.from('escala_folgas').delete().gte('data', input.inicio).lte('data', input.fim);
  if (del1.error) throw del1.error;
  if (!input.manterAjustes) {
    const del2 = await supabase.from('escala_excecoes').delete().gte('data', input.inicio).lte('data', input.fim);
    if (del2.error) throw del2.error;
  }
  for (let i = 0; i < input.folgas.length; i += 500) {
    const bloco = input.folgas.slice(i, i + 500).map((f) => ({ funcionario_id: f.funcionarioId, data: f.data }));
    const { error } = await supabase.from('escala_folgas').insert(bloco);
    if (error) throw error;
  }
  const { error } = await supabase.from('escala_geracoes').upsert({ ano: input.ano, mes: input.mes, gerado_em: new Date().toISOString() });
  if (error) throw error;
}

// ---------------------------------------------------------------- Pedidos (troca / folga) e histórico

type SolicitacaoRow = Database['public']['Tables']['escala_solicitacoes']['Row'];

export type SolicitacaoInput = Pick<Solicitacao, 'tipo' | 'status' | 'funcionarioId' | 'colegaId' | 'dataA' | 'dataB' | 'compensatoria' | 'horas' | 'motivo' | 'criadoPor'>;

export async function fetchSolicitacoes(): Promise<Solicitacao[]> {
  const rows = await fetchAllRows<SolicitacaoRow>((from, to) => supabase.from('escala_solicitacoes').select('*').order('criado_em', { ascending: false }).range(from, to));
  return rows.map((r) => ({
    id: r.id,
    tipo: r.tipo,
    status: r.status,
    funcionarioId: r.funcionario_id,
    colegaId: r.colega_id,
    dataA: r.data_a,
    dataB: r.data_b,
    compensatoria: r.compensatoria,
    horas: r.horas === null || r.horas === undefined ? null : Number(r.horas),
    motivo: r.motivo,
    resposta: r.resposta,
    criadoPor: r.criado_por,
    criadoEm: r.criado_em,
    resolvidoPor: r.resolvido_por,
    resolvidoEm: r.resolvido_em,
  }));
}

export async function inserirSolicitacao(i: SolicitacaoInput): Promise<void> {
  const resolvida = i.status !== 'pendente';
  const { error } = await supabase.from('escala_solicitacoes').insert({
    tipo: i.tipo,
    status: i.status,
    funcionario_id: i.funcionarioId,
    colega_id: i.colegaId,
    data_a: i.dataA,
    data_b: i.dataB,
    compensatoria: i.compensatoria,
    horas: i.horas,
    motivo: i.motivo,
    criado_por: i.criadoPor,
    resolvido_por: resolvida ? i.criadoPor : null,
    resolvido_em: resolvida ? new Date().toISOString() : null,
  });
  if (error) throw error;
}

export async function resolverSolicitacao(id: string, status: StatusSolicitacao, resposta: string, quem: string): Promise<void> {
  const { data, error } = await supabase.from('escala_solicitacoes').update({ status, resposta, resolvido_por: quem, resolvido_em: new Date().toISOString() }).eq('id', id).select('id');
  if (error) throw error;
  // Sem permissão o banco não acusa erro, só não altera nada.
  if (!data?.length) throw new Error('O pedido não pôde ser alterado: já foi resolvido ou falta permissão.');
}

/** O colega aceita a troca: a função do banco confere o pedido, muda a escala e aprova. */
export async function aceitarTroca(id: string): Promise<void> {
  const { error } = await supabase.rpc('aceitar_troca' as never, { pedido: id } as never);
  if (error) throw error;
}

export async function fetchHistorico(): Promise<Registro[]> {
  const { data, error } = await supabase.from('escala_historico').select('*').order('quando', { ascending: false }).limit(300);
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, quando: r.quando, quem: r.quem, acao: r.acao }));
}

export async function registrarHistorico(quem: string, acao: string): Promise<void> {
  const { error } = await supabase.from('escala_historico').insert({ quem, acao });
  if (error) throw error;
}

// ---------------------------------------------------------------- Ponto, justificativas e salários

type PontoRow = Database['public']['Tables']['escala_ponto']['Row'];

export type PontoInput = Omit<RegistroPonto, 'id'>;

export async function fetchPontos(): Promise<RegistroPonto[]> {
  const rows = await fetchAllRows<PontoRow>((from, to) => supabase.from('escala_ponto').select('*').order('data').range(from, to));
  return rows.map((r) => ({
    id: r.id,
    funcionarioId: r.funcionario_id,
    data: r.data,
    entrada: r.entrada,
    saida: r.saida,
    pausaMinutos: r.pausa_minutos,
    saidas: r.saidas ?? [],
    abonado: r.abonado,
    observacao: r.observacao,
  }));
}

export async function salvarPonto(i: PontoInput): Promise<void> {
  const { error } = await supabase.from('escala_ponto').upsert(
    {
      funcionario_id: i.funcionarioId,
      data: i.data,
      entrada: i.entrada,
      saida: i.saida,
      pausa_minutos: i.pausaMinutos,
      saidas: i.saidas,
      abonado: i.abonado,
      observacao: i.observacao,
    },
    { onConflict: 'funcionario_id,data' },
  );
  if (error) throw error;
}

export async function apagarPonto(id: string): Promise<void> {
  const { error } = await supabase.from('escala_ponto').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchJustificativas(): Promise<Justificativa[]> {
  const rows = await fetchAllRows<{ funcionario_id: string; data: string; texto: string }>((from, to) => supabase.from('escala_justificativas').select('*').order('data').range(from, to));
  return rows.map((r) => ({ funcionarioId: r.funcionario_id, data: r.data, texto: r.texto }));
}

export async function salvarJustificativa(i: Justificativa): Promise<void> {
  const { error } = await supabase.from('escala_justificativas').upsert({ funcionario_id: i.funcionarioId, data: i.data, texto: i.texto }, { onConflict: 'funcionario_id,data' });
  if (error) throw error;
}

export async function fetchIntervalos(): Promise<Intervalo[]> {
  const rows = await fetchAllRows<Database['public']['Tables']['escala_intervalos']['Row']>((from, to) => supabase.from('escala_intervalos').select('*').order('data').range(from, to));
  return rows.map((r) => ({ funcionarioId: r.funcionario_id, data: r.data, periodos: r.periodos ?? [] }));
}

export async function salvarIntervalo(i: Intervalo): Promise<void> {
  const { error } = await supabase.from('escala_intervalos').upsert({ funcionario_id: i.funcionarioId, data: i.data, periodos: i.periodos }, { onConflict: 'funcionario_id,data' });
  if (error) throw error;
}

/** O banco só devolve linhas pro administrador (RLS). */
export async function fetchSalarios(): Promise<Salario[]> {
  const { data, error } = await supabase.from('escala_salarios').select('*');
  if (error) throw error;
  return (data ?? []).map((r) => ({ funcionarioId: r.funcionario_id, valor: Number(r.valor), desde: r.desde ?? '2000-01' }));
}

/** Grava o valor que passa a valer de `desde` em diante; nulo apaga o salário e o histórico. */
export async function salvarSalario(funcionarioId: string, valor: number | null, desde: string): Promise<void> {
  const tabela = () => supabase.from('escala_salarios');
  if (valor === null) {
    const { error } = await tabela().delete().eq('funcionario_id', funcionarioId);
    if (error) throw error;
    return;
  }
  const { error } = await tabela().upsert({ funcionario_id: funcionarioId, desde, valor }, { onConflict: 'funcionario_id,desde' });
  // Sem o SQL 0110 no banco não há a coluna do mês: grava só o valor.
  if (error?.code === 'PGRST204') {
    const { error: semMes } = await tabela().upsert({ funcionario_id: funcionarioId, valor } as never);
    if (semMes) throw semMes;
    return;
  }
  if (error) throw error;
  const { error: depois } = await tabela().delete().eq('funcionario_id', funcionarioId).gt('desde', desde);
  if (depois) throw depois;
}

// ---------------------------------------------------------------- Adiantamentos

type AdiantamentoRow = Database['public']['Tables']['escala_adiantamentos']['Row'];

export async function fetchAdiantamentos(): Promise<Adiantamento[]> {
  const rows = await fetchAllRows<AdiantamentoRow>((from, to) => supabase.from('escala_adiantamentos').select('*').order('quando').range(from, to));
  return rows.map((r) => ({ id: r.id, funcionarioId: r.funcionario_id, data: r.data, valor: Number(r.valor), parcelas: r.parcelas, periodo: r.periodo, primeira: r.primeira, observacao: r.observacao, quem: r.quem, quando: r.quando }));
}

export async function inserirAdiantamento(a: Omit<Adiantamento, 'id' | 'quando'>): Promise<void> {
  const { error } = await supabase.from('escala_adiantamentos').insert({ funcionario_id: a.funcionarioId, data: a.data, valor: a.valor, parcelas: a.parcelas, periodo: a.periodo, primeira: a.primeira, observacao: a.observacao, quem: a.quem });
  if (error) throw error;
}

export async function apagarAdiantamento(id: string): Promise<void> {
  const { error } = await supabase.from('escala_adiantamentos').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Quitações do saldo

type QuitacaoRow = Database['public']['Tables']['escala_quitacoes']['Row'];

export async function fetchQuitacoes(): Promise<Quitacao[]> {
  const rows = await fetchAllRows<QuitacaoRow>((from, to) => supabase.from('escala_quitacoes').select('*').order('quando').range(from, to));
  return rows.map((r) => ({ id: r.id, funcionarioId: r.funcionario_id, mes: r.mes, valor: Number(r.valor), extra: Number(r.horas_extra), cheio: Number(r.horas_cheio), debito: Number(r.horas_debito), diarias: Number(r.diarias), reais: Number(r.reais ?? 0), quem: r.quem, quando: r.quando }));
}

export async function inserirQuitacao(q: Omit<Quitacao, 'id' | 'quando'>): Promise<void> {
  const { error } = await supabase.from('escala_quitacoes').insert({ funcionario_id: q.funcionarioId, mes: q.mes, valor: q.valor, horas_extra: q.extra, horas_cheio: q.cheio, horas_debito: q.debito, diarias: q.diarias, reais: q.reais ?? 0, quem: q.quem });
  if (error) throw error;
}

export async function apagarQuitacao(id: string): Promise<void> {
  const { error } = await supabase.from('escala_quitacoes').delete().eq('id', id);
  if (error) throw error;
}

/** Sem a tabela no banco (SQL 0114), nenhum mês está fechado. */
export async function fetchMesesFechados(): Promise<MesFechado[]> {
  try {
    const rows = await fetchAllRows<Database['public']['Tables']['escala_fechamentos']['Row']>((from, to) => supabase.from('escala_fechamentos').select('*').order('mes').order('funcionario_id').range(from, to));
    return rows.map((r) => ({ funcionarioId: r.funcionario_id, mes: r.mes, dias: r.dias }));
  } catch (e) {
    if (['PGRST205', '42P01'].includes((e as { code?: string }).code ?? '')) return [];
    throw e;
  }
}

export async function fecharMeses(linhas: MesFechado[], quem: string): Promise<void> {
  const { error } = await supabase.from('escala_fechamentos').upsert(linhas.map((l) => ({ funcionario_id: l.funcionarioId, mes: l.mes, dias: l.dias, quem })));
  if (error?.code === 'PGRST205') throw new Error('Rode o SQL 0114 no Supabase para fechar o mês.');
  if (error) throw error;
}

export async function reabrirMes(mes: string): Promise<void> {
  const { error } = await supabase.from('escala_fechamentos').delete().eq('mes', mes);
  if (error) throw error;
}
