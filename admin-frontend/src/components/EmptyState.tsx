interface EmptyStateProps {
  message?: string;
  description?: string;
}

export default function EmptyState({
  message = 'Tidak ada data ditemukan',
  description = 'Coba ubah kata kunci pencarian atau reset filter yang aktif.',
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <div className="w-11 h-11 rounded-full bg-zinc-100 border border-zinc-200 flex items-center justify-center mb-3">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#71717A" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M9 9h6M9 12h6M9 15h4" />
        </svg>
      </div>
      <p className="text-sm text-zinc-900 font-medium mb-1">{message}</p>
      <p className="text-xs text-zinc-500 max-w-xs">{description}</p>
    </div>
  );
}
