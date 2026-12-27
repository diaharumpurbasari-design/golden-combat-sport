import { useSave } from '../hooks/useSave';
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export default function KonfirmasiPembayaranPage() {
  const { save, saving, saveError } = useSave();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, addActivityLog } = useAuth();
  const { payments, registrations, approvePayment } = useData();
  const payment = payments.find((p) => p.id === id);
  const reg = registrations.find((r) => r.id === payment?.registration_id);

  const [catatan, setCatatan] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!payment) {
    return (
      <AppLayout title="Cek Bukti & Konfirmasi Pembayaran">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-3 max-w-lg mx-auto">
          <p className="text-sm font-semibold text-zinc-950">Data Pembayaran Tidak Ditemukan</p>
          <p className="text-xs text-zinc-500">Belum ada pembayaran di database atau ID pembayaran tidak valid.</p>
          <OutlinedButton onClick={() => navigate('/pembayaran')} className="h-9 px-4 text-xs">
            Kembali ke Daftar Pembayaran
          </OutlinedButton>
        </div>
      </AppLayout>
    );
  }

  const totalTagihan = payment.amount;

  const handleConfirm = async () => {
    if (!confirmed) return;
    if (!await save(() => approvePayment(payment.id, user?.name ?? 'Admin'))) return;
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Setujui Pembayaran',
      target: payment.payment_number,
      detail: `Menyetujui pembayaran ${formatCurrency(payment.amount)} untuk ${reg?.child_name ?? 'Siswa'}`,
      status: 'terkonfirmasi',
    });
    setSubmitted(true);
  };

  return (
    <AppLayout
      title="Cek Bukti & Konfirmasi Pembayaran"
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'Daftar Pembayaran', to: '/pembayaran' },
        { label: 'Cek Bukti' },
      ]}
    >
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm text-zinc-500">
          Periksa foto bukti pembayaran terlebih dahulu sebelum menyetujui dan mengaktifkan siswa.
        </p>
        <OutlinedButton onClick={() => navigate(-1)} className="h-9 px-3 text-xs">
          Kembali
        </OutlinedButton>
      </div>

      {saveError && <p role="alert" className="text-rose-700 text-sm mb-4">{saveError}</p>}
      {submitted ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-8 max-w-lg mx-auto text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-zinc-950">Pembayaran Disetujui</h2>
          <p className="text-sm text-zinc-600">
            Transaksi <span className="font-mono">{payment.payment_number}</span> sebesar{' '}
            <span className="font-semibold text-zinc-950">{formatCurrency(payment.amount)}</span> sudah disetujui dan siswa kini aktif.
          </p>
          <PrimaryButton onClick={() => navigate('/pembayaran')} className="h-9 px-5 text-xs">
            Kembali ke Daftar Pembayaran
          </PrimaryButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              Data Pembayaran (Terkunci — Tidak Dapat Diubah Admin)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-xs">
              <div>
                <span className="text-zinc-500">Nominal Dibayar</span>
                <p className="text-base font-bold text-zinc-950 tabular-nums mt-0.5">
                  {formatCurrency(payment.amount)}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Waktu Tercatat</span>
                <p className="text-xs font-medium text-zinc-900 mt-1 tabular-nums">
                  {formatDateTime(payment.created_at)}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Catatan Verifikasi (Opsional)</label>
              <textarea
                rows={3}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Dana sudah dicek masuk di mutasi rekening BCA"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950 resize-none"
              />
            </div>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-zinc-950"
              />
              <span className="text-xs text-zinc-600 leading-relaxed">
                Saya sudah memeriksa foto bukti pembayaran dan memastikan dana sesuai tagihan.
              </span>
            </label>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
              <OutlinedButton
                type="button"
                onClick={() => navigate(`/pembayaran/${payment.id}`)}
                className="h-9 px-3.5 text-xs"
              >
                Minta Orang Tua Unggah Ulang
              </OutlinedButton>
              <PrimaryButton disabled={!confirmed || saving || payment.status !== 'menunggu_konfirmasi'} onClick={handleConfirm}>
                Setujui &amp; Aktifkan Siswa
              </PrimaryButton>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3 h-fit">
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
              Ringkasan Tagihan
            </h2>
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">No. Transaksi</span>
              <span className="font-mono text-zinc-900">{payment.payment_number}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-zinc-500">Siswa</span>
              <span className="font-medium text-zinc-950">{reg?.child_name ?? '—'}</span>
            </div>
            <div className="flex justify-between text-xs pt-3 border-t border-zinc-100">
              <span className="text-zinc-500">Total Tagihan</span>
              <span className="font-bold text-zinc-950 tabular-nums">{formatCurrency(totalTagihan)}</span>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
