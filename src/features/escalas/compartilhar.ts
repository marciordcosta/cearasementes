/** Escala da semana pra mandar no WhatsApp (imagem ou texto) ou imprimir no mural (PDF). */
import { diaDoFuncionario, diasDaSemana, NOMES_DIA, NOMES_DIA_CURTO, paraISO } from './calculations';
import type { ContextoEscala, DiaEscala, Funcionario, Setor } from './types';

const ROTULO_AFASTAMENTO = { ferias: 'Férias', atestado: 'Atestado', outro: 'Afastado' };

export function rotuloDoDia(d: DiaEscala): string {
  if (d.trabalha) return `${d.inicio}–${d.fim}`;
  if (d.status === 'folga') return 'Folga';
  if (d.status === 'falta') return 'Falta';
  if (d.status === 'afastamento') return ROTULO_AFASTAMENTO[d.afastamento ?? 'outro'];
  if (d.status === 'feriado') return 'Feriado';
  if (d.status === 'fechado') return 'Fechado';
  return '—';
}

export function agruparPorSetor(funcionarios: Funcionario[], setores: Setor[]): { setor: Setor | null; membros: Funcionario[] }[] {
  const grupos = [...setores, null].map((setor) => ({ setor, membros: funcionarios.filter((f) => (setor ? f.setorId === setor.id : !setores.some((s) => s.id === f.setorId))) }));
  return grupos.filter((g) => g.membros.length > 0);
}

const curta = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Dias que aparecem: esconde os que ninguém trabalha nem folga (ex.: domingo fechado). */
function diasVisiveis(segunda: Date, funcionarios: Funcionario[], ctx: ContextoEscala): Date[] {
  return diasDaSemana(segunda).filter((d) => funcionarios.some((f) => diaDoFuncionario(f, d, ctx).status !== 'fechado'));
}

function desenhar(segunda: Date, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): HTMLCanvasElement {
  const dias = diasVisiveis(segunda, funcionarios, ctx);
  const grupos = agruparPorSetor(funcionarios, setores);
  const [nomeW, diaW, linhaH, grupoH, topo, margem] = [220, 118, 40, 30, 108, 24];
  const largura = margem * 2 + nomeW + diaW * dias.length;
  const altura = topo + grupos.reduce((s, g) => s + grupoH + g.membros.length * linhaH, 0) + margem;
  const canvas = document.createElement('canvas');
  canvas.width = largura * 2;
  canvas.height = altura * 2;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  const texto = (t: string, x: number, y: number, cor: string, fonte = '13px Arial', centro = false) => {
    c.fillStyle = cor;
    c.font = fonte;
    c.textAlign = centro ? 'center' : 'left';
    c.fillText(t, x, y);
  };
  const caixa = (x: number, y: number, w: number, h: number, cor: string) => {
    c.fillStyle = cor;
    c.fillRect(x, y, w, h);
  };

  caixa(0, 0, largura, altura, '#ffffff');
  caixa(0, 0, largura, 56, '#10233f');
  texto(`Escala — semana de ${curta(segunda)} a ${curta(diasDaSemana(segunda)[6])}`, margem, 35, '#ffffff', 'bold 18px Arial');
  dias.forEach((d, i) => {
    const x = margem + nomeW + diaW * i + diaW / 2;
    texto(NOMES_DIA[d.getDay()], x, 80, '#1a2233', 'bold 13px Arial', true);
    texto(curta(d), x, 97, '#67718a', '12px Arial', true);
  });

  let y = topo;
  for (const g of grupos) {
    caixa(margem, y, largura - margem * 2, grupoH - 4, '#e2e6ed');
    texto(g.setor?.nome ?? 'Sem setor', margem + 8, y + 18, '#1a2233', 'bold 13px Arial');
    y += grupoH;
    for (const f of g.membros) {
      texto(f.nome, margem + 8, y + 25, '#1a2233', 'bold 13px Arial');
      dias.forEach((d, i) => {
        const dia = diaDoFuncionario(f, d, ctx);
        const [fundo, cor] = dia.trabalha ? ['#e3f4ed', '#0b6e52'] : dia.status === 'folga' ? ['#d6e4ff', '#173f8a'] : ['#f1f3f7', '#67718a'];
        const x = margem + nomeW + diaW * i;
        caixa(x + 3, y + 4, diaW - 6, linhaH - 8, fundo);
        texto(rotuloDoDia(dia), x + diaW / 2, y + 25, cor, 'bold 12px Arial', true);
      });
      y += linhaH;
      caixa(margem, y, largura - margem * 2, 1, '#e2e6ed');
    }
  }
  return canvas;
}

const nomeArquivo = (segunda: Date, ext: string) => `escala-${paraISO(segunda)}.${ext}`;

export function baixarImagem(segunda: Date, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): void {
  const link = document.createElement('a');
  link.href = desenhar(segunda, funcionarios, setores, ctx).toDataURL('image/png');
  link.download = nomeArquivo(segunda, 'png');
  link.click();
}

export async function baixarPdf(segunda: Date, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): Promise<void> {
  const canvas = desenhar(segunda, funcionarios, setores, ctx);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const escala = Math.min(281 / canvas.width, 194 / canvas.height);
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 8, canvas.width * escala, canvas.height * escala);
  pdf.save(nomeArquivo(segunda, 'pdf'));
}

/** Texto formatado pra colar no WhatsApp (asteriscos = negrito lá). */
export function textoDaSemana(segunda: Date, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): string {
  const dias = diasVisiveis(segunda, funcionarios, ctx);
  const linhas = [`*Escala — ${curta(segunda)} a ${curta(diasDaSemana(segunda)[6])}*`];
  for (const g of agruparPorSetor(funcionarios, setores)) {
    linhas.push('', `*${g.setor?.nome ?? 'Sem setor'}*`);
    for (const f of g.membros) {
      const fora = dias.map((d) => ({ d, dia: diaDoFuncionario(f, d, ctx) })).filter(({ dia }) => !dia.trabalha);
      const resumo = fora.length ? fora.map(({ d, dia }) => `${rotuloDoDia(dia)} ${NOMES_DIA_CURTO[d.getDay()]} ${curta(d)}`).join(', ') : 'trabalha todos os dias';
      linhas.push(`• ${f.nome}: ${resumo}`);
    }
  }
  return linhas.join('\n');
}
