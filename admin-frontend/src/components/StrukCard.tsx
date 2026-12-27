import type { ExtendedPayment, ExtendedRegistration } from '../context/DataContext';
import { formatCurrency, formatDateTime, formatPaymentMethod } from '../utils/formatters';
import { receiptDetails } from '../utils/receipt';

interface StrukCardProps {
  payment: ExtendedPayment;
  registration?: ExtendedRegistration;
}

export default function StrukCard({ payment, registration }: StrukCardProps) {
  const isApproved = payment.status === 'terkonfirmasi';
  const duration = payment.duration_months ?? 1;
  const { items, subtotal, discount, status, date } = receiptDetails(payment);
  const totalBayar = payment.amount;
  const dibayar = isApproved ? totalBayar : 0;
  const sisaBayar = Math.max(0, totalBayar - dibayar);

  return (
    <div className="print-receipt bg-white border border-zinc-200 rounded-md px-5 py-6 max-w-[360px] mx-auto font-mono text-[11px] leading-relaxed text-zinc-900 shadow-sm">
      {/* Header Outlet / Mitra */}
      <div className="text-center pb-3.5 border-b border-dashed border-zinc-300 space-y-1">
        <p className="text-sm font-bold tracking-tight text-zinc-950">Golden Combat Sport</p>
        <p className="text-[10px] text-zinc-600 leading-snug">
          Jl. Bintaro Raya No.16, RT.2/RW.10, Kebayoran Lama, Jakarta Selatan
        </p>
        <p className="text-[10px] font-semibold text-zinc-800">+62 818-0785-1183</p>
      </div>

      {/* Metadata Transaksi */}
      <div className="py-3 space-y-1 border-b border-dashed border-zinc-300">
        <div className="flex justify-between gap-2">
          <span className="text-zinc-500">No. Transaksi</span>
          <span className="font-semibold text-right break-all">{payment.payment_number}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-500">No. Daftar</span>
          <span className="text-right break-all">{registration?.registration_number ?? '—'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-500">Siswa</span>
          <span className="font-semibold text-right">{registration?.child_name ?? '—'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-500">Orang Tua</span>
          <span className="text-right">{registration?.parent_name ?? '—'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-500">Tgl Bayar</span>
          <span className="text-right tabular-nums">{date}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-500">Admin</span>
          <span className="text-right">{payment.recorded_by || 'Admin GCS'}</span>
        </div>
      </div>

      {/* Rincian Layanan / Paket */}
      <div className="py-3 space-y-2 border-b border-dashed border-zinc-300">
        {items.map((item, i) => (
          <div key={i} className="flex justify-between gap-2 text-zinc-700">
            <span>{item.nama}</span>
            <span className="tabular-nums whitespace-nowrap">{formatCurrency(item.jumlah)}</span>
          </div>
        ))}
      </div>

      {/* Subtotal & Diskon */}
      <div className="py-2.5 space-y-1 border-b border-dashed border-zinc-300">
        <div className="flex justify-between">
          <span className="text-zinc-600">Subtotal</span>
          <span className="tabular-nums">{formatCurrency(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-600">
            Diskon{payment.discount_reason ? ` (${payment.discount_reason})` : ''}
          </span>
          <span className="tabular-nums">{discount > 0 ? `- ${formatCurrency(discount)}` : '0'}</span>
        </div>
      </div>

      {/* Ringkasan Pembayaran */}
      <div className="py-2.5 space-y-1 border-b border-dashed border-zinc-300">
        <div className="flex justify-between font-bold text-zinc-950 text-xs">
          <span>Total Tagihan</span>
          <span className="tabular-nums">{formatCurrency(totalBayar)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-600">Dibayar</span>
          <span className="tabular-nums">{dibayar > 0 ? formatCurrency(dibayar) : '0'}</span>
        </div>
        <div className="text-right text-[10px] text-zinc-500">
          {formatPaymentMethod(payment.method)}
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-600">Sisa Tagihan</span>
          <span className="tabular-nums">{formatCurrency(sisaBayar)}</span>
        </div>
        <div className="flex justify-between pt-0.5">
          <span className="text-zinc-600">Status</span>
          <span className={isApproved ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
            {status}
          </span>
        </div>
      </div>

      {/* Catatan */}
      <div className="py-2.5 border-b border-dashed border-zinc-300">
        <div className="flex justify-between">
          <span className="text-zinc-600">Durasi Paket</span>
          <span>{duration} Bulan</span>
        </div>
        <p className="text-zinc-600 mt-1">Catatan :</p>
        <p className="text-zinc-800 break-words">{payment.admin_note || '-'}</p>
      </div>

      {/* Ketentuan Resmi Golden Combat Sport */}
      <div className="pt-3 text-[10px] text-zinc-600 space-y-1.5 leading-snug">
        <p className="text-center font-semibold text-zinc-800">
          Ketentuan Golden Combat Sport
        </p>
        <ol className="list-decimal pl-4 space-y-1">
          <li>Simpan nomor pendaftaran ({registration?.registration_number ?? 'GCS-...'}) untuk Cek Status &amp; perpanjangan paket tanpa daftar ulang.</li>
          <li>Siswa yang melewati jatuh tempo iuran tetap diperbolehkan ikut latihan selama masa tenggang (H+1 s/d H+14) sambil menyelesaikan pembayaran.</li>
          <li>Foto bukti pembayaran &amp; nominal yang sudah disetujui bersifat permanen sebagai arsip transaksi resmi.</li>
          <li>Jadwal latihan mengikuti paket aktif (Kamis 16.30–18.00 WIB dan/atau Sabtu 07.30–09.30 WIB).</li>
          <li>Potongan beasiswa diberikan khusus sesuai evaluasi kedisiplinan atau prestasi kejuaraan.</li>
        </ol>
      </div>

      {/* Footer Timestamp */}
      <div className="pt-4 text-center text-[10px] text-zinc-500 space-y-0.5">
        <p className="font-semibold text-zinc-800">Terima Kasih</p>
        <p className="tabular-nums">{formatDateTime(payment.created_at)}</p>
      </div>
    </div>
  );
}
