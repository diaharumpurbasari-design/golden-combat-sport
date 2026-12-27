import { useState } from 'react';
import AppLayout from '../components/AppLayout';
import { PrimaryButton, OutlinedButton } from '../components/Buttons';
import StatCard, { StatCardsRow } from '../components/StatCard';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'super_admin' | 'admin';
  status: 'active' | 'inactive';
  lastActive: string;
}

export default function ManajemenUserPage() {
  const {
    user: currentUser,
    accounts,
    addActivityLog,
    upsertAccount,
    toggleAccountActive,
    deleteAccount,
    resetPasswordByEmail,
  } = useAuth();

  const users: ManagedUser[] = Object.values(accounts).map((acc) => ({
    id: acc.user.id,
    name: acc.user.name,
    email: acc.user.email,
    phone: acc.user.phone ?? '—',
    role: acc.user.role,
    status: acc.active === false ? 'inactive' : 'active',
    lastActive: 'Terdaftar di sistem',
  }));

  const [showForm, setShowForm] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'super_admin'>('admin');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ManagedUser | null>(null);
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [resetError, setResetError] = useState('');

  const activeSuperAdminCount = users.filter((u) => u.role === 'super_admin' && u.status === 'active').length;

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    const phoneDigits = cleanPhone.replace(/\D+/g, '');

    if (!cleanName || cleanName.length < 3) {
      setFormError('Nama lengkap minimal 3 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Format alamat email tidak valid.');
      return;
    }
    if (!editingEmail && accounts[cleanEmail]) {
      setFormError('Alamat email tersebut sudah terdaftar di akun lain.');
      return;
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      setFormError('Nomor WhatsApp / Telepon wajib 10–15 digit angka.');
      return;
    }
    if (!editingEmail || password.trim().length > 0) {
      const pw = password.trim();
      if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
        setFormError('Kata sandi minimal 8 karakter dan wajib gabungan huruf dan angka.');
        return;
      }
    }

    const initials = cleanName
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');

    upsertAccount(
      cleanEmail,
      password.trim(),
      {
        id: editingEmail ? (accounts[editingEmail]?.user.id ?? `usr-${Date.now()}`) : `usr-${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role,
        roleLabel: role === 'super_admin' ? 'Super Admin' : 'Admin',
        initials: initials || 'AD',
      },
      true
    );

    addActivityLog({
      admin_name: currentUser?.name ?? 'Super Admin',
      activity_type: editingEmail ? 'Edit Akun Admin' : 'Tambah Akun',
      target: cleanEmail,
      detail: `${editingEmail ? 'Memperbarui' : 'Menambahkan'} akun ${cleanName} (${cleanPhone}, ${
        role === 'super_admin' ? 'Kontrol Penuh' : 'Operasional'
      })`,
      status: 'terkonfirmasi',
    });

    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setRole('admin');
    setEditingEmail(null);
    setShowForm(false);
    setNotice(editingEmail ? 'Data akun berhasil diperbarui.' : 'Akun baru berhasil ditambahkan.');
    setTimeout(() => setNotice(''), 3500);
  };

  const toggleStatus = (target: ManagedUser) => {
    if (target.email === currentUser?.email) {
      setNotice('Tidak dapat menonaktifkan akun yang sedang dipakai login.');
      setTimeout(() => setNotice(''), 3500);
      return;
    }
    if (target.role === 'super_admin' && target.status === 'active' && activeSuperAdminCount <= 1) {
      setNotice('Minimal harus ada 1 akun pemilik/kontrol penuh yang tetap aktif.');
      setTimeout(() => setNotice(''), 3500);
      return;
    }
    toggleAccountActive(target.email);
    const nextStatus = target.status === 'active' ? 'Nonaktif' : 'Aktif';
    addActivityLog({
      admin_name: currentUser?.name ?? 'Super Admin',
      activity_type: 'Ubah Status Akun',
      target: target.email,
      detail: `${target.name} diubah statusnya dari "${target.status === 'active' ? 'Aktif' : 'Nonaktif'}" menjadi "${nextStatus}"`,
      status: 'terkonfirmasi',
    });
  };

  const handleDeleteAdmin = (target: ManagedUser) => {
    if (target.email === currentUser?.email) {
      setNotice('Akun yang sedang Anda pakai login tidak dapat dihapus langsung. Masuk dulu memakai akun pemilik pengganti.');
      setTimeout(() => setNotice(''), 4000);
      return;
    }
    if (target.role === 'super_admin' && target.status === 'active' && activeSuperAdminCount <= 1) {
      setNotice('Tambahkan akun Super Admin pemilik terlebih dahulu sebelum menghapus Super Admin ini.');
      setTimeout(() => setNotice(''), 4000);
      return;
    }
    setConfirmDelete(target);
  };

  const confirmDeleteAdmin = () => {
    if (!confirmDelete) return;
    deleteAccount(confirmDelete.email);
    addActivityLog({
      admin_name: currentUser?.name ?? 'Super Admin',
      activity_type: 'Hapus Akun Admin',
      target: confirmDelete.email,
      detail: `Menghapus permanen akun ${confirmDelete.name} — akses login dicabut`,
      status: 'berhasil',
    });
    setNotice(`Akun ${confirmDelete.name} dihapus permanen dan tidak dapat login lagi.`);
    setConfirmDelete(null);
    setTimeout(() => setNotice(''), 3500);
  };

  const handleResetAdminPassword = (targetUser: ManagedUser) => {
    setResetTarget(targetUser);
    setNewPasswordInput('');
    setResetError('');
  };

  const submitResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const res = resetPasswordByEmail(resetTarget.email, newPasswordInput);
    if (!res.ok) {
      setResetError(res.message);
      return;
    }
    setNotice(`Kata sandi ${resetTarget.name} berhasil diubah dan dicatat di Riwayat Aktivitas.`);
    setResetTarget(null);
    setNewPasswordInput('');
    setTimeout(() => setNotice(''), 3500);
  };

  return (
    <AppLayout
      title="Kelola Admin"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Kelola Admin' }]}
    >
      {notice && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-zinc-950 text-white text-xs font-medium flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-zinc-400 hover:text-white cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      <StatCardsRow>
        <StatCard title="Total Akun" value={users.length} tone="neutral" label="Terdaftar" />
        <StatCard
          title="Kontrol Penuh"
          value={users.filter((u) => u.role === 'super_admin').length}
          tone="neutral"
          label="Pemilik & pengelola utama"
        />
        <StatCard
          title="Staf Operasional"
          value={users.filter((u) => u.role === 'admin').length}
          tone="neutral"
          label="Pendaftaran & pembayaran"
        />
        <StatCard
          title="Akun Aktif"
          value={users.filter((u) => u.status === 'active').length}
          tone="success"
          label="Bisa masuk ke sistem"
        />
      </StatCardsRow>

      {showForm && (
        <form
          onSubmit={handleAddUser}
          className="bg-white border border-zinc-200 rounded-xl p-5 mb-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">
                {editingEmail ? 'Edit Akun Admin' : 'Tambah Akun Baru'}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Wajib mengisi email valid, nomor WhatsApp aktif, dan kata sandi kuat (min. 8 karakter huruf &amp; angka).
              </p>
            </div>
          </div>

          {formError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Nama Lengkap</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Isaac Abdika"
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Alamat Email</label>
              <input
                type="email"
                required
                value={email}
                disabled={Boolean(editingEmail)}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@gmail.com"
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-950 disabled:bg-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">No. WhatsApp / Telepon</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="081807851183"
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm font-mono focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {editingEmail ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi Awal'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 kar (huruf+angka)"
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Hak Akses</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'admin' | 'super_admin')}
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-sm bg-white focus:outline-none focus:border-zinc-950"
              >
                <option value="admin">Admin Operasional</option>
                <option value="super_admin">Pemilik / Kontrol Penuh</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <OutlinedButton
              type="button"
              onClick={() => {
                setShowForm(false);
                setFormError('');
              }}
              className="h-9 px-3 text-xs"
            >
              Batal
            </OutlinedButton>
            <PrimaryButton type="submit" className="h-9 px-4 text-xs">
              Simpan Akun
            </PrimaryButton>
          </div>
        </form>
      )}

      {/* Users Table */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">Daftar Akun Pengelola</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Untuk mengganti pemilik utama: tambah akun pemilik baru, masuk memakai akun tersebut, lalu hapus akun lama.
            </p>
          </div>
          {!showForm && (
            <PrimaryButton
              onClick={() => {
                setEditingEmail(null);
                setName('');
                setEmail('');
                setPhone('');
                setPassword('');
                setRole('admin');
                setFormError('');
                setShowForm(true);
              }}
              className="h-9 px-4 text-xs"
            >
              + Tambah Admin
            </PrimaryButton>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50/60">
                {['Nama', 'Email', 'WhatsApp', 'Hak Akses', 'Status', 'Aksi'].map((col) => (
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
              {users.map((u) => {
                const isSelf = u.email === currentUser?.email;
                const isSoleSuper = u.role === 'super_admin' && u.status === 'active' && activeSuperAdminCount <= 1;
                return (
                  <tr key={u.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-zinc-950 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span>{u.name}</span>
                        {isSelf && (
                          <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-medium">
                            Sedang Aktif
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 whitespace-nowrap">{u.email}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 whitespace-nowrap">{u.phone}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={[
                          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border',
                          u.role === 'super_admin'
                            ? 'bg-zinc-950 text-[#F5EB18] border-zinc-950'
                            : 'bg-zinc-100 text-zinc-700 border-zinc-200',
                        ].join(' ')}
                      >
                        {u.role === 'super_admin' ? 'Kontrol Penuh' : 'Operasional'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={[
                          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border',
                          u.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-zinc-100 text-zinc-600 border-zinc-200',
                        ].join(' ')}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.status === 'active' ? 'bg-emerald-500' : 'bg-zinc-400'
                          }`}
                        />
                        {u.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <OutlinedButton
                          onClick={() => {
                            setEditingEmail(u.email);
                            setName(u.name);
                            setEmail(u.email);
                            setPhone(u.phone === '—' ? '' : u.phone);
                            setRole(u.role);
                            setPassword('');
                            setFormError('');
                            setShowForm(true);
                          }}
                          className="h-8 px-3 text-xs"
                        >
                          Edit
                        </OutlinedButton>
                        <OutlinedButton onClick={() => handleResetAdminPassword(u)} className="h-8 px-3 text-xs">
                          Reset Sandi
                        </OutlinedButton>
                        {!isSelf && !isSoleSuper && (
                          <>
                            <OutlinedButton onClick={() => toggleStatus(u)} className="h-8 px-3 text-xs">
                              {u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                            </OutlinedButton>
                            <button
                              type="button"
                              onClick={() => handleDeleteAdmin(u)}
                              className="h-8 px-3 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50 cursor-pointer"
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmDelete)}
        title="Hapus Akun Admin Permanen"
        message={`Yakin ingin menghapus akun "${confirmDelete?.name}" (${confirmDelete?.email})? Akun ini langsung dicabut aksesnya dan tidak dapat masuk ke sistem lagi.`}
        confirmLabel="Ya, Hapus Permanen"
        onConfirm={confirmDeleteAdmin}
        onCancel={() => setConfirmDelete(null)}
      />

      {resetTarget && (
        <div
          onClick={() => setResetTarget(null)}
          className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
        >
          <form
            onSubmit={submitResetPassword}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-in w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-zinc-950">Reset Kata Sandi: {resetTarget.name}</h3>
              <p className="text-xs text-zinc-500 mt-1">{resetTarget.email}</p>
            </div>
            {resetError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{resetError}</p>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Kata Sandi Baru</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="Minimal 8 karakter (huruf + angka)"
                className="w-full h-10 px-3 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <OutlinedButton type="button" onClick={() => setResetTarget(null)} className="h-9 px-4 text-xs">
                Batal
              </OutlinedButton>
              <PrimaryButton type="submit" className="h-9 px-4 text-xs">
                Simpan Sandi Baru
              </PrimaryButton>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
}
