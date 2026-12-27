import { useState } from 'react';
import AppLayout from '../components/AppLayout';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import ConfirmModal from '../components/ConfirmModal';
import { useData, type PaymentChannelMaster } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/formatters';

interface MasterPackageItem {
  id: string;
  nama: string;
  frekuensi: string;
  harga: string;
  aktif: boolean;
}

const PKG_STORAGE_KEY = 'gcs_master_packages_v2';

const DEFAULT_PACKAGES: MasterPackageItem[] = [
  { id: 'pkg-1', nama: 'Paket 1', frekuensi: '4x / Bulan (1x seminggu)', harga: '150000', aktif: true },
  { id: 'pkg-2', nama: 'Paket 2', frekuensi: '8x / Bulan (2x seminggu)', harga: '250000', aktif: true },
];

export default function PengaturanPembayaranPage() {
  const { user, addActivityLog } = useAuth();
  const {
    paymentChannels,
    addPaymentChannel,
    updatePaymentChannel,
    togglePaymentChannel,
    deletePaymentChannel,
  } = useData();

  const [editingChannel, setEditingChannel] = useState<PaymentChannelMaster | null>(null);
  const [confirmDeleteCh, setConfirmDeleteCh] = useState<PaymentChannelMaster | null>(null);
  const [confirmDeletePkg, setConfirmDeletePkg] = useState<MasterPackageItem | null>(null);

  const [newNama, setNewNama] = useState('');
  const [newNomor, setNewNomor] = useState('');
  const [newAtasNama, setNewAtasNama] = useState('Golden Combat Sport');
  const [newKategori, setNewKategori] = useState<PaymentChannelMaster['kategori']>('Transfer Bank');
  const [newQrisImage, setNewQrisImage] = useState<string>('');
  const [showAddChannel, setShowAddChannel] = useState(false);

  const [regFee, setRegFee] = useState('150000');
  const [packages, setPackages] = useState<MasterPackageItem[]>(() => {
    try {
      const raw = localStorage.getItem(PKG_STORAGE_KEY);
      return raw ? JSON.parse(raw) : DEFAULT_PACKAGES;
    } catch {
      return DEFAULT_PACKAGES;
    }
  });
  const [showAddPkg, setShowAddPkg] = useState(false);
  const [editingPkg, setEditingPkg] = useState<MasterPackageItem | null>(null);
  const [newPkgNama, setNewPkgNama] = useState('');
  const [newPkgFrek, setNewPkgFrek] = useState('');
  const [newPkgHarga, setNewPkgHarga] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('2026-11-29');
  const [waAdmin, setWaAdmin] = useState('0818-0785-1183');
  const [saved, setSaved] = useState(false);
  const [pkgError, setPkgError] = useState('');

  const persistPackages = (next: MasterPackageItem[]) => {
    setPackages(next);
    localStorage.setItem(PKG_STORAGE_KEY, JSON.stringify(next));
  };

  const handleQrisFile = (file: File | undefined, onLoaded: (dataUrl: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNama.trim()) return;
    addPaymentChannel({
      kategori: newKategori,
      nama: newNama.trim(),
      nomor: newKategori === 'Payment Gateway' ? 'QRIS Foto' : (newNomor.trim() || '—'),
      atasNama: newKategori === 'Payment Gateway' ? 'Tertera di Foto QRIS' : (newAtasNama.trim() || 'Golden Combat Sport'),
      instruksi: newKategori === 'Payment Gateway' ? 'Scan foto QRIS lalu unggah bukti bayar.' : 'Ikuti petunjuk pembayaran yang tertera.',
      qrisImageUrl: newQrisImage || undefined,
      aktif: true,
    });
    setNewNama('');
    setNewNomor('');
    setNewQrisImage('');
    setShowAddChannel(false);
  };

  const handleSaveEditChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChannel) return;
    updatePaymentChannel(editingChannel);
    setEditingChannel(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <AppLayout
      title="Harga & Rekening"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Harga & Rekening' }]}
    >
      {saved && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
          Perubahan berhasil disimpan.
        </div>
      )}

      <div className="space-y-6">
        {/* Data Master Metode Pembayaran */}
        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">Data Master Metode Pembayaran</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Metode yang aktif otomatis muncul di halaman pembayaran.
              </p>
            </div>
            {!showAddChannel && (
              <PrimaryButton onClick={() => setShowAddChannel(true)} className="h-9 px-4 text-xs">
                + Tambah Rekening
              </PrimaryButton>
            )}
          </div>

          {showAddChannel && (
            <form onSubmit={handleAddChannel} className="p-4 mb-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Kategori</label>
                  <select
                    value={newKategori}
                    onChange={(e) => setNewKategori(e.target.value as PaymentChannelMaster['kategori'])}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  >
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Tunai">Tunai</option>
                    <option value="Payment Gateway">QRIS (Upload Foto QRIS)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {newKategori === 'Payment Gateway' ? 'Label Metode (misal: QRIS GoPay)' : 'Nama Bank / Metode'}
                  </label>
                  <input
                    required
                    value={newNama}
                    onChange={(e) => setNewNama(e.target.value)}
                    placeholder={newKategori === 'Payment Gateway' ? 'Contoh: QRIS GoPay / BCA' : 'Contoh: Transfer Bank Mandiri'}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  />
                </div>
                <div className={newKategori === 'Payment Gateway' ? 'sm:col-span-2' : ''}>
                  {newKategori === 'Payment Gateway' ? (
                    <>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Upload Foto QRIS (nama merchant sudah ada di gambar QRIS)
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleQrisFile(e.target.files?.[0], setNewQrisImage)}
                        className="w-full text-xs text-zinc-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-zinc-900 file:text-white cursor-pointer"
                      />
                    </>
                  ) : (
                    <>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Nomor Rekening</label>
                      <input
                        value={newNomor}
                        onChange={(e) => setNewNomor(e.target.value)}
                        placeholder="Contoh: 123000456789"
                        className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs font-mono"
                      />
                    </>
                  )}
                </div>
                {newKategori !== 'Payment Gateway' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Atas Nama</label>
                    <input
                      value={newAtasNama}
                      onChange={(e) => setNewAtasNama(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <OutlinedButton type="button" onClick={() => setShowAddChannel(false)} className="h-8 px-3 text-xs">
                  Batal
                </OutlinedButton>
                <PrimaryButton type="submit" className="h-9 px-4 text-xs">
                  Simpan
                </PrimaryButton>
              </div>
            </form>
          )}

          {editingChannel && (
            <form onSubmit={handleSaveEditChannel} className="p-4 mb-4 rounded-xl bg-zinc-50 border border-zinc-950 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-950">Atur Detail: {editingChannel.nama}</p>
                <button type="button" onClick={() => setEditingChannel(null)} className="text-xs text-zinc-500 cursor-pointer">
                  Tutup
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {editingChannel.kategori === 'Payment Gateway' ? 'Label Metode Tampil' : 'Nama Bank / Metode'}
                  </label>
                  <input
                    required
                    value={editingChannel.nama}
                    onChange={(e) => setEditingChannel({ ...editingChannel, nama: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  />
                </div>
                <div className={editingChannel.kategori === 'Payment Gateway' ? 'sm:col-span-2' : ''}>
                  {editingChannel.kategori === 'Payment Gateway' ? (
                    <>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Upload Foto QRIS (nama merchant mengikuti gambar QRIS)
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          handleQrisFile(e.target.files?.[0], (url) =>
                            setEditingChannel({
                              ...editingChannel,
                              qrisImageUrl: url,
                              nomor: 'QRIS Foto',
                              atasNama: 'Tertera di Foto QRIS',
                            })
                          )
                        }
                        className="w-full text-xs text-zinc-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-zinc-900 file:text-white cursor-pointer"
                      />
                      {editingChannel.qrisImageUrl && (
                        <img
                          src={editingChannel.qrisImageUrl}
                          alt="Preview QRIS"
                          className="mt-2 h-24 w-24 object-contain rounded-lg border border-zinc-200 bg-white p-1"
                        />
                      )}
                    </>
                  ) : (
                    <>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">No. Rekening</label>
                      <input
                        value={editingChannel.nomor}
                        onChange={(e) => setEditingChannel({ ...editingChannel, nomor: e.target.value })}
                        placeholder="Isi nomor rekening"
                        className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs font-mono"
                      />
                    </>
                  )}
                </div>
                {editingChannel.kategori !== 'Payment Gateway' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Atas Nama</label>
                    <input
                      value={editingChannel.atasNama}
                      onChange={(e) => setEditingChannel({ ...editingChannel, atasNama: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Instruksi Pembayaran</label>
                <input
                  value={editingChannel.instruksi}
                  onChange={(e) => setEditingChannel({ ...editingChannel, instruksi: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <OutlinedButton type="button" onClick={() => setEditingChannel(null)} className="h-8 px-3 text-xs">
                  Batal
                </OutlinedButton>
                <PrimaryButton type="submit" className="h-8 px-3 text-xs">
                  Simpan Pengaturan
                </PrimaryButton>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['Kategori', 'Nama Metode / Bank', 'No. Rekening / ID', 'Atas Nama', 'Status', 'Aksi'].map((col) => (
                    <th
                      key={col}
                      className={[
                        'py-2.5 px-3 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap',
                        col === 'Aksi' ? 'text-right' : 'text-left',
                      ].join(' ')}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {paymentChannels.map((ch) => (
                  <tr key={ch.id}>
                    <td className="py-3 px-3 text-xs text-zinc-600 whitespace-nowrap">{ch.kategori}</td>
                    <td className="py-3 px-3 font-medium text-zinc-950 whitespace-nowrap">{ch.nama}</td>
                    <td className="py-3 px-3 font-mono text-xs text-zinc-700 whitespace-nowrap">
                      {ch.qrisImageUrl ? (
                        <span className="inline-flex items-center gap-1.5">
                          <img src={ch.qrisImageUrl} alt="QRIS" className="w-7 h-7 object-contain rounded border border-zinc-200 bg-white" />
                          <span>Foto QRIS</span>
                        </span>
                      ) : (
                        ch.nomor
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-600 whitespace-nowrap">{ch.atasNama}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          ch.aktif
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${ch.aktif ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                        {ch.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <OutlinedButton onClick={() => setEditingChannel(ch)} className="h-8 px-3 text-xs">
                          Atur
                        </OutlinedButton>
                        <OutlinedButton onClick={() => togglePaymentChannel(ch.id)} className="h-8 px-3 text-xs">
                          {ch.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </OutlinedButton>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCh(ch)}
                          className="h-8 px-3 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Data Master Harga Paket & Registrasi */}
        <form onSubmit={handleSave} className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">Data Master Tarif &amp; Harga Paket</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Semua paket bisa diubah, dinonaktifkan, atau dihapus sewaktu-waktu (minimal sisakan 1 paket aktif).
              </p>
            </div>
            {!showAddPkg && (
              <PrimaryButton type="button" onClick={() => setShowAddPkg(true)} className="h-9 px-4 text-xs">
                + Tambah Paket
              </PrimaryButton>
            )}
          </div>

          {pkgError && (
            <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {pkgError}
            </div>
          )}

          <div className="p-4 rounded-xl bg-zinc-50/70 border border-zinc-200 space-y-3">
            <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
              Pengaturan Umum &amp; Biaya Registrasi
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Biaya Registrasi Awal (Rp)</label>
                <input
                  type="number"
                  value={regFee}
                  onChange={(e) => setRegFee(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400 mt-1">{formatCurrency(Number(regFee) || 0)}</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Berlaku Mulai Tanggal</label>
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">WhatsApp Admin Resmi</label>
                <input
                  type="text"
                  value={waAdmin}
                  onChange={(e) => setWaAdmin(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950 font-mono"
                />
              </div>
            </div>
          </div>

          {showAddPkg && (
            <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
              <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                Tambah Paket Latihan Baru
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Nama Paket</label>
                  <input
                    value={newPkgNama}
                    onChange={(e) => setNewPkgNama(e.target.value)}
                    placeholder="Contoh: Paket 3 / Paket Hemat"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Frekuensi Latihan</label>
                  <input
                    value={newPkgFrek}
                    onChange={(e) => setNewPkgFrek(e.target.value)}
                    placeholder="Contoh: 12x / bulan"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Tarif per Bulan (Rp)</label>
                  <input
                    type="number"
                    value={newPkgHarga}
                    onChange={(e) => setNewPkgHarga(e.target.value)}
                    placeholder="Contoh: 320000"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <OutlinedButton type="button" onClick={() => setShowAddPkg(false)} className="h-8 px-3 text-xs">
                  Batal
                </OutlinedButton>
                <PrimaryButton
                  type="button"
                  onClick={() => {
                    if (!newPkgNama.trim() || !newPkgHarga.trim()) return;
                    const created: MasterPackageItem = {
                      id: `pkg-${Date.now()}`,
                      nama: newPkgNama.trim(),
                      frekuensi: newPkgFrek.trim() || 'Fleksibel',
                      harga: newPkgHarga.trim(),
                      aktif: true,
                    };
                    persistPackages([...packages, created]);
                    addActivityLog({
                      admin_name: user?.name ?? 'Super Admin',
                      activity_type: 'Tambah Paket Baru',
                      target: created.nama,
                      detail: `Menambahkan paket ${created.nama} (${formatCurrency(Number(created.harga) || 0)})`,
                      status: 'berhasil',
                    });
                    setNewPkgNama('');
                    setNewPkgFrek('');
                    setNewPkgHarga('');
                    setShowAddPkg(false);
                    setPkgError('');
                  }}
                  className="h-9 px-4 text-xs"
                >
                  Simpan Paket
                </PrimaryButton>
              </div>
            </div>
          )}

          {editingPkg && (
            <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-950 space-y-3">
              <p className="text-xs font-semibold text-zinc-950">Atur Paket: {editingPkg.nama}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Nama Paket</label>
                  <input
                    value={editingPkg.nama}
                    onChange={(e) => setEditingPkg({ ...editingPkg, nama: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Frekuensi Latihan</label>
                  <input
                    value={editingPkg.frekuensi}
                    onChange={(e) => setEditingPkg({ ...editingPkg, frekuensi: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Tarif per Bulan (Rp)</label>
                  <input
                    type="number"
                    value={editingPkg.harga}
                    onChange={(e) => setEditingPkg({ ...editingPkg, harga: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <OutlinedButton type="button" onClick={() => setEditingPkg(null)} className="h-8 px-3 text-xs">
                  Batal
                </OutlinedButton>
                <PrimaryButton
                  type="button"
                  onClick={() => {
                    const prev = packages.find((p) => p.id === editingPkg.id);
                    const next = packages.map((p) => (p.id === editingPkg.id ? editingPkg : p));
                    persistPackages(next);
                    addActivityLog({
                      admin_name: user?.name ?? 'Super Admin',
                      activity_type: 'Ubah Tarif Paket',
                      target: editingPkg.nama,
                      detail: `Paket "${prev?.nama ?? editingPkg.nama}" (${formatCurrency(Number(prev?.harga) || 0)}) → "${editingPkg.nama}" (${formatCurrency(Number(editingPkg.harga) || 0)})`,
                      status: 'berhasil',
                    });
                    setEditingPkg(null);
                  }}
                  className="h-8 px-3 text-xs"
                >
                  Simpan Paket
                </PrimaryButton>
              </div>
            </div>
          )}

          <div className="overflow-x-auto border-t border-zinc-100 pt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['Nama Paket', 'Frekuensi Latihan', 'Tarif / Bulan', 'Status', 'Aksi'].map((col) => (
                    <th
                      key={col}
                      className={[
                        'py-2.5 px-3 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap',
                        col === 'Aksi' ? 'text-right' : 'text-left',
                      ].join(' ')}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {packages.map((pkg) => (
                  <tr key={pkg.id}>
                    <td className="py-3 px-3 font-medium text-zinc-950 whitespace-nowrap">{pkg.nama}</td>
                    <td className="py-3 px-3 text-xs text-zinc-600 whitespace-nowrap">{pkg.frekuensi}</td>
                    <td className="py-3 px-3 font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                      {formatCurrency(Number(pkg.harga) || 0)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          pkg.aktif
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${pkg.aktif ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                        {pkg.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <OutlinedButton type="button" onClick={() => setEditingPkg(pkg)} className="h-8 px-3 text-xs">
                          Atur
                        </OutlinedButton>
                        <OutlinedButton
                          type="button"
                          onClick={() => {
                            const activeCount = packages.filter((p) => p.aktif).length;
                            if (pkg.aktif && activeCount <= 1) {
                              setPkgError('Minimal harus ada 1 paket aktif yang tersedia.');
                              return;
                            }
                            setPkgError('');
                            const next = packages.map((p) => (p.id === pkg.id ? { ...p, aktif: !p.aktif } : p));
                            persistPackages(next);
                          }}
                          className="h-8 px-3 text-xs"
                        >
                          {pkg.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </OutlinedButton>
                        <button
                          type="button"
                          onClick={() => {
                            if (packages.length <= 1) {
                              setPkgError('Minimal harus tersisa 1 paket latihan.');
                              return;
                            }
                            setPkgError('');
                            setConfirmDeletePkg(pkg);
                          }}
                          className="h-8 px-3 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <PrimaryButton type="submit">Simpan Pengaturan Umum</PrimaryButton>
          </div>
        </form>
      </div>
      <ConfirmModal
        isOpen={Boolean(confirmDeleteCh)}
        title="Hapus Metode Pembayaran"
        message={`Yakin ingin menghapus metode "${confirmDeleteCh?.nama}" (${confirmDeleteCh?.kategori})?`}
        confirmLabel="Ya, Hapus"
        onConfirm={() => {
          if (!confirmDeleteCh) return;
          deletePaymentChannel(confirmDeleteCh.id);
          addActivityLog({
            admin_name: user?.name ?? 'Super Admin',
            activity_type: 'Hapus Metode Pembayaran',
            target: confirmDeleteCh.nama,
            detail: `Menghapus metode pembayaran ${confirmDeleteCh.nama} (${confirmDeleteCh.kategori})`,
            status: 'berhasil',
          });
          setConfirmDeleteCh(null);
        }}
        onCancel={() => setConfirmDeleteCh(null)}
      />
      <ConfirmModal
        isOpen={Boolean(confirmDeletePkg)}
        title="Hapus Paket Latihan"
        message={`Yakin ingin menghapus "${confirmDeletePkg?.nama}" (${formatCurrency(Number(confirmDeletePkg?.harga) || 0)}) dari daftar paket?`}
        confirmLabel="Ya, Hapus"
        onConfirm={() => {
          if (!confirmDeletePkg) return;
          const next = packages.filter((p) => p.id !== confirmDeletePkg.id);
          persistPackages(next);
          addActivityLog({
            admin_name: user?.name ?? 'Super Admin',
            activity_type: 'Hapus Paket Latihan',
            target: confirmDeletePkg.nama,
            detail: `Menghapus paket "${confirmDeletePkg.nama}" (${formatCurrency(Number(confirmDeletePkg.harga) || 0)})`,
            status: 'berhasil',
          });
          setConfirmDeletePkg(null);
        }}
        onCancel={() => setConfirmDeletePkg(null)}
      />
    </AppLayout>
  );
}
