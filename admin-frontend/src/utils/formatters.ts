export function formatCurrency(amount: number): string {
  return 'Rp ' + amount.toLocaleString('id-ID');
}

export function formatDateTime(dateStr: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const hariTanggal = date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const waktu = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${hariTanggal}, ${waktu} WIB`;
}

export function formatDate(dateStr: string): string {
  return formatDateTime(dateStr);
}

export function formatRealtimeClock(date: Date): string {
  const hariTanggal = date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const waktu = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return `${hariTanggal} · ${waktu} WIB`;
}

export function formatSchedule(schedule?: string): string {
  switch (schedule) {
    case 'belum_ditentukan':
      return 'Belum ditentukan';
    case 'sabtu':
      return 'Sabtu';
    case 'kamis':
      return 'Kamis';
    case 'sabtu_kamis':
      return 'Kamis & Sabtu';
    default:
      return schedule || '—';
  }
}

export function formatPackage(pkg: string): string {
  return pkg === 'paket_1' ? 'Paket 1 (1x Seminggu)' : 'Paket 2 (2x Seminggu)';
}

export function formatPackageShort(pkg: string): string {
  return pkg === 'paket_1' ? 'Paket 1' : 'Paket 2';
}

export function formatPaymentType(type: string): string {
  switch (type) {
    case 'registrasi_iuran_pertama':
      return 'Registrasi + Iuran Bulan Pertama';
    case 'iuran_bulan_berikutnya':
      return 'Iuran Bulan Berikutnya';
    case 'pembayaran_gabungan':
      return 'Pembayaran Gabungan';
    default:
      return type;
  }
}

export function formatPaymentMethod(method: string): string {
  switch (method) {
    case 'tunai':
      return 'Tunai';
    case 'transfer_manual':
    case 'transfer':
      return 'Transfer Rekening Bank';
    default:
      return method;
  }
}

export function getWhatsAppUrl(phone: string, message?: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.startsWith('0') ? '62' + digits.slice(1) : digits;
  const base = `https://wa.me/${normalized}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export interface MutasiRow {
  tanggalWaktu: string;
  referensi: string;
  keterangan: string;
  metode: string;
  status: string;
  debit: number;
  kredit: number;
}

export function exportMutasiCsv(filename: string, rows: MutasiRow[]): void {
  let saldo = 0;
  const formattedRows = rows.map((row) => {
    const masuk = row.kredit;
    const keluar = row.debit;
    saldo = saldo + masuk - keluar;
    return [
      row.tanggalWaktu,
      row.referensi,
      row.keterangan,
      row.metode,
      row.status,
      keluar > 0 ? keluar : 0,
      masuk > 0 ? masuk : 0,
      saldo,
    ];
  });

  exportToCsv(
    filename,
    [
      'Hari, Tanggal & Waktu',
      'No. Referensi',
      'Keterangan Mutasi',
      'Metode',
      'Status',
      'Debit / Keluar (Rp)',
      'Kredit / Masuk (Rp)',
      'Saldo Berjalan (Rp)',
    ],
    formattedRows,
  );
}
