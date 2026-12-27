import { useSave } from '../hooks/useSave';
import { useEffect, useRef, useState } from 'react';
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

import { parseRegistrationCsv, registrationHeader, type ParsedCsvRow } from '../utils/registrationCsv';

import { useToday } from '../hooks/useToday';
import { addDays, calcAge, dateRange } from '../utils/calendar';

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

export default function DataPendaftarPage() {
  const { save, saving, saveError } = useSave();
  const navigate = useNavigate();
  const today = useToday();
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
    const [from, to] = dateRange(preset);
    setDateFrom(from);
    setDateTo(to);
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
  const readVersion = useRef(0);
  const [csvProgram, setCsvProgram] = useState('');
  const [csvError, setCsvError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [draft, setDraft] = useState<WalkInDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) return { ...getDefaultDraft(branches[0] ?? ''), ...JSON.parse(saved) };
    } catch { /* ignore */ }
    return getDefaultDraft(branches[0] ?? '');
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

  const selectedBranch = branches.includes(draft.martialArt) ? draft.martialArt : draft.martialArt ? '' : branches[0] ?? '';
  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.childName.trim() || !draft.parentName.trim() || !draft.parentWa.trim() || !draft.birthDate || !selectedBranch) return;
    const result = await save(() => addRegistration({
      child_name: draft.childName.trim(),
      gender: draft.gender,
      age: calcAge(draft.birthDate, today),
      birth_place: draft.birthPlace.trim() || 'Jakarta',
      birth_date: draft.birthDate,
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
      martial_art: selectedBranch,
      source: 'walk_in',
      status: 'menunggu_pembayaran',
    }));
    if (!result) return;
    const created = result.value;
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Pendaftaran Siswa',
      target: created.registration_number,
      detail: `Mendaftarkan ${created.child_name} (${selectedBranch})`,
      status: 'terkonfirmasi',
    });
    const reset = getDefaultDraft(branches[0] ?? '');
    setDraft(reset);
    localStorage.removeItem(DRAFT_KEY);
    setWalkInOpen(false);
  };

  const handleDownloadCsvTemplate = () => {
    const header = registrationHeader;
    const sample = 'Bagas Pratama,L,2016-08-14,Jl. Kemang Selatan No. 9,Pak Hendra,081234567890,paket_1,kamis,aktif';
    const blob = new Blob([`${header}\n${sample}\n`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-import-siswa-gcs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const closeImport = () => {
    readVersion.current++;
    setImportOpen(false);
    setCsvRows([]);
    setCsvError('');
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const version = ++readVersion.current;
    e.target.value = '';
    setCsvRows([]);
    setCsvError('');
    try {
      const text = await file.text();
      if (version === readVersion.current) setCsvRows(parseRegistrationCsv(text));
    } catch (error) {
      if (version === readVersion.current) {
        setCsvError(error instanceof Error ? error.message : 'File CSV tidak bisa dibaca.');
      }
    }
  };

  const handleConfirmImportCsv = async () => {
    if (csvRows.length === 0 || !branches.includes(csvProgram)) return;
    if (!await save(() => importRegistrations(
      csvRows.map((row) => ({
        child_name: row.child_name,
        gender: row.gender,
        age: calcAge(row.birth_date, today),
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
        martial_art: csvProgram,
        source: 'walk_in',
        status: row.status,
      }))
    ))) return;
    addActivityLog({
      admin_name: user?.name ?? 'Admin',
      activity_type: 'Import Data Siswa (CSV)',
      target: `${csvRows.length} siswa`,
      detail: `Mengimpor ${csvRows.length} data siswa lama dari file CSV`,
      status: 'terkonfirmasi',
    });
    setImportNotice(`${csvRows.length} data siswa berhasil diimpor ke sistem.`);
    closeImport();
    setTimeout(() => setImportNotice(''), 4000);
  };

  return (
    <AppLayout
      title="Data Pendaftar"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Data Pendaftar' }]}
    >
      {!walkInOpen && !importOpen && saveError && <p role="alert" className="text-rose-700 text-sm mb-4">{saveError}</p>}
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
            <OutlinedButton onClick={() => { setCsvProgram(branches[0] ?? ''); setImportOpen(true); }} className="h-9 px-3 text-xs">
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
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['No. Daftar', 'Nama Anak', 'Orang Tua', 'WhatsApp', 'Paket', 'Jadwal', 'Status', 'Aksi'].map((col) => (
                    <th
                      key={col}
                      className={[
                        'py-2.5 px-2.5 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap',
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
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span className="text-[11px] font-mono font-medium text-zinc-600">{reg.registration_number}</span>
                    </td>
                    <td className="py-2.5 px-2.5 max-w-[140px]">
                      <span className="font-medium text-zinc-950 block truncate" title={reg.child_name}>{reg.child_name}</span>
                    </td>
                    <td className="py-2.5 px-2.5 max-w-[120px]">
                      <span className="text-zinc-600 block truncate" title={reg.parent_name}>{reg.parent_name}</span>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span className="text-zinc-600 font-mono text-[11px] tabular-nums">{reg.parent_whatsapp}</span>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span className="text-zinc-800">{formatPackageShort(reg.package)}</span>
                    </td>
                    <td className="py-2.5 px-2.5 max-w-[140px]">
                      <span className="text-zinc-500 text-[11px] leading-snug block">{reg.schedule_label ?? formatSchedule(reg.schedule)}</span>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <StatusBadge status={reg.status} />
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 justify-end">
                        <OutlinedButton
                          onClick={() => navigate(`/data-pendaftar/${reg.id}`)}
                          className="text-[11px] h-7 px-2.5"
                        >
                          Detail
                        </OutlinedButton>
                        {reg.status === 'draft' && (
                          <OutlinedButton
                            disabled={saving}
                            onClick={async () => {
                              if (!await save(() => updateRegistration(reg.id, { status: 'kedaluwarsa' }))) return;
                              addActivityLog({
                                admin_name: user?.name ?? 'Admin',
                                activity_type: 'Arsipkan Draft Pendaftar',
                                target: reg.registration_number,
                                detail: `Mengarsipkan draft pendaftaran ${reg.child_name} (status: "draft" → "kedaluwarsa") tanpa menghapus permanen`,
                                status: 'terkonfirmasi',
                              });
                            }}
                            className="text-[11px] h-7 px-2 text-rose-600 border-rose-200 hover:bg-rose-50"
                          >
                            Arsip
                          </OutlinedButton>
                        )}
                        {reg.status === 'kedaluwarsa' && (
                          <OutlinedButton
                            disabled={saving}
                            onClick={async () => {
                              if (!await save(() => updateRegistration(reg.id, { status: 'draft' }))) return;
                              addActivityLog({
                                admin_name: user?.name ?? 'Admin',
                                activity_type: 'Pulihkan Data Siswa',
                                target: reg.registration_number,
                                detail: `Memulihkan ${reg.child_name}: Status dari "kedaluwarsa" menjadi "draft"`,
                                status: 'terkonfirmasi',
                              });
                            }}
                            className="text-[11px] h-7 px-2"
                          >
                            Pulihkan
                          </OutlinedButton>
                        )}
                        <a
                          href={getWhatsAppUrl(reg.parent_whatsapp)}
                          target="_blank"
                          rel="noreferrer"
                          className="h-7 px-2 rounded-lg border border-zinc-200 bg-white text-zinc-700 text-[11px] font-medium inline-flex items-center hover:bg-zinc-50 transition-colors"
                          title="Hubungi via WhatsApp"
                        >
                          WA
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
                disabled={saving} onClick={closeImport}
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

            <label className="block text-xs font-medium text-zinc-700">
              Program untuk semua siswa di file ini
              <select value={branches.includes(csvProgram) ? csvProgram : ''} onChange={(e) => setCsvProgram(e.target.value)}
                disabled={saving} className="mt-1.5 w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white">
                <option value="" disabled>{branches.length ? 'Pilih program aktif' : 'Belum ada program aktif'}</option>
                {branches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Pilih File CSV (.csv)</label>
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={saving} onChange={handleCsvUpload}
                className="w-full text-xs text-zinc-700 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-zinc-200 file:text-xs file:font-medium file:bg-white file:text-zinc-900 hover:file:bg-zinc-50 cursor-pointer"
              />
            </div>

            {saveError && <p role="alert" className="text-rose-700 text-sm">{saveError}</p>}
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
                disabled={saving} onClick={closeImport}
                className="h-9 px-4 text-xs"
              >
                Batal
              </OutlinedButton>
              <PrimaryButton
                type="button"
                disabled={saving || csvRows.length === 0 || !branches.includes(csvProgram)}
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
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Tanggal Lahir Anak *</label>
                  <input
                    type="date"
                    required
                    max={addDays(today, -1)}
                    value={draft.birthDate}
                    onChange={(e) => updateDraft('birthDate', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm"
                  />
                  {draft.birthDate && (
                    <p className="text-[11px] font-medium text-zinc-700 mt-1">
                      Umur tercatat otomatis: <span className="font-bold text-zinc-950">{calcAge(draft.birthDate, today)} tahun</span>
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
                    required value={selectedBranch}
                    onChange={(e) => updateDraft('martialArt', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-xs bg-white"
                  >
                    <option value="" disabled>{branches.length ? 'Pilih program aktif' : 'Belum ada program aktif'}</option>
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
                      <option value="belum_ditentukan">Belum ditentukan (tanpa reservasi)</option>
                      <option value="kamis">Kamis</option>
                      <option value="sabtu">Sabtu</option>
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100">
              <OutlinedButton type="button" onClick={() => setWalkInOpen(false)} className="h-9 px-4 text-xs">
                Batal
              </OutlinedButton>
              {saveError && <p role="alert" className="text-rose-700 text-sm mr-auto">{saveError}</p>}
              <PrimaryButton disabled={saving} type="submit" className="h-9 px-4 text-xs">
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
            r.schedule_label ?? formatSchedule(r.schedule),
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
