type BadgeVariant =
  | 'aktif'
  | 'menunggu_pembayaran'
  | 'menunggu_verifikasi'
  | 'perlu_perbaikan'
  | 'kedaluwarsa'
  | 'draft'
  | 'menunggu_konfirmasi'
  | 'terkonfirmasi'
  | 'sedang_berjalan'
  | 'selesai'
  | 'dibatalkan';

interface StatusBadgeProps {
  status: BadgeVariant | string;
}

const badgeConfig: Record<string, { label: string; classes: string; dotClass: string }> = {
  aktif: {
    label: 'Aktif',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  menunggu_pembayaran: {
    label: 'Menunggu Pembayaran',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  menunggu_verifikasi: {
    label: 'Menunggu Cek Admin',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  perlu_perbaikan: {
    label: 'Perlu Unggah Ulang',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  kedaluwarsa: {
    label: 'Arsip / Sampah',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  draft: {
    label: 'Draft / Masa Tenggang',
    classes: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    dotClass: 'bg-zinc-400',
  },
  menunggu_konfirmasi: {
    label: 'Menunggu Cek Admin',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  terkonfirmasi: {
    label: 'Disetujui',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  sedang_berjalan: {
    label: 'Sedang Berjalan',
    classes: 'bg-zinc-950 text-white border-zinc-950',
    dotClass: 'bg-white',
  },
  selesai: {
    label: 'Selesai',
    classes: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    dotClass: 'bg-zinc-500',
  },
  dibatalkan: {
    label: 'Arsip / Tidak Lanjut',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  lunas: {
    label: 'Lunas',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const config = badgeConfig[status] ?? {
    label: status.replace(/_/g, ' '),
    classes: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    dotClass: 'bg-zinc-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${config.classes}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dotClass}`} />
      {config.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}
