import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';

interface BotaoIconeProps {
  rotulo: string;
  /** Dica ao passar o mouse; sem ela, o próprio rótulo. */
  dica?: string;
  variant?: 'primary' | 'outline' | 'danger';
  className?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** Botão só com ícone, pro rodapé da janela do dia. */
export function BotaoIcone({ rotulo, dica, variant = 'outline', className = '', disabled, onClick, children }: BotaoIconeProps) {
  return (
    // O span guarda a dica mesmo com o botão desligado.
    <span title={dica ?? rotulo} className="flex min-w-0 flex-1">
      <Button variant={variant} aria-label={rotulo} disabled={disabled} onClick={onClick} className={`flex h-11 w-full items-center justify-center !px-0 ${className}`}>
        {children}
      </Button>
    </span>
  );
}
