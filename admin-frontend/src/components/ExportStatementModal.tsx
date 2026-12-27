import { useMemo, useState } from 'react';
import { OutlinedButton, PrimaryButton } from './Buttons';
import { useToday } from '../hooks/useToday';
import { exportToCsv } from '../utils/formatters';

export interface ExportRecord {
  dateIso: string; // YYYY-MM-DD or full ISO string
  cells: (string | number)[];
}

interface ExportStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  filenamePrefix: string;
  headers: string[];
  records: ExportRecord[];
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export default function ExportStatementModal({
  isOpen,
  onClose,
  title,
  subtitle = 'Golden Combat Sport · Laporan Data',
  filenamePrefix,
  headers,
  records,
}: ExportStatementModalProps) {
  const today = useToday();
  const [view, setView] = useState<'monthly' | 'custom'>('monthly');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [customType, setCustomType] = useState<'csv' | 'pdf'>('csv');
  const [printRange, setPrintRange] = useState<{ from: string; to: string; label: string } | null>(null);

  // Dynamically group available months by year from actual records
  const groupedByYear = useMemo(() => {
    const map = new Map<string, Map<number, { label: string; from: string; to: string; count: number }>>();
    for (const r of records) {
      const iso = r.dateIso.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      const year = iso.slice(0, 4);
      const monthIdx = Number(iso.slice(5, 7)) - 1;
      if (monthIdx < 0 || monthIdx > 11) continue;

      if (!map.has(year)) map.set(year, new Map());
      const yearMap = map.get(year)!;
      if (!yearMap.has(monthIdx)) {
        const lastDay = new Date(Number(year), monthIdx + 1, 0).getDate();
        const mm = String(monthIdx + 1).padStart(2, '0');
        yearMap.set(monthIdx, {
          label: MONTH_NAMES[monthIdx],
          from: `${year}-${mm}-01`,
          to: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
          count: 0,
        });
      }
      yearMap.get(monthIdx)!.count += 1;
    }

    return Array.from(map.entries())
      .sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([year, monthsMap]) => ({
        year,
        months: Array.from(monthsMap.entries())
          .sort((a, b) => b[0] - a[0])
          .map(([, info]) => info),
      }));
  }, [records]);

  if (!isOpen) return null;

  const filterByRange = (from: string, to: string) =>
    records.filter((r) => {
      const d = r.dateIso.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });

  const handleDownload = (from: string, to: string, type: 'csv' | 'pdf', label: string) => {
    const matched = filterByRange(from, to);
    if (type === 'csv') {
      exportToCsv(
        `${filenamePrefix}-${label}.csv`,
        headers,
        matched.map((m) => m.cells),
      );
      onClose();
    } else {
      setPrintRange({ from, to, label });
      setTimeout(() => {
        window.print();
      }, 120);
    }
  };

  const previewRows = filterByRange(dateFrom, dateTo);
  const printRows = printRange ? filterByRange(printRange.from, printRange.to) : previewRows;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50 print:hidden"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-modal-in w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-zinc-200 rounded-2xl shadow-xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between flex-shrink-0">
            <div>
              <h2 className="text-base font-bold text-zinc-950">
                {view === 'monthly' ? title : `Atur Periode — ${title}`}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">{subtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              {view === 'custom' && (
                <OutlinedButton onClick={() => setView('monthly')} className="h-8 px-3 text-xs">
                  Kembali ke Bulanan
                </OutlinedButton>
              )}
              <OutlinedButton onClick={onClose} className="h-8 px-3 text-xs">
                Tutup
              </OutlinedButton>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-4">
            {view === 'monthly' ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setView('custom')}
                    className="h-9 px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 transition-colors cursor-pointer"
                  >
                    Atur Periode
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('', '', 'csv', 'keseluruhan')}
                    className="h-9 px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 transition-colors cursor-pointer"
                  >
                    Unduh Semua Data (Excel / CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('', '', 'pdf', 'keseluruhan')}
                    className="h-9 px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 transition-colors cursor-pointer"
                  >
                    Cetak Semua Data (PDF)
                  </button>
                </div>

                {groupedByYear.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-8 text-center">
                    Belum ada data yang tercatat untuk periode bulan mana pun.
                  </p>
                ) : (
                  <div className="space-y-5 max-h-[48vh] overflow-y-auto pr-1">
                    {groupedByYear.map((group) => (
                      <div key={group.year} className="space-y-2.5">
                        <p className="text-xs font-bold text-zinc-500 sticky top-0 bg-white py-1">
                          {group.year}
                        </p>
                        {group.months.map((m) => (
                          <div
                            key={`${group.year}-${m.label}`}
                            className="p-4 rounded-xl border border-zinc-200 bg-white flex items-center justify-between gap-3 hover:border-zinc-300 transition-colors"
                          >
                            <div>
                              <span className="text-sm font-semibold text-zinc-950">{m.label}</span>
                              <p className="text-[11px] text-zinc-500 mt-0.5">{m.count} data tercatat</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleDownload(m.from, m.to, 'csv', `${m.label.toLowerCase()}-${group.year}`)
                                }
                                className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-900 hover:bg-zinc-50 cursor-pointer"
                              >
                                Excel (.CSV)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDownload(m.from, m.to, 'pdf', `${m.label} ${group.year}`)
                                }
                                className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-900 hover:bg-zinc-50 cursor-pointer"
                              >
                                PDF
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">Dari</label>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">Sampai</label>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Jenis File</label>
                  <select
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value as 'csv' | 'pdf')}
                    className="w-full h-10 px-3 rounded-xl border border-zinc-200 text-sm bg-white"
                  >
                    <option value="csv">Excel (.CSV)</option>
                    <option value="pdf">PDF</option>
                  </select>
                </div>

                <div className="border border-zinc-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 flex justify-between text-xs font-semibold text-zinc-700">
                    <span>Periode: {dateFrom || 'Awal'} s/d {dateTo || 'Sekarang'}</span>
                    <span>{previewRows.length} data</span>
                  </div>
                  <div className="max-h-48 overflow-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-white">
                          {headers.slice(0, 4).map((h) => (
                            <th key={h} className="py-2 px-3 text-left text-zinc-500 font-semibold whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {previewRows.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-6 text-center text-zinc-500">
                              Tidak ada data pada rentang tanggal tersebut.
                            </td>
                          </tr>
                        ) : (
                          previewRows.map((r, i) => (
                            <tr key={i}>
                              {r.cells.slice(0, 4).map((cell, j) => (
                                <td key={j} className="py-2 px-3 text-zinc-800">
                                  {String(cell)}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <PrimaryButton
                  fullWidth
                  onClick={() =>
                    handleDownload(
                      dateFrom,
                      dateTo,
                      customType,
                      `${dateFrom || 'awal'}-${dateTo || 'akhir'}`,
                    )
                  }
                  className="h-11 rounded-full text-sm font-semibold"
                >
                  Download
                </PrimaryButton>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Print Area for PDF Export (Official GCS e-Statement Layout) */}
      <div id="print-statement-area" className="hidden text-zinc-900">
        {/* Top Banner */}
        <div className="bg-zinc-950 text-white px-5 py-4 rounded-t-lg flex items-center justify-between border-b-4 border-amber-400">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-amber-400 font-bold">e-Statement</p>
            <h1 className="text-lg font-bold tracking-tight mt-0.5">GOLDEN COMBAT SPORT</h1>
          </div>
          <div className="text-right text-[10px] text-zinc-300 leading-relaxed">
            <p className="font-semibold text-white">Sekolah Bela Diri Pencak Silat</p>
            <p>Jl. Bintaro Raya No.16, RT.2/RW.10, Jakarta Selatan</p>
          </div>
        </div>

        {/* Metadata & Summary */}
        <div className="grid grid-cols-2 gap-4 py-4 px-1 border-b border-zinc-200 text-[11px]">
          <div className="space-y-1">
            <div className="flex gap-2">
              <span className="w-32 text-zinc-500">Laporan / Report</span>
              <span className="font-bold text-zinc-950">: {title}</span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 text-zinc-500">Cabang / Branch</span>
              <span className="font-medium text-zinc-900">: Pencak Silat — Jakarta Selatan</span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 text-zinc-500">Keterangan</span>
              <span className="text-zinc-700">: {subtitle}</span>
            </div>
          </div>
          <div className="space-y-1 bg-zinc-50 border border-zinc-200 rounded-lg p-3">
            <div className="flex justify-between">
              <span className="text-zinc-500">Periode / Period</span>
              <span className="font-semibold text-zinc-950">{printRange?.label || 'Keseluruhan'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Dicetak pada / Issued on</span>
              <span className="font-semibold text-zinc-950">
                {new Date(today).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
            </div>
            <div className="flex justify-between border-t border-zinc-200 pt-1 mt-1">
              <span className="text-zinc-500">Total Data Tercatat</span>
              <span className="font-bold text-zinc-950">{printRows.length} baris</span>
            </div>
          </div>
        </div>

        {/* Numbered Data Table */}
        <table className="w-full text-[10px] border-collapse mt-4">
          <thead>
            <tr className="bg-zinc-100 border-y border-zinc-300">
              <th className="py-2 px-2 text-left font-bold text-zinc-900 w-8">No</th>
              {headers.map((h) => (
                <th key={h} className="py-2 px-2 text-left font-bold text-zinc-900">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {printRows.map((row, idx) => (
              <tr key={idx} className="border-b border-zinc-200">
                <td className="py-1.5 px-2 text-zinc-500">{idx + 1}</td>
                {row.cells.map((cell, cIdx) => (
                  <td key={cIdx} className="py-1.5 px-2 text-zinc-800">
                    {String(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <p className="text-center text-[10px] italic text-zinc-400 my-4">
          ini adalah batas akhir data laporan Anda
        </p>

        {/* Official Disclaimer */}
        <div className="border border-zinc-200 rounded-lg p-3.5 text-[9.5px] text-zinc-600 leading-relaxed bg-zinc-50/60">
          <p className="font-bold text-zinc-900 text-[10.5px] mb-1.5">Disclaimer</p>
          <ol className="list-decimal pl-4 space-y-1">
            <li>e-Statement ini merupakan dokumen elektronik resmi yang dihasilkan oleh sistem administrasi Golden Combat Sport dan sah digunakan tanpa tanda tangan basah.</li>
            <li>Segala bentuk penggunaan dan penyebaran dokumen e-Statement ini menjadi tanggung jawab pemegang akses admin yang bersangkutan.</li>
            <li>Koreksi atau keberatan atas ketidaksesuaian data pada e-Statement ini dapat diajukan kepada pengelola Golden Combat Sport dalam batas waktu 14 hari kalender sejak tanggal cetak.</li>
            <li>Seluruh data tunduk pada ketentuan administrasi dan kebijakan privasi Golden Combat Sport.</li>
          </ol>
        </div>
      </div>
    </>
  );
}
