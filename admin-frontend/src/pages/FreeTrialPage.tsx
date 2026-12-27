import { useSave } from '../hooks/useSave';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatCard, { StatCardsRow } from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import ExportStatementModal from '../components/ExportStatementModal';
import FilterModal from '../components/FilterModal';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatDateTime, getWhatsAppUrl } from '../utils/formatters';

import { useToday } from '../hooks/useToday';
import { addDays, calcAge, dateRange } from '../utils/calendar';

const PAGE_SIZE = 6;
const TRIAL_DRAFT_KEY = 'gcs_draft_walkin_trial_v1';

interface TrialDraft {
  childName: string;
  birthDate: string;
  gender: 'Laki-laki' | 'Perempuan';
  parentName: string;
  parentRelation: string;
  waliDetail: string;
  parentWa: string;
  martialArt: string;
  schedule?: 'kamis' | 'sabtu' | 'belum_ditentukan';
  periodStart: string;
  periodEnd: string;
}

function trialPeriod() {
  const date = new Date();
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' });
  const periodStart = format.format(date);
  date.setUTCDate(date.getUTCDate() + 6);
  return { periodStart, periodEnd: format.format(date) };
}

export default function FreeTrialPage() {
  const { save, saving, saveError } = useSave();
  const navigate = useNavigate();
  const today = useToday();
  const { user, addActivityLog } = useAuth();
  const { freeTrials, branches, addFreeTrial } = useData();

  const [activeTab, setActiveTab] = useState('');
  const [search, setSearch] = useState('');
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [filterSources, setFilterSources] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [datePreset, setDatePreset] = useState<'' | 'today' | '7d' | '30d'>('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);

  const activeFilterCount =
    filterStatuses.length +
    filterSources.length +
    (dateFrom || dateTo ? 1 : 0);

  const applyDatePreset = (preset: '' | 'today' | '7d' | '30d') => {
    setDatePreset(preset);
    setCurrentPage(1);
    if (!preset) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const [from, to] = dateRange(preset);
    setDateFrom(from);
    setDateTo(to);
  };

  const resetFilters = () => {
    setSearch('');
    setActiveTab('');
    setFilterStatuses([]);
    setFilterSources([]);
    setDateFrom('');
    setDateTo('');
    setDatePreset('');
    setCurrentPage(1);
  };

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [draft, setDraft] = useState<TrialDraft>(() => {
    try {
      const saved = localStorage.getItem(TRIAL_DRAFT_KEY);
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return {
      childName: '',
      birthDate: '',
      gender: 'Laki-laki',
      parentName: '',
      parentRelation: 'Ibu',
      waliDetail: '',
      parentWa: '',
      martialArt: branches[0] ?? '',
      ...trialPeriod(),
    };
  });

  useEffect(() => {
    localStorage.setItem(TRIAL_DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  const countByStatus = (status: string) => freeTrials.filter((t) => t.status === status).length;

  const isTrialArchivedH5 = (t: (typeof freeTrials)[number]) => {
    if (t.status === 'dibatalkan') return true;
    const endIso = t.trial_period_end ?? '';
    if (!endIso) return false;
    const daysAfterEnd = Math.floor((Date.parse(today) - Date.parse(endIso)) / 86400000);
    return t.status === 'selesai' && daysAfterEnd >= 5;
  };

  const countArchived = freeTrials.filter(isTrialArchivedH5).length;

  const statusTabs = [
    { label: `Semua (${freeTrials.length})`, value: '' },
    { label: `Periode Berjalan (${countByStatus('terkonfirmasi') + countByStatus('sedang_berjalan')})`, value: 'sedang_berjalan' },
    { label: `Selesai (${countByStatus('selesai')})`, value: 'selesai' },
    { label: `Menunggu Konfirmasi (${countByStatus('menunggu_konfirmasi')})`, value: 'menunggu_konfirmasi' },
    { label: `Arsip / Sampah (${countArchived})`, value: 'arsip' },
  ];

  const filtered = freeTrials.filter((t) => {
    const matchTab =
      !activeTab ||
      (activeTab === 'sedang_berjalan'
        ? t.status === 'sedang_berjalan' || t.status === 'terkonfirmasi'
        : activeTab === 'arsip'
          ? isTrialArchivedH5(t)
          : t.status === activeTab);
    const matchModalStatus =
      filterStatuses.length === 0 ||
      filterStatuses.some((st) =>
        st === 'sedang_berjalan'
          ? t.status === 'sedang_berjalan' || t.status === 'terkonfirmasi'
          : st === 'arsip'
            ? isTrialArchivedH5(t)
            : t.status === st
      );
    const matchSource = filterSources.length === 0 || filterSources.includes(t.source ?? 'publik');
    const q = search.toLowerCase();
    const mq =
      !q ||
      t.child_name.toLowerCase().includes(q) ||
      t.parent_name.toLowerCase().includes(q) ||
      t.trial_code.toLowerCase().includes(q) ||
      t.parent_whatsapp.includes(q);
    const dt = t.created_at.slice(0, 10);
    const md = (!dateFrom || dt >= dateFrom) && (!dateTo || dt <= dateTo);
    return matchTab && matchModalStatus && matchSource && mq && md;
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selectedBranch = branches.includes(draft.martialArt) ? draft.martialArt : draft.martialArt ? '' : branches[0] ?? '';
  const handleWalkInTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.childName.trim() || !draft.parentName.trim() || !draft.parentWa.trim() || !draft.birthDate || !selectedBranch) return;
    const result = await save(() => addFreeTrial({
      child_name: draft.childName.trim(),
      parent_name: `${draft.parentName.trim()} (${
        draft.parentRelation === 'Wali' && draft.waliDetail.trim()
          ? `Wali: ${draft.waliDetail.trim()}`
          : draft.parentRelation
      })`,
      parent_whatsapp: draft.parentWa.trim(),
      schedule: draft.schedule ?? 'belum_ditentukan',
      birth_date: draft.birthDate,
      gender: draft.gender,
      trial_period_start: draft.periodStart,
      trial_period_end: draft.periodEnd,
      martial_art: selectedBranch,
      total_meetings: 3,
      completed_meetings: 0,
      status: 'terkonfirmasi',
      source: 'walk_in',
    }));
    if (!result) return;
    const created = result.value;
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Daftar Free Trial',
      target: created.trial_code,
      detail: `Mendaftarkan Free Trial ${created.child_name} periode ${draft.periodStart} s/d ${draft.periodEnd}`,
      status: 'terkonfirmasi',
    });
    localStorage.removeItem(TRIAL_DRAFT_KEY);
    setDraft({
      childName: '',
      birthDate: '',
      gender: 'Laki-laki',
      parentName: '',
      parentRelation: 'Ibu',
      waliDetail: '',
      parentWa: '',
      martialArt: branches[0] ?? '',
      ...trialPeriod(),
    });
    setWalkInOpen(false);
  };

  const buildPromoMessage = (parentName: string, childName: string) =>
    `Halo Bapak/Ibu ${parentName}, terima kasih ananda ${childName} telah mengikuti masa Free Trial di Golden Combat Sport! Agar latihan dan kedisiplinan ananda terus berkembang, kami mengundang ananda untuk bergabung di kelas resmi kami:\n\n` +
    `• Paket 1: 1x latihan/minggu (4x/bulan) — Rp 150.000/bulan (pilih hari Kamis sore atau Sabtu pagi)\n` +
    `• Paket 2: 2x latihan/minggu (8x/bulan) — Rp 250.000/bulan (Kamis sore & Sabtu pagi)\n\n` +
    `Jika berminat, silakan balas pesan ini agar langsung kami bantu proses pendaftarannya ya!`;

  return (
    <AppLayout
      title="Free Trial"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Free Trial' }]}
    >
      {/* Stat cards */}
      <StatCardsRow>
        <StatCard
          title="Menunggu Konfirmasi"
          value={countByStatus('menunggu_konfirmasi')}
          tone="warning"
          label="Perlu aktivasi periode"
        />
        <StatCard
          title="Periode Berjalan"
          value={countByStatus('terkonfirmasi') + countByStatus('sedang_berjalan')}
          tone="neutral"
          label="Masa trial aktif berjalan"
        />
        <StatCard
          title="Selesai (Otomatis)"
          value={countByStatus('selesai')}
          tone="success"
          label="Siap terima promo WhatsApp"
        />
        <StatCard
          title="Total Peserta Trial"
          value={freeTrials.length}
          tone="neutral"
          label="Online &amp; input admin"
        />
      </StatCardsRow>

      {/* Main Unified Card */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {statusTabs.map((tab) => (
              <button
                key={tab.value}
                onClick={() => { setActiveTab(tab.value); setCurrentPage(1); }}
                className={[
                  'h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  activeTab === tab.value
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-200/70',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <OutlinedButton onClick={() => setExportOpen(true)} className="h-9 px-3 text-xs">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Laporan
            </OutlinedButton>
            <PrimaryButton onClick={() => setWalkInOpen(true)} className="h-9 px-4 text-xs">
              + Tambah Coba Gratis
            </PrimaryButton>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 bg-zinc-50/40 flex items-center gap-2.5">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              placeholder="Cari peserta, kode trial, atau WhatsApp..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
            />
          </div>
          <OutlinedButton onClick={() => setFilterOpen(true)} className="h-9 px-3.5 text-xs flex-shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </OutlinedButton>
          {(search || activeTab || activeFilterCount > 0) && (
            <OutlinedButton onClick={resetFilters} className="h-9 px-3 text-xs flex-shrink-0">
              Reset
            </OutlinedButton>
          )}
        </div>

        <div className="overflow-x-auto">
          {paginated.length === 0 ? (
            <EmptyState />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['Kode Trial', 'Nama Anak', 'Orang Tua', 'WhatsApp', 'Periode Berlaku', 'Status', 'Aksi'].map((col) => (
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
                {paginated.map((t) => (
                  <tr key={t.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-xs font-mono font-medium text-zinc-600">{t.trial_code}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-zinc-950">{t.child_name}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-600">{t.parent_name}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-600 font-mono text-xs tabular-nums">{t.parent_whatsapp}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-600 text-xs tabular-nums">
                        {t.trial_period_start ?? '—'} s/d {t.trial_period_end ?? '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 justify-end">
                        <OutlinedButton
                          onClick={() => navigate(`/free-trial/${t.id}`)}
                          className="text-xs h-8 px-3"
                        >
                          Detail / Edit
                        </OutlinedButton>
                        {t.status === 'selesai' ? (
                          <a
                            href={getWhatsAppUrl(t.parent_whatsapp, buildPromoMessage(t.parent_name, t.child_name))}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 px-3 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center hover:bg-zinc-800 transition-colors"
                          >
                            Kirim Promo WA
                          </a>
                        ) : (
                          <a
                            href={getWhatsAppUrl(t.parent_whatsapp)}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-700 text-xs font-medium inline-flex items-center hover:bg-zinc-50 transition-colors"
                          >
                            WhatsApp
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-4 sm:px-6 pb-4">
          <Pagination
            current={currentPage}
            total={totalPages}
            pageSize={PAGE_SIZE}
            totalItems={filtered.length}
            onPageChange={setCurrentPage}
            itemLabel="peserta"
          />
        </div>
      </div>

      {/* Modal Daftar Free Trial Langsung di Tempat (Data Lengkap + Auto-Save Draft) */}
      {walkInOpen && (
        <div className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleWalkInTrial}
            className="animate-modal-in w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white border border-zinc-200 rounded-2xl p-6 sm:p-7 shadow-xl space-y-4"
          >
            <div className="border-b border-zinc-100 pb-3">
              <h2 className="text-base font-bold text-zinc-950">Daftar Free Trial Baru</h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Isian tersimpan otomatis — aman jika halaman ter-refresh atau koneksi terputus.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Nama Anak<span className="text-rose-600 font-bold ml-0.5">*</span>
                </label>
                <input
                  required
                  value={draft.childName}
                  onChange={(e) => setDraft({ ...draft, childName: e.target.value })}
                  placeholder="Nama lengkap anak"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Jenis Kelamin</label>
                <select
                  value={draft.gender}
                  onChange={(e) => setDraft({ ...draft, gender: e.target.value as 'Laki-laki' | 'Perempuan' })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Tanggal Lahir Anak *</label>
                <input
                  type="date"
                  required
                  max={addDays(today, -1)}
                  value={draft.birthDate}
                  onChange={(e) => setDraft({ ...draft, birthDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                />
                {draft.birthDate && (
                  <p className="text-[11px] font-medium text-zinc-700 mt-1">
                    Umur tercatat otomatis:{' '}
                    <span className="font-bold text-zinc-950">
                      {calcAge(draft.birthDate, today)} tahun
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Cabang Bela Diri</label>
                <select
                  required value={selectedBranch}
                  onChange={(e) => setDraft({ ...draft, martialArt: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs bg-white"
                >
                  <option value="" disabled>{branches.length ? 'Pilih program aktif' : 'Belum ada program aktif'}</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Nama Orang Tua / Wali<span className="text-rose-600 font-bold ml-0.5">*</span>
                </label>
                <input
                  required
                  value={draft.parentName}
                  onChange={(e) => setDraft({ ...draft, parentName: e.target.value })}
                  placeholder="Nama orang tua"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Sebagai (Hubungan)</label>
                <select
                  value={draft.parentRelation}
                  onChange={(e) => setDraft({ ...draft, parentRelation: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
                >
                  <option value="Ayah">Ayah</option>
                  <option value="Ibu">Ibu</option>
                  <option value="Wali">Wali</option>
                </select>
              </div>
              {draft.parentRelation === 'Wali' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Keterangan Wali (Isi Manual)<span className="text-rose-600 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    required
                    value={draft.waliDetail}
                    onChange={(e) => setDraft({ ...draft, waliDetail: e.target.value })}
                    placeholder="Contoh: Kakek / Nenek / Tante / Kakak"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Nomor WhatsApp<span className="text-rose-600 font-bold ml-0.5">*</span>
                </label>
                <input
                  required
                  value={draft.parentWa}
                  onChange={(e) => setDraft({ ...draft, parentWa: e.target.value })}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm font-mono"
                />
              </div>
              <label className="sm:col-span-2 block text-xs font-medium text-zinc-700">Sesi latihan
                <select className="mt-1 w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
                  value={draft.schedule ?? 'belum_ditentukan'}
                  onChange={(e) => setDraft({ ...draft, schedule: e.target.value as TrialDraft['schedule'] })}>
                  <option value="belum_ditentukan">Belum ditentukan (tanpa reservasi)</option>
                  <option value="kamis">Kamis</option>
                  <option value="sabtu">Sabtu</option>
                </select>
              </label>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Periode Mulai</label>
                <input
                  type="date"
                  required
                  value={draft.periodStart}
                  onChange={(e) => setDraft({ ...draft, periodStart: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Periode Selesai (1 Minggu)</label>
                <input
                  type="date"
                  required
                  min={draft.periodStart}
                  value={draft.periodEnd}
                  onChange={(e) => setDraft({ ...draft, periodEnd: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
              <OutlinedButton type="button" onClick={() => setWalkInOpen(false)} className="h-9 px-4 text-xs">
                Batal
              </OutlinedButton>
              {saveError && <p role="alert" className="text-rose-700 text-sm mr-auto">{saveError}</p>}
              <PrimaryButton disabled={saving} type="submit" className="h-9 px-4 text-xs">
                Simpan Free Trial
              </PrimaryButton>
            </div>
          </form>
        </div>
      )}

      <ExportStatementModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Laporan Peserta Free Trial"
        filenamePrefix="free-trial"
        headers={['Waktu Daftar', 'Kode Trial', 'Nama Anak', 'Orang Tua / Wali', 'WhatsApp', 'Periode Berlaku', 'Status']}
        records={filtered.map((t) => ({
          dateIso: t.created_at,
          cells: [
            formatDateTime(t.created_at),
            t.trial_code,
            t.child_name,
            t.parent_name,
            t.parent_whatsapp,
            `${t.trial_period_start ?? '-'} s/d ${t.trial_period_end ?? '-'}`,
            t.status,
          ],
        }))}
      />
      <FilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        onReset={resetFilters}
        activeCount={activeFilterCount}
        dateFrom={dateFrom}
        dateTo={dateTo}
        datePreset={datePreset}
        onDateFromChange={(val) => { setDateFrom(val); setDatePreset(''); setCurrentPage(1); }}
        onDateToChange={(val) => { setDateTo(val); setDatePreset(''); setCurrentPage(1); }}
        onDatePresetSelect={applyDatePreset}
        groups={[
          {
            id: 'status',
            title: 'Status Coba Gratis (Bisa Centang Lebih dari Satu)',
            values: filterStatuses,
            onChange: (vals) => { setFilterStatuses(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Status' },
              { value: 'sedang_berjalan', label: 'Periode Berjalan' },
              { value: 'selesai', label: 'Selesai' },
              { value: 'menunggu_konfirmasi', label: 'Menunggu Konfirmasi' },
              { value: 'arsip', label: 'Arsip / Sampah' },
            ],
          },
          {
            id: 'source',
            title: 'Asal Pendaftaran',
            values: filterSources,
            onChange: (vals) => { setFilterSources(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Sumber' },
              { value: 'publik', label: 'Daftar Online' },
              { value: 'walk_in', label: 'Input Admin (Di Tempat)' },
            ],
          },
        ]}
      />
    </AppLayout>
  );
}
