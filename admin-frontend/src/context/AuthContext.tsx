import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { mockActivityLogs } from '../data/mockData';
import type { ActivityLog } from '../types';
import { ApiHttpError, apiRequest, getApiToken, setApiToken } from '../utils/apiClient';

export type AuthRole = 'super_admin' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: AuthRole;
  roleLabel: string;
  initials: string;
}

interface StoredAccount {
  password: string;
  active?: boolean;
  user: AuthUser;
}

const DEFAULT_ACCOUNTS: Record<string, StoredAccount> = {
  'admin@gcs.test': {
    password: 'admin123',
    user: {
      id: '1',
      name: 'Isaac Abdika Deviraldy',
      email: 'admin@gcs.test',
      phone: '6281807851183',
      role: 'super_admin',
      roleLabel: 'Super Admin',
      initials: 'IA',
    },
  },
  'karyawan@gcs.test': {
    password: 'karyawan123',
    user: {
      id: '2',
      name: 'Karyawan GCS',
      email: 'karyawan@gcs.test',
      phone: '6281290001122',
      role: 'admin',
      roleLabel: 'Admin',
      initials: 'KG',
    },
  },
  'superadmin@goldencs.com': {
    password: 'master123',
    user: {
      id: 'usr-1',
      name: 'Raka Pratama',
      email: 'superadmin@goldencs.com',
      phone: '081807851183',
      role: 'super_admin',
      roleLabel: 'Super Admin',
      initials: 'SA',
    },
  },
  'admin@goldencs.com': {
    password: 'admin123',
    user: {
      id: 'usr-2',
      name: 'Sari Dewi',
      email: 'admin@goldencs.com',
      phone: '081234567890',
      role: 'admin',
      roleLabel: 'Admin',
      initials: 'AD',
    },
  },
};

interface AuthContextValue {
  user: AuthUser | null;
  accounts: Record<string, StoredAccount>;
  activityLogs: ActivityLog[];
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  resetPasswordByEmail: (email: string, newPassword: string) => { ok: boolean; message: string };
  requestPasswordReset: (email: string, phone: string) => { ok: boolean; message: string };
  addActivityLog: (entry: Omit<ActivityLog, 'id' | 'created_at'>) => void;
  upsertAccount: (email: string, password: string, user: AuthUser, active?: boolean) => void;
  toggleAccountActive: (email: string) => void;
  deleteAccount: (email: string) => void;
}

const STORAGE_USER_KEY = 'gcs_auth_user';
const STORAGE_ACCOUNTS_KEY = 'gcs_accounts_v1';
const STORAGE_LOGS_KEY = 'gcs_activity_logs_v1';

const AuthContext = createContext<AuthContextValue | null>(null);

function loadAccounts(): Record<string, StoredAccount> {
  try {
    const raw = localStorage.getItem(STORAGE_ACCOUNTS_KEY);
    if (!raw) return DEFAULT_ACCOUNTS;
    return { ...DEFAULT_ACCOUNTS, ...(JSON.parse(raw) as Record<string, StoredAccount>) };
  } catch {
    return DEFAULT_ACCOUNTS;
  }
}

function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function loadLogs(): ActivityLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOGS_KEY);
    if (!raw) return mockActivityLogs;
    return JSON.parse(raw) as ActivityLog[];
  } catch {
    return mockActivityLogs;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => loadStoredUser());
  const [accounts, setAccounts] = useState<Record<string, StoredAccount>>(() => loadAccounts());
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => loadLogs());

  useEffect(() => {
    const onBootstrapSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ activityLogs?: ActivityLog[]; users?: (AuthUser & { active?: boolean })[] }>).detail;
      if (detail?.activityLogs) {
        setActivityLogs(detail.activityLogs);
        localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(detail.activityLogs));
      }
      if (detail?.users && detail.users.length > 0) {
        setAccounts((prev) => {
          const next: Record<string, StoredAccount> = {};
          detail.users!.forEach((u) => {
            const key = u.email.toLowerCase();
            next[key] = {
              password: prev[key]?.password ?? 'admin123',
              active: u.active !== false,
              user: {
                id: u.id,
                name: u.name,
                email: u.email,
                phone: u.phone,
                role: u.role,
                roleLabel: u.roleLabel,
                initials: u.initials,
              },
            };
          });
          localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(next));
          return next;
        });
      }
    };
    window.addEventListener('gcs-bootstrap-sync', onBootstrapSync);
    return () => window.removeEventListener('gcs-bootstrap-sync', onBootstrapSync);
  }, []);

  const addActivityLog = (entry: Omit<ActivityLog, 'id' | 'created_at'>) => {
    const newLog: ActivityLog = {
      ...entry,
      id: `log-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    setActivityLogs((prev) => {
      const updated = [newLog, ...prev];
      localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    const normalized = email.trim().toLowerCase();
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: normalized, password }),
      });
      setApiToken(res.token);
      setUser(res.user);
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(res.user));
      window.dispatchEvent(new Event('gcs-api-auth-changed'));
      return true;
    } catch (err) {
      if (err instanceof ApiHttpError && (err.status === 401 || err.status === 422 || err.status === 403)) {
        return false;
      }
    }

    // Fallback offline jika server Laravel tidak aktif
    const entry = accounts[normalized];
    if (!entry || entry.active === false || entry.password !== password) {
      return false;
    }
    setApiToken(null);
    setUser(entry.user);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(entry.user));
    addActivityLog({
      admin_name: entry.user.name,
      activity_type: 'Login Sistem',
      target: entry.user.email,
      detail: `${entry.user.name} (${entry.user.roleLabel}) masuk dalam mode lokal`,
      status: 'terkonfirmasi',
    });
    return true;
  };

  const logout = () => {
    if (getApiToken()) {
      apiRequest('/api/admin/logout', { method: 'POST' }).catch(() => {});
    }
    setApiToken(null);
    setUser(null);
    localStorage.removeItem(STORAGE_USER_KEY);
    window.dispatchEvent(new Event('gcs-api-auth-changed'));
  };

  const resetPasswordByEmail = (email: string, newPassword: string) => {
    const normalized = email.trim().toLowerCase();
    const entry = accounts[normalized];
    if (!entry) {
      return {
        ok: false,
        message: 'Email tersebut belum terdaftar di sistem. Coba cek lagi penulisan emailnya ya.',
      };
    }
    const trimmed = newPassword.trim();
    if (trimmed.length < 8 || !/[A-Za-z]/.test(trimmed) || !/[0-9]/.test(trimmed)) {
      return {
        ok: false,
        message: 'Kata sandi baru minimal 8 karakter dan wajib kombinasi huruf serta angka.',
      };
    }
    const updatedAccounts = {
      ...accounts,
      [normalized]: {
        ...entry,
        password: trimmed,
      },
    };
    setAccounts(updatedAccounts);
    localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(updatedAccounts));

    addActivityLog({
      admin_name: user?.name ?? entry.user.name,
      activity_type: 'Pembaruan Kata Sandi',
      target: entry.user.email,
      detail: `Kata sandi akun ${entry.user.name} diperbarui oleh ${user?.name ?? 'Super Admin'}`,
      status: 'terkonfirmasi',
    });

    return {
      ok: true,
      message: `Kata sandi untuk ${entry.user.name} berhasil diperbarui dan tercatat di riwayat aktivitas.`,
    };
  };

  const requestPasswordReset = (email: string, phone: string) => {
    const normalized = email.trim().toLowerCase();
    const digits = phone.replace(/\D+/g, '');
    const entry = accounts[normalized];
    if (!entry || entry.active === false) {
      return {
        ok: false,
        message: 'Jika email dan nomor WhatsApp cocok dengan akun aktif, permintaan reset akan diteruskan ke Super Admin.',
      };
    }
    const storedDigits = (entry.user.phone ?? '').replace(/\D+/g, '');
    if (storedDigits && digits.length >= 9 && storedDigits !== digits) {
      return {
        ok: false,
        message: 'Kombinasi email dan nomor WhatsApp tidak cocok. Silakan hubungi Pemilik / Super Admin secara langsung.',
      };
    }
    addActivityLog({
      admin_name: entry.user.name,
      activity_type: 'Permintaan Reset Sandi',
      target: entry.user.email,
      detail: `${entry.user.name} mengajukan reset sandi (WA: ${phone.trim() || '-'}) — menunggu tindakan Super Admin di Kelola Admin`,
      status: 'menunggu_konfirmasi',
    });
    return {
      ok: true,
      message: `Permintaan reset sandi untuk ${entry.user.name} telah dicatat dan menunggu konfirmasi Super Admin di menu Kelola Admin.`,
    };
  };

  const upsertAccount = (email: string, password: string, authUser: AuthUser, active = true) => {
    const normalized = email.trim().toLowerCase();
    setAccounts((prev) => {
      const existing = prev[normalized];
      const next = {
        ...prev,
        [normalized]: {
          password: password || existing?.password || 'admin123',
          active,
          user: { ...authUser, email: normalized },
        },
      };
      localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleAccountActive = (email: string) => {
    const normalized = email.trim().toLowerCase();
    setAccounts((prev) => {
      const entry = prev[normalized];
      if (!entry) return prev;
      const next = {
        ...prev,
        [normalized]: { ...entry, active: entry.active === false },
      };
      localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const deleteAccount = (email: string) => {
    const normalized = email.trim().toLowerCase();
    setAccounts((prev) => {
      const next = { ...prev };
      delete next[normalized];
      localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accounts,
        activityLogs,
        login,
        logout,
        resetPasswordByEmail,
        requestPasswordReset,
        addActivityLog,
        upsertAccount,
        toggleAccountActive,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
