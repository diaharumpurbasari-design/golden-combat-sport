import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatCard, { StatCardsRow } from '../components/StatCard';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { OutlinedButton, PrimaryButton } from '../components/Buttons';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import ExportStatementModal from '../components/ExportStatementModal';
import FilterModal from '../components/FilterModal';
import { useData } from '../context/DataContext';
import {
  formatCurrency,
  formatDateTime,
  formatPaymentMethod,
  formatPaymentType,
  getWhatsAppUrl,
} from '../utils/formatters';

const PAGE_SIZE = 6;

export default function PembayaranPage() {
  const navigate = useNavigate();
  const { payments: allPayments, registrations } = useData();

  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [filterPayStatuses, setFilterPayStatuses] = useState<string[]>([]);
  const [filterJenisList, setFilterJenisList] = useState<string[]>([]);
  const [filterMetodeList, setFilterMetodeList] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [datePreset, setDatePreset] = useState<'' | 'today' | '7d' | '30d'>('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);

  const activeFilterCount =
    filterPayStatuses.length +
    filterJenisList.length +
    filterMetodeList.length +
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
    setFilterPayStatuses([]);
    setFilterJenisList([]);
    setFilterMetodeList([]);
    setDateFrom('');
    setDateTo('');
    setDatePreset('');
    setCurrentPage(1);
  };

  const pendingList = allPayments.filter((p) => p.status !== 'terkonfirmasi');
  const approvedList = allPayments.filter((p) => p.status === 'terkonfirmasi');

  const baseList =
    activeTab === 'pending' ? pendingList : activeTab === 'approved' ? approvedList : allPayments;

  const filtered = baseList.filter((p) => {
    const reg = registrations.find((r) => r.id === p.registration_id);
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.payment_number.toLowerCase().includes(q) ||
      (reg?.child_name.toLowerCase().includes(q) ?? false) ||
      (reg?.registration_number.toLowerCase().includes(q) ?? false) ||
      (reg?.parent_whatsapp.includes(q) ?? false);
    const ms = filterPayStatuses.length === 0 || filterPayStatuses.includes(p.status);
    const mj = filterJenisList.length === 0 || filterJenisList.includes(p.payment_type);
    const mm = filterMetodeList.length === 0 || filterMetodeList.includes(p.method);
    const dt = p.payment_date.slice(0, 10);
    const md = (!dateFrom || dt >= dateFrom) && (!dateTo || dt <= dateTo);
    return matchSearch && ms && mj && mm && md;
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const totalNominal = allPayments.reduce((s, p) => s + p.amount, 0);
  const totalTunai = allPayments.filter((p) => p.method === 'tunai').reduce((s, p) => s + p.amount, 0);
  const totalTerkonfirmasi = approvedList.reduce((s, p) => s + p.amount, 0);

  // Build mutasi records with running saldo for ExportStatementModal
  const mutasiRecords = (() => {
    let saldo = 0;
    return allPayments.map((p) => {
      const reg = registrations.find((r) => r.id === p.registration_id);
      const kredit = p.status === 'terkonfirmasi' ? p.amount : 0;
      saldo += kredit;
      return {
        dateIso: p.created_at,
        cells: [
          formatDateTime(p.created_at),
          p.payment_number,
          `${reg?.child_name ?? 'Siswa'} (${reg?.registration_number ?? '-'}) — ${formatPaymentType(p.payment_type)}`,
          formatPaymentMethod(p.method),
          p.status === 'terkonfirmasi' ? 'Disetujui' : 'Menunggu Cek Admin',
          0,
          kredit,
          saldo,
        ],
      };
    });
  })();

  return (
    <AppLayout
      title="Daftar Pembayaran"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Daftar Pembayaran' }]}
    >
      <StatCardsRow>
        <StatCard
          title="Perlu Verifikasi"
          value={pendingList.length}
          tone="warning"
          label="Menunggu cek & persetujuan admin"
        />
        <StatCard
          title="Sudah Disetujui"
          value={formatCurrency(totalTerkonfirmasi)}
          tone="success"
          label={`${approvedList.length} transaksi lunas`}
        />
        <StatCard
          title="Pembayaran Tunai"
          value={formatCurrency(totalTunai)}
          tone="neutral"
          label="Wajib foto struk / kwitansi"
        />
        <StatCard
          title="Total Tercatat"
          value={formatCurrency(totalNominal)}
          tone="neutral"
          label={`${allPayments.length} transaksi`}
        />
      </StatCardsRow>

      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { key: 'pending' as const, label: `Perlu Verifikasi (${pendingList.length})` },
              { key: 'approved' as const, label: `Sudah Disetujui (${approvedList.length})` },
              { key: 'all' as const, label: `Semua (${allPayments.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => { setActiveTab(tab.key); setCurrentPage(1); }}
                className={[
                  'h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  activeTab === tab.key
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <OutlinedButton onClick={() => setExportOpen(true)} className="h-9 px-3 text-xs">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Laporan
            </OutlinedButton>
            <PrimaryButton onClick={() => navigate('/pembayaran/catat')} className="h-9 px-4 text-xs">
              + Catat Pembayaran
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
              placeholder="Cari no. transaksi, nama siswa, atau WhatsApp..."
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
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60">
                  {['No. Transaksi', 'Siswa', 'Jenis & Metode', 'Nominal', 'Waktu', 'Status', 'Aksi'].map((col) => (
                    <th
                      key={col}
                      className={[
                        'py-3 px-3 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap',
                        col === 'Aksi' ? 'text-right' : 'text-left',
                      ].join(' ')}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {paginated.map((p) => {
                  const reg = registrations.find((r) => r.id === p.registration_id);
                  return (
                    <tr key={p.id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="text-xs font-medium text-zinc-700">{p.payment_number}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-semibold text-zinc-950 text-sm">{reg?.child_name ?? '—'}</p>
                        {reg?.parent_whatsapp && (
                          <p className="text-[11px] text-zinc-500 font-mono tabular-nums mt-0.5">
                            WA: {reg.parent_whatsapp}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-zinc-900 font-medium">{formatPaymentType(p.payment_type)}</p>
                        <p className="text-zinc-500 text-[11px] mt-0.5">{formatPaymentMethod(p.method)}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-semibold text-zinc-950 text-sm tabular-nums">{formatCurrency(p.amount)}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-zinc-500 text-xs tabular-nums">{formatDateTime(p.created_at)}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <PaymentStatusBadge status={p.status} />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2 justify-end">
                          {reg?.parent_whatsapp && (
                            <a
                              href={getWhatsAppUrl(
                                reg.parent_whatsapp,
                                p.status !== 'terkonfirmasi'
                                  ? `Halo Bapak/Ibu ${reg.parent_name}, kami dari admin Golden Combat Sport terkait bukti pembayaran ${reg.child_name} (${p.payment_number}). Mohon bantuannya untuk memeriksa/mengunggah ulang bukti transfer yang jelas melalui halaman Cek Status.`
                                  : `Halo Bapak/Ibu ${reg.parent_name}, pembayaran atas nama ${reg.child_name} (${p.payment_number}) sebesar ${formatCurrency(p.amount)} telah kami konfirmasi lunas. Terima kasih!`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="h-8 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium inline-flex items-center hover:bg-emerald-100 transition-colors"
                            >
                              WhatsApp
                            </a>
                          )}
                          {p.status !== 'terkonfirmasi' ? (
                            <PrimaryButton
                              onClick={() => navigate(`/pembayaran/${p.id}`)}
                              className="text-xs h-8 px-3"
                            >
                              Cek Bukti
                            </PrimaryButton>
                          ) : (
                            <OutlinedButton
                              onClick={() => navigate(`/pembayaran/${p.id}`)}
                              className="text-xs h-8 px-3"
                            >
                              Detail
                            </OutlinedButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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
            itemLabel="transaksi"
          />
        </div>
      </div>

      <ExportStatementModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title="e-Statement Mutasi Rekening"
        subtitle="Golden Combat Sport · Laporan Pemasukan"
        filenamePrefix="mutasi-rekening"
        headers={[
          'Hari, Tanggal & Waktu',
          'No. Referensi',
          'Keterangan Mutasi',
          'Metode',
          'Status',
          'Debit / Keluar (Rp)',
          'Kredit / Masuk (Rp)',
          'Saldo Berjalan (Rp)',
        ]}
        records={mutasiRecords}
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
            title: 'Status Pembayaran (Bisa Centang Lebih dari Satu)',
            values: filterPayStatuses,
            onChange: (vals) => { setFilterPayStatuses(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Status' },
              { value: 'menunggu_konfirmasi', label: 'Menunggu Cek Admin' },
              { value: 'menunggu_pembayaran', label: 'Menunggu Pembayaran' },
              { value: 'terkonfirmasi', label: 'Sudah Disetujui' },
              { value: 'kedaluwarsa', label: 'Kedaluwarsa' },
            ],
          },
          {
            id: 'jenis',
            title: 'Jenis Pembayaran',
            values: filterJenisList,
            onChange: (vals) => { setFilterJenisList(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Jenis' },
              { value: 'registrasi_iuran_pertama', label: 'Registrasi + Iuran Pertama' },
              { value: 'iuran_bulan_berikutnya', label: 'Iuran Bulanan' },
            ],
          },
          {
            id: 'metode',
            title: 'Metode Pembayaran',
            values: filterMetodeList,
            onChange: (vals) => { setFilterMetodeList(vals); setCurrentPage(1); },
            options: [
              { value: '', label: 'Semua Metode' },
              { value: 'tunai', label: 'Tunai' },
              { value: 'transfer_manual', label: 'Transfer Rekening' },
              { value: 'qris', label: 'QRIS' },
            ],
          },
        ]}
      />
    </AppLayout>
  );
}
