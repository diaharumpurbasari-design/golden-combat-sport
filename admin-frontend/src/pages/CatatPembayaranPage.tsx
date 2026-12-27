import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import StrukCard from '../components/StrukCard';
import { useAuth } from '../context/AuthContext';
import { useData, type ExtendedPayment, type ProofLogEntry } from '../context/DataContext';
import type { PaymentMethod, PaymentType } from '../types';
import { formatCurrency, formatDateTime, formatPackage, formatSchedule } from '../utils/formatters';
import { triggerReceiptPrint } from '../utils/printReceipt';

import { jakartaDate } from '../utils/calendar';

type DurasiOption = 1 | 3 | 6 | 12;

export default function CatatPembayaranPage() {
  const navigate = useNavigate();
  const { user, addActivityLog } = useAuth();
  const {
    registrations,
    payments,
    paymentChannels,
    settings,
    packagePrice,
    createPayment,
  } = useData();
  const [searchParams] = useSearchParams();
  const initialRegId = searchParams.get('registrationId') ?? registrations[0]?.id ?? '';

  const activeChannels = paymentChannels.filter((c) => c.aktif);

  const [chosenId, setSelectedRegId] = useState(initialRegId);
  const selectedRegId = chosenId || initialRegId;
  const [studentQuery, setStudentQuery] = useState('');
  const filteredRegistrations = registrations.filter((r) => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.child_name.toLowerCase().includes(q) ||
      r.registration_number.toLowerCase().includes(q) ||
      r.parent_whatsapp.includes(q)
    );
  });
  const reg = registrations.find((r) => r.id === selectedRegId);

  const hasPaidRegistration = reg?.has_paid_registration || payments.some(
    (p) => p.registration_id === reg?.id && p.status === 'terkonfirmasi'
  );

  const [durasiBulan, setDurasiBulan] = useState<DurasiOption | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState(activeChannels[0]?.id ?? 'ch-1');
  const [beasiswaPct, setBeasiswaPct] = useState<'invoice' | '0' | '50' | '100'>('invoice');
  const [alasanDiskon, setAlasanDiskon] = useState('');
  const [catatan, setCatatan] = useState('');
  const [proofHistory, setProofHistory] = useState<ProofLogEntry[]>([]);
  const [proofFiles, setProofFiles] = useState<{ file: File; note?: string }[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<ProofLogEntry | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedBill, setConfirmedBill] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [createdPayment, setCreatedPayment] = useState<ExtendedPayment | null>(null);

  const selectedChannel =
    activeChannels.find((c) => c.id === selectedChannelId) ?? activeChannels[0];
  const isTunai = selectedChannel?.kategori === 'Tunai';

  const clearProof = () => {
    proofHistory.forEach((proof) => URL.revokeObjectURL(proof.previewUrl));
    setProofHistory([]);
    setProofFiles([]);
    setPreviewPhoto(null);
    setConfirmedBill('');
  };

  const handleSelectStudent = (newId: string) => {
    if (newId === selectedRegId) return;
    setSelectedRegId(newId);
    setDurasiBulan(null);
    setBeasiswaPct('invoice');
    setAlasanDiskon('');
    setCatatan('');
    setErrorMsg('');
    clearProof();
  };

  if (!reg) {
    return (
      <AppLayout
        title="Catat Pembayaran"
        breadcrumbs={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Daftar Pembayaran', to: '/pembayaran' },
          { label: 'Catat Pembayaran' },
        ]}
      >
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-3 max-w-lg mx-auto">
          <h2 className="text-base font-semibold text-zinc-950">{selectedRegId ? 'Data siswa tidak tersedia' : 'Belum ada data siswa'}</h2>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Buka Data Pendaftar untuk memilih siswa reguler yang akan dibayar.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <OutlinedButton onClick={() => navigate('/pembayaran')} className="h-9 px-3.5 text-xs">
              Kembali ke Pembayaran
            </OutlinedButton>
            <PrimaryButton onClick={() => navigate('/data-pendaftar')} className="h-9 px-4 text-xs">
              Buka Data Pendaftar
            </PrimaryButton>
          </div>
        </div>
      </AppLayout>
    );
  }

  const invoice = reg.open_invoice;
  const includeRegistrasi = invoice ? !invoice.renewal : !hasPaidRegistration;
  const jumlahBulan = invoice?.renewal ? invoice.duration_months : durasiBulan ?? invoice?.duration_months ?? 1;
  const sameInvoice = invoice?.duration_months === jumlahBulan;
  const biayaRegistrasi = sameInvoice ? invoice.registration_fee : settings.biaya_registrasi;
  const registrasi = includeRegistrasi ? biayaRegistrasi : 0;
  const subtotalIuran = sameInvoice ? invoice.tuition : packagePrice(reg.package_code ?? reg.package) * jumlahBulan;
  const savedDiscount = sameInvoice ? invoice.discount_amount : 0;
  const diskonNum = beasiswaPct === 'invoice' ? savedDiscount : Math.round(subtotalIuran * Number(beasiswaPct) / 100);
  const totalTagihan = Math.max(0, registrasi + subtotalIuran - diskonNum);

  const bill = [reg.id, reg.last_invoice_id, invoice?.id, jumlahBulan, totalTagihan, diskonNum, selectedChannel?.id].join('/');
  const confirmed = confirmedBill === bill;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    e.target.value = '';
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Setiap bukti pembayaran maksimal 5 MB.');
      return;
    }
    const note = isTunai ? 'Foto struk / kwitansi tunai' : 'Foto bukti transfer';
    const previewUrl = URL.createObjectURL(file);
    setProofFiles((prev) => [...prev, { file, note }]);
    setProofHistory((prev) => [
      ...prev,
      {
        id: `up-${Date.now()}`,
        version: `Foto #${prev.length + 1}`,
        fileName: file.name,
        previewUrl,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user?.name ?? 'Admin',
        note,
      },
    ]);
  };

  const handleSubmit = async () => {
    if (isSaving) return;
    if (!selectedChannel || !filteredRegistrations.some((item) => item.id === selectedRegId)) {
      setErrorMsg('Pilih siswa dan metode pembayaran yang tersedia.');
      return;
    }
    if (isTunai && proofHistory.length === 0) {
      setErrorMsg(
        'Untuk pembayaran tunai, admin wajib mengunggah foto struk atau kwitansi terlebih dahulu agar data tetap jujur dan aman.'
      );
      return;
    }
    if (!confirmed) {
      setErrorMsg('Centang persetujuan di bawah terlebih dahulu sebelum menyimpan ya.');
      return;
    }
    setErrorMsg('');
    setIsSaving(true);

    const mappedMethod: PaymentMethod = isTunai ? 'tunai' : 'transfer_manual';
    const mappedType: PaymentType = includeRegistrasi
      ? 'registrasi_iuran_pertama'
      : 'iuran_bulan_berikutnya';

    try {
      const created = await createPayment(
        {
          registration_id: reg.id,
          invoice_id: invoice?.id,
          last_invoice_id: reg.last_invoice_id,
          payment_type: mappedType,
          method: mappedMethod,
          amount: totalTagihan,
          payment_date: jakartaDate(),
          status: 'menunggu_konfirmasi',
          admin_note: catatan.trim() || undefined,
          recorded_by: user?.name ?? 'Admin',
          duration_months: jumlahBulan,
          discount_amount: diskonNum,
          discount_reason: alasanDiskon.trim() || undefined,
          upload_logs: proofHistory,
        },
        proofFiles
      );

      addActivityLog({
        admin_name: user?.name ?? 'Admin',
        activity_type: 'Catat Pembayaran',
        target: created.payment_number,
        detail: `Mencatat pembayaran ${selectedChannel?.nama ?? 'Tunai'} ${formatCurrency(totalTagihan)} (${jumlahBulan} bulan) untuk ${reg.child_name} — menunggu verifikasi`,
        status: 'menunggu_konfirmasi',
      });
      setCreatedPayment(created);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal menyimpan pembayaran: ${err.message}`
          : 'Gagal menyimpan pembayaran ke server. Pastikan Laravel & MySQL sedang aktif.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppLayout
      title="Catat Pembayaran"
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'Daftar Pembayaran', to: '/pembayaran' },
        { label: 'Catat Pembayaran' },
      ]}
    >
      {createdPayment ? (
        <div className="space-y-5 max-w-lg mx-auto">
          <div className="bg-white border border-zinc-200 rounded-xl p-6 text-center space-y-3 print:hidden">
            <h2 className="text-base font-semibold text-zinc-950">Pembayaran Tersimpan (Menunggu Verifikasi)</h2>
            <p className="text-xs text-zinc-600">
              Pembayaran untuk <span className="font-semibold text-zinc-950">{reg.child_name}</span> sudah masuk ke antrean Perlu Verifikasi. Anda bisa langsung mencetak struk sementara atau cek &amp; setujui sekarang.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <OutlinedButton onClick={() => triggerReceiptPrint('thermal-58')} className="h-9 px-3.5 text-xs">
                Cetak Struk 58mm
              </OutlinedButton>
              <OutlinedButton onClick={() => triggerReceiptPrint('pdf-a4')} className="h-9 px-3.5 text-xs">
                Simpan PDF
              </OutlinedButton>
              <OutlinedButton onClick={() => navigate('/pembayaran')} className="h-9 px-3.5 text-xs">
                Lihat Daftar Pembayaran
              </OutlinedButton>
              <PrimaryButton onClick={() => navigate(`/pembayaran/${createdPayment.id}`)} className="h-9 px-4 text-xs">
                Cek &amp; Setujui Sekarang
              </PrimaryButton>
            </div>
          </div>
          <StrukCard payment={createdPayment} registration={reg} />
        </div>
      ) : (
        <div className="space-y-6 w-full">
          {/* Info Siswa & Ringkasan Tagihan (Lebar Penuh di Atas) */}
          <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Info Siswa</h2>
                <StatusBadge status={reg.status} />
              </div>
              <div className="text-sm font-bold text-zinc-950">
                Total Bayar: <span className="text-base">{formatCurrency(totalTagihan)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-3 text-xs">
              <div>
                <p className="text-zinc-500">No. Pendaftaran</p>
                <p className="font-semibold text-zinc-950 mt-0.5">{reg.registration_number}</p>
              </div>
              <div>
                <p className="text-zinc-500">Nama Anak</p>
                <p className="font-semibold text-zinc-950 mt-0.5">{reg.child_name}</p>
              </div>
              <div>
                <p className="text-zinc-500">Asal Daftar</p>
                <p className="text-zinc-800 mt-0.5">{reg.source === 'walk_in' ? 'Input Admin' : 'Daftar Online'}</p>
              </div>
              <div>
                <p className="text-zinc-500">Paket</p>
                <p className="text-zinc-800 mt-0.5">{formatPackage(reg.package)}</p>
              </div>
              <div>
                <p className="text-zinc-500">Kuota</p>
                <p className="text-zinc-800 mt-0.5">{reg.package === 'paket_1' ? '4x / bulan' : '8x / bulan'}</p>
              </div>
              <div>
                <p className="text-zinc-500">Jadwal</p>
                <p className="text-zinc-800 mt-0.5">{reg.schedule_label ?? formatSchedule(reg.schedule)}</p>
              </div>
            </div>
          </div>

          {/* Form Catat Pembayaran (Lebar Sama Persis) */}
          <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Cari &amp; Pilih Siswa</label>
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setStudentQuery(val);
                  const firstMatch = registrations.find((r) => {
                    const q = val.trim().toLowerCase();
                    return !q || r.child_name.toLowerCase().includes(q) || r.registration_number.toLowerCase().includes(q) || r.parent_whatsapp.includes(q);
                  });
                  if (firstMatch) handleSelectStudent(firstMatch.id);
                  else setConfirmedBill('');
                }}
                placeholder="Ketik nama siswa, nomor pendaftaran (GCS-...), atau WA..."
                className="w-full h-9 px-3 mb-2 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
              <select
                value={selectedRegId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                {filteredRegistrations.length === 0 ? (
                  <option value={selectedRegId}>Tidak ada siswa yang cocok</option>
                ) : (
                  filteredRegistrations.map((r) => {
                    const paid = r.has_paid_registration || payments.some((p) => p.registration_id === r.id && p.status === 'terkonfirmasi');
                    return (
                      <option key={r.id} value={r.id}>
                        {r.registration_number} — {r.child_name} ({paid ? 'Perpanjangan' : 'Tagihan Baru'} · {r.source === 'walk_in' ? 'Di Tempat' : 'Online'})
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Jenis Tagihan (Otomatis Sistem)</label>
                <div className="w-full h-10 px-3 rounded-lg bg-zinc-50 border border-zinc-200 text-sm font-medium text-zinc-900 flex items-center">
                  {includeRegistrasi ? 'Registrasi + Bulan Pertama' : 'Perpanjangan Iuran'}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Durasi Pembayaran</label>
                <select
                  value={jumlahBulan}
                  disabled={invoice?.renewal}
                  onChange={(e) => setDurasiBulan(Number(e.target.value) as DurasiOption)}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                >
                  <option value={1}>1 Bulan</option>
                  <option value={3}>3 Bulan</option>
                  <option value={6}>6 Bulan</option>
                  <option value={12}>12 Bulan (1 Tahun)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Metode Pembayaran (Dari Pengaturan)</label>
                <select
                  value={selectedChannel?.id ?? ''}
                  onChange={(e) => {
                    setSelectedChannelId(e.target.value);
                    clearProof();
                  }}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                >
                  {activeChannels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Beasiswa khusus iuran */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Beasiswa Prestasi Lomba (Khusus Iuran)
                </label>
                <select
                  value={beasiswaPct === 'invoice' && !savedDiscount ? '0' : beasiswaPct}
                  onChange={(e) => setBeasiswaPct(e.target.value as typeof beasiswaPct)}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                >
                  {savedDiscount > 0 && <option value="invoice">Diskon invoice {formatCurrency(savedDiscount)}</option>}
                  <option value="0">Normal (Tanpa Beasiswa)</option>
                  <option value="50">Beasiswa 50% Iuran</option>
                  <option value="100">Beasiswa 100% Iuran</option>
                </select>
                {includeRegistrasi && <p className="text-[11px] text-zinc-500 mt-1">
                  Biaya registrasi {formatCurrency(biayaRegistrasi)} tetap dan tidak dipotong.
                </p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Keterangan Beasiswa (Opsional)</label>
                <input
                  type="text"
                  value={alasanDiskon}
                  onChange={(e) => setAlasanDiskon(e.target.value)}
                  placeholder="Contoh: Disiplin & berprestasi di kejuaraan"
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            {/* Upload Foto Struk / Kwitansi */}
            <div className="p-4 rounded-xl border border-zinc-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-900">
                    Foto Struk / Kwitansi {isTunai ? '(Wajib)' : '(Opsional)'}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Klik foto yang sudah diunggah untuk memperbesar pratinjau.
                  </p>
                </div>
                <label className="h-9 px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center cursor-pointer hover:bg-zinc-800">
                  + Unggah Foto
                  <input type="file" accept="image/jpeg,image/png" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>

              {proofHistory.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-zinc-100">
                  <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                    Riwayat Foto Bukti ({proofHistory.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {proofHistory.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setPreviewPhoto(item)}
                        className="flex items-center gap-3 p-2.5 rounded-lg bg-zinc-50 border border-zinc-200 hover:border-zinc-950 transition-colors text-left cursor-pointer"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.fileName}
                          className="w-11 h-11 rounded object-cover border border-zinc-200 flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-950 break-words">
                            {item.version} · {item.fileName}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {formatDateTime(item.uploadedAt)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Catatan Admin</label>
              <textarea
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Diterima oleh admin di lokasi latihan"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 resize-none"
              />
            </div>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmedBill(e.target.checked ? bill : '')}
                className="mt-0.5 w-4 h-4 rounded accent-zinc-950"
              />
              <span className="text-xs text-zinc-600 leading-relaxed">
                Saya memastikan nominal dan foto bukti pembayaran sudah sesuai.
              </span>
            </label>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <OutlinedButton type="button" onClick={() => navigate(-1)}>
                Kembali
              </OutlinedButton>
              <PrimaryButton onClick={() => void handleSubmit()} disabled={isSaving || !selectedChannel || filteredRegistrations.length === 0}>
                {isSaving ? 'Menyimpan...' : 'Simpan Pembayaran'}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Foto Bukti */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 bg-zinc-950/60 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-zinc-200 max-w-lg w-full p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-950">
                {previewPhoto.version} — {previewPhoto.fileName}
              </p>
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
    </AppLayout>
  );
}
