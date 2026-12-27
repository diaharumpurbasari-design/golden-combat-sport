interface PaginationProps {
  current: number;
  total: number;
  pageSize?: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export default function Pagination({
  current,
  total,
  pageSize = 8,
  totalItems,
  onPageChange,
  itemLabel = 'data',
}: PaginationProps) {
  if (totalItems === 0) return null;

  const startItem = (current - 1) * pageSize + 1;
  const endItem = Math.min(current * pageSize, totalItems);
  const safeTotal = Math.max(1, total);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-zinc-200">
      <span className="text-xs text-zinc-500 tabular-nums">
        Menampilkan <span className="font-medium text-zinc-900">{startItem}–{endItem}</span> dari{' '}
        <span className="font-medium text-zinc-900">{totalItems}</span> {itemLabel}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onPageChange(current - 1)}
          disabled={current <= 1}
          className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 border border-zinc-200 bg-white disabled:opacity-40 hover:bg-zinc-50 transition-colors disabled:cursor-not-allowed cursor-pointer"
        >
          Sebelumnya
        </button>
        {Array.from({ length: safeTotal }, (_, i) => i + 1).map((page) => (
          <button
            key={page}
            onClick={() => onPageChange(page)}
            className={[
              'w-8 h-8 rounded-lg text-xs font-medium transition-colors tabular-nums cursor-pointer',
              page === current
                ? 'bg-zinc-950 text-white'
                : 'text-zinc-600 border border-zinc-200 bg-white hover:bg-zinc-50',
            ].join(' ')}
          >
            {page}
          </button>
        ))}
        <button
          onClick={() => onPageChange(current + 1)}
          disabled={current >= safeTotal}
          className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 border border-zinc-200 bg-white disabled:opacity-40 hover:bg-zinc-50 transition-colors disabled:cursor-not-allowed cursor-pointer"
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
}
