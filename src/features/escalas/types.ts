export interface EscalaParametros {
  horasSemanais: number;
  /** Ligado: o que passa das horas em cada semana vai pro banco. Desligado: só o que a média das semanas do mês passar. */
  bancoSemanal: boolean;
  diasTrabalhoSemana: number;
  pausaMinutos: number;
  horarioInicio: string;
  horarioFim: string;
  descansoMinimoHoras: number;
  /** Máximo de folgas numa semana (fixo em 2 no 5x2: compensar entre semanas exigiria acordo coletivo). */
  maxFolgasSemana: number;
  /** Dias da semana (0 = domingo ... 6 = sábado) em que a empresa não abre — todos folgam. */
  diasSemExpediente: number[];
  /** Horário diferente em certos dias da semana (chave 0-6), ex.: sábado mais curto. Dia sem entrada usa o horário geral. */
  horariosDia: Record<number, { inicio: string; fim: string; pausaMinutos?: number }>;
  /** Alerta quando a jornada líquida de um dia passa disso (0 desliga). */
  maxHorasDia: number;
  /** Máximo de dias trabalhados em sequência, sem folga (0 desliga). */
  maxDiasSeguidos: number;
  /** Divisor do salário mensal pra achar o valor da hora. */
  divisorHoras: number;
  /** Adicional (%) da hora extra comum e de domingo/feriado. */
  adicionalExtra: number;
  adicionalDomingo: number;
  /** Mudanças programadas desses três valores: valem do mês indicado em diante, sem recalcular os anteriores. */
  mudancasHora: MudancaHora[];
}

export interface MudancaHora {
  /** `yyyy-mm` */
  desde: string;
  divisorHoras: number;
  adicionalExtra: number;
  adicionalDomingo: number;
}

export interface Turno {
  inicio: string;
  fim: string;
  pausaMinutos: number;
}

/** Horário por bloco da semana. Sábado/domingo nulos: sem horário nesse dia. */
export interface Horarios {
  semana: Turno;
  sabado: Turno | null;
  domingo: Turno | null;
}

export interface Setor {
  id: string;
  nome: string;
  ordem: number;
  /** Dias da semana (0 = domingo) em que o sorteio pode dar folga ao setor. Vazio = qualquer dia aberto. */
  diasFolga: number[];
  /** Horário próprio do setor; null = o padrão. */
  horarios: Horarios | null;
  /** Calcula banco de horas, desconto e folga compensatória. Desligado: as horas só ficam registradas. */
  calculaPonto: boolean;
}

export type Nivel = 'senior' | 'padrao' | 'junior';

export interface Funcionario {
  /** Sem o SQL 0111 e para os colegas de um usuário vem como padrão. */
  nivel?: Nivel;
  /** `yyyy-mm-dd` do cadastro: semanas de antes dele não contam pro limite. */
  criadoEm?: string;
  id: string;
  nome: string;
  cargo: string;
  setorId: string | null;
  /** Dias da semana de folga fixa (0 = domingo ... 6 = sábado). */
  folgas: number[];
  /** Folga travada: o gerador automático (próxima etapa) nunca mexe nas folgas dele. */
  folgaTravada: boolean;
  /** Vem do setor (ver `comSetor`); null = o horário padrão. Não é gravado no funcionário. */
  horarios?: Horarios | null;
  ativo: boolean;
  ordem: number;
  /** Setor e cadastro juntos (ver `comSetor`). Ligado: o ponto gera hora extra, desconto e folga compensatória. */
  calculaPonto: boolean;
  /** A marcação do próprio cadastro, sem a do setor. */
  bancoNoCadastro?: boolean;
  /** Só na tela de um funcionário, para os colegas: mostra "Escala" no lugar dos horários. Não é gravado. */
  semHorario?: boolean;
  /** Celular com DDD, pro botão do WhatsApp (vazio = sem botão). */
  telefone: string;
}

export interface Excecao {
  id: string;
  funcionarioId: string;
  /** yyyy-mm-dd */
  data: string;
  /** `extra`: dia de descanso que virou dia de trabalho; tudo nele é hora extra. */
  tipo: 'folga' | 'trabalho' | 'falta' | 'extra';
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
  /** Folga coletiva dada pela empresa (tratamento 'fechado'): é o descanso da semana e não é feriado. */
  coletiva?: boolean;
  /** Quando foi marcada: folga sorteada antes disso na semana já aconteceu e continua. */
  criadoEm?: string;
  /** Horário só desse dia, pra quando se trabalha no feriado; sem ele vale o horário de sempre. */
  horarioInicio?: string | null;
  horarioFim?: string | null;
  pausaMinutos?: number | null;
}

export interface FeriadoDoMes {
  data: string;
  nome: string;
  origem: 'nacional' | 'facultativo' | 'local';
  tratamento: TratamentoFeriado;
  /** Dia facultativo (normal, salvo folga geral): o do calendário, ou o que foi escolhido na agenda. */
  facultativo: boolean;
  /** Só existe quando já há uma linha salva no banco (cadastro local ou tratamento alterado). */
  idSalvo: string | null;
  coletiva?: boolean;
  horarioInicio?: string | null;
  horarioFim?: string | null;
  pausaMinutos?: number | null;
}

export type TipoAfastamento = 'ferias' | 'atestado' | 'outro';

export interface Afastamento {
  id: string;
  funcionarioId: string;
  tipo: TipoAfastamento;
  dataInicio: string;
  dataFim: string;
  observacao: string;
  /** Foto ou PDF do atestado. */
  anexo?: Anexo | null;
}

export interface Anexo {
  nome: string;
  caminho: string;
}

export interface ContextoEscala {
  /** Meses fechados: chave `funcionarioId|yyyy-mm`, com a apuração de cada dia guardada. */
  fechados?: Map<string, Record<string, import('./ponto').Apuracao>>;
  /** Todos os funcionários e setores, para conferir a presença de sênior no dia. */
  equipe?: { funcionarios: Funcionario[]; setores: Setor[] };
  parametros: EscalaParametros;
  excecoes: Excecao[];
  feriados: FeriadoSalvo[];
  afastamentos: Afastamento[];
  /** Folgas geradas automaticamente: chave `funcionarioId|yyyy-mm-dd`. */
  folgasGeradas: Set<string>;
  /** Meses já gerados: chave `yyyy-mm` (mes 1-12), pelo mês da QUINTA-feira de cada semana. */
  mesesGerados: Set<string>;
  /** Folgas compensatórias aprovadas (folga EXTRA, usa saldo): chave `funcionarioId|yyyy-mm-dd`. */
  folgasCompensatorias: Set<string>;
  /** Pedidos de folga aprovados que o sorteio deve atender: chave `funcionarioId|yyyy-mm-dd`. */
  folgasPedidas: Set<string>;
  /** Horários lançados: chave `funcionarioId|yyyy-mm-dd`. */
  pontos: Map<string, RegistroPonto>;
  /** Texto da justificativa, mesma chave. */
  justificativas: Map<string, string>;
  /** Cronômetro do intervalo, mesma chave. */
  intervalos: Map<string, Intervalo>;
  /** Só o administrador recebe. */
  adiantamentos?: Adiantamento[];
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
  /** Trabalho num dia que era de descanso: conta como hora extra, fora da jornada da escala. */
  extra: boolean;
  compensatoria: boolean;
  afastamento: TipoAfastamento | null;
}

export type TipoSolicitacao = 'troca' | 'folga';
export type StatusSolicitacao = 'pendente' | 'aprovada' | 'recusada' | 'cancelada';

/** Pedido feito na tela da escala, que o administrador aprova ou recusa. */
export interface Solicitacao {
  id: string;
  tipo: TipoSolicitacao;
  status: StatusSolicitacao;
  funcionarioId: string;
  /** Só na troca: o colega do mesmo setor. */
  colegaId: string | null;
  /** Troca: a folga do funcionário que passa pro colega. Folga: o dia pedido. */
  dataA: string;
  /** Só na troca: a folga do colega que passa pro funcionário. */
  dataB: string | null;
  /** Só na folga: usa o saldo de compensatórias (não precisa repor). */
  compensatoria: boolean;
  /** Folga compensatória trocada por horas extras: quantas horas ela consome (null = não é por horas). */
  horas: number | null;
  motivo: string;
  resposta: string;
  criadoPor: string;
  criadoEm: string;
  resolvidoPor: string | null;
  resolvidoEm: string | null;
}

export interface Registro {
  id: string;
  quando: string;
  quem: string;
  acao: string;
}

/** Saída não programada no meio do expediente. */
export interface SaidaAvulsa {
  inicio: string;
  fim: string;
  motivo: string;
}

/** Horário real de um dia, lançado pelo administrador. */
export interface RegistroPonto {
  id: string;
  funcionarioId: string;
  data: string;
  entrada: string | null;
  saida: string | null;
  pausaMinutos: number;
  saidas: SaidaAvulsa[];
  /** Atraso/saída/falta aceitos: não descontam. */
  abonado: boolean;
  observacao: string;
}

/** Explicação do funcionário sobre o dia (atraso, saída). */
export interface Justificativa {
  funcionarioId: string;
  data: string;
  texto: string;
}

/** Pagamento ou desconto do saldo, total ou parcial. */
export interface Adiantamento {
  id: string;
  funcionarioId: string;
  /** Dia em que o dinheiro foi dado. */
  data: string;
  valor: number;
  parcelas: number;
  periodo: 'mensal' | 'quinzenal';
  /** Data do primeiro desconto. */
  primeira: string;
  observacao: string;
  quem: string;
  quando: string;
}

export interface Quitacao {
  id: string;
  funcionarioId: string;
  /** `yyyy-mm` do fechamento. */
  mes: string;
  /** Reais: positivo = pago ao funcionário; negativo = descontado. */
  valor: number;
  /** O que consumiu do saldo: horas e dias de salário. */
  extra: number;
  cheio: number;
  debito: number;
  diarias: number;
  /** Quanto de adiantamento (R$) saiu do saldo. */
  reais?: number;
  quem: string;
  quando: string;
}

/** Visível só pro administrador. */
export interface Salario {
  funcionarioId: string;
  valor: number;
  /** Mês (yyyy-mm) a partir do qual o valor vale. */
  desde: string;
}

/** Intervalo (almoço) marcado no cronômetro: um dia pode ter vários períodos. */
export interface Intervalo {
  funcionarioId: string;
  data: string;
  /** Instantes ISO; `fim` null = em andamento. */
  periodos: { inicio: string; fim: string | null }[];
}

/** Mês fechado de um funcionário. */
export interface MesFechado {
  funcionarioId: string;
  /** `yyyy-mm` */
  mes: string;
  dias: Record<string, import('./ponto').Apuracao>;
}
