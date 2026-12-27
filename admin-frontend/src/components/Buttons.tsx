import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  fullWidth?: boolean;
}

export function PrimaryButton({ children, fullWidth, className = '', ...props }: ButtonProps) {
  return (
    <button
      className={[
        'h-9 px-4 rounded-lg bg-[#0B0B0B] text-[#F5EB18] border border-[#0B0B0B] text-xs font-semibold font-sans',
        'shadow-[0_4px_12px_rgba(11,11,11,0.18)] hover:bg-[#1F1F1F] hover:-translate-y-0.5',
        'active:translate-y-0 active:scale-[0.98] transition-all duration-200 ease-out',
        'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100',
        'inline-flex items-center gap-2 justify-center whitespace-nowrap cursor-pointer',
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}

export function OutlinedButton({ children, fullWidth, className = '', ...props }: ButtonProps) {
  return (
    <button
      className={[
        'h-9 px-4 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-semibold font-sans',
        'shadow-[0_2px_6px_rgba(9,9,11,0.06)] hover:bg-zinc-50 hover:border-zinc-300 hover:shadow-[0_4px_12px_rgba(9,9,11,0.1)] hover:-translate-y-0.5',
        'active:translate-y-0 active:scale-[0.98] transition-all duration-200 ease-out',
        'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100',
        'inline-flex items-center gap-2 justify-center whitespace-nowrap cursor-pointer',
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, fullWidth, className = '', ...props }: ButtonProps) {
  return (
    <button
      className={[
        'h-10 px-4 rounded-lg bg-transparent text-zinc-600 text-sm font-medium',
        'hover:text-zinc-950 hover:bg-zinc-100 active:scale-[0.98] transition-all duration-200 ease-out',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        'inline-flex items-center gap-2 justify-center whitespace-nowrap cursor-pointer',
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}
