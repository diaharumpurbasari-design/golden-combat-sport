import type { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
  icon?: ReactNode;
}

const toneDots: Record<NonNullable<StatCardProps['tone']>, string> = {
  neutral: 'bg-zinc-900',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
};

export default function StatCard({ title, value, label, tone = 'neutral', icon }: StatCardProps) {
  return (
    <div className="bg-white border border-zinc-200/90 rounded-xl p-5 shadow-[0_4px_20px_-2px_rgba(9,9,11,0.08),0_2px_6px_-1px_rgba(9,9,11,0.04)] hover:shadow-[0_10px_28px_-4px_rgba(9,9,11,0.12)] hover:-translate-y-0.5 hover:border-zinc-300 transition-all duration-200 ease-out">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{title}</span>
        {icon ? (
          <span className="text-zinc-400">{icon}</span>
        ) : (
          <span className={`w-2 h-2 rounded-full ${toneDots[tone]}`} />
        )}
      </div>
      <div className="text-3xl font-semibold text-zinc-950 tracking-tight tabular-nums mb-1.5">
        {value}
      </div>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

interface StatCardsRowProps {
  children: ReactNode;
}

export function StatCardsRow({ children }: StatCardsRowProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {children}
    </div>
  );
}
