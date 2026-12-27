import { useToday } from '../hooks/useToday';
import { useSave } from '../hooks/useSave';
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import { useAuth } from '../context/AuthContext';
import { useData, type ExtendedFreeTrial } from '../context/DataContext';
import type { FreeTrialStatus } from '../types';
import { formatDateTime, getWhatsAppUrl } from '../utils/formatters';

export default function DetailFreeTrialPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { freeTrials, isSyncing } = useData();
  const trial = freeTrials.find((item) => item.id === id);
  if (!trial && isSyncing) {
    return <AppLayout title="Memuat data"><p role="status">Memuat data…</p></AppLayout>;
  }
  if (!trial) {
    return (
      <AppLayout title="Coba Gratis tidak ditemukan">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-3 max-w-lg mx-auto">
          <h2 className="text-base font-semibold text-zinc-950">Data Coba Gratis tidak tersedia</h2>
          <p className="text-xs text-zinc-600 leading-relaxed">Muat ulang halaman atau kembali ke daftar Coba Gratis.</p>
          <OutlinedButton onClick={() => navigate('/free-trial')} className="h-9 px-3.5 text-xs">
            Kembali ke Coba Gratis
          </OutlinedButton>
        </div>
      </AppLayout>
    );
  }

  return <DetailFreeTrial key={trial.id} trial={trial} />;
}

function DetailFreeTrial({ trial }: { trial: ExtendedFreeTrial }) {
  const { save, saving, saveError } = useSave();
  const navigate = useNavigate();
  const { user, addActivityLog } = useAuth();
  const { updateFreeTrial } = useData();

  const [editing, setEditing] = useState(false);
  const [childName, setChildName] = useState(trial.child_name);
  const [parentName, setParentName] = useState(trial.parent_name);
  const [parentWa, setParentWa] = useState(trial.parent_whatsapp);
  const [periodStart, setPeriodStart] = useState(trial.trial_period_start ?? '');
  const [periodEnd, setPeriodEnd] = useState(trial.trial_period_end ?? '');
  const [schedule, setSchedule] = useState(trial.schedule ?? 'belum_ditentukan');
  const [confirmedSchedule, setConfirmedSchedule] = useState(trial.confirmed_schedule ?? '');
  const [status, setStatus] = useState<FreeTrialStatus>(trial.status);

  const todayIso = useToday();
  const isPeriodEnded = periodEnd < todayIso || status === 'selesai';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextChild = childName.trim();
    const nextParent = parentName.trim();
    const nextWa = parentWa.trim();
    const nextSchedule = confirmedSchedule.trim();

    const changes: string[] = [];
    if (trial.child_name !== nextChild) changes.push(`Nama Anak: "${trial.child_name}" → "${nextChild}"`);
    if (trial.parent_name !== nextParent) changes.push(`Orang Tua: "${trial.parent_name}" → "${nextParent}"`);
    if (trial.parent_whatsapp !== nextWa) changes.push(`WhatsApp: "${trial.parent_whatsapp}" → "${nextWa}"`);
    if ((trial.confirmed_schedule ?? '') !== nextSchedule) {
      changes.push(`Jadwal/Catatan: "${trial.confirmed_schedule || '-'}" → "${nextSchedule || '-'}"`);
    }
    if ((trial.trial_period_start ?? '') !== periodStart || (trial.trial_period_end ?? '') !== periodEnd) {
      changes.push(
        `Periode: "${trial.trial_period_start ?? '-'} s/d ${trial.trial_period_end ?? '-'}" → "${periodStart} s/d ${periodEnd}"`
      );
    }
    if (trial.status !== status) changes.push(`Status: "${trial.status}" → "${status}"`);

    if (!await save(() => updateFreeTrial(trial.id, {
      child_name: nextChild,
      parent_name: nextParent,
      parent_whatsapp: nextWa,
      confirmed_schedule: nextSchedule,
      trial_period_start: periodStart,
      trial_period_end: periodEnd,
      ...(schedule !== trial.schedule ? { schedule } : {}),
      ...(status !== trial.status ? { status } : {}),
    }))) return;
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Edit Coba Gratis',
      target: trial.trial_code,
      detail:
        changes.length > 0
          ? `Perubahan Coba Gratis ${nextChild}: ${changes.join('; ')}`
          : `Menyimpan data Coba Gratis ${nextChild} tanpa perubahan nilai`,
      status: 'terkonfirmasi',
    });
    setEditing(false);
  };

  const promoMessage =
    `Halo Bapak/Ibu ${trial.parent_name}, terima kasih ananda ${trial.child_name} telah mengikuti masa Free Trial di Golden Combat Sport! Agar latihan dan kedisiplinan ananda terus berkembang, kami mengundang ananda untuk bergabung di kelas resmi kami:\n\n` +
    `• Paket 1: 1x latihan/minggu (4x/bulan) — Rp 150.000/bulan (pilih hari Kamis sore atau Sabtu pagi)\n` +
    `• Paket 2: 2x latihan/minggu (8x/bulan) — Rp 250.000/bulan (Kamis sore & Sabtu pagi)\n\n` +
    `Jika berminat, silakan balas pesan ini agar langsung kami bantu proses pendaftarannya ya!`;

  return (
    <AppLayout
      title={trial.child_name}
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'Free Trial', to: '/free-trial' },
        { label: trial.trial_code },
      ]}
    >
      <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:px-5 mb-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-zinc-100 border border-zinc-200 text-zinc-700">
            {trial.trial_code}
          </span>
          <StatusBadge status={trial.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <OutlinedButton onClick={() => navigate(-1)} className="h-9 px-3 text-xs">
            Kembali
          </OutlinedButton>
          {!editing && trial.status !== 'selesai' && (
            <OutlinedButton
              disabled={saving}
              onClick={async () => {
                if (!await save(() => updateFreeTrial(trial.id, { status: 'selesai' }))) return;
                setStatus('selesai');
                addActivityLog({
                  admin_name: user?.name ?? 'Admin',
                  activity_type: 'Edit Coba Gratis',
                  target: trial.trial_code,
                  detail: `Menandai masa Coba Gratis ananda ${trial.child_name} sebagai Selesai`,
                  status: 'terkonfirmasi',
                });
              }}
              className="h-9 px-3 text-xs"
            >
              Tandai Selesai
            </OutlinedButton>
          )}
          {!editing && (
            <OutlinedButton onClick={() => setEditing(true)} className="h-9 px-3 text-xs">
              Edit Data &amp; Periode
            </OutlinedButton>
          )}
          <a
            href={getWhatsAppUrl(trial.parent_whatsapp, promoMessage)}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center hover:bg-zinc-800 transition-colors"
          >
            Kirim Penawaran Paket via WA
          </a>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 mb-6"
        >
          <h2 className="text-sm font-semibold text-zinc-950">Edit Peserta &amp; Periode Free Trial</h2>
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
              <label className="block text-xs font-medium text-zinc-700 mb-1">Nama Orang Tua</label>
              <input
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">WhatsApp</label>
              <input
                required
                value={parentWa}
                onChange={(e) => setParentWa(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Periode Mulai</label>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Periode Berakhir</label>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FreeTrialStatus)}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
              >
                <option value="menunggu_konfirmasi">Terdaftar (Siap Trial)</option>
                <option value="terkonfirmasi">Terkonfirmasi</option>
                <option value="sedang_berjalan">Sedang Berjalan</option>
                <option value="selesai">Selesai</option>
                <option value="dibatalkan">Arsip / Tidak Lanjut</option>
              </select>
            </div>
            <label className="block text-xs font-medium text-zinc-700">Sesi latihan
              <select className="mt-1 w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
                value={schedule} onChange={(e) => setSchedule(e.target.value as typeof schedule)}>
                <option value="belum_ditentukan">Belum ditentukan (tanpa reservasi)</option>
                <option value="kamis">Kamis</option>
                <option value="sabtu">Sabtu</option>
              </select>
            </label>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-zinc-700 mb-1">Catatan Jadwal Kedatangan</label>
              <input
                value={confirmedSchedule}
                onChange={(e) => setConfirmedSchedule(e.target.value)}
                placeholder="Contoh: Kamis Sore (16.30) & Sabtu Pagi"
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
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Informasi Peserta
          </h2>
          <div className="divide-y divide-zinc-100 text-sm">
            <div className="py-2">
              <p className="text-[11px] text-zinc-500">Nama Anak</p>
              <p className="font-medium text-zinc-950">{trial.child_name}</p>
            </div>
            <div className="py-2">
              <p className="text-[11px] text-zinc-500">Orang Tua / Wali</p>
              <p className="font-medium text-zinc-950">{trial.parent_name}</p>
            </div>
            <div className="py-2">
              <p className="text-[11px] text-zinc-500">WhatsApp</p>
              <p className="font-mono text-xs text-zinc-800">{trial.parent_whatsapp}</p>
            </div>
            <div className="py-2">
              <p className="text-[11px] text-zinc-500">Sesi latihan</p>
              <p className="font-medium text-zinc-950">{trial.schedule_label ?? trial.schedule ?? 'Belum ditentukan'}</p>
            </div>
            <div className="py-2">
              <p className="text-[11px] text-zinc-500">Waktu Daftar</p>
              <p className="text-xs text-zinc-700 tabular-nums">{formatDateTime(trial.created_at)}</p>
            </div>
          </div>
        </div>

        {/* Otomasi Periode Free Trial */}
        <div className="lg:col-span-2 bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
          <div>
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              Periode Coba Gratis
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Peserta dapat hadir maksimal tiga kali selama periode ini. Setelah latihan terakhir, ubah status menjadi Selesai agar tempatnya tersedia kembali.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-zinc-950">
                Periode Aktif: {periodStart} s/d {periodEnd}
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">
                {isPeriodEnded
                  ? 'Periode sudah berakhir — siap mengirim penawaran paket resmi via WhatsApp.'
                  : 'Pastikan jadwal latihan sudah dikonfirmasi.'}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium border ${
                isPeriodEnded
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-zinc-950 text-white border-zinc-950'
              }`}
            >
              {isPeriodEnded ? 'Periode selesai' : 'Belum berakhir'}
            </span>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 space-y-2.5">
            <p className="text-xs font-semibold text-zinc-950">
              Pesan Penawaran Paket Resmi (WhatsApp)
            </p>
            <p className="text-xs text-zinc-600 leading-relaxed whitespace-pre-line bg-zinc-50 p-3 rounded-lg border border-zinc-100">
              {promoMessage}
            </p>
            <div className="flex justify-end">
              <a
                href={getWhatsAppUrl(trial.parent_whatsapp, promoMessage)}
                target="_blank"
                rel="noreferrer"
                className="h-9 px-4 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center hover:bg-zinc-800 transition-colors"
              >
                Kirim Penawaran ke WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
