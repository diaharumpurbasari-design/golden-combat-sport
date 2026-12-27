import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import ExportStatementModal from '../components/ExportStatementModal';
import FilterModal from '../components/FilterModal';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import type { Package, RegistrationStatus, Schedule } from '../types';
import { formatDateTime, formatPackageShort, formatSchedule, getWhatsAppUrl } from '../utils/formatters';

interface ParsedCsvRow {
  child_name: string;
  gender: 'laki_laki' | 'perempuan';
  birth_date: string;
  address: string;
  parent_name: string;
  parent_whatsapp: string;
  package: Package;
  schedule: Schedule;
  status: RegistrationStatus;
}

const PAGE_SIZE = 8;
const DRAFT_KEY = 'gcs_draft_walkin_reg_v1';

const statusOptions: { value: RegistrationStatus | ''; label: string }[] = [
  { value: '', label: 'Semua Status' },
  { value: 'aktif', label: 'Aktif' },
  { value: 'menunggu_pembayaran', label: 'Menunggu Pembayaran' },
  { value: 'draft', label: 'Draft / Masa Tenggang' },
  { value: 'kedaluwarsa', label: 'Arsip / Sampah' },
];

const packageOptions = [
  { value: '', label: 'Semua Paket' },
  { value: 'paket_1', label: 'Paket 1 (4x/Bulan)' },
  { value: 'paket_2', label: 'Paket 2 (8x/Bulan)' },
];

interface WalkInDraft {
  childName: string;
  birthPlace: string;
  birthDate: string;
  gender: 'laki_laki' | 'perempuan';
  address: string;
  healthHistory: string;
  parentName: string;
  parentRelation: string;
  waliDetail: string;
  parentWa: string;
  parentEmail: string;
  parentIg: string;
  martialArt: string;
  pkg: Package;
  schedule: Schedule;
}

function getDefaultDraft(defaultBranch: string): WalkInDraft {
  return {
    childName: '',
    birthPlace: '',
    birthDate: '',
    gender: 'laki_laki',
    address: '',
    healthHistory: '',
    parentName: '',
    parentRelation: 'Ibu',
    waliDetail: '',
    parentWa: '',
    parentEmail: '',
    parentIg: '',
    martialArt: defaultBranch,
    pkg: 'paket_1',
    schedule: 'kamis',
  };
}

function calcAge(birthDate: string): number {
  if (!birthDate) return 8;
  const diff = Date.now() - new Date(birthDate).getTime();
  const age = Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  return age > 0 && age < 100 ? age : 8;
}

export default function DataPendaftarPage() {
  const navigate = useNavigate();
  const { user, addActivityLog } = useAuth();
  const { registrations, branches, addRegistration, importRegistrations, updateRegistration } = useData();

  const [activeGroup, setActiveGroup] = useState<'utama' | 'draft' | 'arsip' | 'semua'>('utama');
  const [search, setSearch] = useState('');
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [filterPackages, setFilterPackages] = useState<string[]>([]);
  const [filterSchedules, setFilterSchedules] = useState<string[]>([]);
  const [filterSources, setFilterSources] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [datePreset, setDatePreset] = useState<'' | 'today' | '7d' | '30d'>('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);

  const activeFilterCount =
    filterStatuses.length +
    filterPackages.length +
    filterSchedules.length +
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
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (preset === 'today' ? 0 : preset === '7d' ? 7 : 30));
    setDateFrom(start.toISOString().slice(0, 10));
    setDateTo(end.toISOString().slice(0, 10));
  };

  const resetFilters = () => {
    setSearch('');
    setFilterStatuses([]);
    setFilterPackages([]);
    setFilterSchedules([]);
    setFilterSources([]);
    setDateFrom('');
    setDateTo('');
    setDatePreset('');
    setCurrentPage(1);
  };

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<ParsedCsvRow[]>([]);
  const [csvError, setCsvError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [draft, setDraft] = useState<WalkInDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) return { ...getDefaultDraft(branches[0] ?? 'Pencak Silat'), ...JSON.parse(saved) };
    } catch { /* ignore */ }
    return getDefaultDraft(branches[0] ?? 'Pencak Silat');
  });

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  const updateDraft = <K extends keyof WalkInDraft>(key: K, val: WalkInDraft[K]) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'pkg') {
        next.schedule = val === 'paket_2' ? 'sabtu_kamis' : 'kamis';
      }
      return next;
    });
  };

  const filtered = registrations.filter((r) => {
    const q = search.toLowerCase();
    const matchSearch =
      r.child_name.toLowerCase().includes(q) ||
      r.registration_number.toLowerCase().includes(q) ||
      r.parent_name.toLowerCase().includes(q) ||
      r.parent_whatsapp.includes(q);
    const matchGroup =
      activeGroup === 'semua'
        ? true
        : activeGroup === 'utama'
          ? r.status === 'aktif' || r.status === 'menunggu_pembayaran'
          : activeGroup === 'draft'
            ? r.status === 'draft'
            : r.status === 'kedaluwarsa';
    const matchStatus = filterStatuses.length === 0 || filterStatuses.includes(r.status);
    const matchPackage = filterPackages.length === 0 || filterPackages.includes(r.package);
    const matchSchedule = filterSchedules.length === 0 || filterSchedules.includes(r.schedule);
    const matchSource = filterSources.length === 0 || filterSources.includes(r.source ?? 'publik');
    const dt = r.created_at.slice(0, 10);
    const matchDate = (!dateFrom || dt >= dateFrom) && (!dateTo || dt <= dateTo);
    return matchSearch && matchGroup && matchStatus && matchPackage && matchSchedule && matchSource && matchDate;
  });

  const countUtama = registrations.filter((r) => r.status === 'aktif' || r.status === 'menunggu_pembayaran').length;
  const countDraft = registrations.filter((r) => r.status === 'draft').length;
  const countArsip = registrations.filter((r) => r.status === 'kedaluwarsa').length;

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleWalkInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.childName.trim() || !draft.parentName.trim() || !draft.parentWa.trim()) return;
    const created = addRegistration({
      child_name: draft.childName.trim(),
      gender: draft.gender,
      age: calcAge(draft.birthDate),
      birth_place: draft.birthPlace.trim() || 'Jakarta',
      birth_date: draft.birthDate || '2017-01-01',
      address: draft.address.trim() || '-',
      health_history: draft.healthHistory.trim() || 'Tidak ada',
      parent_name: `${draft.parentName.trim()} (${
        draft.parentRelation === 'Wali' && draft.waliDetail.trim()
          ? `Wali: ${draft.waliDetail.trim()}`
          : draft.parentRelation
      })`,
      parent_whatsapp: draft.parentWa.trim(),
      parent_email: draft.parentEmail.trim() || '-',
      parent_instagram: draft.parentIg.trim() || '-',
      package: draft.pkg,
      schedule: draft.pkg === 'paket_2' ? 'sabtu_kamis' : draft.schedule,
      martial_art: draft.martialArt,
      source: 'walk_in',
      status: 'menunggu_pembayaran',
    });
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Pendaftaran Siswa',
      target: created.registration_number,
      detail: `Mendaftarkan ${created.child_name} (${draft.martialArt})`,
      status: 'terkonfirmasi',
    });
    const reset = getDefaultDraft(branches[0] ?? 'Pencak Silat');
    setDraft(reset);
    localStorage.removeItem(DRAFT_KEY);
    setWalkInOpen(false);
  };

  const handleDownloadCsvTemplate = () => {
    const header = 'Nama Anak,Jenis Kelamin (L/P),Tanggal Lahir (YYYY-MM-DD),Alamat,Nama Orang Tua,WhatsApp,Paket (paket_1/paket_2),Jadwal (kamis/sabtu/sabtu_kamis),Status (aktif/menunggu_pembayaran)';
    const sample = 'Bagas Pratama,L,2016-08-14,Jl. Kemang Selatan No. 9,Pak Hendra,081234567890,paket_1,kamis,aktif';
    const blob = new Blob([`${header}\n${sample}\n`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-import-siswa-gcs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setCsvRows([]);
        setCsvError('File CSV minimal berisi 1 baris header dan 1 baris data siswa.');
        return;
      }
      const sep = lines[0].includes(';') ? ';' : ',';
      const parsed: ParsedCsvRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
        if (!cols[0] || !cols[4] || !cols[5]) continue;
        const genderRaw = (cols[1] ?? '').toLowerCase();
        const pkgRaw = (cols[6] ?? '').toLowerCase().includes('2') ? 'paket_2' : 'paket_1';
        const schedRaw = (cols[7] ?? '').toLowerCase();
        const schedule: Schedule =
          pkgRaw === 'paket_2' || schedRaw.includes('sabtu_kamis') || (schedRaw.includes('sabtu') && schedRaw.includes('kamis'))
            ? 'sabtu_kamis'
            : schedRaw.includes('sabtu')
              ? 'sabtu'
              : 'kamis';
        const statusRaw = (cols[8] ?? '').toLowerCase();
        const status: RegistrationStatus =
          statusRaw === 'aktif'
            ? 'aktif'
            : statusRaw === 'draft'
              ? 'draft'
              : 'menunggu_pembayaran';

        parsed.push({
          child_name: cols[0],
          gender: genderRaw.startsWith('p') ? 'perempuan' : 'laki_laki',
          birth_date: /^\d{4}-\d{2}-\d{2}$/.test(cols[2] ?? '') ? cols[2] : '2017-01-01',
          address: cols[3] || '-',
          parent_name: cols[4],
          parent_whatsapp: cols[5],
          package: pkgRaw,
          schedule,
          status,
        });
      }
      if (parsed.length === 0) {
        setCsvError('Tidak ada baris data siswa yang valid ditemukan pada file CSV.');
      }
      setCsvRows(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImportCsv = () => {
    if (csvRows.length === 0) return;
    importRegistrations(
      csvRows.map((row) => ({
        child_name: row.child_name,
        gender: row.gender,
        age: calcAge(row.birth_date),
        birth_place: 'Jakarta',
        birth_date: row.birth_date,
        address: row.address,
        health_history: 'Tidak ada',
        parent_name: row.parent_name,
        parent_whatsapp: row.parent_whatsapp,
        parent_email: '-',
        parent_instagram: '-',
        package: row.package,
        schedule: row.schedule,
        martial_art: branches[0] ?? 'Pencak Silat',
        source: 'walk_in',
        status: row.status,
      }))
    );
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Import Data Siswa (CSV)',
      target: `${csvRows.length} siswa`,
      detail: `Mengimpor ${csvRows.length} data siswa lama dari file CSV`,
      status: 'terkonfirmasi',
    });
    setImportNotice(`${csvRows.length} data siswa berhasil diimpor ke sistem.`);
    setCsvRows([]);
    setImportOpen(false);
    setTimeout(() => setImportNotice(''), 4000);
  };

  return (
    <AppLayout
      title="Data Pendaftar"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Data Pendaftar' }]}
    >
      {importNotice && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {importNotice}
        </div>
      )}

      {/* Satu Kartu Terpadu: Tab + Aksi + Search & Filter + Tabel */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { key: 'utama' as const, label: `Siswa & Pendaftar (${countUtama})` },
              { key: 'draft' as const, label: `Draft & Masa Tenggang (${countDraft})` },
              { key: 'arsip' as const, label: `Arsip / Sampah (${countArsip})` },
              { key: 'semua' as const, label: `Semua (${registrations.length})` },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setActiveGroup(t.key);
                  setFilterStatuses([]);
                  setCurrentPage(1);
                }}
                className={[
                  'h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  activeGroup === t.key
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950',
                ].join(' ')}
              >
                {t.label}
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
            <OutlinedButton onClick={() => setImportOpen(true)} className="h-9 px-3 text-xs">
              Import CSV
            </OutlinedButton>
            <PrimaryButton onClick={() => setWalkInOpen(true)} className="h-9 px-4 text-xs">
              + Daftar Siswa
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
              type="text"
              placeholder="Cari nama anak, orang tua, nomor pendaftaran, atau WhatsApp..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 transition-colors"
            />
          </div>

          <OutlinedButton onClick={() => setFilterOpen(true)} className="h-9 px-3.5 text-xs flex-shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </OutlinedButton>

          {(search || activeFilterCount > 0) && (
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
                  {['No. Pendaftaran', 'Nama Anak', 'Orang Tua / Wali', 'WhatsApp', 'Paket', 'Jadwal', 'Status', 'Aksi'].map((col) => (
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
                {paginated.map((reg) => (
                  <tr key={reg.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-xs font-mono font-medium text-zinc-600">{reg.registration_number}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-zinc-950">{reg.child_name}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-600">{reg.parent_name}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-600 font-mono text-xs tabular-nums">{reg.parent_whatsapp}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-800">{formatPackageShort(reg.package)}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-zinc-500 text-xs">{formatSchedule(reg.schedule)}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={reg.status} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 justify-end">
                        <OutlinedButton
                          onClick={() => navigate(`/data-pendaftar/${reg.id}`)}
                          className="text-xs h-8 px-3"
                        >
                          Detail / Edit
                        </OutlinedButton>
                        {reg.status === 'draft' && (
                          <OutlinedButton
                            onClick={() => {
                              updateRegistration(reg.id, { status: 'kedaluwarsa' });
                              addActivityLog({
                                admin_name: user?.name ?? 'Admin',
                                activity_type: 'Arsipkan Draft Pendaftar',
                                target: reg.registration_number,
                                detail: `Mengarsipkan draft pendaftaran ${reg.child_name} (status: "draft" → "kedaluwarsa") tanpa menghapus permanen`,
                                status: 'terkonfirmasi',
                              });
                            }}
                            className="text-xs h-8 px-3 text-rose-600 border-rose-200 hover:bg-rose-50"
                          >
                            Arsipkan
                          </OutlinedButton>
                        )}
                        {reg.status === 'kedaluwarsa' && (
                          <OutlinedButton
                            onClick={() => {
                              updateRegistration(reg.id, { status: 'draft' });
                              addActivityLog({
                                admin_name: user?.name ?? 'Admin',
                                activity_type: 'Pulihkan Data Siswa',
                                target: reg.registration_number,
                                detail: `Memulihkan ${reg.child_name}: Status dari "kedaluwarsa" menjadi "draft"`,
                                status: 'terkonfirmasi',
                              });
                            }}
                            className="text-xs h-8 px-3"
                          >
                            Pulihkan
                          </OutlinedButton>
                        )}
                        <a
                          href={getWhatsAppUrl(reg.parent_whatsapp)}
                          target="_blank"
                          rel="noreferrer"
                          className="h-8 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-700 text-xs font-medium inline-flex items-center hover:bg-zinc-50 transition-colors"
                        >
                          WhatsApp
                        </a>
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
            itemLabel="pendaftar"
          />
        </div>
      </div>

      {/* Modal Import CSV Data Siswa Lama */}
      {importOpen && (
        <div className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50">
          <div className="animate-modal-in w-full max-w-lg bg-white border border-zinc-200 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-zinc-950">Import Data Siswa Lama (CSV)</h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Migrasi data siswa yang sudah terdaftar sebelum sistem online berjalan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setImportOpen(false); setCsvRows([]); setCsvError(''); }}
                className="text-xs text-zinc-500 hover:text-zinc-950 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3">
              <p className="text-xs text-zinc-600">
                Belum punya format filenya? Unduh contoh template CSV dulu.
              </p>
              <OutlinedButton type="button" onClick={handleDownloadCsvTemplate} className="h-8 px-3 text-xs flex-shrink-0">
                Unduh Template
              </OutlinedButton>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Pilih File CSV (.csv)</label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
                className="w-full text-xs text-zinc-700 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-zinc-200 file:text-xs file:font-medium file:bg-white file:text-zinc-900 hover:file:bg-zinc-50 cursor-pointer"
              />
            </div>

            {csvError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {csvError}
              </p>
            )}

            {csvRows.length > 0 && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <p className="font-semibold">{csvRows.length} data siswa siap diimpor:</p>
                <p className="text-emerald-800">
                  {csvRows.slice(0, 3).map((r) => r.child_name).join(', ')}
                  {csvRows.length > 3 ? ` dan ${csvRows.length - 3} lainnya` : ''}.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
              <OutlinedButton
                type="button"
                onClick={() => { setImportOpen(false); setCsvRows([]); setCsvError(''); }}
                className="h-9 px-4 text-xs"
              >
                Batal
              </OutlinedButton>
              <PrimaryButton
                type="button"
                disabled={csvRows.length === 0}
                onClick={handleConfirmImportCsv}
                className="h-9 px-4 text-xs"
              >
                Import {csvRows.length > 0 ? `(${csvRows.length})` : ''}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}

      {/* Modal Daftar Siswa (Data Lengkap + Auto-Save Draft) */}
      {walkInOpen && (
        <div className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleWalkInSubmit}
            className="animate-modal-in w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-zinc-200 rounded-2xl p-6 sm:p-7 shadow-xl space-y-5"
          >
            <div className="border-b border-zinc-100 pb-3">
              <h2 className="text-base font-bold text-zinc-950">Daftar Siswa Baru</h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Isian tersimpan otomatis — aman jika halaman ter-refresh atau koneksi terputus.
              </p>
            </div>

            {/* Data Anak */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Data Anak</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Lengkap Anak<span className="text-rose-600 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    required
                    value={draft.childName}
                    onChange={(e) => updateDraft('childName', e.target.value)}
                    placeholder="Nama lengkap anak"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Jenis Kelamin</label>
                  <select
                    value={draft.gender}
                    onChange={(e) => updateDraft('gender', e.target.value as 'laki_laki' | 'perempuan')}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white"
                  >
                    <option value="laki_laki">Laki-laki</option>
                    <option value="perempuan">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Tempat Lahir</label>
                  <input
                    value={draft.birthPlace}
                    onChange={(e) => updateDraft('birthPlace', e.target.value)}
                    placeholder="Contoh: Jakarta"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Tanggal, Bulan, Tahun Lahir</label>
                  <input
                    type="date"
                    value={draft.birthDate}
                    onChange={(e) => updateDraft('birthDate', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                  {draft.birthDate && (
                    <p className="text-[11px] font-medium text-zinc-700 mt-1">
                      Umur tercatat otomatis: <span className="font-bold text-zinc-950">{calcAge(draft.birthDate)} tahun</span>
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Alamat Lengkap</label>
                  <input
                    value={draft.address}
                    onChange={(e) => updateDraft('address', e.target.value)}
                    placeholder="Alamat tempat tinggal"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Riwayat Kesehatan / Alergi</label>
                  <input
                    value={draft.healthHistory}
                    onChange={(e) => updateDraft('healthHistory', e.target.value)}
                    placeholder="Contoh: Tidak ada / Asma ringan"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Data Orang Tua / Wali */}
            <div className="space-y-3 pt-2 border-t border-zinc-100">
              <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Data Orang Tua / Wali</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Orang Tua / Wali<span className="text-rose-600 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    required
                    value={draft.parentName}
                    onChange={(e) => updateDraft('parentName', e.target.value)}
                    placeholder="Nama orang tua"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Sebagai (Hubungan)</label>
                  <select
                    value={draft.parentRelation}
                    onChange={(e) => updateDraft('parentRelation', e.target.value)}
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
                      onChange={(e) => updateDraft('waliDetail', e.target.value)}
                      placeholder="Contoh: Kakek / Nenek / Tante / Kakak"
                      className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nomor WhatsApp<span className="text-rose-600 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    required
                    value={draft.parentWa}
                    onChange={(e) => updateDraft('parentWa', e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={draft.parentEmail}
                    onChange={(e) => updateDraft('parentEmail', e.target.value)}
                    placeholder="email@contoh.com"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Sosial Media (Instagram)</label>
                  <input
                    value={draft.parentIg}
                    onChange={(e) => updateDraft('parentIg', e.target.value)}
                    placeholder="@akun_instagram"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Program & Jadwal */}
            <div className="space-y-3 pt-2 border-t border-zinc-100">
              <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Program &amp; Jadwal Latihan</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Cabang Bela Diri</label>
                  <select
                    value={draft.martialArt}
                    onChange={(e) => updateDraft('martialArt', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Paket Latihan</label>
                  <select
                    value={draft.pkg}
                    onChange={(e) => updateDraft('pkg', e.target.value as Package)}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs bg-white"
                  >
                    <option value="paket_1">Paket 1 (1x/Minggu · 4x/Bulan)</option>
                    <option value="paket_2">Paket 2 (2x/Minggu · 8x/Bulan)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Jadwal Latihan</label>
                  {draft.pkg === 'paket_2' ? (
                    <div className="min-h-9 px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 flex items-center font-medium">
                      Kamis (Sore) &amp; Sabtu (Pagi)
                    </div>
                  ) : (
                    <select
                      value={draft.schedule}
                      onChange={(e) => updateDraft('schedule', e.target.value as Schedule)}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs bg-white"
                    >
                      <option value="kamis">Kamis (Sore), 16.30–18.00 WIB</option>
                      <option value="sabtu">Sabtu (Pagi), 07.30–09.30 WIB</option>
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <OutlinedButton type="button" onClick={() => setWalkInOpen(false)} className="h-9 px-4 text-xs">
                Batal
              </OutlinedButton>
              <PrimaryButton type="submit" className="h-9 px-4 text-xs">
                Simpan Pendaftaran
              </PrimaryButton>
            </div>
          </form>
        </div>
      )}

      <ExportStatementModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Laporan Data Pendaftar"
        filenamePrefix="data-pendaftar"
        headers={['Waktu Daftar', 'No. Pendaftaran', 'Nama Anak', 'Cabang', 'Orang Tua / Wali', 'WhatsApp', 'Paket', 'Jadwal', 'Status']}
        records={filtered.map((r) => ({
          dateIso: r.created_at,
          cells: [
            formatDateTime(r.created_at),
            r.registration_number,
            r.child_name,
            r.martial_art ?? 'Pencak Silat',
            r.parent_name,
            r.parent_whatsapp,
            formatPackageShort(r.package),
            formatSchedule(r.schedule),
            r.status,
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
            title: 'Status Siswa (Bisa Pilih Lebih dari Satu)',
            values: filterStatuses,
            onChange: (vals) => { setFilterStatuses(vals); setCurrentPage(1); },
            options: statusOptions,
          },
          {
            id: 'package',
            title: 'Paket Latihan',
            values: filterPackages,
            onChange: (vals) => { setFilterPackages(vals); setCurrentPage(1); },
            options: packageOptions,
          },
          {
            id: 'schedule',
            title: 'Jadwal Latihan',
            values: filterSchedules,
            onChange: (vals) => { setFilterSchedules(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Jadwal' },
              { value: 'kamis', label: 'Kamis (Sore)' },
              { value: 'sabtu', label: 'Sabtu (Pagi)' },
              { value: 'sabtu_kamis', label: 'Kamis & Sabtu' },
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
