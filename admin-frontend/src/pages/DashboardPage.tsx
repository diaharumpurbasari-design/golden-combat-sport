import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatCard, { StatCardsRow } from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { OutlinedButton } from '../components/Buttons';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import ExportStatementModal from '../components/ExportStatementModal';
import FilterModal from '../components/FilterModal';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { exportToCsv, formatCurrency, formatDateTime, formatPackageShort, formatSchedule, getWhatsAppUrl } from '../utils/formatters';

import { useToday } from '../hooks/useToday';
import { addDays, addMonths, jakartaDate } from '../utils/calendar';

const PAGE_SIZE = 5;

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { registrations: allData, payments, freeTrials } = useData();
  const isSuperAdmin = user?.role === 'super_admin';

  const [search, setSearch] = useState('');
  const [trialSearch, setTrialSearch] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [datePreset, setDatePreset] = useState<'' | 'today' | '7d' | '30d'>('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [trialPage, setTrialPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [trialExportOpen, setTrialExportOpen] = useState(false);

  const applyMonthFilter = (monthVal: string) => {
    setSelectedMonth(monthVal);
    setCurrentPage(1);
    setTrialPage(1);
    if (!monthVal) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const [y, m] = monthVal.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    setDateFrom(`${monthVal}-01`);
    setDateTo(`${monthVal}-${String(lastDay).padStart(2, '0')}`);
  };

  const today = useToday();
  const currentMonthKey = today.slice(0, 7);

  const applyQuickMonthPreset = (offsetMonths: number) => {
    setDatePreset('');
    applyMonthFilter(addMonths(today, offsetMonths).slice(0, 7));
  };

  const applyDatePreset = (preset: '' | 'today' | '7d' | '30d') => {
    setDatePreset(preset);
    setSelectedMonth('');
    setCurrentPage(1);
    setTrialPage(1);
    if (!preset) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const end = today;
    const start = addDays(today, preset === 'today' ? 0 : preset === '7d' ? -7 : -30);
    setDateFrom(start);
    setDateTo(end);
  };

  const resetDateFilter = () => {
    setSelectedMonth('');
    setDateFrom('');
    setDateTo('');
    setDatePreset('');
    setCurrentPage(1);
    setTrialPage(1);
  };

  const inPeriod = (isoOrDate?: string) => {
    if (!dateFrom && !dateTo) return true;
    const dt = (isoOrDate ?? '').slice(0, 10);
    if (!dt) return false;
    return (!dateFrom || dt >= dateFrom) && (!dateTo || dt <= dateTo);
  };

  const periodRegistrations = allData.filter((r) => inPeriod(r.created_at));
  const periodPayments = payments.filter((p) => inPeriod(p.payment_date || p.created_at));
  const periodTrials = freeTrials.filter((t) => inPeriod(t.created_at));

  const filteredTrials = periodTrials.filter((t) => {
    const q = trialSearch.toLowerCase();
    return (
      t.child_name.toLowerCase().includes(q) ||
      t.trial_code.toLowerCase().includes(q) ||
      t.parent_name.toLowerCase().includes(q) ||
      t.parent_whatsapp.includes(q)
    );
  });
  const totalTrialPages = Math.ceil(filteredTrials.length / PAGE_SIZE);
  const paginatedTrials = filteredTrials.slice((trialPage - 1) * PAGE_SIZE, trialPage * PAGE_SIZE);

  const filtered = periodRegistrations.filter((r) => {
    const q = search.toLowerCase();
    return (
      r.child_name.toLowerCase().includes(q) ||
      r.registration_number.toLowerCase().includes(q) ||
      r.parent_name.toLowerCase().includes(q) ||
      r.parent_whatsapp.includes(q)
    );
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const siswaAktif = periodRegistrations.filter((r) => r.status === 'aktif').length;
  const menungguPembayaran = periodRegistrations.filter((r) => r.status === 'menunggu_pembayaran').length;
  const menungguKonfirmasiBayar = periodPayments.filter((p) => p.status === 'menunggu_konfirmasi').length;
  const trialMenunggu = periodTrials.filter((t) => t.status === 'menunggu_konfirmasi').length;
  const totalOmzet = periodPayments
    .filter((p) => p.status === 'terkonfirmasi')
    .reduce((sum, p) => sum + p.amount, 0);
  const trialSelesai = periodTrials.filter((t) => t.status === 'selesai').length;
  const konversiPct = periodTrials.length
    ? Math.round((trialSelesai / periodTrials.length) * 100)
    : 0;

  const regExpiring = allData
    .filter((r) => r.status === 'aktif')
    .map((r) => {
      const confirmedPays = payments
        .filter((p) => p.registration_id === r.id && p.status === 'terkonfirmasi')
        .sort((a, b) => b.payment_date.localeCompare(a.payment_date));
      const latest = confirmedPays[0];
      const startDate = latest?.payment_date || jakartaDate(new Date(r.created_at));
      const endDate = addMonths(startDate, latest?.duration_months ?? 1);
      const daysLeft = (Date.parse(endDate) - Date.parse(today)) / 86400000;
      return {
        id: `reg-${r.id}`,
        regId: r.id,
        typeLabel: 'Reguler' as const,
        code: r.registration_number,
        childName: r.child_name,
        parentName: r.parent_name,
        whatsapp: r.parent_whatsapp,
        startDate,
        endDate,
        daysLeft,
      };
    })
    .filter((item) => item.daysLeft <= 7 && item.daysLeft >= -14);

  const trialExpiring = freeTrials
    .filter((t) => t.status === 'terkonfirmasi' || t.status === 'sedang_berjalan' || t.status === 'menunggu_konfirmasi')
    .map((t) => {
      const startDate = t.trial_period_start || jakartaDate(new Date(t.created_at));
      const endDate = t.trial_period_end || addDays(startDate, 6);
      const daysLeft = (Date.parse(endDate) - Date.parse(today)) / 86400000;
      return {
        id: `trl-${t.id}`,
        regId: null as string | null,
        typeLabel: 'Coba Gratis' as const,
        code: t.trial_code,
        childName: t.child_name,
        parentName: t.parent_name,
        whatsapp: t.parent_whatsapp,
        startDate,
        endDate,
        daysLeft,
      };
    })
    .filter((item) => item.daysLeft <= 3 && item.daysLeft >= -4);

  const expiringSoon = [...regExpiring, ...trialExpiring].sort((a, b) => a.daysLeft - b.daysLeft);

  const periodLabel =
    dateFrom || dateTo
      ? `${dateFrom || '...'} s/d ${dateTo || '...'}`
      : 'Semua Waktu';

  return (
    <AppLayout title={isSuperAdmin ? 'Dashboard Master' : 'Dashboard Operasional'}>
      {/* Filter Periode / Bulan Statistik Dashboard */}
      <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:px-5 mb-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-zinc-700 mr-1">Periode Statistik:</span>
          <button
            type="button"
            onClick={resetDateFilter}
            className={[
              'h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer',
              !dateFrom && !dateTo
                ? 'bg-zinc-950 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950',
            ].join(' ')}
          >
            Semua Waktu
          </button>
          <button
            type="button"
            onClick={() => applyQuickMonthPreset(0)}
            className={[
              'h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer',
              selectedMonth === currentMonthKey
                ? 'bg-zinc-950 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950',
            ].join(' ')}
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={() => applyQuickMonthPreset(-1)}
            className="h-8 px-3 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-600 hover:text-zinc-950 transition-colors cursor-pointer"
          >
            Bulan Lalu
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OutlinedButton onClick={() => setFilterOpen(true)} className="h-8 px-3 text-xs">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            Filter Periode{dateFrom || dateTo ? ' (1)' : ''}
          </OutlinedButton>
          {(dateFrom || dateTo) && (
            <>
              <span className="text-[11px] font-medium text-zinc-600 bg-zinc-100 px-2.5 py-1 rounded-md">
                {selectedMonth ? `Bulan ${selectedMonth}` : `${dateFrom || 'Awal'} s/d ${dateTo || 'Sekarang'}`}
              </span>
              <OutlinedButton onClick={resetDateFilter} className="h-8 px-2.5 text-xs">
                Reset
              </OutlinedButton>
            </>
          )}
        </div>
      </div>

      {/* Role-Specific Stat Cards */}
      {isSuperAdmin ? (
        <StatCardsRow>
          <StatCard
            title="Pendapatan Terkonfirmasi"
            value={formatCurrency(totalOmzet)}
            tone="success"
            label="Akumulasi transaksi lunas"
          />
          <StatCard
            title="Konversi Free Trial"
            value={`${konversiPct}%`}
            tone="neutral"
            label={`Konversi (${periodLabel}) · ${trialSelesai}/${periodTrials.length} selesai`}
          />
          <StatCard
            title="Siswa Aktif"
            value={siswaAktif}
            tone="success"
            label="Terdaftar & mengikuti latihan"
          />
          <StatCard
            title="Perlu Verifikasi"
            value={menungguKonfirmasiBayar + trialMenunggu}
            tone="warning"
            label="Pembayaran & permintaan trial"
          />
        </StatCardsRow>
      ) : (
        <StatCardsRow>
          <StatCard
            title="Konfirmasi Pembayaran"
            value={menungguKonfirmasiBayar}
            tone="warning"
            label="Transaksi menunggu verifikasi"
          />
          <StatCard
            title="Permintaan Free Trial"
            value={trialMenunggu}
            tone="warning"
            label="Perlu penjadwalan WhatsApp"
          />
          <StatCard
            title="Menunggu Pembayaran"
            value={menungguPembayaran}
            tone="neutral"
            label="Calon siswa belum lunas"
          />
          <StatCard
            title="Siswa Aktif"
            value={siswaAktif}
            tone="success"
            label="Siap latihan rutin"
          />
        </StatCardsRow>
      )}

      {/* Siswa Aktif Akan Berakhir <= 7 Hari (Tabel Rapi) */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] mb-6">
        <div className="p-5 sm:p-6 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">
              Pengingat Perpanjangan (H-7) &amp; Masa Trial (H-3)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Siswa reguler aktif berakhir dalam &le; 7 hari dan peserta Coba Gratis berakhir dalam &le; 3 hari.
            </p>
          </div>
          {expiringSoon.length > 0 && (
            <OutlinedButton
              onClick={() =>
                exportToCsv(
                  'pengingat-perpanjangan-h7-trial-h3.csv',
                  ['Nomor', 'Tipe', 'Nama Siswa', 'Orang Tua', 'WhatsApp', 'Tanggal Mulai', 'Berakhir Pada', 'Sisa Hari'],
                  expiringSoon.map((item) => [
                    item.code,
                    item.typeLabel,
                    item.childName,
                    item.parentName,
                    item.whatsapp,
                    item.startDate,
                    item.endDate,
                    item.daysLeft,
                  ])
                )
              }
              className="h-9 px-3 text-xs"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Laporan
            </OutlinedButton>
          )}
        </div>
        {expiringSoon.length === 0 ? (
          <p className="p-6 text-xs text-zinc-500">Tidak ada siswa reguler (&le; 7 hari) maupun Coba Gratis (&le; 3 hari) yang mendekati akhir masa berlaku.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['No. Pendaftaran', 'Tipe', 'Nama Anak', 'Orang Tua / Wali', 'Tanggal Mulai', 'Berakhir Pada', 'Status', 'Aksi'].map((col) => (
                    <th key={col} className="py-3 px-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {expiringSoon.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-3.5 px-4 text-xs font-medium text-zinc-700 whitespace-nowrap">{item.code}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${item.typeLabel === 'Coba Gratis' ? 'bg-yellow-100 text-yellow-900' : 'bg-zinc-100 text-zinc-800'}`}>
                        {item.typeLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-zinc-950 whitespace-nowrap">{item.childName}</td>
                    <td className="py-3.5 px-4 text-zinc-700 whitespace-nowrap">{item.parentName}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-600 whitespace-nowrap">{item.startDate}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-700 font-medium whitespace-nowrap">{item.endDate}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                        item.daysLeft < 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {item.daysLeft > 0
                          ? `${item.daysLeft} hari lagi`
                          : item.daysLeft === 0
                            ? item.typeLabel === 'Reguler'
                              ? 'Jatuh tempo (Tagihan WA)'
                              : 'Hari H (Promo WA 1/2)'
                            : item.typeLabel === 'Reguler'
                              ? Math.abs(item.daysLeft) >= 14
                                ? `H+${Math.abs(item.daysLeft)} (Tagihan 3/3 · Akhir)`
                                : Math.abs(item.daysLeft) >= 7
                                  ? `H+${Math.abs(item.daysLeft)} (Tagihan 2/3 · Masa Tenggang)`
                                  : `H+${Math.abs(item.daysLeft)} (Tagihan 1/3 · Masa Tenggang)`
                              : Math.abs(item.daysLeft) >= 3
                                ? `H+${Math.abs(item.daysLeft)} (Follow-up 2/2)`
                                : `H+${Math.abs(item.daysLeft)} (Follow-up 1/2)`}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-3 text-xs">
                        <a
                          href={getWhatsAppUrl(
                            item.whatsapp,
                            item.typeLabel === 'Coba Gratis'
                              ? `Halo Bapak/Ibu ${item.parentName}, masa Coba Gratis ananda ${item.childName} (${item.code}) akan berakhir pada ${item.endDate}. Jika ananda merasa cocok, yuk lanjutkan ke Paket Anggota Pencak Silat di Golden Combat Sport!`
                              : `Halo Bapak/Ibu ${item.parentName}, masa aktif latihan ananda ${item.childName} (${item.code}) di Golden Combat Sport berakhir pada ${item.endDate}. Silakan melakukan perpanjangan iuran (1/3/6/12 bulan) melalui halaman Cek Status.`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-700 font-semibold hover:underline"
                        >
                          Ingatkan WA
                        </a>
                        {item.regId ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/pembayaran/catat?registrationId=${item.regId}`)}
                            className="text-zinc-950 font-semibold hover:underline cursor-pointer"
                          >
                            Catat Perpanjangan
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate('/free-trial')}
                            className="text-zinc-950 font-semibold hover:underline cursor-pointer"
                          >
                            Kelola Trial
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Data Pendaftar Terbaru */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] mb-6">
        <div className="p-5 sm:p-6 border-b border-zinc-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">Data Pendaftar Terbaru</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Daftar pendaftaran siswa baru dan status verifikasi administrasi
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <svg
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Cari pendaftar..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                className="h-9 pl-9 pr-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 transition-colors w-56"
              />
            </div>
            {search && (
              <OutlinedButton onClick={() => { setSearch(''); setCurrentPage(1); }} className="h-9 px-3 text-xs">
                Reset
              </OutlinedButton>
            )}
            <OutlinedButton onClick={() => setExportOpen(true)} className="h-9 px-3 text-xs">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Laporan
            </OutlinedButton>
          </div>
        </div>

        {/* Table */}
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
                          Detail
                        </OutlinedButton>
                        {(reg.status === 'menunggu_pembayaran' || reg.status === 'kedaluwarsa') && (
                          <a
                            href={getWhatsAppUrl(
                              reg.parent_whatsapp,
                              `Halo Bapak/Ibu ${reg.parent_name}, kami dari admin Golden Combat Sports ingin mengonfirmasi pendaftaran ananda ${reg.child_name} (${reg.registration_number}).`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 px-3 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap"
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

        {/* Pagination */}
        <div className="px-5 sm:px-6 pb-4">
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

      {/* Peserta Coba Gratis Terbaru */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="p-5 sm:p-6 border-b border-zinc-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">Peserta Coba Gratis Terbaru</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Daftar peserta Coba Gratis dan status periode berlakunya (maks. 3× datang selama 1 minggu)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <svg
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Cari peserta trial..."
                value={trialSearch}
                onChange={(e) => { setTrialSearch(e.target.value); setTrialPage(1); }}
                className="h-9 pl-9 pr-3 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 transition-colors w-56"
              />
            </div>
            {trialSearch && (
              <OutlinedButton onClick={() => { setTrialSearch(''); setTrialPage(1); }} className="h-9 px-3 text-xs">
                Reset
              </OutlinedButton>
            )}
            <OutlinedButton onClick={() => setTrialExportOpen(true)} className="h-9 px-3 text-xs">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Laporan
            </OutlinedButton>
          </div>
        </div>

        <div className="overflow-x-auto">
          {paginatedTrials.length === 0 ? (
            <EmptyState />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['Kode Trial', 'Nama Anak', 'Orang Tua / Wali', 'WhatsApp', 'Periode Berlaku', 'Status', 'Aksi'].map((col) => (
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
                {paginatedTrials.map((t) => (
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
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-zinc-600 tabular-nums">
                      {t.trial_period_start ?? '-'} s/d {t.trial_period_end ?? '-'}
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
                          Detail
                        </OutlinedButton>
                        <a
                          href={getWhatsAppUrl(
                            t.parent_whatsapp,
                            `Halo Bapak/Ibu ${t.parent_name}, kami dari admin Golden Combat Sport terkait Coba Gratis ananda ${t.child_name} (${t.trial_code}).`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="h-8 px-3 rounded-lg bg-zinc-950 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap"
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

        <div className="px-5 sm:px-6 pb-4">
          <Pagination
            current={trialPage}
            total={totalTrialPages}
            pageSize={PAGE_SIZE}
            totalItems={filteredTrials.length}
            onPageChange={setTrialPage}
            itemLabel="peserta trial"
          />
        </div>
      </div>

      <ExportStatementModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Laporan Data Pendaftar"
        filenamePrefix="data-pendaftar"
        headers={['Waktu Daftar', 'Nomor Pendaftaran', 'Nama Anak', 'Orang Tua / Wali', 'WhatsApp', 'Paket', 'Jadwal', 'Status']}
        records={filtered.map((r) => ({
          dateIso: r.created_at,
          cells: [
            formatDateTime(r.created_at),
            r.registration_number,
            r.child_name,
            r.parent_name,
            r.parent_whatsapp,
            formatPackageShort(r.package),
            formatSchedule(r.schedule),
            r.status,
          ],
        }))}
      />
      <ExportStatementModal
        isOpen={trialExportOpen}
        onClose={() => setTrialExportOpen(false)}
        title="Laporan Peserta Coba Gratis"
        filenamePrefix="peserta-coba-gratis"
        headers={['Waktu Daftar', 'Kode Trial', 'Nama Anak', 'Orang Tua / Wali', 'WhatsApp', 'Periode Berlaku', 'Status']}
        records={filteredTrials.map((t) => ({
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
        onReset={resetDateFilter}
        activeCount={dateFrom || dateTo ? 1 : 0}
        groups={[]}
        dateFrom={dateFrom}
        dateTo={dateTo}
        datePreset={datePreset}
        onDateFromChange={(val) => {
          setSelectedMonth('');
          setDatePreset('');
          setDateFrom(val);
          setCurrentPage(1);
          setTrialPage(1);
        }}
        onDateToChange={(val) => {
          setSelectedMonth('');
          setDatePreset('');
          setDateTo(val);
          setCurrentPage(1);
          setTrialPage(1);
        }}
        onDatePresetSelect={applyDatePreset}
        extra={
          <div className="pt-2 border-t border-zinc-100">
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Atau Pilih Bulan Tertentu</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                setDatePreset('');
                applyMonthFilter(e.target.value);
              }}
              className="w-full h-9 px-3 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus:outline-none focus:border-zinc-950"
            />
          </div>
        }
      />
    </AppLayout>
  );
}
