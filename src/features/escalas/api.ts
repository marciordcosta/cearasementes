/** Ponto único de acesso aos dados de Escalas: banco real (apiBanco) ou rascunho local (apiLocal). */
import * as banco from './apiBanco';
import * as local from './apiLocal';
import { emRascunho } from './modo';

export type { ExcecaoInput, FuncionarioInput, PontoInput, SolicitacaoInput } from './apiBanco';

type Banco = typeof banco;

function escolher<K extends keyof Banco>(nome: K): Banco[K] {
  return ((...args: unknown[]) => {
    const alvo = (emRascunho() ? local : banco) as unknown as Record<string, (...a: unknown[]) => unknown>;
    return alvo[nome](...args);
  }) as unknown as Banco[K];
}

export const fetchEscalaParametros = escolher('fetchEscalaParametros');
export const salvarEscalaParametros = escolher('salvarEscalaParametros');
export const fetchFuncionarios = escolher('fetchFuncionarios');
export const inserirFuncionario = escolher('inserirFuncionario');
export const atualizarFuncionario = escolher('atualizarFuncionario');
export const alternarBancoDoFuncionario = escolher('alternarBancoDoFuncionario');
export const alternarFuncionarioAtivo = escolher('alternarFuncionarioAtivo');
export const apagarFuncionario = escolher('apagarFuncionario');
export const fetchExcecoes = escolher('fetchExcecoes');
export const salvarExcecao = escolher('salvarExcecao');
export const apagarExcecao = escolher('apagarExcecao');
export const fetchSetores = escolher('fetchSetores');
export const inserirSetor = escolher('inserirSetor');
export const atualizarSetor = escolher('atualizarSetor');
export const apagarSetor = escolher('apagarSetor');
export const fetchFeriadosSalvos = escolher('fetchFeriadosSalvos');
export const salvarFeriado = escolher('salvarFeriado');
export const apagarFeriado = escolher('apagarFeriado');
export const fetchAfastamentos = escolher('fetchAfastamentos');
export const inserirAfastamento = escolher('inserirAfastamento');
export const apagarAfastamento = escolher('apagarAfastamento');
export const definirAnexo = escolher('definirAnexo');
export const enviarAnexo = escolher('enviarAnexo');
export const urlDoAnexo = escolher('urlDoAnexo');
export const apagarAnexo = escolher('apagarAnexo');
export const fetchFolgasGeradas = escolher('fetchFolgasGeradas');
export const fetchGeracoes = escolher('fetchGeracoes');
export const aplicarGeracao = escolher('aplicarGeracao');
export const fetchSolicitacoes = escolher('fetchSolicitacoes');
export const inserirSolicitacao = escolher('inserirSolicitacao');
export const resolverSolicitacao = escolher('resolverSolicitacao');
export const fetchHistorico = escolher('fetchHistorico');
export const registrarHistorico = escolher('registrarHistorico');
export const fetchPontos = escolher('fetchPontos');
export const salvarPonto = escolher('salvarPonto');
export const apagarPonto = escolher('apagarPonto');
export const fetchJustificativas = escolher('fetchJustificativas');
export const salvarJustificativa = escolher('salvarJustificativa');
export const fetchIntervalos = escolher('fetchIntervalos');
export const salvarIntervalo = escolher('salvarIntervalo');
export const fetchSalarios = escolher('fetchSalarios');
export const fetchQuitacoes = escolher('fetchQuitacoes');
export const inserirQuitacao = escolher('inserirQuitacao');
export const apagarQuitacao = escolher('apagarQuitacao');
export const fetchAdiantamentos = escolher('fetchAdiantamentos');
export const inserirAdiantamento = escolher('inserirAdiantamento');
export const apagarAdiantamento = escolher('apagarAdiantamento');
export const salvarSalario = escolher('salvarSalario');
export const fetchMesesFechados = escolher('fetchMesesFechados');
export const fecharMeses = escolher('fecharMeses');
export const reabrirMes = escolher('reabrirMes');
