import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);

  // Forgot password request modal (verifies email + WA, sends request to Super Admin)
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    if (lockedUntil > now) {
      const sisaDetik = Math.ceil((lockedUntil - now) / 1000);
      setErrorMsg(`Terlalu banyak percobaan gagal. Coba lagi dalam ${sisaDetik} detik.`);
      return;
    }

    setIsSubmitting(true);
    const ok = await login(email, password);
    setIsSubmitting(false);
    if (ok) {
      setFailedAttempts(0);
      navigate('/dashboard');
    } else {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= 5) {
        setLockedUntil(now + 5 * 60 * 1000);
        setErrorMsg('5× percobaan gagal terdeteksi. Akun dikunci sementara selama 5 menit untuk keamanan.');
      } else {
        setErrorMsg(`Email atau kata sandi belum cocok (${nextFails}/5 percobaan).`);
      }
    }
  };

  const fillDemo = (role: 'super_admin' | 'admin') => {
    setErrorMsg('');
    if (role === 'super_admin') {
      setEmail('admin@gcs.test');
      setPassword('admin123');
    } else {
      setEmail('karyawan@gcs.test');
      setPassword('karyawan123');
    }
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    const res = requestPasswordReset(resetEmail, resetPhone);
    setResetFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setResetPhone('');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-8 sm:p-10 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
        {/* Nama Mitra Tanpa Logo */}
        <div className="text-center mb-7">
          <p className="text-base font-bold tracking-tight text-zinc-950">
            Golden Combat Sport
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Silakan masuk untuk mengelola pendaftaran &amp; pembayaran
          </p>
        </div>

        {/* Akun Demo hanya tampil pada mode pengembangan lokal (otomatis hilang saat build produksi/hosting) */}
        {import.meta.env.DEV && (
          <div className="mb-5 p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <p className="text-[11px] font-medium text-zinc-500 text-center mb-2">
              Uji Coba Lokal (Otomatis Disembunyikan Saat Hosting)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('super_admin')}
                className={[
                  'h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer border',
                  email === 'admin@gcs.test'
                    ? 'bg-zinc-950 text-white border-zinc-950'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100',
                ].join(' ')}
              >
                Super Admin (MySQL)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className={[
                  'h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer border',
                  email === 'karyawan@gcs.test'
                    ? 'bg-zinc-950 text-white border-zinc-950'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100',
                ].join(' ')}
              >
                Karyawan / Admin
              </button>
            </div>
          </div>
        )}

        {/* Humanist Error Alert */}
        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#BE123C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 flex-shrink-0">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div>
              <p className="text-xs font-semibold text-rose-800">Belum bisa masuk</p>
              <p className="text-xs text-rose-700 mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-zinc-800 mb-1.5">
              Alamat Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => { setEmail(e.target.value); setErrorMsg(''); }}
              placeholder="Masukkan email anda"
              className={[
                'w-full h-11 px-3.5 rounded-lg bg-white border text-zinc-950 text-sm',
                'focus:outline-none focus:ring-2 focus:ring-zinc-950/10 transition-all placeholder:text-zinc-400',
                errorMsg ? 'border-rose-400' : 'border-zinc-200 focus:border-zinc-950',
              ].join(' ')}
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-zinc-800 mb-1.5">
              Kata Sandi
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrorMsg(''); }}
              placeholder="Masukkan kata sandi"
              className="w-full h-11 px-3.5 rounded-lg bg-white border border-zinc-200 focus:border-zinc-950 text-zinc-950 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950/10 transition-all placeholder:text-zinc-400"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded accent-zinc-950"
              />
              <span className="text-xs font-medium text-zinc-600">Ingat Saya</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setResetEmail(email);
                setResetFeedback(null);
                setForgotOpen(true);
              }}
              className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
            >
              Lupa kata sandi?
            </button>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-11 rounded-full bg-zinc-950 text-white font-semibold text-xs uppercase tracking-wider hover:bg-zinc-800 transition-colors cursor-pointer mt-2 disabled:opacity-60"
          >
            {isSubmitting ? 'Memeriksa...' : 'Masuk Sistem'}
          </button>
        </form>
      </div>

      {/* Modal Permintaan Reset Kata Sandi (Aman — Tidak Bisa Ganti Sandi Tanpa Otorisasi Super Admin) */}
      {forgotOpen && (
        <div className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-zinc-950">Ajukan Reset Kata Sandi</h2>
              <button
                onClick={() => setForgotOpen(false)}
                className="text-xs text-zinc-500 hover:text-zinc-950 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <p className="text-xs text-zinc-500 mb-4">
              Demi keamanan, kata sandi tidak dapat diubah langsung dari halaman login. Verifikasi email &amp; nomor WhatsApp Anda agar Super Admin dapat meresetnya lewat Kelola Admin.
            </p>

            {resetFeedback && (
              <div
                className={`mb-4 p-3 rounded-lg border text-xs ${
                  resetFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {resetFeedback.text}
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Email Akun Terdaftar</label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="admin@goldencs.com"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Nomor WhatsApp Terdaftar</label>
                <input
                  type="tel"
                  required
                  value={resetPhone}
                  onChange={(e) => setResetPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-200 text-sm font-mono focus:outline-none focus:border-zinc-950"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="h-9 px-4 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  Kirim Permintaan Reset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <p className="mt-6 text-xs text-zinc-400">© 2026 Golden Combat Sport</p>
    </div>
  );
}
