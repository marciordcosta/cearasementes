/**
 * Mesma interface de apiBanco.ts, gravando no localStorage (modo rascunho). Na primeira leitura copia o que
 * existe no banco real — só leitura; nada do rascunho volta pra lá.
 */
import { supabase } from '@/lib/supabase';
import * as banco from './apiBanco';
import type { ExcecaoInput, FuncionarioInput, PontoInput, SolicitacaoInput } from './apiBanco';
import { PARAMETROS_PADRAO } from './calculations';
import { dadosDeExemplo } from './exemplo';
import type { Adiantamento, Afastamento, Anexo, Quitacao, EscalaParametros, Excecao, FeriadoSalvo, Funcionario, Intervalo, Justificativa, MesFechado, Registro, RegistroPonto, Salario, Setor, Solicitacao, StatusSolicitacao, TipoAfastamento } from './types';

export interface Rascunho {
  parametros: EscalaParametros;
  funcionarios: Funcionario[];
  excecoes: Excecao[];
  setores: Setor[];
  feriados: FeriadoSalvo[];
  afastamentos: Afastamento[];
  folgas: { funcionarioId: string; data: string }[];
  geracoes: { ano: number; mes: number; geradoEm: string }[];
  solicitacoes: Solicitacao[];
  historico: Registro[];
  pontos: RegistroPonto[];
  justificativas: Justificativa[];
  intervalos: Intervalo[];
  salarios: Salario[];
  quitacoes: Quitacao[];
  fechamentos?: MesFechado[];
  adiantamentos: Adiantamento[];
}

const CHAVE = 'escalas.rascunho.v1';
const novoId = () => crypto.randomUUID();

function vazio(): Rascunho {
  return { parametros: PARAMETROS_PADRAO, funcionarios: [], excecoes: [], setores: [], feriados: [], afastamentos: [], folgas: [], geracoes: [], solicitacoes: [], historico: [], pontos: [], justificativas: [], intervalos: [], salarios: [], quitacoes: [], adiantamentos: [] };
}

/** Copia o banco real. Tabela que ainda não existe (SQL não rodado) fica vazia; erro de verdade (sem rede/login) sobe. */
async function copiarDoBanco(): Promise<Rascunho> {
  // Prévia sem login: o banco não responde, então começa com a equipe de exemplo.
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { ...vazio(), ...dadosDeExemplo() };

  const parametros = await banco.fetchEscalaParametros();
  const funcionarios = await banco.fetchFuncionarios();
  const ouVazio = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
  const [excecoes, setores, feriados, afastamentos, folgas, geracoes, solicitacoes, historico, pontos, justificativas, intervalos, salarios, quitacoes, adiantamentos] = await Promise.all([
    ouVazio(banco.fetchExcecoes()),
    ouVazio(banco.fetchSetores()),
    ouVazio(banco.fetchFeriadosSalvos()),
    ouVazio(banco.fetchAfastamentos()),
    ouVazio(banco.fetchFolgasGeradas()),
    ouVazio(banco.fetchGeracoes()),
    ouVazio(banco.fetchSolicitacoes()),
    ouVazio(banco.fetchHistorico()),
    ouVazio(banco.fetchPontos()),
    ouVazio(banco.fetchJustificativas()),
    ouVazio(banco.fetchIntervalos()),
    ouVazio(banco.fetchSalarios()),
    ouVazio(banco.fetchQuitacoes()),
    ouVazio(banco.fetchAdiantamentos()),
  ]);
  return { parametros, funcionarios, excecoes, setores, feriados, afastamentos, folgas, geracoes, solicitacoes, historico, pontos, justificativas, intervalos, salarios, quitacoes, adiantamentos };
}

let carga: Promise<Rascunho> | null = null;

function ler(): Promise<Rascunho> {
  const salvo = localStorage.getItem(CHAVE);
  if (salvo) {
    const r = { ...vazio(), ...(JSON.parse(salvo) as Partial<Rascunho>) };
    // Rascunhos criados antes de um campo novo recebem o padrão.
    return Promise.resolve({
      ...r,
      parametros: { ...PARAMETROS_PADRAO, ...r.parametros, diasTrabalhoSemana: PARAMETROS_PADRAO.diasTrabalhoSemana, maxFolgasSemana: PARAMETROS_PADRAO.maxFolgasSemana },
      funcionarios: r.funcionarios.map((f) => ({ ...f, calculaPonto: f.calculaPonto ?? true, telefone: f.telefone ?? '' })),
      solicitacoes: r.solicitacoes.map((s) => ({ ...s, horas: s.horas ?? null })),
    });
  }
  // Várias consultas chegam juntas na primeira abertura: todas esperam a mesma cópia.
  carga ??= copiarDoBanco()
    .then((r) => {
      gravar(r);
      return r;
    })
    .finally(() => {
      carga = null;
    });
  return carga;
}

function gravar(r: Rascunho) {
  localStorage.setItem(CHAVE, JSON.stringify(r));
}

async function alterar(mudar: (r: Rascunho) => void): Promise<void> {
  const r = await ler();
  mudar(r);
  gravar(r);
}

/** Joga o rascunho fora; a próxima leitura copia o banco de novo. */
export function descartarRascunho(): void {
  localStorage.removeItem(CHAVE);
  indexedDB.deleteDatabase(BANCO_DE_ANEXOS);
}

// Os arquivos do rascunho não cabem no localStorage: ficam no IndexedDB do navegador.
const BANCO_DE_ANEXOS = 'escalas.rascunho.anexos';

async function nosAnexos<T>(modo: IDBTransactionMode, pedir: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, erro) => {
    const abrir = indexedDB.open(BANCO_DE_ANEXOS, 1);
    abrir.onupgradeneeded = () => void abrir.result.createObjectStore('arquivos');
    abrir.onsuccess = () => ok(abrir.result);
    abrir.onerror = () => erro(abrir.error);
  });
  try {
    return await new Promise<T>((ok, erro) => {
      const transacao = db.transaction('arquivos', modo);
      const pedido = pedir(transacao.objectStore('arquivos'));
      transacao.oncomplete = () => ok(pedido.result);
      transacao.onerror = () => erro(transacao.error);
    });
  } finally {
    db.close();
  }
}

export async function enviarAnexo(arquivo: File): Promise<Anexo> {
  const caminho = novoId();
  await nosAnexos('readwrite', (s) => s.put(arquivo, caminho));
  return { nome: arquivo.name, caminho };
}

export async function urlDoAnexo(caminho: string): Promise<string> {
  const arquivo = await nosAnexos<Blob | undefined>('readonly', (s) => s.get(caminho));
  // Anexo copiado do banco real: só leitura.
  return arquivo ? URL.createObjectURL(arquivo) : banco.urlDoAnexo(caminho);
}

export const apagarAnexo = async (caminho: string) => void (await nosAnexos('readwrite', (s) => s.delete(caminho)));

/** Enche o rascunho com uma equipe fictícia, pra experimentar sem cadastrar nada. */
export function carregarExemplo(): void {
  gravar({ ...vazio(), ...dadosDeExemplo() });
}

const porOrdem = <T extends { ordem: number; nome: string }>(a: T, b: T) => a.ordem - b.ordem || a.nome.localeCompare(b.nome);

export const fetchEscalaParametros = async () => (await ler()).parametros;
export const salvarEscalaParametros = (p: EscalaParametros) => alterar((r) => void (r.parametros = p));

export const fetchFuncionarios = async () => [...(await ler()).funcionarios].sort(porOrdem);
export const inserirFuncionario = async (input: FuncionarioInput, ordem: number) => {
  const id = novoId();
  await alterar((r) => void r.funcionarios.push({ ...input, id, ativo: true, ordem }));
  return id;
};
export const atualizarFuncionario = (id: string, input: FuncionarioInput) => alterar((r) => void (r.funcionarios = r.funcionarios.map((f) => (f.id === id ? { ...f, ...input } : f))));
export const alternarBancoDoFuncionario = (id: string, calcula: boolean) => alterar((r) => void (r.funcionarios = r.funcionarios.map((f) => (f.id === id ? { ...f, calculaPonto: calcula } : f))));
export const alternarFuncionarioAtivo = (id: string, ativo: boolean) => alterar((r) => void (r.funcionarios = r.funcionarios.map((f) => (f.id === id ? { ...f, ativo } : f))));
export const apagarFuncionario = (id: string) =>
  alterar((r) => {
    r.funcionarios = r.funcionarios.filter((f) => f.id !== id);
    r.excecoes = r.excecoes.filter((e) => e.funcionarioId !== id);
    r.folgas = r.folgas.filter((e) => e.funcionarioId !== id);
    r.afastamentos = r.afastamentos.filter((e) => e.funcionarioId !== id);
    r.solicitacoes = r.solicitacoes.filter((s) => s.funcionarioId !== id && s.colegaId !== id);
    r.pontos = r.pontos.filter((x) => x.funcionarioId !== id);
    r.justificativas = r.justificativas.filter((x) => x.funcionarioId !== id);
    r.intervalos = r.intervalos.filter((x) => x.funcionarioId !== id);
    r.salarios = r.salarios.filter((x) => x.funcionarioId !== id);
    r.quitacoes = r.quitacoes.filter((x) => x.funcionarioId !== id);
    r.adiantamentos = r.adiantamentos.filter((x) => x.funcionarioId !== id);
  });

export const fetchExcecoes = async () => (await ler()).excecoes;
export const salvarExcecao = (i: ExcecaoInput) =>
  alterar((r) => {
    const atual = r.excecoes.find((e) => e.funcionarioId === i.funcionarioId && e.data === i.data);
    r.excecoes = [...r.excecoes.filter((e) => e !== atual), { ...i, id: atual?.id ?? novoId() }];
  });
export const apagarExcecao = (id: string) => alterar((r) => void (r.excecoes = r.excecoes.filter((e) => e.id !== id)));

export const fetchSetores = async () => [...(await ler()).setores].sort(porOrdem);
export const inserirSetor = (nome: string, ordem: number) => alterar((r) => void r.setores.push({ id: novoId(), nome, ordem, diasFolga: [], horarios: null, calculaPonto: true }));
export const atualizarSetor = (id: string, campos: banco.SetorCampos) => alterar((r) => void (r.setores = r.setores.map((s) => (s.id === id ? { ...s, ...campos } : s))));
export const apagarSetor = (id: string) =>
  alterar((r) => {
    r.setores = r.setores.filter((s) => s.id !== id);
    r.funcionarios = r.funcionarios.map((f) => (f.setorId === id ? { ...f, setorId: null } : f));
  });

export const fetchFeriadosSalvos = async () => (await ler()).feriados;
export const salvarFeriado = (i: banco.FeriadoInput) =>
  alterar((r) => {
    const atual = r.feriados.find((f) => f.data === i.data);
    r.feriados = [...r.feriados.filter((f) => f !== atual), { ...atual, ...i, id: atual?.id ?? novoId() }];
  });
export const apagarFeriado = (id: string) => alterar((r) => void (r.feriados = r.feriados.filter((f) => f.id !== id)));

export const fetchAfastamentos = async () => [...(await ler()).afastamentos].sort((a, b) => b.dataInicio.localeCompare(a.dataInicio));
export const inserirAfastamento = (i: { funcionarioId: string; tipo: TipoAfastamento; dataInicio: string; dataFim: string; observacao: string; anexo?: Anexo | null }) => alterar((r) => void r.afastamentos.push({ ...i, id: novoId() }));
export const definirAnexo = (id: string, anexo: Anexo | null) => alterar((r) => void (r.afastamentos = r.afastamentos.map((a) => (a.id === id ? { ...a, anexo } : a))));
export const apagarAfastamento = (id: string) => alterar((r) => void (r.afastamentos = r.afastamentos.filter((a) => a.id !== id)));

export const fetchFolgasGeradas = async () => (await ler()).folgas;
export const fetchGeracoes = async () => (await ler()).geracoes;
export const aplicarGeracao = (i: { ano: number; mes: number; inicio: string; fim: string; folgas: { funcionarioId: string; data: string }[]; manterAjustes?: boolean }) =>
  alterar((r) => {
    const fora = (data: string) => data < i.inicio || data > i.fim;
    r.folgas = [...r.folgas.filter((f) => fora(f.data)), ...i.folgas];
    if (!i.manterAjustes) r.excecoes = r.excecoes.filter((e) => fora(e.data));
    r.geracoes = [{ ano: i.ano, mes: i.mes, geradoEm: new Date().toISOString() }, ...r.geracoes.filter((g) => g.ano !== i.ano || g.mes !== i.mes)];
  });

export const fetchSolicitacoes = async () => (await ler()).solicitacoes;
export const inserirSolicitacao = (i: SolicitacaoInput) =>
  alterar((r) => {
    const agora = new Date().toISOString();
    const resolvida = i.status !== 'pendente';
    r.solicitacoes.unshift({ ...i, id: novoId(), resposta: '', criadoEm: agora, resolvidoPor: resolvida ? i.criadoPor : null, resolvidoEm: resolvida ? agora : null });
  });
export const resolverSolicitacao = (id: string, status: StatusSolicitacao, resposta: string, quem: string) =>
  alterar((r) => void (r.solicitacoes = r.solicitacoes.map((s) => (s.id === id ? { ...s, status, resposta, resolvidoPor: quem, resolvidoEm: new Date().toISOString() } : s))));

export const fetchHistorico = async () => (await ler()).historico;
export const registrarHistorico = (quem: string, acao: string) =>
  alterar((r) => {
    r.historico = [{ id: novoId(), quando: new Date().toISOString(), quem, acao }, ...r.historico].slice(0, 300);
  });

export const fetchPontos = async () => (await ler()).pontos;
export const salvarPonto = (i: PontoInput) =>
  alterar((r) => {
    const atual = r.pontos.find((x) => x.funcionarioId === i.funcionarioId && x.data === i.data);
    r.pontos = [...r.pontos.filter((x) => x !== atual), { ...i, id: atual?.id ?? novoId() }];
  });
export const apagarPonto = (id: string) => alterar((r) => void (r.pontos = r.pontos.filter((x) => x.id !== id)));
export const fetchJustificativas = async () => (await ler()).justificativas;
export const salvarJustificativa = (i: Justificativa) => alterar((r) => void (r.justificativas = [...r.justificativas.filter((x) => x.funcionarioId !== i.funcionarioId || x.data !== i.data), i]));
export const fetchIntervalos = async () => (await ler()).intervalos;
export const salvarIntervalo = (i: Intervalo) => alterar((r) => void (r.intervalos = [...r.intervalos.filter((x) => x.funcionarioId !== i.funcionarioId || x.data !== i.data), i]));
export const fetchQuitacoes = async () => (await ler()).quitacoes;
export const inserirQuitacao = (q: Omit<Quitacao, 'id' | 'quando'>) => alterar((r) => void r.quitacoes.push({ ...q, id: novoId(), quando: new Date().toISOString() }));
export const apagarQuitacao = (id: string) => alterar((r) => void (r.quitacoes = r.quitacoes.filter((q) => q.id !== id)));

export const fetchAdiantamentos = async () => (await ler()).adiantamentos;
export const inserirAdiantamento = (a: Omit<Adiantamento, 'id' | 'quando'>) => alterar((r) => void r.adiantamentos.push({ ...a, id: novoId(), quando: new Date().toISOString() }));
export const apagarAdiantamento = (id: string) => alterar((r) => void (r.adiantamentos = r.adiantamentos.filter((a) => a.id !== id)));

export const fetchSalarios = async () => (await ler()).salarios;
export const salvarSalario = (funcionarioId: string, valor: number | null, desde: string) =>
  alterar((r) => void (r.salarios = [...r.salarios.filter((x) => x.funcionarioId !== funcionarioId || (valor !== null && (x.desde ?? '2000-01') < desde)), ...(valor === null ? [] : [{ funcionarioId, valor, desde }])]));
export const fetchMesesFechados = async () => (await ler()).fechamentos ?? [];
export const fecharMeses = (linhas: MesFechado[], _quem: string) => alterar((r) => void (r.fechamentos = [...(r.fechamentos ?? []).filter((f) => !linhas.some((l) => l.mes === f.mes && l.funcionarioId === f.funcionarioId)), ...linhas]));
export const reabrirMes = (mes: string) => alterar((r) => void (r.fechamentos = (r.fechamentos ?? []).filter((f) => f.mes !== mes)));
