import type { ReactNode } from 'react';
import { OutlinedButton, PrimaryButton } from './Buttons';

export interface FilterGroupOption {
  value: string;
  label: string;
}

export interface FilterGroupConfig {
  id: string;
  title: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: FilterGroupOption[];
}

interface FilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReset: () => void;
  activeCount: number;
  groups: FilterGroupConfig[];
  dateFrom?: string;
  dateTo?: string;
  datePreset?: string;
  onDateFromChange?: (val: string) => void;
  onDateToChange?: (val: string) => void;
  onDatePresetSelect?: (preset: '' | 'today' | '7d' | '30d') => void;
  extra?: ReactNode;
}

export default function FilterModal({
  isOpen,
  onClose,
  onReset,
  activeCount,
  groups,
  dateFrom = '',
  dateTo = '',
  datePreset = '',
  onDateFromChange,
  onDateToChange,
  onDatePresetSelect,
  extra,
}: FilterModalProps) {
  if (!isOpen) return null;

  const toggleOption = (group: FilterGroupConfig, optValue: string) => {
    if (optValue === '') {
      group.onChange([]);
      return;
    }
    const exists = group.values.includes(optValue);
    const next = exists
      ? group.values.filter((v) => v !== optValue)
      : [...group.values, optValue];
    group.onChange(next);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-zinc-200 rounded-2xl shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-zinc-900">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <h2 className="text-sm font-bold text-zinc-950 uppercase tracking-wide">
              Parameter Filter
            </h2>
            {activeCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-zinc-950 text-[#F5EB18] text-[10px] font-bold">
                {activeCount} Aktif
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-950 cursor-pointer"
          >
            Tutup
          </button>
        </div>

        <div className="p-5 space-y-5">
          {groups.map((group) => (
            <div key={group.id} className="space-y-2 pb-4 border-b border-zinc-100 last:border-b-0 last:pb-0">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                  {group.title}
                </p>
                {group.values.length > 0 && (
                  <button
                    type="button"
                    onClick={() => group.onChange([])}
                    className="text-[11px] font-medium text-zinc-500 hover:text-zinc-950 cursor-pointer"
                  >
                    Pilih Semua
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {group.options.map((opt) => {
                  const isAll = opt.value === '';
                  const selected = isAll
                    ? group.values.length === 0
                    : group.values.includes(opt.value);
                  return (
                    <button
                      key={opt.value || '__all__'}
                      type="button"
                      onClick={() => toggleOption(group, opt.value)}
                      className={[
                        'w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2.5 text-left transition-colors cursor-pointer',
                        selected
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-zinc-50/70 text-zinc-700 border-zinc-200 hover:bg-zinc-100',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0',
                          selected ? 'bg-[#F5EB18] border-[#F5EB18] text-zinc-950' : 'bg-white border-zinc-300',
                        ].join(' ')}
                      >
                        {selected && (
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {onDateFromChange && onDateToChange && (
            <div className="space-y-2.5 pt-1 border-t border-zinc-100">
              <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                Rentang Tanggal
              </p>
              {onDatePresetSelect && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: '' as const, label: 'Semua Waktu' },
                    { key: 'today' as const, label: 'Hari Ini' },
                    { key: '7d' as const, label: '7 Hari Terakhir' },
                    { key: '30d' as const, label: '30 Hari Terakhir' },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onDatePresetSelect(p.key)}
                      className={[
                        'h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                        datePreset === p.key && (p.key !== '' || (!dateFrom && !dateTo))
                          ? 'bg-zinc-950 text-[#F5EB18] border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50',
                      ].join(' ')}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">
                    Dari
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => onDateFromChange(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">
                    Sampai
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => onDateToChange(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>
            </div>
          )}

          {extra}
        </div>

        <div className="px-5 py-4 border-t border-zinc-200 bg-zinc-50/70 flex items-center gap-2.5 rounded-b-2xl">
          <OutlinedButton type="button" onClick={onReset} className="flex-1 h-9 text-xs">
            Reset Semua
          </OutlinedButton>
          <PrimaryButton type="button" onClick={onClose} className="flex-1 h-9 text-xs">
            Terapkan Filter
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
