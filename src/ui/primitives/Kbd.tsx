import type { ReactNode } from 'react';

export type KbdSize = 'sm' | 'md';

export interface KbdProps {
  children: ReactNode;
  size?: KbdSize;
  className?: string;
}

const sizeClasses: Record<KbdSize, string> = {
  sm: 'min-w-[20px] px-1.5 py-0.5 text-xs',
  md: 'min-w-[24px] px-2 py-1 text-xs',
};

export function Kbd({ children, size = 'sm', className = '' }: KbdProps) {
  return (
    <kbd
      className={`inline-flex items-center justify-center rounded border border-line bg-surface-2 font-mono leading-none text-text ${sizeClasses[size]} ${className}`.trim()}
    >
      {children}
    </kbd>
  );
}
