import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DataPendaftarPage from './pages/DataPendaftarPage';
import DetailPendaftarPage from './pages/DetailPendaftarPage';
import PembayaranPage from './pages/PembayaranPage';
import CatatPembayaranPage from './pages/CatatPembayaranPage';
import DetailPembayaranPage from './pages/DetailPembayaranPage';
import KonfirmasiPembayaranPage from './pages/KonfirmasiPembayaranPage';
import FreeTrialPage from './pages/FreeTrialPage';
import DetailFreeTrialPage from './pages/DetailFreeTrialPage';
import PengaturanPembayaranPage from './pages/PengaturanPembayaranPage';
import RiwayatAktivitasPage from './pages/RiwayatAktivitasPage';
import ManajemenUserPage from './pages/ManajemenUserPage';
import StrukPublikPage from './pages/StrukPublikPage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'super_admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <BrowserRouter>
          <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/struk/:id" element={<StrukPublikPage />} />

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <DashboardPage />
              </RequireAuth>
            }
          />

          {/* Siswa */}
          <Route
            path="/data-pendaftar"
            element={
              <RequireAuth>
                <DataPendaftarPage />
              </RequireAuth>
            }
          />
          <Route path="/data-pendaftar/filter" element={<Navigate to="/data-pendaftar" replace />} />
          <Route
            path="/data-pendaftar/:id"
            element={
              <RequireAuth>
                <DetailPendaftarPage />
              </RequireAuth>
            }
          />
          <Route
            path="/free-trial"
            element={
              <RequireAuth>
                <FreeTrialPage />
              </RequireAuth>
            }
          />
          <Route
            path="/free-trial/:id"
            element={
              <RequireAuth>
                <DetailFreeTrialPage />
              </RequireAuth>
            }
          />

          {/* Pembayaran */}
          <Route
            path="/pembayaran"
            element={
              <RequireAuth>
                <PembayaranPage />
              </RequireAuth>
            }
          />
          <Route path="/pembayaran/filter" element={<Navigate to="/pembayaran" replace />} />
          <Route
            path="/pembayaran/catat"
            element={
              <RequireAuth>
                <CatatPembayaranPage />
              </RequireAuth>
            }
          />
          <Route
            path="/pembayaran/:id"
            element={
              <RequireAuth>
                <DetailPembayaranPage />
              </RequireAuth>
            }
          />
          <Route
            path="/pembayaran/:id/konfirmasi"
            element={
              <RequireAuth>
                <KonfirmasiPembayaranPage />
              </RequireAuth>
            }
          />

          {/* Pengaturan Master (Khusus Super Admin) */}
          <Route
            path="/manajemen-user"
            element={
              <RequireSuperAdmin>
                <ManajemenUserPage />
              </RequireSuperAdmin>
            }
          />
          <Route
            path="/pengaturan"
            element={
              <RequireSuperAdmin>
                <PengaturanPembayaranPage />
              </RequireSuperAdmin>
            }
          />
          <Route
            path="/riwayat-aktivitas"
            element={
              <RequireSuperAdmin>
                <RiwayatAktivitasPage />
              </RequireSuperAdmin>
            }
          />

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </DataProvider>
    </AuthProvider>
  );
}
