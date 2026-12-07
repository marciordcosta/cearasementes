import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { baixarImagem, baixarMinhaEscala, baixarPdf, enviarPdf, textoDaEscala, textoDoEnvio, type Periodo } from '../compartilhar';
import type { ContextoEscala, Funcionario, Setor } from '../types';

interface CompartilharModalProps {
  open: boolean;
  periodo: Periodo;
  funcionarios: Funcionario[];
  /** Equipe toda: vai embaixo da agenda quando o PDF do mês é de uma pessoa só. */
  equipe: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  onClose: () => void;
}

export function CompartilharModal({ open, periodo, funcionarios, equipe, setores, ctx, onClose }: CompartilharModalProps) {
  const [copiado, setCopiado] = useState(false);
  const [baixado, setBaixado] = useState(false);
  if (!open) return null;
  const texto = textoDaEscala(periodo, funcionarios, setores, ctx);
  const uma = periodo.tipo === 'mes' && funcionarios.length === 1 ? funcionarios[0] : null;

  return (
    <Modal open title={`Compartilhar a escala ${periodo.tipo === 'semana' ? 'da semana' : 'do mês'}`} onClose={onClose} widthClassName="max-w-[520px]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={async () => setBaixado((await enviarPdf(periodo, funcionarios, setores, ctx)) === 'baixado')}>
            Enviar no WhatsApp (PDF + link)
          </Button>
          <Button variant="action" onClick={() => baixarImagem(periodo, funcionarios, setores, ctx)}>
            Baixar imagem (WhatsApp)
          </Button>
          <Button variant="action" onClick={() => (uma && periodo.tipo === 'mes' ? baixarMinhaEscala(uma, equipe, setores, ctx, periodo.ano, periodo.mes0) : baixarPdf(periodo, funcionarios, setores, ctx))}>
            {uma ? `Baixar PDF de ${uma.nome}` : 'Baixar PDF (mural)'}
          </Button>
          <Button
            variant="action"
            onClick={async () => {
              await navigator.clipboard.writeText(texto);
              setCopiado(true);
            }}
          >
            {copiado ? '✓ Texto copiado' : 'Copiar texto'}
          </Button>
        </div>
        {baixado && (
          <p className="rounded-md bg-warn-soft p-2 text-xs text-warn">
            O PDF foi baixado.{' '}
            <a href={`https://wa.me/?text=${encodeURIComponent(textoDoEnvio(periodo))}`} target="_blank" rel="noreferrer" className="font-bold underline">
              Abrir o WhatsApp
            </a>
            , escolha o grupo e anexe o arquivo.
          </p>
        )}
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-[var(--color-line)] bg-[var(--color-page)] p-3 text-xs text-[var(--color-text)]">{texto}</pre>
      </div>
    </Modal>
  );
}
