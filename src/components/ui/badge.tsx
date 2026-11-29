import * as React from 'react';
import { cn } from '../../lib/utils';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'error' | 'info' | 'navy';

const toneClasses: Record<StatusTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  error: 'bg-red-50 text-[#DC2626] border-red-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  navy: 'bg-[#14283F]/10 text-[#14283F] border-[#14283F]/20',
};

export interface StatusTagProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
}

/**
 * Etiqueta semántica sobria de estado operativo (bordes suaves 4px, sin cápsulas decorativas).
 * Siempre combina color con etiqueta textual explícita para accesibilidad.
 */
export function StatusTag({ tone = 'neutral', className, children, ...props }: StatusTagProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium leading-4',
        toneClasses[tone],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
