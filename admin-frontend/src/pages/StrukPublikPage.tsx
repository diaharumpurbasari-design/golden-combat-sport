import { useParams } from 'react-router-dom';
import StrukCard from '../components/StrukCard';
import { useData, type ExtendedPayment, type ExtendedRegistration } from '../context/DataContext';
import { formatCurrency, formatPackage, formatPaymentMethod } from '../utils/formatters';
import { triggerReceiptPrint } from '../utils/printReceipt';

function downloadReceiptImage(payment: ExtendedPayment, reg?: ExtendedRegistration) {
  const isApproved = payment.status === 'terkonfirmasi';
  const duration = payment.duration_months ?? 1;
  const includeReg = payment.payment_type === 'registrasi_iuran_pertama';
  const registrasiFee = includeReg ? 150000 : 0;
  const monthlyFee = reg?.package === 'paket_2' ? 250000 : 150000;
  const subtotalIuran = monthlyFee * duration;
  const subtotalAll = registrasiFee + subtotalIuran;
  const diskon = payment.discount_amount ?? 0;

  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('Golden Combat Sport', 240, 44);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#52525b';
  ctx.fillText('Jl. Bintaro Raya No.16, Jakarta Selatan', 240, 66);
  ctx.fillText('+62 818-0785-1183', 240, 84);

  const drawDash = (yPos: number) => {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#d4d4d8';
    ctx.beginPath();
    ctx.moveTo(28, yPos);
    ctx.lineTo(452, yPos);
    ctx.stroke();
    ctx.restore();
  };

  const drawRow = (label: string, val: string, yPos: number, bold = false) => {
    ctx.fillStyle = bold ? '#09090b' : '#3f3f46';
    ctx.font = bold ? 'bold 14px monospace' : '13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, 28, yPos);
    ctx.textAlign = 'right';
    ctx.fillText(val, 452, yPos);
  };

  drawDash(104);
  drawRow('No. Transaksi', payment.payment_number, 130);
  drawRow('No. Daftar', reg?.registration_number ?? '-', 152);
  drawRow('Siswa', reg?.child_name ?? '-', 174);
  drawRow('Orang Tua', reg?.parent_name ?? '-', 196);
  drawRow('Tgl Bayar', payment.created_at.slice(0, 16).replace('T', ' '), 218);
  drawRow('Admin', payment.recorded_by || 'Admin GCS', 240);

  drawDash(260);
  drawRow(`${reg ? formatPackage(reg.package) : 'Iuran'} (${duration} bln)`, formatCurrency(subtotalIuran), 286, true);
  let y = 308;
  if (includeReg) {
    drawRow('Biaya Registrasi Awal', formatCurrency(registrasiFee), y);
    y += 22;
  }

  drawDash(y + 4);
  y += 28;
  drawRow('Subtotal', formatCurrency(subtotalAll), y);
  y += 22;
  drawRow('Diskon Beasiswa', diskon > 0 ? `- ${formatCurrency(diskon)}` : '0', y);
  y += 14;

  drawDash(y + 6);
  y += 32;
  drawRow('Total Tagihan', formatCurrency(payment.amount), y, true);
  y += 22;
  drawRow('Metode', formatPaymentMethod(payment.method), y);
  y += 22;
  drawRow('Status', isApproved ? 'LUNAS / DISETUJUI' : 'MENUNGGU VERIFIKASI', y, true);
  y += 20;

  drawDash(y + 6);
  y += 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525b';
  ctx.font = '11px monospace';
  const rules = [
    'Ketentuan Golden Combat Sport:',
    '1. Simpan nomor pendaftaran untuk Cek Status & perpanjangan.',
    '2. Terlambat iuran tetap boleh latihan selama masa tenggang.',
    '3. Bukti & nominal terkonfirmasi bersifat permanen.',
    '4. Jadwal rutin: Kamis 16.30-18.00 / Sabtu 07.30-09.30 WIB.',
  ];
  rules.forEach((line) => {
    ctx.fillText(line, 28, y);
    y += 18;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('Terima Kasih', 240, y + 26);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#71717a';
  ctx.fillText(payment.created_at.slice(0, 19).replace('T', ' '), 240, y + 46);

  const a = document.createElement('a');
  a.download = `Struk-${payment.payment_number}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

export default function StrukPublikPage() {
  const { id } = useParams<{ id: string }>();
  const { payments, registrations } = useData();

  const payment = payments.find((p) => p.id === id) ?? payments[0];
  const reg = registrations.find((r) => r.id === payment?.registration_id);

  if (!payment) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center p-4">
        <p className="text-sm text-zinc-600">Struk pembayaran tidak ditemukan.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100">
      {/* Header Aksi (Menyerupai preferensi struk digital) */}
      <div className="bg-white border-b border-zinc-200 px-4 py-3 print:hidden">
        <div className="max-w-lg mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerReceiptPrint('thermal-58')}
              className="h-9 px-3 rounded-lg bg-zinc-950 text-[#F5EB18] text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Cetak 58mm
            </button>
            <button
              type="button"
              onClick={() => triggerReceiptPrint('pdf-a4')}
              className="h-9 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 cursor-pointer"
            >
              Simpan PDF
            </button>
            <button
              type="button"
              onClick={() => downloadReceiptImage(payment, reg)}
              className="h-9 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 cursor-pointer"
            >
              Download Struk
            </button>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold text-zinc-950">Golden Combat Sport</p>
            <p className="text-[11px] font-mono text-zinc-500">{payment.payment_number}</p>
          </div>
        </div>
      </div>

      <div className="py-8 px-4">
        <StrukCard payment={payment} registration={reg} />
      </div>
    </div>
  );
}
