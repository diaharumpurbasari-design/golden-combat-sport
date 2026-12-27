import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ActivityLog, FreeTrial, Payment, PaymentStatus, StudentRegistration } from '../types';
import { apiRequest, getApiToken } from '../utils/apiClient';

export interface ExtendedRegistration extends StudentRegistration {
  has_paid_registration?: boolean;
  package_code?: string;
  last_invoice_id?: number;
  open_invoice?: {
    id: number;
    duration_months: number;
    renewal: boolean;
    tuition: number;
    registration_fee: number;
    discount_amount: number;
  } | null;
  schedule_label?: string;
  martial_art?: string;
  source?: 'publik' | 'walk_in';
}

export interface ExtendedFreeTrial extends FreeTrial {
  schedule_label?: string;
  birth_date?: string;
  gender?: 'Laki-laki' | 'Perempuan';
  schedule?: 'kamis' | 'sabtu' | 'belum_ditentukan';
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
  invoice_id?: number;
  last_invoice_id?: number;
  invoice_items?: { nama: string; jumlah: number }[] | null;
  duration_months?: number;
  discount_amount?: number;
  discount_reason?: string;
  upload_logs?: ProofLogEntry[];
  reupload_count?: number;
}

export interface PaymentSettings {
  biaya_registrasi: number;
  nama_bank: string | null;
  no_rekening: string | null;
  atas_nama: string | null;
  whatsapp_admin: string | null;
  transfer_aktif: boolean;
  tunai_aktif: boolean;
  instruksi_tunai?: string | null;
}

export interface MasterPackage {
  id: string;
  kode: string;
  nama: string;
  frekuensi: string | null;
  harga: number;
  tipe: string;
  aktif: boolean;
}

interface DataContextValue {
  registrations: ExtendedRegistration[];
  freeTrials: ExtendedFreeTrial[];
  payments: ExtendedPayment[];
  paymentChannels: PaymentChannelMaster[];
  settings: PaymentSettings;
  packages: MasterPackage[];
  packagePrice: (pkg: 'paket_1' | 'paket_2' | string) => number;
  saveSettings: (patch: Partial<PaymentSettings>) => Promise<void>;
  savePackage: (id: string, patch: Partial<MasterPackage>) => Promise<void>;
  addPackage: (input: { nama: string; frekuensi?: string; harga: number }) => Promise<void>;
  deletePackage: (id: string) => Promise<void>;
  uploadPaymentProof: (paymentId: string, file: File, catatan?: string) => Promise<boolean>;
  branches: string[];
  syncMode: 'live' | 'offline';
  isSyncing: boolean;
  lastSyncedAt: string | null;
  refreshData: () => Promise<void>;
  addRegistration: (reg: Omit<ExtendedRegistration, 'id' | 'registration_number' | 'created_at' | 'updated_at'>) => Promise<ExtendedRegistration>;
  importRegistrations: (rows: Omit<ExtendedRegistration, 'id' | 'registration_number' | 'created_at' | 'updated_at'>[]) => Promise<void>;
  updateRegistration: (id: string, patch: Partial<ExtendedRegistration>) => Promise<void>;
  deleteDraftRegistration: (id: string) => void;
  addFreeTrial: (trial: Omit<ExtendedFreeTrial, 'id' | 'trial_code' | 'created_at'>) => Promise<ExtendedFreeTrial>;
  updateFreeTrial: (id: string, patch: Partial<ExtendedFreeTrial>) => Promise<void>;
  addPayment: (payment: Omit<ExtendedPayment, 'id' | 'payment_number' | 'created_at'>) => ExtendedPayment;
  createPayment: (
    payment: Omit<ExtendedPayment, 'id' | 'payment_number' | 'created_at'>,
    proofFiles?: { file: File; note?: string }[]
  ) => Promise<ExtendedPayment>;
  approvePayment: (paymentId: string, adminName: string) => Promise<void>;
  requestReuploadPayment: (paymentId: string, reason: string) => Promise<void>;
  appendPaymentProof: (paymentId: string, entry: Omit<ProofLogEntry, 'id' | 'version'>) => ProofLogEntry | undefined;
  updatePaymentNote: (paymentId: string, note: string) => Promise<void>;
  addPaymentChannel: (channel: Omit<PaymentChannelMaster, 'id'>) => void;
  updatePaymentChannel: (channel: PaymentChannelMaster) => Promise<void>;
  togglePaymentChannel: (id: string) => Promise<void>;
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
const SET_KEY = 'gcs_settings_v2';
const PKG_KEY = 'gcs_packages_v2';

const DEFAULT_SETTINGS: PaymentSettings = {
  biaya_registrasi: 0,
  nama_bank: null,
  no_rekening: null,
  atas_nama: null,
  whatsapp_admin: null,
  transfer_aktif: true,
  tunai_aktif: true,
};

const DEFAULT_PACKAGES: MasterPackage[] = [];

const INITIAL_CHANNELS: PaymentChannelMaster[] = [];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch { /* ignore */ }
  return fallback;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [registrations, setRegistrations] = useState<ExtendedRegistration[]>(() =>
    loadJson(REG_KEY, [])
  );

  const [freeTrials, setFreeTrials] = useState<ExtendedFreeTrial[]>(() =>
    loadJson(TRIAL_KEY, [])
  );

  const [payments, setPayments] = useState<ExtendedPayment[]>(() =>
    loadJson(PAY_KEY, [])
  );

  const [paymentChannels, setPaymentChannels] = useState<PaymentChannelMaster[]>(() =>
    loadJson(CH_KEY, INITIAL_CHANNELS)
  );

  const [branches, setBranches] = useState<string[]>(() => loadJson(BRANCH_KEY, []));
  const [settings, setSettings] = useState<PaymentSettings>(() => loadJson(SET_KEY, DEFAULT_SETTINGS));
  const [packages, setPackages] = useState<MasterPackage[]>(() => loadJson(PKG_KEY, DEFAULT_PACKAGES));
  const [syncMode, setSyncMode] = useState<'live' | 'offline'>(() => (getApiToken() ? 'live' : 'offline'));
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  interface BootstrapPayload {
    registrations: ExtendedRegistration[];
    freeTrials: ExtendedFreeTrial[];
    payments: ExtendedPayment[];
    paymentChannels: PaymentChannelMaster[];
    packages?: MasterPackage[];
    settings?: PaymentSettings;
    branches: string[];
    activityLogs: ActivityLog[];
    users: unknown[];
  }

  const refreshId = useRef(0);
  const refreshData = useCallback(async () => {
    const requestId = ++refreshId.current;
    const token = getApiToken();
    if (!token) {
      setIsSyncing(false);
      setSyncMode('offline');
      return;
    }
    setIsSyncing(true);
    try {
      const payload = await apiRequest<BootstrapPayload>('/api/admin/bootstrap');
      if (requestId !== refreshId.current || token !== getApiToken()) return;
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
      if (payload.settings) {
        setSettings(payload.settings);
        localStorage.setItem(SET_KEY, JSON.stringify(payload.settings));
      }
      if (payload.packages?.length) {
        setPackages(payload.packages);
        localStorage.setItem(PKG_KEY, JSON.stringify(payload.packages));
      }
      if (Array.isArray(payload.branches)) {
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
      if (requestId === refreshId.current) setSyncMode('offline');
    } finally {
      if (requestId === refreshId.current) setIsSyncing(false);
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

  const addRegistration: DataContextValue['addRegistration'] = async (input) => {
    if (getApiToken()) {
      const saved = await apiRequest<ExtendedRegistration>('/api/admin/registrations', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await refreshData();
      return saved;
    }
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
    return created;
  };

  const importRegistrations: DataContextValue['importRegistrations'] = async (rows) => {
    if (getApiToken()) {
      await apiRequest('/api/admin/registrations/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      await refreshData();
      return;
    }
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
  };

  const updateRegistration: DataContextValue['updateRegistration'] = async (id, patch) => {
    if (getApiToken()) {
      await apiRequest(`/api/admin/registrations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await refreshData();
      return;
    }
    setRegistrations((prev) => {
      const next = prev.map((r) =>
        r.id === id ? { ...r, ...patch, updated_at: new Date().toISOString() } : r
      );
      localStorage.setItem(REG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const deleteDraftRegistration: DataContextValue['deleteDraftRegistration'] = (id) => {
    setRegistrations((prev) => {
      const next = prev.filter((r) => !(r.id === id && r.status === 'draft'));
      localStorage.setItem(REG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const addFreeTrial: DataContextValue['addFreeTrial'] = async (input) => {
    if (getApiToken()) {
      const saved = await apiRequest<ExtendedFreeTrial>('/api/admin/free-trials', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await refreshData();
      return saved;
    }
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
    return created;
  };

  const updateFreeTrial: DataContextValue['updateFreeTrial'] = async (id, patch) => {
    if (getApiToken()) {
      await apiRequest(`/api/admin/free-trials/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await refreshData();
      return;
    }
    setFreeTrials((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
      localStorage.setItem(TRIAL_KEY, JSON.stringify(next));
      return next;
    });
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

    return created;
  };

  const createPayment: DataContextValue['createPayment'] = async (input, proofFiles = []) => {
    const token = getApiToken();
    if (token) {
      if (!/^\d+$/.test(input.registration_id)) throw new Error('Data siswa belum tersimpan di server.');
      const form = new FormData();
      const fields = {
        registration_id: input.registration_id,
        invoice_id: input.invoice_id,
        last_invoice_id: input.last_invoice_id,
        payment_type: input.payment_type,
        method: input.method,
        amount: input.amount,
        payment_date: input.payment_date,
        admin_note: input.admin_note,
        duration_months: input.duration_months ?? 1,
        discount_amount: input.discount_amount ?? 0,
        discount_reason: input.discount_reason,
      };
      for (const [key, value] of Object.entries(fields)) {
        if (value != null) form.append(key, String(value));
      }
      proofFiles.forEach((item, i) => {
        form.append(`lampiran[${i}][file]`, item.file);
        if (item.note) form.append(`lampiran[${i}][catatan]`, item.note);
      });
      const saved = await apiRequest<ExtendedPayment>('/api/admin/payments', { method: 'POST', body: form });
      await refreshData();
      return {
        ...saved,
        duration_months: saved.duration_months ?? input.duration_months ?? 1,
        discount_amount: saved.discount_amount ?? input.discount_amount ?? 0,
        discount_reason: saved.discount_reason ?? input.discount_reason,
      };
    }

    return addPayment(input);
  };

  const approvePayment: DataContextValue['approvePayment'] = async (paymentId, adminName) => {
    if (getApiToken()) {
      await apiRequest(`/api/admin/payments/${paymentId}/approve`, {
        method: 'POST',
      });
      await refreshData();
      return;
    }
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
  };

  const requestReuploadPayment: DataContextValue['requestReuploadPayment'] = async (paymentId, reason) => {
    if (getApiToken()) {
      await apiRequest(`/api/admin/payments/${paymentId}/reupload`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      await refreshData();
      return;
    }
    setPayments((prev) => {
      const next = prev.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'perlu_perbaikan' as PaymentStatus,
              admin_note: `Minta unggah ulang: ${reason}`,
              reupload_count: (p.reupload_count ?? 1) + 1,
            }
          : p
      );
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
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

  const updatePaymentNote: DataContextValue['updatePaymentNote'] = async (paymentId, note) => {
    if (getApiToken()) {
      await apiRequest(`/api/admin/payments/${paymentId}/note`, {
        method: 'PUT',
        body: JSON.stringify({ note }),
      });
      await refreshData();
      return;
    }
    setPayments((prev) => {
      const next = prev.map((p) => p.id === paymentId ? { ...p, admin_note: note } : p);
      localStorage.setItem(PAY_KEY, JSON.stringify(next));
      return next;
    });
  };

  const addPaymentChannel: DataContextValue['addPaymentChannel'] = (ch) => {
    const created: PaymentChannelMaster = { ...ch, id: `ch-${Date.now()}` };
    setPaymentChannels((prev) => {
      const next = [...prev, created];
      localStorage.setItem(CH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updatePaymentChannel: DataContextValue['updatePaymentChannel'] = async (updated) => {
    if (getApiToken()) {
      if (updated.id === 'ch-tunai') {
        await saveSettings({ instruksi_tunai: updated.instruksi.trim() || null });
      } else if (updated.id === 'ch-transfer') {
        await saveSettings({
          nama_bank: updated.nama.trim(),
          no_rekening: updated.nomor.trim() || null,
          atas_nama: updated.atasNama.trim() || null,
        });
      } else {
        throw new Error('Metode belum tersedia di server.');
      }
      return;
    }
    setPaymentChannels((prev) => {
      const next = prev.map((c) => (c.id === updated.id ? updated : c));
      localStorage.setItem(CH_KEY, JSON.stringify(next));
      return next;
    });
  };

  const togglePaymentChannel: DataContextValue['togglePaymentChannel'] = async (id) => {
    if (getApiToken()) {
      const channel = paymentChannels.find((item) => item.id === id);
      if (!channel || (id !== 'ch-tunai' && id !== 'ch-transfer')) throw new Error('Metode belum tersedia di server.');
      await saveSettings(id === 'ch-tunai' ? { tunai_aktif: !channel.aktif } : { transfer_aktif: !channel.aktif });
      return;
    }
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

  const packagePrice: DataContextValue['packagePrice'] = (pkg) => {
    const key = String(pkg).toLowerCase();
    const code = key.replace(/^paket_/, 'paket');
    const found = packages.find((p) => p.kode.toLowerCase() === code)
      ?? packages.find((p) => p.id === key || p.nama.toLowerCase() === key);
    return found?.harga ?? 0;
  };

  const saveSettings: DataContextValue['saveSettings'] = async (patch) => {
    const online = Boolean(getApiToken());
    const saved = online ? await apiRequest<PaymentSettings>('/api/admin/settings', {
      method: 'PUT', body: JSON.stringify(patch),
    }) : { ...settings, ...patch };
    setSettings(saved);
    localStorage.setItem(SET_KEY, JSON.stringify(saved));
    if (online) await refreshData();
  };

  const savePackage: DataContextValue['savePackage'] = async (id, patch) => {
    const online = Boolean(getApiToken());
    if (online && !/^\d+$/.test(id)) throw new Error('Paket belum tersimpan di server.');
    const saved = online ? await apiRequest<MasterPackage>(`/api/admin/paket/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ nama: patch.nama, frekuensi: patch.frekuensi, harga: patch.harga, is_active: patch.aktif }),
    }) : null;
    setPackages((prev) => {
      const next = prev.map((p) => p.id === id ? saved ?? { ...p, ...patch } : p);
      localStorage.setItem(PKG_KEY, JSON.stringify(next));
      return next;
    });
    if (online) await refreshData();
  };

  const addPackage: DataContextValue['addPackage'] = async (input) => {
    if (!getApiToken()) {
      const created: MasterPackage = {
        id: `pkg-${Date.now()}`,
        kode: `PAKET${packages.filter((p) => p.tipe === 'bulanan').length + 1}`,
        nama: input.nama,
        frekuensi: input.frekuensi ?? null,
        harga: input.harga,
        tipe: 'bulanan',
        aktif: true,
      };
      setPackages((prev) => {
        const next = [...prev, created];
        localStorage.setItem(PKG_KEY, JSON.stringify(next));
        return next;
      });
      return;
    }
    const saved = await apiRequest<MasterPackage>('/api/admin/paket', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setPackages((prev) => {
      const next = [...prev, saved];
      localStorage.setItem(PKG_KEY, JSON.stringify(next));
      return next;
    });
    await refreshData();
  };

  const deletePackage: DataContextValue['deletePackage'] = async (id) => {
    if (getApiToken()) {
      await apiRequest(`/api/admin/paket/${id}`, { method: 'DELETE' });
    }
    setPackages((prev) => {
      const next = prev.filter((p) => p.id !== id);
      localStorage.setItem(PKG_KEY, JSON.stringify(next));
      return next;
    });
    if (getApiToken()) await refreshData();
  };

  const uploadPaymentProof: DataContextValue['uploadPaymentProof'] = async (paymentId, file, catatan) => {
    if (!getApiToken()) return false;
    const form = new FormData();
    form.append('bukti', file);
    if (catatan) form.append('catatan', catatan);
    await apiRequest<ExtendedPayment>(`/api/admin/payments/${paymentId}/proof`, { method: 'POST', body: form });
    await refreshData();
    return true;
  };

  return (
    <DataContext.Provider
      value={{
        registrations,
        freeTrials,
        payments,
        paymentChannels,
        settings,
        packages,
        packagePrice,
        saveSettings,
        savePackage,
        addPackage,
        deletePackage,
        uploadPaymentProof,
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
        createPayment,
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
