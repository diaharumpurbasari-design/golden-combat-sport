import { useState } from 'react';
import AppLayout from '../components/AppLayout';
import StatCard, { StatCardsRow } from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { OutlinedButton } from '../components/Buttons';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import ExportStatementModal from '../components/ExportStatementModal';
import FilterModal from '../components/FilterModal';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/formatters';

const PAGE_SIZE = 8;

type LogCategory = 'semua' | 'login' | 'pembayaran' | 'pendaftaran' | 'trial' | 'pengaturan';

function getActivityCategory(activityType: string): Exclude<LogCategory, 'semua'> {
  const lower = activityType.toLowerCase();
  if (lower.includes('login') || lower.includes('sandi')) return 'login';
  if (lower.includes('bayar') || lower.includes('bukti') || lower.includes('tagihan')) return 'pembayaran';
  if (lower.includes('trial') || lower.includes('coba gratis') || lower.includes('pertemuan')) return 'trial';
  if (lower.includes('daftar') || lower.includes('siswa')) return 'pendaftaran';
  return 'pengaturan';
}

export default function RiwayatAktivitasPage() {
  const { activityLogs, accounts } = useAuth();
  const [activeCategory, setActiveCategory] = useState<LogCategory>('semua');
  const [search, setSearch] = useState('');
  const [filterJenisList, setFilterJenisList] = useState<string[]>([]);
  const [filterAdminList, setFilterAdminList] = useState<string[]>([]);
  const [filterLogStatuses, setFilterLogStatuses] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [datePreset, setDatePreset] = useState<'' | 'today' | '7d' | '30d'>('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);

  const activeFilterCount =
    filterJenisList.length +
    filterAdminList.length +
    filterLogStatuses.length +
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
    setActiveCategory('semua');
    setSearch('');
    setFilterJenisList([]);
    setFilterAdminList([]);
    setFilterLogStatuses([]);
    setDateFrom('');
    setDateTo('');
    setDatePreset('');
    setCurrentPage(1);
  };

  const countByCategory = (cat: Exclude<LogCategory, 'semua'>) =>
    activityLogs.filter((l) => getActivityCategory(l.activity_type) === cat).length;

  const isSuccessLog = (st: string) => {
    const low = st.toLowerCase();
    return low === 'terkonfirmasi' || low === 'berhasil';
  };

  const uniqueTypes = Array.from(new Set(activityLogs.map((l) => l.activity_type)));
  const uniqueAdmins = Array.from(
    new Set([
      ...Object.values(accounts).map((a) => a.user.name),
      ...activityLogs.map((l) => l.admin_name),
    ])
  ).filter(Boolean);

  const filtered = activityLogs.filter((l) => {
    const matchCategory =
      activeCategory === 'semua' || getActivityCategory(l.activity_type) === activeCategory;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      l.target.toLowerCase().includes(q) ||
      l.detail.toLowerCase().includes(q) ||
      l.admin_name.toLowerCase().includes(q) ||
      l.activity_type.toLowerCase().includes(q);
    const matchType = filterJenisList.length === 0 || filterJenisList.includes(l.activity_type);
    const matchAdmin = filterAdminList.length === 0 || filterAdminList.includes(l.admin_name);
    const matchLogStatus =
      filterLogStatuses.length === 0 ||
      filterLogStatuses.some((st) =>
        st === 'terkonfirmasi' ? isSuccessLog(l.status) : !isSuccessLog(l.status)
      );
    const dt = l.created_at.slice(0, 10);
    const matchDate = (!dateFrom || dt >= dateFrom) && (!dateTo || dt <= dateTo);
    return matchCategory && matchSearch && matchType && matchAdmin && matchLogStatus && matchDate;
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <AppLayout
      title="Riwayat Aktivitas"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Riwayat Aktivitas' }]}
    >
      <StatCardsRow>
        <StatCard title="Total Catatan" value={activityLogs.length} tone="neutral" label="Tersimpan" />
        <StatCard
          title="Berhasil"
          value={activityLogs.filter((l) => isSuccessLog(l.status)).length}
          tone="success"
          label="Sudah diproses"
        />
        <StatCard
          title="Menunggu"
          value={activityLogs.filter((l) => !isSuccessLog(l.status)).length}
          tone="warning"
          label="Perlu tindak lanjut"
        />
        <StatCard title="Pengguna Tercatat" value={uniqueAdmins.length} tone="neutral" label="Admin & Sistem" />
      </StatCardsRow>

      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { key: 'semua' as const, label: `Semua (${activityLogs.length})` },
              { key: 'login' as const, label: `Login (${countByCategory('login')})` },
              { key: 'pembayaran' as const, label: `Pembayaran (${countByCategory('pembayaran')})` },
              { key: 'pendaftaran' as const, label: `Pendaftaran (${countByCategory('pendaftaran')})` },
              { key: 'trial' as const, label: `Coba Gratis (${countByCategory('trial')})` },
              { key: 'pengaturan' as const, label: `Admin & Pengaturan (${countByCategory('pengaturan')})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => { setActiveCategory(tab.key); setCurrentPage(1); }}
                className={[
                  'h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  activeCategory === tab.key
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <OutlinedButton onClick={() => setExportOpen(true)} className="h-9 px-3 text-xs">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export Laporan
          </OutlinedButton>
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 bg-zinc-50/40 flex items-center gap-2.5">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              placeholder="Cari nama, referensi, atau keterangan..."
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
                  {['Hari, Tanggal & Waktu', 'Nama', 'Aktivitas', 'Referensi', 'Keterangan', 'Status'].map((col) => (
                    <th
                      key={col}
                      className="py-3 px-4 text-left text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {paginated.map((l) => (
                  <tr key={l.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-zinc-500 tabular-nums">
                      {formatDateTime(l.created_at)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-medium text-zinc-950">
                      {l.admin_name}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-zinc-700 text-xs">
                      {l.activity_type}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-xs font-mono text-zinc-600">{l.target}</span>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-600 text-xs max-w-md">
                      {l.detail}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={l.status} />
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
            itemLabel="catatan"
          />
        </div>
      </div>

      <ExportStatementModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Laporan Riwayat Aktivitas"
        filenamePrefix="riwayat-aktivitas"
        headers={['Hari, Tanggal & Waktu', 'Nama', 'Aktivitas', 'Referensi', 'Keterangan', 'Status']}
        records={filtered.map((l) => ({
          dateIso: l.created_at,
          cells: [
            formatDateTime(l.created_at),
            l.admin_name,
            l.activity_type,
            l.target,
            l.detail,
            l.status,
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
            id: 'jenis',
            title: 'Jenis Aktivitas (Bisa Centang Lebih dari Satu)',
            values: filterJenisList,
            onChange: (vals) => { setFilterJenisList(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Aktivitas' },
              ...uniqueTypes.map((t) => ({ value: t, label: t })),
            ],
          },
          {
            id: 'admin',
            title: 'Pelaku / Admin (Real-time)',
            values: filterAdminList,
            onChange: (vals) => { setFilterAdminList(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Admin' },
              ...uniqueAdmins.map((a) => ({ value: a, label: a })),
            ],
          },
          {
            id: 'status',
            title: 'Status Aktivitas',
            values: filterLogStatuses,
            onChange: (vals) => { setFilterLogStatuses(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Status' },
              { value: 'terkonfirmasi', label: 'Disetujui / Berhasil' },
              { value: 'menunggu_konfirmasi', label: 'Menunggu' },
            ],
          },
        ]}
      />
    </AppLayout>
  );
}
