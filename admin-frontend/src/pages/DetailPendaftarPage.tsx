import { useSave } from '../hooks/useSave';
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge, { PaymentStatusBadge } from '../components/StatusBadge';
import { PrimaryButton, OutlinedButton } from '../components/Buttons';
import { useAuth } from '../context/AuthContext';
import { useData, type ExtendedRegistration } from '../context/DataContext';
import type { Package, RegistrationStatus, Schedule } from '../types';
import {
  formatCurrency,
  formatDateTime,
  formatPackage,
  formatPaymentMethod,
  formatPaymentType,
  formatSchedule,
  getWhatsAppUrl,
} from '../utils/formatters';

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="py-2.5 border-b border-zinc-100 last:border-0">
      <p className="text-[11px] text-zinc-500 mb-0.5">{label}</p>
      <p className={`text-sm text-zinc-950 font-medium break-words ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </p>
    </div>
  );
}

export default function DetailPendaftarPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { registrations, isSyncing } = useData();
  const reg = registrations.find((item) => item.id === id);
  if (!reg && isSyncing) {
    return <AppLayout title="Memuat data"><p role="status">Memuat data…</p></AppLayout>;
  }
  if (!reg) {
    return (
      <AppLayout title="Pendaftar tidak ditemukan">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-3 max-w-lg mx-auto">
          <h2 className="text-base font-semibold text-zinc-950">Data pendaftar tidak tersedia</h2>
          <p className="text-xs text-zinc-600 leading-relaxed">Muat ulang halaman atau kembali ke daftar pendaftar.</p>
          <OutlinedButton onClick={() => navigate('/data-pendaftar')} className="h-9 px-3.5 text-xs">
            Kembali ke Data Pendaftar
          </OutlinedButton>
        </div>
      </AppLayout>
    );
  }

  return <DetailPendaftar key={reg.id} reg={reg} />;
}

function DetailPendaftar({ reg }: { reg: ExtendedRegistration }) {
  const { save, saving, saveError } = useSave();
  const navigate = useNavigate();
  const { user, addActivityLog } = useAuth();
  const { payments: allPayments, updateRegistration } = useData();

  const payments = allPayments.filter((p) => p.registration_id === reg.id);

  const calcAgeFromDate = (dob: string, fallback: number) => {
    if (!dob) return fallback;
    const diff = Date.now() - new Date(dob).getTime();
    const a = Math.floor(diff / (365.25 * 24 * 3600 * 1000));
    return a > 0 && a < 100 ? a : fallback;
  };

  const [editing, setEditing] = useState(false);
  const [childName, setChildName] = useState(reg.child_name);
  const [gender, setGender] = useState<'laki_laki' | 'perempuan'>(reg.gender);
  const [birthPlace, setBirthPlace] = useState(reg.birth_place ?? '');
  const [birthDate, setBirthDate] = useState(reg.birth_date ?? '');
  const [age, setAge] = useState(String(reg.age));
  const [parentName, setParentName] = useState(reg.parent_name);
  const [parentWa, setParentWa] = useState(reg.parent_whatsapp);
  const [parentEmail, setParentEmail] = useState(reg.parent_email === '-' ? '' : reg.parent_email ?? '');
  const [parentInstagram, setParentInstagram] = useState(reg.parent_instagram === '-' ? '' : reg.parent_instagram ?? '');
  const [address, setAddress] = useState(reg.address);
  const [healthHistory, setHealthHistory] = useState(reg.health_history);
  const [pkg, setPkg] = useState<Package>(reg.package);
  const [schedule, setSchedule] = useState<Schedule>(reg.schedule);
  const [regStatus, setRegStatus] = useState<RegistrationStatus>(reg.status);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextChild = childName.trim();
    const nextBirthPlace = birthPlace.trim();
    const nextBirthDate = birthDate.trim();
    const nextAge = nextBirthDate ? calcAgeFromDate(nextBirthDate, Number(age) || reg.age) : (Number(age) || reg.age);
    const nextParent = parentName.trim();
    const nextWa = parentWa.trim();
    const nextEmail = parentEmail.trim();
    const nextIg = parentInstagram.trim();
    const nextAddress = address.trim();
    const nextHealth = healthHistory.trim();

    const changes: string[] = [];
    if (reg.child_name !== nextChild) changes.push(`Nama Anak: "${reg.child_name}" → "${nextChild}"`);
    if (reg.gender !== gender) changes.push(`Jenis Kelamin: "${reg.gender}" → "${gender}"`);
    if ((reg.birth_place ?? '') !== nextBirthPlace) changes.push(`Tempat Lahir: "${reg.birth_place || '-'}" → "${nextBirthPlace || '-'}"`);
    if ((reg.birth_date ?? '') !== nextBirthDate) changes.push(`Tgl Lahir: "${reg.birth_date || '-'}" → "${nextBirthDate || '-'}"`);
    if (reg.age !== nextAge) changes.push(`Usia: "${reg.age} thn" → "${nextAge} thn"`);
    if (reg.parent_name !== nextParent) changes.push(`Orang Tua: "${reg.parent_name}" → "${nextParent}"`);
    if (reg.parent_whatsapp !== nextWa) changes.push(`WhatsApp: "${reg.parent_whatsapp}" → "${nextWa}"`);
    if ((reg.parent_email ?? '') !== nextEmail) changes.push(`Email: "${reg.parent_email || '-'}" → "${nextEmail || '-'}"`);
    if ((reg.parent_instagram ?? '') !== nextIg) changes.push(`Instagram: "${reg.parent_instagram || '-'}" → "${nextIg || '-'}"`);
    if (reg.package !== pkg) changes.push(`Paket: "${formatPackage(reg.package)}" → "${formatPackage(pkg)}"`);
    if (reg.schedule !== schedule) changes.push(`Jadwal: "${formatSchedule(reg.schedule)}" → "${formatSchedule(schedule)}"`);
    if (reg.status !== regStatus) changes.push(`Status: "${reg.status}" → "${regStatus}"`);
    if (reg.address !== nextAddress) changes.push(`Alamat: "${reg.address || '-'}" → "${nextAddress || '-'}"`);
    if (reg.health_history !== nextHealth) {
      changes.push(`Catatan Kesehatan: "${reg.health_history || '-'}" → "${nextHealth || '-'}"`);
    }

    if (!await save(() => updateRegistration(reg.id, {
      child_name: nextChild,
      gender,
      birth_place: nextBirthPlace,
      birth_date: nextBirthDate,
      age: nextAge,
      parent_name: nextParent,
      parent_whatsapp: nextWa,
      parent_email: nextEmail,
      parent_instagram: nextIg,
      ...(nextAddress === reg.address ? {} : { address: nextAddress }),
      health_history: nextHealth,
      ...(pkg !== reg.package ? { package: pkg } : {}),
      ...(schedule !== reg.schedule ? { schedule } : {}),
      ...(regStatus !== reg.status ? { status: regStatus } : {}),
    }))) return;
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Edit Data Siswa',
      target: reg.registration_number,
      detail:
        changes.length > 0
          ? `Perubahan data ${nextChild}: ${changes.join('; ')}`
          : `Menyimpan data ${nextChild} tanpa perubahan nilai`,
      status: 'terkonfirmasi',
    });
    setEditing(false);
  };

  return (
    <AppLayout
      title={reg.child_name}
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'Data Pendaftar', to: '/data-pendaftar' },
        { label: reg.registration_number },
      ]}
    >
      {/* Header Card */}
      <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:px-5 mb-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-zinc-100 border border-zinc-200 text-zinc-700">
            {reg.registration_number}
          </span>
          <StatusBadge status={reg.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <OutlinedButton onClick={() => navigate(-1)} className="h-9 px-3 text-xs">
            Kembali
          </OutlinedButton>
          {!editing && (
            <OutlinedButton onClick={() => setEditing(true)} className="h-9 px-3 text-xs">
              Edit Data Siswa
            </OutlinedButton>
          )}
          <a
            href={getWhatsAppUrl(reg.parent_whatsapp)}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-3.5 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-medium inline-flex items-center hover:bg-zinc-50 transition-colors"
          >
            Hubungi WhatsApp
          </a>
          <PrimaryButton
            onClick={() => navigate(`/pembayaran/catat?registrationId=${reg.id}`)}
            className="h-9 px-3.5 text-xs"
          >
            Catat Pembayaran
          </PrimaryButton>
        </div>
      </div>

      {editing ? (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5 mb-6"
        >
          <h2 className="text-sm font-semibold text-zinc-950">Edit Lengkap Data Siswa &amp; Orang Tua</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Nama Anak</label>
              <input
                required
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Jenis Kelamin</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'laki_laki' | 'perempuan')}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
              >
                <option value="laki_laki">Laki-laki</option>
                <option value="perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Tempat Lahir</label>
              <input
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Tanggal Lahir</label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  setAge(String(calcAgeFromDate(e.target.value, Number(age) || reg.age)));
                }}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Usia (Tahun)</label>
              <input
                type="number"
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Nama Orang Tua / Wali</label>
              <input
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Nomor WhatsApp</label>
              <input
                required
                value={parentWa}
                onChange={(e) => setParentWa(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Email</label>
              <input
                type="email"
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Instagram</label>
              <input
                value={parentInstagram}
                onChange={(e) => setParentInstagram(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Paket Dipilih</label>
              <select
                value={pkg}
                onChange={(e) => {
                  const next = e.target.value as Package;
                  setPkg(next);
                  setSchedule(next === 'paket_2' ? 'sabtu_kamis' : 'belum_ditentukan');
                }}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
              >
                <option value="paket_1">Paket 1 (4x/Bulan)</option>
                <option value="paket_2">Paket 2 (8x/Bulan)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Jadwal Latihan</label>
              <select
                disabled={pkg === 'paket_2'}
                value={schedule}
                onChange={(e) => setSchedule(e.target.value as Schedule)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
              >
                <option value="belum_ditentukan">Belum ditentukan</option>
                <option value="sabtu">Sabtu</option>
                <option value="kamis">Kamis</option>
                {pkg === 'paket_2' && <option value="sabtu_kamis">Sabtu &amp; Kamis</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Status Siswa</label>
              <select
                value={regStatus}
                onChange={(e) => setRegStatus(e.target.value as RegistrationStatus)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
              >
                <option value="aktif">Aktif</option>
                <option value="menunggu_pembayaran">Menunggu Pembayaran</option>
                <option value="draft">Draft / Masa Tenggang</option>
                <option value="kedaluwarsa">Arsip / Tidak Aktif</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-zinc-700 mb-1">Alamat Lengkap</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-zinc-700 mb-1">Catatan Kesehatan</label>
              <input
                value={healthHistory}
                onChange={(e) => setHealthHistory(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <OutlinedButton type="button" onClick={() => setEditing(false)} className="h-9 px-4 text-xs">
              Batal
            </OutlinedButton>
            {saveError && <p role="alert" className="text-rose-700 text-sm mr-auto">{saveError}</p>}
            <PrimaryButton disabled={saving} type="submit" className="h-9 px-4 text-xs">
              Simpan Perubahan
            </PrimaryButton>
          </div>
        </form>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
            Data Calon Siswa
          </h2>
          <InfoRow label="Nama Lengkap" value={reg.child_name} />
          <InfoRow label="Jenis Kelamin" value={reg.gender === 'laki_laki' ? 'Laki-laki' : 'Perempuan'} />
          <InfoRow
            label="Tempat & Tanggal Lahir"
            value={
              reg.birth_place || reg.birth_date
                ? `${reg.birth_place || '—'}, ${reg.birth_date || '—'} (${reg.age} Tahun)`
                : `${reg.age} Tahun`
            }
          />
          <InfoRow label="Alamat" value={reg.address || '—'} />
          <InfoRow label="Catatan Kesehatan" value={reg.health_history || 'Tidak ada'} />
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
            Orang Tua / Wali
          </h2>
          <InfoRow label="Nama Wali" value={reg.parent_name} />
          <InfoRow label="Nomor WhatsApp" value={reg.parent_whatsapp} mono />
          <InfoRow label="Email" value={reg.parent_email || '—'} />
          <InfoRow label="Instagram" value={reg.parent_instagram || '—'} />
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
            Program &amp; Waktu Daftar
          </h2>
          <InfoRow label="Paket Dipilih" value={formatPackage(reg.package)} />
          <InfoRow label="Jadwal Latihan" value={reg.schedule_label ?? formatSchedule(reg.schedule)} />
          <InfoRow label="Waktu Daftar" value={formatDateTime(reg.created_at)} />
          <InfoRow label="Diperbarui" value={formatDateTime(reg.updated_at)} />
        </div>
      </div>

      {/* Riwayat Pembayaran Siswa */}
      <div className="mt-6 bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-950">Riwayat Pembayaran</h2>
          <span className="text-xs text-zinc-500">{payments.length} transaksi</span>
        </div>
        {payments.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            Belum ada transaksi pembayaran untuk pendaftaran ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['No. Transaksi', 'Jenis', 'Metode', 'Nominal', 'Waktu', 'Status', 'Aksi'].map((col) => (
                    <th
                      key={col}
                      className={[
                        'py-3 px-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap',
                        col === 'Aksi' ? 'text-right' : 'text-left',
                      ].join(' ')}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-600">{p.payment_number}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-700">{formatPaymentType(p.payment_type)}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-700">{formatPaymentMethod(p.method)}</td>
                    <td className="py-3.5 px-4 font-semibold text-zinc-950 tabular-nums">{formatCurrency(p.amount)}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-500 tabular-nums">{formatDateTime(p.created_at)}</td>
                    <td className="py-3.5 px-4"><PaymentStatusBadge status={p.status} /></td>
                    <td className="py-3.5 px-4 text-right">
                      <OutlinedButton onClick={() => navigate(`/pembayaran/${p.id}`)} className="h-8 px-3 text-xs">
                        Lihat
                      </OutlinedButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
