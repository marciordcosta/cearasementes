import { Paperclip } from 'lucide-react';
import { urlDoAnexo } from '../api';
import type { Anexo } from '../types';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const botao = 'rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-page)]';

/** Abre o arquivo em outra aba. A aba nasce no clique; o endereço chega depois (senão o navegador bloqueia). */
async function abrir(anexo: Anexo) {
  const aba = window.open('', '_blank');
  try {
    const url = await urlDoAnexo(anexo.caminho);
    if (aba) aba.location.href = url;
    else window.location.assign(url);
  } catch {
    aba?.close();
    window.alert('Não foi possível abrir o arquivo.');
  }
}

interface CampoDoAnexoProps {
  /** Arquivo já salvo. */
  anexo: Anexo | null;
  /** Arquivo escolhido que ainda vai ser salvo. */
  novo?: File | null;
  ocupado?: boolean;
  /** Sem estes dois, o campo é só pra ver. */
  onEscolher?: (arquivo: File) => void;
  onRemover?: () => void;
}

export function CampoDoAnexo({ anexo, novo, ocupado, onEscolher, onRemover }: CampoDoAnexoProps) {
  const nome = novo?.name ?? anexo?.nome;
  return (
    <div data-anexo className="flex flex-wrap items-center gap-2">
      {nome && (
        <span className="flex min-w-0 items-center gap-1 text-xs text-[var(--color-text)]">
          <Paperclip size={13} className="shrink-0" />
          <span className="max-w-[220px] truncate" title={nome}>
            {nome}
          </span>
        </span>
      )}
      {anexo && !novo && (
        <button type="button" onClick={() => abrir(anexo)} className={botao}>
          Ver
        </button>
      )}
      {onEscolher && (
        <label className={`${botao} cursor-pointer ${ocupado ? 'pointer-events-none opacity-60' : ''}`}>
          {ocupado ? 'Enviando…' : nome ? 'Trocar' : 'Anexar arquivo'}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              e.target.value = '';
              if (!arquivo) return;
              if (!arquivo.type.startsWith('image/') && arquivo.type !== 'application/pdf') return window.alert('Envie uma foto ou um PDF.');
              if (arquivo.size > TAMANHO_MAXIMO) return window.alert('O arquivo passa de 10 MB.');
              onEscolher(arquivo);
            }}
          />
        </label>
      )}
      {nome && onRemover && (
        <button type="button" disabled={ocupado} onClick={onRemover} className={`${botao} hover:text-bad`}>
          Remover
        </button>
      )}
      {!nome && !onEscolher && <span className="text-xs text-[var(--color-text-soft)]">Sem anexo</span>}
    </div>
  );
}
