import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './render.mjs';

const { default: Receipt } = await import('../src/pages/StrukPublikPage.tsx');
const { default: Cashier } = await import('../src/pages/CatatPembayaranPage.tsx');
const payment = {
  id: '8', registration_id: '2', payment_number: 'PAY-008', method: 'tunai',
  created_at: '2026-04-03T00:45:00+07:00', payment_date: '2026-04-02', status: 'terkonfirmasi',
  payment_type: 'registrasi_iuran_pertama', amount: 375000, duration_months: 3, discount_amount: 225000,
  invoice_items: [{ nama: 'Biaya Registrasi Awal', jumlah: 150000 }, { nama: 'Iuran Paket 1 (3 Bulan)', jumlah: 450000 }],
};
const student = { id: '2', child_name: 'Contoh', registration_number: 'GCS-002', package: 'paket_2', status: 'aktif' };
const values = {
  gcs_payments_v2: [payment], gcs_registrations_v2: [student], gcs_settings_v2: { biaya_registrasi: 185000 },
  gcs_packages_v2: [
    { kode: 'PAKET2', nama: 'Paket 2', tipe: 'bulanan', harga: 310000 },
    { kode: 'PAKET1', nama: 'Paket 1', tipe: 'bulanan', harga: 0 },
  ],
};
const receipt = (changes = {}) => render(Receipt, '/struk/8', { ...values, gcs_payments_v2: [{ ...payment, ...changes }] });

test('Struk lama mempertahankan harga paket, diskon, dan tanggal bayar asli', () => {
  const html = receipt();
  for (const value of ['Iuran Paket 1 (3 Bulan)', 'Rp 150.000', 'Rp 450.000', 'Rp 600.000', '- Rp 225.000', 'Rp 375.000', '2026-04-02']) {
    assert.ok(html.includes(value), 'Tidak ada ' + value);
  }
  assert.doesNotMatch(html, /Rp 185.000|Paket 2/);
});

test('ID struk tidak dikenal tidak menampilkan transaksi pertama', () => {
  const html = render(Receipt, '/struk/9', values);
  assert.ok(html.includes('Struk pembayaran tidak ditemukan'));
  assert.ok(!html.includes('PAY-008'));
});

test('Struk tanpa rincian lama memakai subtotal tercatat dan menandai penolakan', () => {
  const html = receipt({ invoice_items: null, status: 'perlu_perbaikan' });
  assert.ok(html.includes('Rp 600.000'));
  assert.ok(html.includes('PERLU PERBAIKAN'));
  assert.ok(!html.includes('Rp 185.000'));
});

function cashier(extra) {
  return render(Cashier, '/catat', { ...values, gcs_registrations_v2: [{ ...student, ...extra }] });
}

test('Kasir mengutamakan invoice perpanjangan 3 bulan yang sudah terbit', () => {
  const html = cashier({ open_invoice: { duration_months: 3, renewal: true, tuition: 750000, discount_amount: 50000, registration_fee: 0 } });
  assert.ok(html.includes('Rp 700.000'));
});

test('Kasir menemukan kode paket setelah urutan berubah dan mempertahankan harga nol', () => {
  assert.ok(cashier({ package: 'paket_2' }).includes('Rp 310.000'));
  assert.ok(cashier({ package: 'paket_1' }).includes('Rp 0<'));
});

test('Detail pembayaran memisahkan nilai iuran dan diskon', async () => {
  const { default: Detail } = await import('../src/pages/DetailPembayaranPage.tsx');
  globalThis.window = { location: { origin: 'http://localhost' } };
  try {
    const html = render(Detail, '/pembayaran/8', values);
    assert.ok(html.includes('Rp 450.000'));
    assert.ok(html.includes('- Rp 225.000'));
    assert.ok(html.includes('Rp 375.000'));
  } finally {
    delete globalThis.window;
  }
});

test('Daftar pembayaran menampilkan tanggal bayar yang sama dengan mutasi', async () => {
  const { default: List } = await import('../src/pages/PembayaranPage.tsx');
  const html = render(List, '/pembayaran', { ...values, gcs_payments_v2: [{ ...payment, status: 'menunggu_konfirmasi' }] });
  assert.ok(html.includes('2026-04-02'));
});
