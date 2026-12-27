import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatRealtimeClock } from '../utils/formatters';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface TopBarProps {
  title: string;
  breadcrumbs?: BreadcrumbItem[];
  onMenuClick: () => void;
}

export default function TopBar({ title, breadcrumbs, onMenuClick }: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const { user } = useAuth();
  const { payments, freeTrials, registrations, syncMode, isSyncing, refreshData } = useData();
  const isSuperAdmin = user?.role === 'super_admin';

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const pendingPaymentsCount = payments.filter((p) => p.status !== 'terkonfirmasi').length;
  const pendingTrialsCount = freeTrials.filter((t) => t.status === 'menunggu_konfirmasi').length;
  const unpaidRegCount = registrations.filter((r) => r.status === 'menunggu_pembayaran').length;
  const totalAlerts = pendingPaymentsCount + pendingTrialsCount + unpaidRegCount;

  return (
    <header className="sticky top-0 h-16 bg-white/95 backdrop-blur-sm border-b border-zinc-200 flex items-center justify-between px-4 sm:px-8 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 -ml-2 rounded-lg text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer"
          aria-label="Buka menu"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <div className="min-w-0">
          {breadcrumbs && breadcrumbs.length > 0 && (
            <nav className="flex items-center gap-1.5 text-[11px] text-zinc-500 mb-0.5">
              {breadcrumbs.map((bc, idx) => (
                <span key={bc.label} className="flex items-center gap-1.5">
                  {idx > 0 && <span>/</span>}
                  {bc.to ? (
                    <Link to={bc.to} className="hover:text-zinc-950 transition-colors">
                      {bc.label}
                    </Link>
                  ) : (
                    <span className="text-zinc-900 font-medium">{bc.label}</span>
                  )}
                </span>
              ))}
            </nav>
          )}
          <h1 className="text-base sm:text-lg font-semibold text-zinc-950 tracking-tight truncate">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Indikator Sinkronisasi MySQL + Refresh Manual */}
        <button
          type="button"
          onClick={() => void refreshData()}
          title={syncMode === 'live' ? 'Terhubung real-time ke MySQL Website Publik (klik untuk refresh)' : 'Mode lokal — pastikan server Laravel berjalan di port 8000 lalu login ulang'}
          className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${syncMode === 'live' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <span>{isSyncing ? 'Menyinkronkan...' : syncMode === 'live' ? 'MySQL Live' : 'Mode Lokal'}</span>
        </button>

        {/* Jam Real-time */}
        <div
          title="Waktu server real-time (WIB)"
          className="hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-700 tabular-nums"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>{formatRealtimeClock(now)}</span>
        </div>

        {/* Lonceng Notifikasi Real-time */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            className="h-9 px-2.5 rounded-lg border border-zinc-200 bg-white inline-flex items-center gap-1.5 text-zinc-700 hover:text-zinc-950 hover:bg-zinc-50 transition-colors cursor-pointer"
            aria-label="Notifikasi sistem"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {totalAlerts > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-zinc-950 text-[#F5EB18] text-[10px] font-bold leading-none tabular-nums">
                {totalAlerts}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-zinc-200 rounded-xl shadow-xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-100">
                <span className="text-xs font-bold text-zinc-950">
                  Antrean Tugas ({totalAlerts})
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] text-zinc-500 hover:text-zinc-950 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              {totalAlerts === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">
                  Semua beres! Tidak ada pembayaran atau trial yang menunggu.
                </p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {pendingPaymentsCount > 0 && (
                    <Link
                      to="/pembayaran"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50/70 hover:bg-zinc-100 transition-colors"
                    >
                      <div>
                        <p className="font-semibold text-zinc-950">Verifikasi Pembayaran</p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">Periksa bukti sebelum aktifkan siswa</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] tabular-nums">
                        {pendingPaymentsCount}
                      </span>
                    </Link>
                  )}
                  {pendingTrialsCount > 0 && (
                    <Link
                      to="/free-trial"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50/70 hover:bg-zinc-100 transition-colors"
                    >
                      <div>
                        <p className="font-semibold text-zinc-950">Permintaan Coba Gratis</p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">Perlu konfirmasi jadwal via WA</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] tabular-nums">
                        {pendingTrialsCount}
                      </span>
                    </Link>
                  )}
                  {unpaidRegCount > 0 && (
                    <Link
                      to="/data-pendaftar"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50/70 hover:bg-zinc-100 transition-colors"
                    >
                      <div>
                        <p className="font-semibold text-zinc-950">Menunggu Pembayaran</p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">Calon siswa belum menyelesaikan tagihan</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-800 font-bold text-[11px] tabular-nums">
                        {unpaidRegCount}
                      </span>
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Kartu Profil: Dibedakan Ikon Tanpa Tulisan Master/Biasa & Tanpa Menu Ganda */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            title={isSuperAdmin ? 'Akun Kontrol Penuh (Pemilik)' : 'Akun Operasional'}
            className={[
              'hidden sm:inline-flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-lg border transition-colors cursor-pointer',
              isSuperAdmin
                ? 'border-[#0B0B0B] bg-white hover:bg-zinc-50'
                : 'border-zinc-200 bg-white hover:bg-zinc-50',
            ].join(' ')}
          >
            {isSuperAdmin ? (
              <span
                aria-label="Ikon Kontrol Penuh"
                className="w-6 h-6 rounded-full bg-[#0B0B0B] text-[#F5EB18] ring-1 ring-[#F5EB18] inline-flex items-center justify-center flex-shrink-0"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
            ) : (
              <span
                aria-label="Ikon Staf"
                className="w-6 h-6 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200 inline-flex items-center justify-center flex-shrink-0"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>
            )}
            <span className="text-xs font-semibold text-zinc-950">{user?.name ?? 'Admin'}</span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white border border-zinc-200 rounded-xl shadow-xl p-3 z-50 text-xs">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-100">
                <span className="font-bold text-zinc-950">Info Akun Aktif</span>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="text-[11px] text-zinc-500 hover:text-zinc-950 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <div className="space-y-1.5">
                <div>
                  <p className="text-[10px] text-zinc-400 uppercase font-semibold">Nama</p>
                  <p className="font-semibold text-zinc-950">{user?.name ?? 'Admin'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-400 uppercase font-semibold">Email</p>
                  <p className="text-zinc-700 font-mono truncate">{user?.email ?? '—'}</p>
                </div>
                {user?.phone && (
                  <div>
                    <p className="text-[10px] text-zinc-400 uppercase font-semibold">WhatsApp / Telepon</p>
                    <p className="text-zinc-700 font-mono">{user.phone}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
