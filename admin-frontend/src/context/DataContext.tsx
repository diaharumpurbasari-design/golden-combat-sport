import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { mockFreeTrials, mockPayments, mockRegistrations } from '../data/mockData';
import type { ActivityLog, FreeTrial, Payment, PaymentStatus, StudentRegistration } from '../types';
import { apiRequest, getApiToken } from '../utils/apiClient';

export interface ExtendedRegistration extends StudentRegistration {
  martial_art?: string;
  source?: 'publik' | 'walk_in';
}

export interface ExtendedFreeTrial extends FreeTrial {
  trial_period_start?: string;
  trial_period_end?: string;
  martial_art?: string;
  source?: 'publik' | 'walk_in';
}

export interface PaymentChannelMaster {
  id: string;
  kategori: 'Tunai' | 'Transfer Bank' | 'Payment Gateway';
  nama: string;
  nomor: string;
  atasNama: string;
  instruksi: string;
  qrisImageUrl?: string;
  aktif: boolean;
}

export interface ProofLogEntry {
  id: string;
  version: string;
  fileName: string;
  previewUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  note: string;
}

export interface ExtendedPayment extends Payment {
  duration_months?: number;
  discount_amount?: number;
  discount_reason?: string;
  upload_logs?: ProofLogEntry[];
  reupload_count?: number;
  reupload_deadline?: string;
}

interface DataContextValue {
  registrations: ExtendedRegistration[];
  freeTrials: ExtendedFreeTrial[];
  payments: ExtendedPayment[];
  paymentChannels: PaymentChannelMaster[];
  branches: string[];
  syncMode: 'live' | 'offline';
  isSyncing: boolean;
  lastSyncedAt: string | null;
  refreshData: () => Promise<void>;
  addRegistration: (reg: Omit<ExtendedRegistration, 'id' | 'registration_number' | 'created_at' | 'updated_at'>) => ExtendedRegistration;
  importRegistrations: (rows: Omit<ExtendedRegistration, 'id' | 'registration_number' | 'created_at' | 'updated_at'>[]) => void;
  updateRegistration: (id: string, patch: Partial<ExtendedRegistration>) => void;
  deleteDraftRegistration: (id: string) => void;
  addFreeTrial: (trial: Omit<ExtendedFreeTrial, 'id' | 'trial_code' | 'created_at'>) => ExtendedFreeTrial;
  updateFreeTrial: (id: string, patch: Partial<ExtendedFreeTrial>) => void;
  addPayment: (payment: Omit<ExtendedPayment, 'id' | 'payment_number' | 'created_at'>) => ExtendedPayment;
  approvePayment: (paymentId: string, adminName: string) => void;
  requestReuploadPayment: (paymentId: string, reason: string) => void;
  appendPaymentProof: (paymentId: string, entry: Omit<ProofLogEntry, 'id' | 'version'>) => ProofLogEntry | undefined;
  updatePaymentNote: (paymentId: string, note: string) => void;
  addPaymentChannel: (channel: Omit<PaymentChannelMaster, 'id'>) => void;
  updatePaymentChannel: (channel: PaymentChannelMaster) => void;
  togglePaymentChannel: (id: string) => void;
  deletePaymentChannel: (id: string) => void;
  addBranch: (name: string) => void;
  removeBranch: (name: string) => void;
}

const DataContext = createContext<DataContextValue | null>(null);

const REG_KEY = 'gcs_registrations_v2';
const TRIAL_KEY = 'gcs_trials_v2';
const PAY_KEY = 'gcs_payments_v2';
const CH_KEY = 'gcs_channels_v2';
const BRANCH_KEY = 'gcs_branches_v2';

const SAMPLE_RECEIPT_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="280" viewBox="0 0 420 280"><rect width="420" height="280" fill="#fafafa" stroke="#e4e4e7"/><text x="210" y="45" font-family="monospace" font-size="16" font-weight="bold" text-anchor="middle" fill="#09090b">BUKTI PEMBAYARAN</text><line x1="40" y1="65" x2="380" y2="65" stroke="#d4d4d8" stroke-dasharray="4 4"/><text x="40" y="95" font-family="monospace" font-size="12" fill="#52525b">Penerima : Golden Combat Sport</text><text x="40" y="120" font-family="monospace" font-size="12" fill="#52525b">Bank/Metode : Transfer / Tunai</text><text x="40" y="145" font-family="monospace" font-size="12" fill="#52525b">Nominal : Terlampir sesuai tagihan</text><text x="40" y="170" font-family="monospace" font-size="12" fill="#52525b">Status : Dokumen Terunggah</text><line x1="40" y1="195" x2="380" y2="195" stroke="#d4d4d8" stroke-dasharray="4 4"/><text x="210" y="230" font-family="monospace" font-size="11" text-anchor="middle" fill="#71717a">Pratinjau Dokumen Bukti Pembayaran</text></svg>`
  );

const INITIAL_CHANNELS: PaymentChannelMaster[] = [
  {
    id: 'ch-1',
    kategori: 'Tunai',
    nama: 'Tunai',
    nomor: '—',
    atasNama: 'Admin Golden Combat Sport',
    instruksi: 'Bayar langsung ke admin dan wajib unggah foto struk atau kwitansi.',
    aktif: true,
  },
  {
    id: 'ch-2',
    kategori: 'Transfer Bank',
    nama: 'Transfer Bank BCA',
    nomor: '88081234567890',
    atasNama: 'Golden Combat Sport',
    instruksi: 'Transfer sesuai nominal tagihan lalu unggah foto bukti transfer.',
    aktif: true,
  },
  {
    id: 'ch-3',
    kategori: 'Payment Gateway',
    nama: 'QRIS / Virtual Account',
    nomor: 'Belum diisi',
    atasNama: 'Golden Combat Sport',
    instruksi: 'Klik Atur untuk mengisi Merchant ID atau nomor Virtual Account.',
    aktif: false,
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch { /* ignore */ }
  return fallback;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [registrations, setRegistrations] = useState<ExtendedRegistration[]>(() =>
    loadJson(
      REG_KEY,
      mockRegistrations.map((r) => ({ ...r, martial_art: 'Pencak Silat', source: 'publik' as const }))
    )
  );

  const [freeTrials, setFreeTrials] = useState<ExtendedFreeTrial[]>(() =>
    loadJson(
      TRIAL_KEY,
      mockFreeTrials.map((t) => ({
        ...t,
        martial_art: 'Pencak Silat',
        trial_period_start: '2026-12-01',
        trial_period_end: '2026-12-07',
        source: 'publik' as const,
      }))
    )
  );

  const [payments, setPayments] = useState<ExtendedPayment[]>(() =>
    loadJson(
      PAY_KEY,
      mockPayments.map((p) => ({
        ...p,
        duration_months: 1,
        discount_amount: 0,
        reupload_count: 1,
        upload_logs: [
          {
            id: `up-${p.id}-1`,
            version: 'Foto #1',
            fileName: p.method === 'tunai' ? 'kwitansi-tunai.jpg' : 'bukti-transfer-bca.jpg',
            previewUrl: SAMPLE_RECEIPT_SVG,
            uploadedBy: p.method === 'tunai' ? p.recorded_by : 'Orang Tua / Wali',
            uploadedAt: p.created_at,
            note: 'Foto bukti pembayaran tersimpan',
          },
        ],
      }))
    )
  );

  const [paymentChannels, setPaymentChannels] = useState<PaymentChannelMaster[]>(() =>
    loadJson(CH_KEY, INITIAL_CHANNELS)
  );

  const [branches, setBranches] = useState<string[]>(() => loadJson(BRANCH_KEY, ['Pencak Silat']));
  const [syncMode, setSyncMode] = useState<'live' | 'offline'>(() => (getApiToken() ? 'live' : 'offline'));
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  interface BootstrapPayload {
    registrations: ExtendedRegistration[];
    freeTrials: ExtendedFreeTrial[];
    payments: ExtendedPayment[];
    paymentChannels: PaymentChannelMaster[];
    branches: string[];
    activityLogs: ActivityLog[];
    users: unknown[];
  }

  const refreshData = useCallback(async () => {
    const token = getApiToken();
    if (!token) {
      setSyncMode('offline');
      return;
    }
    setIsSyncing(true);
    try {
      const payload = await apiRequest<BootstrapPayload>('/api/admin/bootstrap');
      setRegistrations(payload.registrations);
      localStorage.setItem(REG_KEY, JSON.stringify(payload.registrations));
      setFreeTrials(payload.freeTrials);
      localStorage.setItem(TRIAL_KEY, JSON.stringify(payload.freeTrials));
      setPayments(payload.payments);
      localStorage.setItem(PAY_KEY, JSON.stringify(payload.payments));
      if (payload.paymentChannels?.length) {
        setPaymentChannels(payload.paymentChannels);
        localStorage.setItem(CH_KEY, JSON.stringify(payload.paymentChannels));
      }
      if (payload.branches?.length) {
        setBranches(payload.branches);
        localStorage.setItem(BRANCH_KEY, JSON.stringify(payload.branches));
      }
      window.dispatchEvent(
        new CustomEvent('gcs-bootstrap-sync', {
          detail: { activityLogs: payload.activityLogs, users: payload.users },
        })
      );
      setSyncMode('live');
      setLastSyncedAt(new Date().toISOString());
    } catch {
      setSyncMode('offline');
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
    const onAuthChanged = () => {
      void refreshData();
    };
    window.addEventListener('gcs-api-auth-changed', onAuthChanged);
    const interval = setInterval(() => {
      if (getApiToken()) {
        void refreshData();
      }
    }, 10000);
    return () => {
      window.removeEventListener('gcs-api-auth-changed', onAuthChanged);
      clearInterval(interval);
    };
  }, [refreshData]);

  const generateSecureCode = (prefix: 'GCS' | 'PYM' | 'TRL') => {
    const yy = String(new Date().getFullYear()).slice(-2);
    const body = String(Math.floor(100000 + Math.random() * 900000));
    const digits = `${yy}${body}`;
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      sum += Number(digits[i]) * (i % 2 === 0 ? 3 : 1);
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    return `${prefix}-${yy}-${body}-${checkDigit}`;
  };

  const addRegistration: DataContextValue['addRegistration'] = (input) => {
    const now = new Date().toISOString();
    const created: ExtendedRegistration = {
      ...input,
      id: `reg-${Date.now()}`,
      registration_number: generateSecureCode('GCS'),
      created_at: now,
      updated_at: now,
    };
    setRegistrations((prev) => {
      const next = [created, ...prev];
      localStorage.setItem(REG_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken()) {
      void apiRequest('/api/admin/registrations', {
        method: 'POST',
        body: JSON.stringify(input),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
    return created;
  };

  const importRegistrations: DataContextValue['importRegistrations'] = (rows) => {
    const now = new Date().toISOString();
    const createdList: ExtendedRegistration[] = rows.map((row, idx) => ({
      ...row,
      id: `reg-${Date.now()}-${idx}`,
      registration_number: generateSecureCode('GCS'),
      created_at: now,
      updated_at: now,
    }));
    setRegistrations((prev) => {
      const next = [...createdList, ...prev];
      localStorage.setItem(REG_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken()) {
      void apiRequest('/api/admin/registrations/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
  };

  const updateRegistration: DataContextValue['updateRegistration'] = (id, patch) => {
    setRegistrations((prev) => {
      const next = prev.map((r) =>
        r.id === id ? { ...r, ...patch, updated_at: new Date().toISOString() } : r
      );
      localStorage.setItem(REG_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken() && /^\d+$/.test(id)) {
      void apiRequest(`/api/admin/registrations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
  };

  const deleteDraftRegistration: DataContextValue['deleteDraftRegistration'] = (id) => {
    setRegistrations((prev) => {
      const next = prev.filter((r) => !(r.id === id && r.status === 'draft'));
      localStorage.setItem(REG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const addFreeTrial: DataContextValue['addFreeTrial'] = (input) => {
    const now = new Date().toISOString();
    const created: ExtendedFreeTrial = {
      ...input,
      id: `trl-${Date.now()}`,
      trial_code: generateSecureCode('TRL'),
      created_at: now,
    };
    setFreeTrials((prev) => {
      const next = [created, ...prev];
      localStorage.setItem(TRIAL_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken()) {
      void apiRequest('/api/admin/free-trials', {
        method: 'POST',
        body: JSON.stringify(input),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
    return created;
  };

  const updateFreeTrial: DataContextValue['updateFreeTrial'] = (id, patch) => {
    setFreeTrials((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
      localStorage.setItem(TRIAL_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken() && /^\d+$/.test(id)) {
      void apiRequest(`/api/admin/free-trials/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
  };

  const addPayment: DataContextValue['addPayment'] = (input) => {
    const now = new Date().toISOString();
    const created: ExtendedPayment = {
      ...input,
      id: `pay-${Date.now()}`,
      payment_number: generateSecureCode('PYM'),
      status: 'menunggu_konfirmasi',
      created_at: now,
    };
    setPayments((prev) => {
      const next = [created, ...prev];
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken() && /^\d+$/.test(input.registration_id)) {
      void apiRequest('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          registration_id: Number(input.registration_id),
          payment_type: input.payment_type,
          method: input.method,
          amount: input.amount,
          payment_date: input.payment_date,
          admin_note: input.admin_note,
        }),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
    return created;
  };

  const approvePayment: DataContextValue['approvePayment'] = (paymentId, adminName) => {
    const target = payments.find((p) => p.id === paymentId);
    setPayments((prev) => {
      const next = prev.map((p) =>
        p.id === paymentId
          ? { ...p, status: 'terkonfirmasi' as PaymentStatus, recorded_by: adminName }
          : p
      );
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
    if (target) {
      setRegistrations((prev) => {
        const next = prev.map((r) =>
          r.id === target.registration_id ? { ...r, status: 'aktif' as const, updated_at: new Date().toISOString() } : r
        );
        localStorage.setItem(REG_KEY, JSON.stringify(next));
        return next;
      });
    }
    if (getApiToken() && /^\d+$/.test(paymentId)) {
      void apiRequest(`/api/admin/payments/${paymentId}/approve`, {
        method: 'POST',
      })
        .then(() => refreshData())
        .catch(() => {});
    }
  };

  const requestReuploadPayment: DataContextValue['requestReuploadPayment'] = (paymentId, reason) => {
    const deadline = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    setPayments((prev) => {
      const next = prev.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'menunggu_konfirmasi' as PaymentStatus,
              admin_note: `Minta unggah ulang: ${reason}`,
              reupload_count: (p.reupload_count ?? 1) + 1,
              reupload_deadline: deadline,
            }
          : p
      );
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken() && /^\d+$/.test(paymentId)) {
      void apiRequest(`/api/admin/payments/${paymentId}/reupload`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
  };

  const appendPaymentProof: DataContextValue['appendPaymentProof'] = (paymentId, entry) => {
    const target = payments.find((p) => p.id === paymentId);
    const nextVersion = `Foto #${(target?.upload_logs?.length ?? 0) + 1}`;
    const created: ProofLogEntry = {
      ...entry,
      id: `up-${paymentId}-${Date.now()}`,
      version: nextVersion,
    };
    setPayments((prev) => {
      const next = prev.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              upload_logs: [...(p.upload_logs ?? []), created],
              reupload_count: (p.upload_logs?.length ?? 0) + 1,
            }
          : p
      );
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
    return created;
  };

  const updatePaymentNote: DataContextValue['updatePaymentNote'] = (paymentId, note) => {
    setPayments((prev) => {
      const next = prev.map((p) =>
        p.id === paymentId ? { ...p, admin_note: note } : p
      );
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken() && /^\d+$/.test(paymentId)) {
      void apiRequest(`/api/admin/payments/${paymentId}/note`, {
        method: 'PUT',
        body: JSON.stringify({ note }),
      })
        .then(() => refreshData())
        .catch(() => {});
    }
  };

  const addPaymentChannel: DataContextValue['addPaymentChannel'] = (ch) => {
    const created: PaymentChannelMaster = { ...ch, id: `ch-${Date.now()}` };
    setPaymentChannels((prev) => {
      const next = [...prev, created];
      localStorage.setItem(CH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updatePaymentChannel: DataContextValue['updatePaymentChannel'] = (updated) => {
    setPaymentChannels((prev) => {
      const next = prev.map((c) => (c.id === updated.id ? updated : c));
      localStorage.setItem(CH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const togglePaymentChannel: DataContextValue['togglePaymentChannel'] = (id) => {
    setPaymentChannels((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, aktif: !c.aktif } : c));
      localStorage.setItem(CH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const deletePaymentChannel: DataContextValue['deletePaymentChannel'] = (id) => {
    setPaymentChannels((prev) => {
      const next = prev.filter((c) => c.id !== id);
      localStorage.setItem(CH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const addBranch = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || branches.includes(trimmed)) return;
    setBranches((prev) => {
      const next = [...prev, trimmed];
      localStorage.setItem(BRANCH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const removeBranch = (name: string) => {
    setBranches((prev) => {
      const next = prev.filter((b) => b !== name);
      localStorage.setItem(BRANCH_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <DataContext.Provider
      value={{
        registrations,
        freeTrials,
        payments,
        paymentChannels,
        branches,
        syncMode,
        isSyncing,
        lastSyncedAt,
        refreshData,
        addRegistration,
        importRegistrations,
        updateRegistration,
        deleteDraftRegistration,
        addFreeTrial,
        updateFreeTrial,
        addPayment,
        approvePayment,
        requestReuploadPayment,
        appendPaymentProof,
        updatePaymentNote,
        addPaymentChannel,
        updatePaymentChannel,
        togglePaymentChannel,
        deletePaymentChannel,
        addBranch,
        removeBranch,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
