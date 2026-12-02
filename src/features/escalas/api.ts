import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';
import { PARAMETROS_PADRAO } from './calculations';
import type { Afastamento, EscalaParametros, Excecao, FeriadoSalvo, Funcionario, Setor, TipoAfastamento, TratamentoFeriado } from './types';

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
    horarioInicio: r.horario_inicio,
    horarioFim: r.horario_fim,
    ativo: r.ativo,
    ordem: r.ordem,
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
    diasTrabalhoSemana: r.dias_trabalho_semana,
    pausaMinutos: r.pausa_minutos,
    horarioInicio: r.horario_inicio,
    horarioFim: r.horario_fim,
    descansoMinimoHoras: Number(r.descanso_minimo_horas),
    folgasConsecutivas: r.folgas_consecutivas,
    domingoFolgaMinimo: r.domingo_folga_minimo,
    diasSemExpediente: r.dias_sem_expediente ?? [],
    diasSemFolga: r.dias_sem_folga ?? [],
    horariosDia: Object.fromEntries(Object.entries(r.horarios_dia ?? {}).map(([k, v]) => [Number(k), v])),
  };
}

export async function salvarEscalaParametros(p: EscalaParametros): Promise<void> {
  const { error } = await supabase.from('escala_parametros').upsert({
    id: 1,
    horas_semanais: p.horasSemanais,
    dias_trabalho_semana: p.diasTrabalhoSemana,
    pausa_minutos: p.pausaMinutos,
    horario_inicio: p.horarioInicio,
    horario_fim: p.horarioFim,
    descanso_minimo_horas: p.descansoMinimoHoras,
    folgas_consecutivas: p.folgasConsecutivas,
    domingo_folga_minimo: p.domingoFolgaMinimo,
    dias_sem_expediente: p.diasSemExpediente,
    dias_sem_folga: p.diasSemFolga,
    horarios_dia: p.horariosDia,
    atualizado_em: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function fetchFuncionarios(): Promise<Funcionario[]> {
  const rows = await fetchAllRows<FuncionarioRow>((from, to) =>
    supabase.from('escala_funcionarios').select('*').order('ordem').order('nome').range(from, to),
  );
  return rows.map(funcionarioFromRow);
}

export interface FuncionarioInput {
  nome: string;
  cargo: string;
  setorId: string | null;
  folgas: number[];
  folgaTravada: boolean;
  horarioInicio: string | null;
  horarioFim: string | null;
}

function funcionarioParaRow(i: FuncionarioInput) {
  return {
    nome: i.nome,
    cargo: i.cargo,
    setor_id: i.setorId,
    folgas: i.folgas,
    folga_travada: i.folgaTravada,
    horario_inicio: i.horarioInicio,
    horario_fim: i.horarioFim,
  };
}

export async function inserirFuncionario(input: FuncionarioInput, ordem: number): Promise<void> {
  const { error } = await supabase.from('escala_funcionarios').insert({ ...funcionarioParaRow(input), ativo: true, ordem });
  if (error) throw error;
}

export async function atualizarFuncionario(id: string, input: FuncionarioInput): Promise<void> {
  const { error } = await supabase.from('escala_funcionarios').update(funcionarioParaRow(input)).eq('id', id);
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
  tipo: 'folga' | 'trabalho' | 'falta';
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
  return rows.map((r) => ({ id: r.id, nome: r.nome, minimo: r.minimo, maximo: r.maximo, ordem: r.ordem }));
}

export async function inserirSetor(nome: string, ordem: number): Promise<void> {
  const { error } = await supabase.from('escala_setores').insert({ nome, minimo: 0, maximo: null, ordem });
  if (error) throw error;
}

export async function atualizarSetor(id: string, campos: { nome?: string; minimo?: number; maximo?: number | null }): Promise<void> {
  const { error } = await supabase.from('escala_setores').update(campos).eq('id', id);
  if (error) throw error;
}

export async function apagarSetor(id: string): Promise<void> {
  const { error } = await supabase.from('escala_setores').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Feriados

export async function fetchFeriadosSalvos(): Promise<FeriadoSalvo[]> {
  const rows = await fetchAllRows<FeriadoRow>((from, to) => supabase.from('escala_feriados').select('*').order('data').range(from, to));
  return rows.map((r) => ({ id: r.id, data: r.data, nome: r.nome, tratamento: r.tratamento, local: r.local }));
}

export async function salvarFeriado(input: { data: string; nome: string; tratamento: TratamentoFeriado; local: boolean }): Promise<void> {
  const { error } = await supabase.from('escala_feriados').upsert(input, { onConflict: 'data' });
  if (error) throw error;
}

export async function apagarFeriado(id: string): Promise<void> {
  const { error } = await supabase.from('escala_feriados').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- Afastamentos (férias, atestados)

export async function fetchAfastamentos(): Promise<Afastamento[]> {
  const rows = await fetchAllRows<AfastamentoRow>((from, to) => supabase.from('escala_afastamentos').select('*').order('data_inicio', { ascending: false }).range(from, to));
  return rows.map((r) => ({ id: r.id, funcionarioId: r.funcionario_id, tipo: r.tipo, dataInicio: r.data_inicio, dataFim: r.data_fim, observacao: r.observacao }));
}

export async function inserirAfastamento(input: { funcionarioId: string; tipo: TipoAfastamento; dataInicio: string; dataFim: string; observacao: string }): Promise<void> {
  const { error } = await supabase.from('escala_afastamentos').insert({
    funcionario_id: input.funcionarioId,
    tipo: input.tipo,
    data_inicio: input.dataInicio,
    data_fim: input.dataFim,
    observacao: input.observacao,
  });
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
export async function aplicarGeracao(input: { ano: number; mes: number; inicio: string; fim: string; folgas: { funcionarioId: string; data: string }[] }): Promise<void> {
  const del1 = await supabase.from('escala_folgas').delete().gte('data', input.inicio).lte('data', input.fim);
  if (del1.error) throw del1.error;
  const del2 = await supabase.from('escala_excecoes').delete().gte('data', input.inicio).lte('data', input.fim);
  if (del2.error) throw del2.error;
  for (let i = 0; i < input.folgas.length; i += 500) {
    const bloco = input.folgas.slice(i, i + 500).map((f) => ({ funcionario_id: f.funcionarioId, data: f.data }));
    const { error } = await supabase.from('escala_folgas').insert(bloco);
    if (error) throw error;
  }
  const { error } = await supabase.from('escala_geracoes').upsert({ ano: input.ano, mes: input.mes, gerado_em: new Date().toISOString() });
  if (error) throw error;
}
