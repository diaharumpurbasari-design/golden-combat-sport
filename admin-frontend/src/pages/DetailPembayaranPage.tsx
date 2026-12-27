import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import StrukCard from '../components/StrukCard';
import { useAuth } from '../context/AuthContext';
import { useData, type ProofLogEntry } from '../context/DataContext';
import { formatCurrency, formatDateTime, formatPaymentMethod, formatPaymentType, getWhatsAppUrl } from '../utils/formatters';
import { triggerReceiptPrint, type ReceiptPrintMode } from '../utils/printReceipt';

export default function DetailPembayaranPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, addActivityLog } = useAuth();
  const { payments, registrations, approvePayment, requestReuploadPayment, appendPaymentProof, updatePaymentNote } = useData();

  const payment = payments.find((p) => p.id === id) ?? payments[0];
  const reg = registrations.find((r) => r.id === payment?.registration_id);

  const [catatan, setCatatan] = useState(payment?.admin_note ?? '');
  const [reuploadReason, setReuploadReason] = useState('');
  const [countdownSec, setCountdownSec] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<ProofLogEntry | null>(null);
  const [strukOpen, setStrukOpen] = useState(false);
  const [printMode, setPrintMode] = useState<ReceiptPrintMode>('thermal-58');

  useEffect(() => {
    if (countdownSec <= 0) return;
    const t = setInterval(() => {
      setCountdownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [countdownSec]);

  if (!payment) {
    return (
      <AppLayout title="Detail Pembayaran">
        <p className="text-sm text-zinc-500">Data pembayaran tidak ditemukan.</p>
      </AppLayout>
    );
  }

  const uploadLogs = payment.upload_logs ?? [];
  const reuploadCount = payment.reupload_count ?? 1;

  const formatCountdown = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  };

  const handleApprove = () => {
    const prevPayStatus = payment.status;
    const prevRegStatus = reg?.status ?? 'draft';
    approvePayment(payment.id, user?.name ?? 'Admin');
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Setujui Pembayaran',
      target: payment.payment_number,
      detail: `Pembayaran ${formatCurrency(payment.amount)} (${reg?.child_name ?? 'Siswa'}): Status pembayaran dari "${prevPayStatus}" menjadi "terkonfirmasi"; status siswa dari "${prevRegStatus}" menjadi "aktif"`,
      status: 'terkonfirmasi',
    });
    setFeedback('Pembayaran disetujui! Status siswa kini Aktif dan struk resmi siap dikirim ke WhatsApp.');
  };

  const handleRequestReupload = () => {
    if (!reuploadReason.trim()) {
      setFeedback('Tuliskan alasan singkat mengapa orang tua perlu mengunggah ulang foto bukti ya.');
      return;
    }
    if (reuploadCount >= 3) {
      setFeedback('Batas unggah ulang (maksimal 3 kali) sudah tercapai.');
      return;
    }
    const prevStatus = payment.status;
    const prevNote = payment.admin_note ?? 'kosong';
    requestReuploadPayment(payment.id, reuploadReason.trim());
    setCountdownSec(24 * 3600);
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Minta Unggah Ulang Bukti',
      target: payment.payment_number,
      detail: `Status pembayaran dari "${prevStatus}" menjadi "menunggu_konfirmasi" (unggah ulang ke-${reuploadCount + 1}); catatan dari "${prevNote}" menjadi "${reuploadReason.trim()}". Foto lama tetap tersimpan.`,
      status: 'menunggu_konfirmasi',
    });
    setFeedback('Permintaan unggah ulang dikirim ke orang tua dengan batas waktu 24 jam.');
  };

  const handleAppendProofFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const prevCount = uploadLogs.length;
      const latestOld = uploadLogs[uploadLogs.length - 1];
      const created = appendPaymentProof(payment.id, {
        fileName: file.name,
        previewUrl: dataUrl,
        uploadedBy: user?.name ?? 'Admin',
        uploadedAt: new Date().toISOString(),
        note: `Foto bukti tambahan/pengganti (riwayat foto sebelumnya tetap tersimpan)`,
      });
      addActivityLog({
        admin_name: user?.name ?? 'Admin',
        activity_type: 'Unggah Foto Bukti',
        target: payment.payment_number,
        detail: `Menambahkan ${created?.version ?? `Foto #${prevCount + 1}`} (${file.name}) setelah ${latestOld ? `${latestOld.version} (${latestOld.fileName})` : 'belum ada foto'}. Total riwayat foto tersimpan: ${prevCount + 1}.`,
        status: 'terkonfirmasi',
      });
      setFeedback(`${created?.version ?? 'Foto baru'} berhasil ditambahkan. Semua foto sebelumnya tetap tersimpan di riwayat.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveNote = () => {
    const prevNote = payment.admin_note ?? '';
    const nextNote = catatan.trim();
    updatePaymentNote(payment.id, nextNote);
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Ubah Catatan Pembayaran',
      target: payment.payment_number,
      detail: `Catatan internal dari "${prevNote || 'kosong'}" menjadi "${nextNote || 'kosong'}"`,
      status: 'terkonfirmasi',
    });
    setFeedback('Catatan internal berhasil disimpan.');
  };

  const strukUrl = `${window.location.origin}/struk/${payment.id}`;
  const waStrukMessage = `Halo Bapak/Ibu ${reg?.parent_name ?? ''}, pembayaran atas nama ${reg?.child_name ?? ''} (${payment.payment_number}) sebesar ${formatCurrency(payment.amount)} telah DISETUJUI. Klik link berikut untuk melihat & menyimpan Struk Pembayaran Resmi: ${strukUrl}`;

  const registrasi = payment.payment_type === 'registrasi_iuran_pertama' ? 150000 : 0;
  const iuran = payment.amount - registrasi;

  return (
    <AppLayout
      title={`Pembayaran ${payment.payment_number}`}
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'Daftar Pembayaran', to: '/pembayaran' },
        { label: payment.payment_number },
      ]}
    >
      <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:px-5 mb-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-zinc-100 border border-zinc-200 text-zinc-700">
            {payment.payment_number}
          </span>
          <PaymentStatusBadge status={payment.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <OutlinedButton onClick={() => setStrukOpen(true)} className="h-9 px-3 text-xs">
            Lihat &amp; Cetak Struk Resmi
          </OutlinedButton>
          <OutlinedButton onClick={() => navigate(-1)} className="h-9 px-3 text-xs">
            Kembali
          </OutlinedButton>
          {reg?.parent_whatsapp && (
            <a
              href={getWhatsAppUrl(reg.parent_whatsapp, waStrukMessage)}
              target="_blank"
              rel="noreferrer"
              className="h-9 px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center hover:bg-zinc-800"
            >
              Kirim Link Struk WA
            </a>
          )}
        </div>
      </div>

      {feedback && (
        <div className="mb-5 p-3.5 rounded-xl bg-zinc-950 text-white text-xs flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-zinc-400 hover:text-white cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {countdownSec > 0 && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-amber-900">
              Menunggu Orang Tua Mengunggah Ulang Bukti (Kesempatan {reuploadCount}/3)
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              Admin tidak dapat mengubah nominal atau mengganti foto bukti transfer milik orang tua.
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-xs font-mono font-bold text-amber-900 tabular-nums">
            Sisa Waktu: {formatCountdown(countdownSec)}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
              <div>
                <p className="text-xs text-zinc-500">Total Nominal (Terkunci)</p>
                <p className="text-3xl font-bold text-zinc-950 tabular-nums mt-0.5">
                  {formatCurrency(payment.amount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-zinc-500">Waktu Transaksi</p>
                <p className="text-xs font-medium text-zinc-950 mt-0.5 tabular-nums">
                  {formatDateTime(payment.created_at)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-zinc-500">Siswa Terdaftar</p>
                <p className="font-medium text-zinc-950 mt-0.5">{reg?.child_name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">No. Pendaftaran</p>
                <p className="font-mono text-xs text-zinc-800 mt-1">{reg?.registration_number ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Orang Tua / Wali</p>
                <p className="font-medium text-zinc-950 mt-0.5">{reg?.parent_name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">WhatsApp Orang Tua</p>
                {reg?.parent_whatsapp ? (
                  <a
                    href={getWhatsAppUrl(reg.parent_whatsapp)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs text-emerald-700 font-semibold hover:underline mt-1 inline-block"
                  >
                    {reg.parent_whatsapp}
                  </a>
                ) : (
                  <p className="text-xs text-zinc-500 mt-1">—</p>
                )}
              </div>
              <div>
                <p className="text-xs text-zinc-500">Jenis Pembayaran</p>
                <p className="font-medium text-zinc-950 mt-0.5">{formatPaymentType(payment.payment_type)}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Metode Pembayaran</p>
                <p className="font-medium text-zinc-950 mt-0.5">{formatPaymentMethod(payment.method)}</p>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 space-y-2 text-xs">
              {registrasi > 0 && (
                <div className="flex justify-between text-zinc-600">
                  <span>Biaya Registrasi</span>
                  <span className="tabular-nums">{formatCurrency(registrasi)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Iuran Latihan</span>
                <span className="tabular-nums">{formatCurrency(iuran)}</span>
              </div>
              <div className="flex justify-between font-semibold text-zinc-950 pt-2 border-t border-zinc-100">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(payment.amount)}</span>
              </div>
            </div>
          </div>

          {/* Riwayat Foto Bukti Pembayaran (BISA DIKLIK!) */}
          <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                  Riwayat Foto Bukti Pembayaran (Klik untuk Perbesar)
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Foto lama tidak pernah terhapus saat ada unggahan baru atau pengganti ({uploadLogs.length} foto tersimpan).
                </p>
              </div>
              <label className="h-8 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-medium inline-flex items-center hover:bg-zinc-50 transition-colors cursor-pointer">
                + Tambah Foto Bukti Baru
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAppendProofFile}
                  className="hidden"
                />
              </label>
            </div>
            {uploadLogs.length === 0 ? (
              <p className="text-xs text-zinc-500">Belum ada foto bukti diunggah.</p>
            ) : (
              <div className="space-y-2.5">
                {uploadLogs.map((log) => (
                  <button
                    type="button"
                    key={log.id}
                    onClick={() => setPreviewPhoto(log)}
                    className="w-full p-3 rounded-lg border border-zinc-200 bg-zinc-50/70 hover:border-zinc-950 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={log.previewUrl}
                        alt={log.fileName}
                        className="w-12 h-12 rounded object-cover border border-zinc-200 bg-white flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 break-words">
                          {log.version} — <span className="font-mono font-normal">{log.fileName}</span>
                        </p>
                        <p className="text-xs text-zinc-600 mt-0.5 break-words">{log.note}</p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-[11px] font-medium text-zinc-800">{log.uploadedBy}</p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">{formatDateTime(log.uploadedAt)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Panel Verifikasi Admin */}
        <div className="space-y-5">
          <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              Verifikasi Admin
            </h2>

            {payment.status !== 'terkonfirmasi' ? (
              <>
                <PrimaryButton fullWidth onClick={handleApprove}>
                  Setujui &amp; Aktifkan Siswa
                </PrimaryButton>

                <div className="pt-3 border-t border-zinc-100 space-y-2.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Jika foto bukti salah / buram, minta orang tua unggah ulang:
                  </label>
                  <input
                    type="text"
                    value={reuploadReason}
                    onChange={(e) => setReuploadReason(e.target.value)}
                    placeholder="Contoh: Nominal transfer tidak terlihat"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs focus:outline-none focus:border-zinc-950"
                  />
                  <OutlinedButton fullWidth onClick={handleRequestReupload} className="h-9 text-xs">
                    Minta Unggah Ulang (Batas 24 Jam)
                  </OutlinedButton>
                  {reg?.parent_whatsapp && (
                    <a
                      href={getWhatsAppUrl(
                        reg.parent_whatsapp,
                        `Halo Bapak/Ibu ${reg.parent_name}, kami dari admin Golden Combat Sport terkait transaksi ${payment.payment_number} (${reg.child_name}). Mohon kesediaannya untuk mengunggah ulang foto bukti transfer yang lebih jelas melalui halaman Cek Status.${reuploadReason.trim() ? ` Catatan: ${reuploadReason.trim()}.` : ''}`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium inline-flex items-center justify-center hover:bg-emerald-100 transition-colors"
                    >
                      Follow-up Minta Unggah Ulang via WA
                    </a>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  Pembayaran sudah disetujui dan siswa berstatus Aktif.
                </div>
                <OutlinedButton fullWidth onClick={() => setStrukOpen(true)} className="h-9 text-xs">
                  Buka Struk Resmi
                </OutlinedButton>
              </div>
            )}
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              Catatan Internal
            </h2>
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan tambahan..."
              className="w-full px-3 py-2 rounded-lg bg-white border border-zinc-200 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950 resize-none"
            />
            <OutlinedButton fullWidth onClick={handleSaveNote} className="h-8 text-xs">
              Simpan Catatan
            </OutlinedButton>
          </div>
        </div>
      </div>

      {/* Lightbox Foto Bukti */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 bg-zinc-950/60 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-zinc-200 max-w-lg w-full p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-zinc-950">
                  {previewPhoto.version} — {previewPhoto.fileName}
                </p>
                <p className="text-[11px] text-zinc-500">{formatDateTime(previewPhoto.uploadedAt)}</p>
              </div>
              <button onClick={() => setPreviewPhoto(null)} className="text-xs text-zinc-500 cursor-pointer">
                Tutup
              </button>
            </div>
            <img
              src={previewPhoto.previewUrl}
              alt={previewPhoto.fileName}
              className="w-full max-h-[65vh] object-contain rounded-lg border border-zinc-200 bg-zinc-50"
            />
          </div>
        </div>
      )}

      {/* Modal Struk Pembayaran Resmi */}
      {strukOpen && (
        <div
          onClick={() => setStrukOpen(false)}
          className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-50 rounded-2xl border border-zinc-200 max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between print:hidden">
              <p className="text-xs font-semibold text-zinc-950">Pratinjau Struk Pembayaran Resmi</p>
              <button onClick={() => setStrukOpen(false)} className="text-xs text-zinc-500 cursor-pointer">
                Tutup
              </button>
            </div>

            <StrukCard payment={payment} registration={reg} />

            <div className="space-y-3 print:hidden">
              <div>
                <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider mb-1.5 text-center">
                  Ukuran Kertas Cetak
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'thermal-58' as const, label: 'Kasir 58mm' },
                    { id: 'thermal-80' as const, label: 'Kasir 80mm' },
                    { id: 'pdf-a4' as const, label: 'PDF / A4' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrintMode(opt.id)}
                      className={[
                        'h-8 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer',
                        printMode === opt.id
                          ? 'bg-zinc-950 text-[#F5EB18] border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <PrimaryButton onClick={() => triggerReceiptPrint(printMode)} className="h-9 px-4 text-xs">
                  {printMode === 'pdf-a4' ? 'Simpan PDF (A4)' : `Cetak Struk (${printMode === 'thermal-58' ? '58mm' : '80mm'})`}
                </PrimaryButton>
                {reg?.parent_whatsapp && (
                  <a
                    href={getWhatsAppUrl(reg.parent_whatsapp, waStrukMessage)}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-4 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-medium inline-flex items-center hover:bg-zinc-100"
                  >
                    Kirim Link ke WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
