import { fetchAllRows } from '@/lib/fetchAll';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';
import { PARAMETROS_PADRAO } from './calculations';
import type { EscalaParametros, Excecao, Funcionario } from './types';

type ParametrosRow = Database['public']['Tables']['escala_parametros']['Row'];
type FuncionarioRow = Database['public']['Tables']['escala_funcionarios']['Row'];
type ExcecaoRow = Database['public']['Tables']['escala_excecoes']['Row'];

function funcionarioFromRow(r: FuncionarioRow): Funcionario {
  return {
    id: r.id,
    nome: r.nome,
    cargo: r.cargo,
    setor: r.setor,
    folgas: r.folgas ?? [],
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
  setor: string;
  folgas: number[];
  horarioInicio: string | null;
  horarioFim: string | null;
}

function funcionarioParaRow(i: FuncionarioInput) {
  return {
    nome: i.nome,
    cargo: i.cargo,
    setor: i.setor,
    folgas: i.folgas,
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
  tipo: 'folga' | 'trabalho';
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
