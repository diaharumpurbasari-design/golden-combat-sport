/**
 * Golden Combat Sport (GCS) - ES6+ REST API Client Module
 * Selaras dengan Pertemuan 10 (JavaScript Modern: ES Modules, async/await,
 * Arrow Function, Template Literals, Destructuring, Spread, Fetch API)
 * dan Pertemuan 11 (React Fundamental).
 */

const DEFAULT_BASE_URL = 'http://127.0.0.1:8000/api/gcs';

/**
 * Helper umum untuk memanggil REST API Laravel menggunakan Fetch API.
 */
export const panggilApi = async (endpoint, { method = 'GET', body = null, role = null, baseUrl = DEFAULT_BASE_URL } = {}) => {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(role ? { 'X-Admin-Role': role } : {}),
  };

  const options = {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  };

  const response = await fetch(`${baseUrl}${endpoint}`, options);
  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.message ?? 'Terjadi kesalahan pada server.');
    error.status = response.status;
    error.errors = data.errors ?? null;
    throw error;
  }

  return data;
};

// --- Publik & Autentikasi ---
export const loginAdmin = (email, password) =>
  panggilApi('/auth/login', { method: 'POST', body: { email, password } });

export const getMasterSettings = () => panggilApi('/settings');

export const getPublicStats = () => panggilApi('/public/stats');

export const checkPublicStatusByCode = (code) =>
  panggilApi(`/public/status/${encodeURIComponent(code)}`);

export const uploadPublicProof = (payload) =>
  panggilApi('/public/upload-proof', { method: 'POST', body: payload });

export const submitPendaftaran = (payload) =>
  panggilApi('/registrations', { method: 'POST', body: payload });

export const submitFreeTrial = (payload) =>
  panggilApi('/free-trials', { method: 'POST', body: payload });

export const submitPembayaran = (payload) =>
  panggilApi('/payments', { method: 'POST', body: payload });

// --- Admin & Super Admin ---
export const searchStudentsLookup = (q = '', role = 'admin') =>
  panggilApi(`/registrations/lookup?q=${encodeURIComponent(q)}`, { role });

export const getExpiringSoonStudents = (role = 'admin') =>
  panggilApi('/registrations/expiring-soon', { role });

export const getDaftarPendaftar = (params = {}, role = 'admin') => {
  const query = new URLSearchParams(params).toString();
  return panggilApi(`/registrations${query ? `?${query}` : ''}`, { role });
};

export const getDaftarPembayaran = (params = {}, role = 'admin') => {
  const query = new URLSearchParams(params).toString();
  return panggilApi(`/payments${query ? `?${query}` : ''}`, { role });
};

export const setujuiPembayaran = (paymentId, payload, role = 'admin') =>
  panggilApi(`/payments/${paymentId}/approve`, { method: 'POST', body: payload, role });

export const mintaUnggahUlang = (paymentId, payload, role = 'admin') =>
  panggilApi(`/payments/${paymentId}/request-reupload`, { method: 'POST', body: payload, role });

export const hapusDraftPendaftar = (registrationId, role = 'admin') =>
  panggilApi(`/registrations/${registrationId}`, { method: 'DELETE', role });

// --- Khusus Super Admin ---
export const getActivityLogs = (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return panggilApi(`/activity-logs${query ? `?${query}` : ''}`, { role: 'super_admin' });
};
