/** Equipe fictícia pro modo rascunho. */
import { PARAMETROS_PADRAO } from './calculations';
import type { Funcionario, Setor } from './types';

export function dadosDeExemplo() {
  const setores: Setor[] = [
    { id: 'ex-vendas', nome: 'Vendas', minimo: 2, ordem: 0, diasFolga: [], horarioInicio: null, horarioFim: null, calculaPonto: true },
    { id: 'ex-estoque', nome: 'Estoque', minimo: 1, ordem: 1, diasFolga: [], horarioInicio: null, horarioFim: null, calculaPonto: true },
  ];
  const pessoa = (id: string, nome: string, cargo: string, setorId: string, ordem: number): Funcionario => ({
    id,
    nome,
    cargo,
    setorId,
    ordem,
    folgas: [],
    folgaTravada: false,
    horarioInicio: null,
    horarioFim: null,
    ativo: true,
    calculaPonto: true,
    telefone: '',
  });
  return {
    parametros: {
      ...PARAMETROS_PADRAO,
      horasSemanais: 42,
      horarioInicio: '07:40',
      horarioFim: '17:00',
      horariosDia: { 6: { inicio: '07:40', fim: '12:00', pausaMinutos: 0 } },
    },
    setores,
    // Valores fictícios.
    salarios: [1, 2, 3, 4, 5].map((n) => ({ funcionarioId: `ex-${n}`, valor: 2100 })),
    funcionarios: [
      pessoa('ex-1', 'Ana Exemplo', 'Vendedora', 'ex-vendas', 0),
      pessoa('ex-2', 'Bruno Exemplo', 'Vendedor', 'ex-vendas', 1),
      pessoa('ex-3', 'Carla Exemplo', 'Caixa', 'ex-vendas', 2),
      pessoa('ex-4', 'Diego Exemplo', 'Estoquista', 'ex-estoque', 3),
      pessoa('ex-5', 'Elisa Exemplo', 'Estoquista', 'ex-estoque', 4),
    ],
  };
}
