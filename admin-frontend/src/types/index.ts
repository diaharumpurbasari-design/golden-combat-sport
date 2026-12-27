// ─── Types ───────────────────────────────────────────────────────────────────

export type UserRole = 'owner' | 'manager' | 'coach' | 'staff';
export type UserStatus = 'active' | 'inactive';

export type RegistrationStatus = 'draft' | 'menunggu_pembayaran' | 'aktif' | 'kedaluwarsa';
export type Package = 'paket_1' | 'paket_2';
export type Schedule = 'sabtu' | 'kamis' | 'sabtu_kamis' | 'belum_ditentukan';

export type PaymentStatus = 'menunggu_pembayaran' | 'menunggu_konfirmasi' | 'terkonfirmasi' | 'kedaluwarsa' | 'perlu_perbaikan';
export type PaymentMethod = 'tunai' | 'transfer_manual' | 'qris' | 'virtual_account';
export type PaymentType = 'registrasi_iuran_pertama' | 'iuran_bulan_berikutnya' | 'pembayaran_gabungan';

export type FreeTrialStatus = 'menunggu_konfirmasi' | 'terkonfirmasi' | 'sedang_berjalan' | 'selesai' | 'dibatalkan';
export type MeetingStatus = 'belum_dijadwalkan' | 'terjadwal' | 'selesai';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  last_active_at: string;
}

export interface StudentRegistration {
  id: string;
  registration_number: string;
  child_name: string;
  gender: 'laki_laki' | 'perempuan';
  age: number;
  birth_place: string;
  birth_date: string;
  address: string;
  health_history: string;
  parent_name: string;
  parent_whatsapp: string;
  parent_email: string;
  parent_instagram: string;
  package: Package;
  schedule: Schedule;
  status: RegistrationStatus;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  payment_number: string;
  registration_id: string;
  payment_type: PaymentType;
  method: PaymentMethod;
  amount: number;
  payment_date: string;
  status: PaymentStatus;
  proof_image_url?: string;
  admin_note?: string;
  recorded_by: string;
  created_at: string;
}

export interface FreeTrial {
  id: string;
  trial_code: string;
  child_name: string;
  parent_name: string;
  parent_whatsapp: string;
  confirmed_schedule?: string;
  total_meetings: 1 | 2 | 3;
  completed_meetings: 0 | 1 | 2 | 3;
  status: FreeTrialStatus;
  created_at: string;
}

export interface FreeTrialMeeting {
  id: string;
  free_trial_id: string;
  meeting_number: 1 | 2 | 3;
  meeting_date?: string;
  schedule?: string;
  status: MeetingStatus;
  admin_note?: string;
}

export interface ActivityLog {
  id: string;
  admin_name: string;
  activity_type: string;
  target: string;
  detail: string;
  status: string;
  created_at: string;
}
