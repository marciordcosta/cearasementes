/** Escala da semana ou do mês pra mandar no WhatsApp (imagem ou texto) ou imprimir no mural (PDF). */
import { diaDoFuncionario, diasDaSemana, NOMES_DIA, NOMES_DIA_CURTO, ORDEM_DIAS, paraISO, segundaDaSemana, somarDias } from './calculations';
import { apurarDia, formatarSaldo } from './ponto';
import type { ContextoEscala, DiaEscala, Funcionario, Setor } from './types';

const ROTULO_AFASTAMENTO = { ferias: 'Férias', atestado: 'Atestado', outro: 'Afastado' };

export function rotuloDoDia(d: DiaEscala, semHorario = false): string {
  if (d.extra) return 'Extra';
  if (d.trabalha) return semHorario ? 'Trabalha' : `${d.inicio}–${d.fim}`;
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

const AZUL_ESCURO = '#10233f';
/** Caixa do número do dia sobre o azul escuro: o mesmo azul translúcido da tela. */
const CAIXA_DO_DIA = 'rgba(143, 186, 255, 0.35)';

function tela(largura: number, altura: number) {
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
  const caixa = (x: number, y: number, w: number, h: number, cor: string, raio = 0) => {
    c.fillStyle = cor;
    c.beginPath();
    c.roundRect(x, y, w, h, raio);
    c.fill();
  };
  caixa(0, 0, largura, altura, '#ffffff');
  return { canvas, c, texto, caixa };
}

function desenharSemana(segunda: Date, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): HTMLCanvasElement {
  const dias = diasVisiveis(segunda, funcionarios, ctx);
  const grupos = agruparPorSetor(funcionarios, setores);
  const [nomeW, diaW, linhaH, grupoH, topo, margem] = [220, 118, 40, 30, 108, 24];
  const largura = margem * 2 + nomeW + diaW * dias.length;
  const altura = topo + grupos.reduce((s, g) => s + grupoH + g.membros.length * linhaH, 0) + margem;
  const { canvas, texto, caixa } = tela(largura, altura);

  caixa(0, 0, largura, 104, AZUL_ESCURO);
  texto(`Escala — semana de ${curta(segunda)} a ${curta(diasDaSemana(segunda)[6])}`, margem, 35, '#ffffff', 'bold 18px Arial');
  dias.forEach((d, i) => {
    const x = margem + nomeW + diaW * i + diaW / 2;
    texto(NOMES_DIA[d.getDay()], x, 68, '#ffffff', 'bold 13px Arial', true);
    caixa(x - 26, 76, 52, 21, CAIXA_DO_DIA, 6);
    texto(curta(d), x, 91, '#ffffff', 'bold 12px Arial', true);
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
        texto(rotuloDoDia(dia, f.semHorario), x + diaW / 2, y + 25, cor, 'bold 12px Arial', true);
      });
      y += linhaH;
      caixa(margem, y, largura - margem * 2, 1, '#e2e6ed');
    }
  }
  return canvas;
}

/** Semanas completas (segunda a domingo) que cobrem o mês. */
function semanasNaGrade(ano: number, mes0: number): Date[][] {
  const semanas: Date[][] = [];
  for (let s = segundaDaSemana(new Date(ano, mes0, 1)); s <= new Date(ano, mes0 + 1, 0); s = somarDias(s, 7)) semanas.push(diasDaSemana(s));
  return semanas;
}

const nomeDoMes = (ano: number, mes0: number) => new Date(ano, mes0, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

function marcaNoMes(d: DiaEscala): { letra: string; fundo: string | null; cor: string } {
  if (d.status === 'folga' || d.status === 'fechado') return { letra: '', fundo: '#2563eb', cor: '#ffffff' };
  if (d.status === 'falta') return { letra: 'X', fundo: '#c24444', cor: '#ffffff' };
  if (d.status === 'afastamento') return d.afastamento === 'ferias' ? { letra: 'Fé', fundo: '#cdeff2', cor: '#0b5e68' } : { letra: 'At', fundo: '#ede0ff', cor: '#5b2a9e' };
  if (d.trabalha || d.status === 'sem_escala') return { letra: '', fundo: null, cor: '' };
  return { letra: '–', fundo: null, cor: '#67718a' };
}

/** O mês no formato da tela: uma linha por pessoa, semanas separadas por uma linha grossa. */
function desenharMes(ano: number, mes0: number, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): HTMLCanvasElement {
  const semanas = semanasNaGrade(ano, mes0);
  const grupos = agruparPorSetor(funcionarios, setores);
  const pessoas = grupos.flatMap((g) => g.membros);
  const [nomeW, diaW, linhaH, topo, margem] = [190, 30, 30, 106, 24];
  const semanaW = diaW * 7;
  const largura = margem * 2 + nomeW + semanaW * semanas.length;
  const base = topo + linhaH * pessoas.length;
  const { canvas, c, texto, caixa } = tela(largura, base + 40);

  caixa(0, 0, largura, 48, AZUL_ESCURO);
  texto(`Escala — ${nomeDoMes(ano, mes0)}`, margem, 31, '#ffffff', 'bold 18px Arial');
  caixa(margem, 54, largura - margem * 2, topo - 54, AZUL_ESCURO);
  texto('Equipe', margem + 8, 85, '#ffffff', 'bold 13px Arial');
  semanas.forEach((semana, s) =>
    semana.forEach((d, i) => {
      const x = margem + nomeW + semanaW * s + diaW * i + diaW / 2;
      c.globalAlpha = d.getMonth() === mes0 ? 1 : 0.4;
      texto(NOMES_DIA_CURTO[d.getDay()][0], x, 70, '#ffffff', '11px Arial', true);
      caixa(x - 11, 77, 22, 21, CAIXA_DO_DIA, 5);
      texto(String(d.getDate()), x, 92, '#ffffff', 'bold 12px Arial', true);
      c.globalAlpha = 1;
    }),
  );

  pessoas.forEach((f, n) => {
    const y = topo + linhaH * n;
    texto(f.nome, margem + 8, y + 20, '#1a2233', 'bold 12px Arial');
    semanas.forEach((semana, s) =>
      semana.forEach((d, i) => {
        const x = margem + nomeW + semanaW * s + diaW * i;
        const dia = diaDoFuncionario(f, d, ctx);
        const m = marcaNoMes(dia);
        c.globalAlpha = d.getMonth() === mes0 ? 1 : 0.4;
        const fundo = m.fundo ?? (dia.trabalha ? '#eef0f3' : null);
        if (fundo) caixa(x + 4, y + 4, 22, 22, fundo, 4);
        if (m.letra) texto(m.letra, x + diaW / 2, y + 19, m.cor, 'bold 11px Arial', true);
        c.globalAlpha = 1;
      }),
    );
    caixa(margem, y + linhaH - 1, largura - margem * 2, 1, '#dfe3ea');
  });

  semanas.forEach((_, s) => caixa(margem + nomeW + semanaW * s - 1, 54, 3, base - 54, '#8c9bb2'));
  // Linha grossa entre um setor e outro, como na tela.
  let ate = 0;
  for (const g of grupos.slice(0, -1)) {
    ate += g.membros.length;
    caixa(margem, topo + linhaH * ate - 2, largura - margem * 2, 3, '#8c9bb2');
  }
  caixa(margem, base + 14, 14, 14, '#2563eb', 3);
  texto('folga', margem + 20, base + 25, '#67718a', '12px Arial');
  texto('X falta   ·   At atestado   ·   Fé férias   ·   – feriado', margem + 68, base + 25, '#67718a', '12px Arial');
  return canvas;
}

/** O que está sendo compartilhado acompanha a visão da tela. */
export type Periodo = { tipo: 'semana'; segunda: Date } | { tipo: 'mes'; ano: number; mes0: number };

const desenhar = (p: Periodo, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala) =>
  p.tipo === 'semana' ? desenharSemana(p.segunda, funcionarios, setores, ctx) : desenharMes(p.ano, p.mes0, funcionarios, setores, ctx);

const nomeArquivo = (p: Periodo, ext: string) => `escala-${p.tipo === 'semana' ? paraISO(p.segunda) : `${p.ano}-${String(p.mes0 + 1).padStart(2, '0')}`}.${ext}`;

export function baixarImagem(periodo: Periodo, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): void {
  const link = document.createElement('a');
  link.href = desenhar(periodo, funcionarios, setores, ctx).toDataURL('image/png');
  link.download = nomeArquivo(periodo, 'png');
  link.click();
}

async function montarPdf(periodo: Periodo, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala) {
  const canvas = desenhar(periodo, funcionarios, setores, ctx);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const escala = Math.min(281 / canvas.width, 194 / canvas.height);
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 8, canvas.width * escala, canvas.height * escala);
  return pdf;
}

export async function baixarPdf(periodo: Periodo, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): Promise<void> {
  (await montarPdf(periodo, funcionarios, setores, ctx)).save(nomeArquivo(periodo, 'pdf'));
}

/** Texto que acompanha o PDF no WhatsApp: o período e o link (que pede login). */
export const textoDoEnvio = (p: Periodo) =>
  `Escala ${p.tipo === 'semana' ? `de ${curta(p.segunda)} a ${curta(diasDaSemana(p.segunda)[6])}` : `de ${nomeDoMes(p.ano, p.mes0)}`}. Veja a sua no sistema: ${window.location.origin}`;

/** Abre o compartilhamento do aparelho com o PDF; onde ele não aceita arquivo, baixa o PDF pra anexar à mão. */
export async function enviarPdf(periodo: Periodo, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): Promise<'enviado' | 'baixado'> {
  const pdf = await montarPdf(periodo, funcionarios, setores, ctx);
  const arquivo = new File([pdf.output('blob')], nomeArquivo(periodo, 'pdf'), { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], text: textoDoEnvio(periodo) });
      return 'enviado';
    } catch (e) {
      // Fechar a janela de compartilhar não é falha.
      if ((e as Error).name === 'AbortError') return 'enviado';
    }
  }
  pdf.save(arquivo.name);
  return 'baixado';
}

/** Cores de cada dia na agenda: fundo e texto. */
function coresDoDia(d: DiaEscala): [string, string] {
  if (d.extra) return ['#ffe0bd', '#8a4300'];
  if (d.trabalha) return ['#eef0f3', '#1a2233'];
  if (d.status === 'folga' || d.status === 'fechado') return ['#d6e4ff', '#173f8a'];
  if (d.status === 'falta') return ['#fbe4e4', '#c24444'];
  if (d.status === 'afastamento') return d.afastamento === 'ferias' ? ['#cdeff2', '#0b5e68'] : ['#ede0ff', '#5b2a9e'];
  return ['#f6f7f9', '#67718a'];
}

/** A agenda do mês de uma pessoa, como ela vê na tela: horário de cada dia, com o realizado e o saldo quando houver. */
function desenharAgenda(f: Funcionario, ano: number, mes0: number, ctx: ContextoEscala, largura: number): HTMLCanvasElement {
  const datas = Array.from({ length: new Date(ano, mes0 + 1, 0).getDate() }, (_, i) => new Date(ano, mes0, i + 1));
  const vazias = (datas[0].getDay() + 6) % 7;
  const apuracoes = datas.map((d) => apurarDia(f, paraISO(d), ctx));
  const [margem, vao, alturaDia, topo] = [24, 6, 58, 106];
  const diaW = (largura - margem * 2 - vao * 6) / 7;
  const linhas = Math.ceil((vazias + datas.length) / 7);
  const { canvas, c, texto, caixa } = tela(largura, topo + linhas * (alturaDia + vao) + 4);
  const AZUL = '#2563eb';
  const VERMELHO = '#c24444';

  caixa(0, 0, largura, 48, AZUL_ESCURO);
  texto(`Escala — ${f.nome} · ${nomeDoMes(ano, mes0)}`, margem, 31, '#ffffff', 'bold 18px Arial');
  const conta = (s: (d: DiaEscala) => boolean) => apuracoes.filter((a) => s(a.dia)).length;
  texto(`Dias de trabalho: ${conta((d) => d.trabalha)}   ·   Folgas: ${conta((d) => d.status === 'folga')}   ·   Faltas: ${conta((d) => d.status === 'falta')}`, margem, 72, '#1a2233', 'bold 13px Arial');
  ORDEM_DIAS.forEach((d, i) => texto(NOMES_DIA_CURTO[d].toUpperCase(), margem + i * (diaW + vao) + diaW / 2, 97, '#67718a', 'bold 11px Arial', true));

  apuracoes.forEach((a, n) => {
    const { dia, registro } = a;
    const x = margem + ((vazias + n) % 7) * (diaW + vao);
    const y = topo + Math.floor((vazias + n) / 7) * (alturaDia + vao);
    const [fundo, cor] = coresDoDia(dia);
    caixa(x, y, diaW, alturaDia, fundo, 6);
    texto(String(Number(dia.data.slice(8))), x + 8, y + 18, cor, 'bold 14px Arial');
    /** Escreve pedaços de cores diferentes, um depois do outro. Com fundo, o pedaço vira etiqueta de letra branca. */
    const escrever = (partes: [string, string, string?][], linha: number, fonte: string) => {
      let px = x + 8;
      for (const [t, tinta, atras] of partes) {
        c.font = fonte;
        const w = c.measureText(t).width;
        if (atras) {
          caixa(px, y + linha - 12, w + 8, 16, atras, 4);
          texto(t, px + 4, y + linha, '#ffffff', fonte);
          px += w + 8;
        } else {
          texto(t, px, y + linha, tinta, fonte);
          px += w;
        }
      }
    };
    if (!dia.extra && dia.status !== 'falta' && registro?.entrada) {
      const marcou = dia.trabalha && (a.extra > 0.001 || a.debito > 0.001 || a.abonado > 0.001);
      const fundoDa = (soma: boolean, tira: boolean) => (!marcou ? undefined : soma ? AZUL : tira ? VERMELHO : undefined);
      const { entrada, saida } = registro;
      escrever([[entrada!, cor, fundoDa(entrada! < (dia.inicio ?? ''), entrada! > (dia.inicio ?? ''))], ['–', cor], [saida ?? '…', cor, saida ? fundoDa(saida > (dia.fim ?? ''), saida < (dia.fim ?? '')) : undefined]], 35, 'bold 12px Arial');
    } else texto(rotuloDoDia(dia), x + 8, y + 35, cor, 'bold 12px Arial');
    if (!dia.extra && dia.status !== 'falta') {
      const saldo = a.extra - a.debito;
      const partes: [string, string][] = [];
      if (a.abonado > 0.001) partes.push([`${formatarSaldo(-a.abonado)}  `, '#6b7280']);
      if (Math.round(saldo * 60) !== 0) partes.push([formatarSaldo(saldo), saldo > 0 ? AZUL : VERMELHO]);
      escrever(partes, 51, '11px Arial');
    }
  });
  return canvas;
}

/** PDF do funcionário: a agenda do mês dele e, embaixo, a grade do mês da equipe. `ctx` já vem sem o que é dos colegas. */
export async function baixarMinhaEscala(f: Funcionario, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala, ano: number, mes0: number): Promise<void> {
  const grade = desenharMes(ano, mes0, funcionarios, setores, ctx);
  const agenda = desenharAgenda(f, ano, mes0, ctx, grade.width / 2);
  // Embaixo da agenda a grade entra sem a faixa de título (o cabeçalho dela já diz "Equipe"), com um respiro no lugar.
  const [faixa, respiro] = [96, 16];
  const canvas = document.createElement('canvas');
  canvas.width = grade.width;
  canvas.height = agenda.height + respiro + grade.height - faixa;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(agenda, 0, 0);
  c.drawImage(grade, 0, faixa, grade.width, grade.height - faixa, 0, agenda.height + respiro, grade.width, grade.height - faixa);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const deitado = canvas.width / canvas.height > 1.15;
  if (deitado) {
    pdf.deletePage(1);
    pdf.addPage('a4', 'landscape');
  }
  const [larguraUtil, alturaUtil] = deitado ? [281, 194] : [194, 281];
  const escala = Math.min(larguraUtil / canvas.width, alturaUtil / canvas.height);
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8 + (larguraUtil - canvas.width * escala) / 2, 8, canvas.width * escala, canvas.height * escala);
  pdf.save(`minha-escala-${ano}-${String(mes0 + 1).padStart(2, '0')}.pdf`);
}

/** Texto formatado pra colar no WhatsApp (asteriscos = negrito lá). */
export function textoDaEscala(periodo: Periodo, funcionarios: Funcionario[], setores: Setor[], ctx: ContextoEscala): string {
  const semana = periodo.tipo === 'semana';
  const dias = periodo.tipo === 'semana'
    ? diasVisiveis(periodo.segunda, funcionarios, ctx)
    : Array.from({ length: new Date(periodo.ano, periodo.mes0 + 1, 0).getDate() }, (_, i) => new Date(periodo.ano, periodo.mes0, i + 1));
  const titulo = periodo.tipo === 'semana' ? `${curta(periodo.segunda)} a ${curta(diasDaSemana(periodo.segunda)[6])}` : nomeDoMes(periodo.ano, periodo.mes0);
  const linhas = [`*Escala — ${titulo}*`];
  for (const g of agruparPorSetor(funcionarios, setores)) {
    linhas.push('', `*${g.setor?.nome ?? 'Sem setor'}*`);
    for (const f of g.membros) {
      // No mês, dia fechado e feriado ficam de fora: a lista é das folgas e ausências de cada um.
      const fora = dias.map((d) => ({ d, dia: diaDoFuncionario(f, d, ctx) })).filter(({ dia }) => !dia.trabalha && (semana || ['folga', 'falta', 'afastamento'].includes(dia.status)));
      const resumo = fora.length ? fora.map(({ d, dia }) => `${rotuloDoDia(dia)} ${NOMES_DIA_CURTO[d.getDay()]} ${curta(d)}`).join(', ') : semana ? 'trabalha todos os dias' : 'sem folgas';
      linhas.push(`• ${f.nome}: ${resumo}`);
    }
  }
  return linhas.join('\n');
}
