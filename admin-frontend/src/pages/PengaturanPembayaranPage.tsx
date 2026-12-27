import { useState } from 'react';
import AppLayout from '../components/AppLayout';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useData, type MasterPackage, type PaymentChannelMaster } from '../context/DataContext';
import { getApiToken } from '../utils/apiClient';
import { useSave } from '../hooks/useSave';
import { formatCurrency } from '../utils/formatters';

interface PaketDraft {
  id: string;
  nama: string;
  frekuensi: string;
  harga: string;
  aktif: boolean;
}

export default function PengaturanPembayaranPage() {
  const { user, addActivityLog } = useAuth();
  const { save, saving, saveError } = useSave();
  const online = Boolean(getApiToken());
  const {
    paymentChannels,
    settings,
    packages,
    saveSettings,
    savePackage,
    addPackage,
    deletePackage,
    addPaymentChannel,
    updatePaymentChannel,
    togglePaymentChannel,
    deletePaymentChannel,
  } = useData();

  const [editingChannel, setEditingChannel] = useState<PaymentChannelMaster | null>(null);
  const [confirmDeleteCh, setConfirmDeleteCh] = useState<PaymentChannelMaster | null>(null);
  const [confirmDeletePkg, setConfirmDeletePkg] = useState<MasterPackage | null>(null);

  const [newNama, setNewNama] = useState('');
  const [newNomor, setNewNomor] = useState('');
  const [newAtasNama, setNewAtasNama] = useState('Golden Combat Sport');
  const [newKategori, setNewKategori] = useState<PaymentChannelMaster['kategori']>('Transfer Bank');
  const [newQrisImage, setNewQrisImage] = useState<string>('');
  const [showAddChannel, setShowAddChannel] = useState(false);

  const [feeDraft, setRegFee] = useState<string | null>(null);
  const regFee = feeDraft ?? String(settings.biaya_registrasi ?? 0);
  const [showAddPkg, setShowAddPkg] = useState(false);
  const [editingPkg, setEditingPkg] = useState<PaketDraft | null>(null);
  const [newPkgNama, setNewPkgNama] = useState('');
  const [newPkgFrek, setNewPkgFrek] = useState('');
  const [newPkgHarga, setNewPkgHarga] = useState('');
  const [waDraft, setWaAdmin] = useState<string | null>(null);
  const waAdmin = waDraft ?? settings.whatsapp_admin ?? '';
  const [saved, setSaved] = useState(false);
  const [pkgError, setPkgError] = useState('');

  const monthlyPackages = packages.filter((p) => p.kode !== 'REGISTRASI');

  const handleQrisFile = (file: File | undefined, onLoaded: (dataUrl: string) => void) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,/i.test(reader.result)) {
        onLoaded(reader.result);
      }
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

  const handleSaveEditChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChannel) return;
    setSaved(false);
    if (!await save(() => updatePaymentChannel(editingChannel))) return;
    setEditingChannel(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (feeDraft === null && waDraft === null) return;
    if (!await save(() => saveSettings({
      ...(feeDraft !== null && { biaya_registrasi: Number(regFee) }),
      ...(waDraft !== null && { whatsapp_admin: waAdmin.trim() || null }),
    }))) return;
    setRegFee(null);
    setWaAdmin(null);
    addActivityLog({
      admin_name: user?.name ?? 'Super Admin',
      activity_type: 'Ubah Pengaturan Umum',
      target: 'Biaya Registrasi & WA Admin',
      detail: `Biaya registrasi ${formatCurrency(Number(regFee) || 0)}, WA Admin ${waAdmin.trim() || '-'}`,
      status: 'berhasil',
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <AppLayout
      title="Harga & Rekening"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Harga & Rekening' }]}
    >
      {saveError && <p role="alert" className="mb-4 text-sm text-rose-700">{saveError}</p>}
      {saved && !saveError && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
          {online ? 'Perubahan berhasil disimpan.' : 'Perubahan hanya tersimpan di perangkat ini.'}
        </div>
      )}

      <div className="space-y-6">
        {/* Data Master Metode Pembayaran */}
        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">Data Master Metode Pembayaran</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {online ? 'Halaman pembayaran mendukung tunai dan satu rekening transfer.' : 'Mode lokal. Metode hanya tersimpan di perangkat ini.'}
              </p>
            </div>
            {!online && !showAddChannel && (
              <PrimaryButton onClick={() => setShowAddChannel(true)} className="h-9 px-4 text-xs">
                + Tambah Rekening
              </PrimaryButton>
            )}
          </div>

          {!online && showAddChannel && (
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
                <PrimaryButton type="submit" disabled={saving} className="h-9 px-4 text-xs">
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
              {(!online || editingChannel.id === 'ch-transfer') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {editingChannel.kategori === 'Payment Gateway' ? 'Label Metode Tampil' : 'Nama Bank / Metode'}
                  </label>
                  <input
                    required
                    maxLength={60} value={editingChannel.nama}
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
                        maxLength={40} value={editingChannel.nomor}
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
                      maxLength={100} value={editingChannel.atasNama}
                      onChange={(e) => setEditingChannel({ ...editingChannel, atasNama: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                    />
                  </div>
                )}
              </div>
              )}
              {(!online || editingChannel.id === 'ch-tunai') && <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Instruksi Pembayaran</label>
                <input
                  maxLength={1000} value={editingChannel.instruksi}
                  onChange={(e) => setEditingChannel({ ...editingChannel, instruksi: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                />
              </div>}
              <div className="flex justify-end gap-2">
                <OutlinedButton type="button" onClick={() => setEditingChannel(null)} className="h-8 px-3 text-xs">
                  Batal
                </OutlinedButton>
                <PrimaryButton type="submit" disabled={saving} className="h-8 px-3 text-xs">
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
                        <OutlinedButton disabled={saving} onClick={() => setEditingChannel(online && ch.id === 'ch-transfer' ? {
                          ...ch, nama: settings.nama_bank ?? '', nomor: settings.no_rekening ?? '', atasNama: settings.atas_nama ?? '',
                        } : ch)} className="h-8 px-3 text-xs">
                          Atur
                        </OutlinedButton>
                        <OutlinedButton disabled={saving} onClick={() => {
                          setSaved(false);
                          void save(() => togglePaymentChannel(ch.id));
                        }} className="h-8 px-3 text-xs">
                          {ch.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </OutlinedButton>
                        {!online && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCh(ch)}
                          className="h-8 px-3 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50 cursor-pointer"
                        >
                          Hapus
                        </button>
                        )}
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
                  required disabled={saving} min={0} max={4294967295} value={regFee}
                  onChange={(e) => setRegFee(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400 mt-1">{formatCurrency(Number(regFee) || 0)}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-600 mt-6">Tarif berlaku untuk tagihan baru setelah disimpan. Tagihan yang sudah terbit tetap memakai harga sebelumnya.</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">WhatsApp Admin Resmi</label>
                <input
                  type="text"
                  disabled={saving} value={waAdmin}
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
                  onClick={async () => {
                    if (!newPkgNama.trim() || !newPkgHarga.trim()) return;
                    const nama = newPkgNama.trim();
                    const frekuensi = newPkgFrek.trim() || 'Fleksibel';
                    const harga = Math.max(0, Number(newPkgHarga) || 0);
                    try {
                      await addPackage({ nama, frekuensi, harga });
                      addActivityLog({
                        admin_name: user?.name ?? 'Super Admin',
                        activity_type: 'Tambah Paket Baru',
                        target: nama,
                        detail: `Menambahkan paket ${nama} (${formatCurrency(harga)})`,
                        status: 'berhasil',
                      });
                      setNewPkgNama('');
                      setNewPkgFrek('');
                      setNewPkgHarga('');
                      setShowAddPkg(false);
                      setPkgError('');
                    } catch (err) {
                      setPkgError(err instanceof Error ? err.message : 'Gagal menambahkan paket.');
                    }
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
                  onClick={async () => {
                    const prev = monthlyPackages.find((p) => p.id === editingPkg.id);
                    const harga = Math.max(0, Number(editingPkg.harga) || 0);
                    if (!await save(() => savePackage(editingPkg.id, {
                      nama: editingPkg.nama.trim(),
                      frekuensi: editingPkg.frekuensi.trim() || null,
                      harga,
                      aktif: editingPkg.aktif,
                    }))) return;
                    addActivityLog({
                      admin_name: user?.name ?? 'Super Admin',
                      activity_type: 'Ubah Tarif Paket',
                      target: editingPkg.nama,
                      detail: `Paket "${prev?.nama ?? editingPkg.nama}" (${formatCurrency(prev?.harga ?? 0)}) → "${editingPkg.nama}" (${formatCurrency(harga)})`,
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
                {monthlyPackages.map((pkg) => (
                  <tr key={pkg.id}>
                    <td className="py-3 px-3 font-medium text-zinc-950 whitespace-nowrap">{pkg.nama}</td>
                    <td className="py-3 px-3 text-xs text-zinc-600 whitespace-nowrap">{pkg.frekuensi || '—'}</td>
                    <td className="py-3 px-3 font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                      {formatCurrency(pkg.harga)}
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
                        <OutlinedButton
                          type="button"
                          onClick={() =>
                            setEditingPkg({
                              id: pkg.id,
                              nama: pkg.nama,
                              frekuensi: pkg.frekuensi ?? '',
                              harga: String(pkg.harga),
                              aktif: pkg.aktif,
                            })
                          }
                          className="h-8 px-3 text-xs"
                        >
                          Atur
                        </OutlinedButton>
                        <OutlinedButton
                          type="button"
                          onClick={async () => {
                            const activeCount = monthlyPackages.filter((p) => p.aktif).length;
                            if (pkg.aktif && activeCount <= 1) {
                              setPkgError('Minimal harus ada 1 paket aktif yang tersedia.');
                              return;
                            }
                            setPkgError('');
                            await save(() => savePackage(pkg.id, { aktif: !pkg.aktif }));
                          }}
                          className="h-8 px-3 text-xs"
                        >
                          {pkg.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </OutlinedButton>
                        <button
                          type="button"
                          onClick={() => {
                            if (monthlyPackages.length <= 1) {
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
            <PrimaryButton type="submit" disabled={saving || (feeDraft === null && waDraft === null)}>Simpan Pengaturan Umum</PrimaryButton>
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
        onConfirm={async () => {
          if (!confirmDeletePkg) return;
          try {
            await deletePackage(confirmDeletePkg.id);
            addActivityLog({
              admin_name: user?.name ?? 'Super Admin',
              activity_type: 'Hapus Paket Latihan',
              target: confirmDeletePkg.nama,
              detail: `Menghapus paket "${confirmDeletePkg.nama}" (${formatCurrency(confirmDeletePkg.harga)})`,
              status: 'berhasil',
            });
            setPkgError('');
          } catch (err) {
            setPkgError(err instanceof Error ? err.message : 'Gagal menghapus paket.');
          }
          setConfirmDeletePkg(null);
        }}
        onCancel={() => setConfirmDeletePkg(null)}
      />
    </AppLayout>
  );
}
