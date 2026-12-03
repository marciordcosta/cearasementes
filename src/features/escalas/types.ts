export interface EscalaParametros {
  horasSemanais: number;
  diasTrabalhoSemana: number;
  pausaMinutos: number;
  horarioInicio: string;
  horarioFim: string;
  descansoMinimoHoras: number;
  folgasConsecutivas: boolean;
  /** Alerta se o funcionário trabalhar no domingo (0 desliga o alerta). */
  domingoFolgaMinimo: number;
  /** Dias da semana (0 = domingo ... 6 = sábado) em que a empresa não abre — todos folgam. */
  diasSemExpediente: number[];
  /** Dias da semana em que ninguém pode folgar — a conferência avisa se alguém folgar neles. */
  diasSemFolga: number[];
  /** Horário diferente em certos dias da semana (chave 0-6), ex.: sábado mais curto. Dia sem entrada usa o horário geral. */
  horariosDia: Record<number, { inicio: string; fim: string; pausaMinutos?: number }>;
}

export interface Setor {
  id: string;
  nome: string;
  /** Mínimo de pessoas trabalhando por dia no setor. */
  minimo: number;
  /** Máximo de pessoas trabalhando por dia (null = sem limite). */
  maximo: number | null;
  ordem: number;
}

export interface Funcionario {
  id: string;
  nome: string;
  cargo: string;
  setorId: string | null;
  /** Dias da semana de folga fixa (0 = domingo ... 6 = sábado). */
  folgas: number[];
  /** Folga travada: o gerador automático (próxima etapa) nunca mexe nas folgas dele. */
  folgaTravada: boolean;
  /** null = usa o horário geral das regras. */
  horarioInicio: string | null;
  horarioFim: string | null;
  ativo: boolean;
  ordem: number;
}

export interface Excecao {
  id: string;
  funcionarioId: string;
  /** yyyy-mm-dd */
  data: string;
  tipo: 'folga' | 'trabalho' | 'falta';
  horarioInicio: string | null;
  horarioFim: string | null;
  observacao: string;
}

export type TratamentoFeriado = 'fechado' | 'trabalha' | 'compensatoria';

/** Decisão salva sobre um feriado (cadastrado à mão, ou o tratamento escolhido pra um nacional). */
export interface FeriadoSalvo {
  id: string;
  data: string;
  nome: string;
  tratamento: TratamentoFeriado;
  local: boolean;
}

export interface FeriadoDoMes {
  data: string;
  nome: string;
  origem: 'nacional' | 'facultativo' | 'local';
  tratamento: TratamentoFeriado;
  /** Só existe quando já há uma linha salva no banco (cadastro local ou tratamento alterado). */
  idSalvo: string | null;
}

export type TipoAfastamento = 'ferias' | 'atestado' | 'outro';

export interface Afastamento {
  id: string;
  funcionarioId: string;
  tipo: TipoAfastamento;
  dataInicio: string;
  dataFim: string;
  observacao: string;
}

export interface ContextoEscala {
  parametros: EscalaParametros;
  excecoes: Excecao[];
  feriados: FeriadoSalvo[];
  afastamentos: Afastamento[];
  /** Folgas geradas automaticamente: chave `funcionarioId|yyyy-mm-dd`. */
  folgasGeradas: Set<string>;
  /** Meses já gerados: chave `yyyy-mm` (mes 1-12), pelo mês da QUINTA-feira de cada semana. */
  mesesGerados: Set<string>;
}

export type StatusDia = 'trabalho' | 'folga' | 'fechado' | 'feriado' | 'afastamento' | 'sem_escala' | 'falta';

export interface DiaEscala {
  data: string;
  diaSemana: number;
  status: StatusDia;
  trabalha: boolean;
  inicio: string | null;
  fim: string | null;
  /** Horas líquidas do dia (já descontada a pausa). */
  horas: number;
  excecao: Excecao | null;
  /** Nome do feriado, quando a data é feriado (mesmo que a pessoa trabalhe). */
  feriado: string | null;
  /** Trabalhando num feriado marcado como compensatório. */
  compensatoria: boolean;
  afastamento: TipoAfastamento | null;
}
