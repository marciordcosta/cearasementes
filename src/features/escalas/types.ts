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
}

export interface Funcionario {
  id: string;
  nome: string;
  cargo: string;
  setor: string;
  /** Dias da semana de folga fixa (0 = domingo ... 6 = sábado). */
  folgas: number[];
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
  tipo: 'folga' | 'trabalho';
  horarioInicio: string | null;
  horarioFim: string | null;
  observacao: string;
}

export interface DiaEscala {
  data: string;
  diaSemana: number;
  trabalha: boolean;
  inicio: string | null;
  fim: string | null;
  /** Horas líquidas do dia (já descontada a pausa). */
  horas: number;
  excecao: Excecao | null;
}
