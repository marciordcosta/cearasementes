import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { baixarImagem, baixarPdf, textoDaSemana } from '../compartilhar';
import type { ContextoEscala, Funcionario, Setor } from '../types';

interface CompartilharModalProps {
  open: boolean;
  segunda: Date;
  funcionarios: Funcionario[];
  setores: Setor[];
  ctx: ContextoEscala;
  onClose: () => void;
}

export function CompartilharModal({ open, segunda, funcionarios, setores, ctx, onClose }: CompartilharModalProps) {
  const [copiado, setCopiado] = useState(false);
  if (!open) return null;
  const texto = textoDaSemana(segunda, funcionarios, setores, ctx);

  return (
    <Modal open title="Compartilhar a escala da semana" onClose={onClose} widthClassName="max-w-[520px]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="action" onClick={() => baixarImagem(segunda, funcionarios, setores, ctx)}>
            Baixar imagem (WhatsApp)
          </Button>
          <Button variant="action" onClick={() => baixarPdf(segunda, funcionarios, setores, ctx)}>
            Baixar PDF (mural)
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
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-[var(--color-line)] bg-[var(--color-page)] p-3 text-xs text-[var(--color-text)]">{texto}</pre>
      </div>
    </Modal>
  );
}
