import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './render.mjs';

const { useData } = await import('../src/context/DataContext.tsx');
const { default: Settings } = await import('../src/pages/PengaturanPembayaranPage.tsx');
const values = {
  gcs_api_token_v1: 'local-test',
  gcs_settings_v2: { biaya_registrasi: 150000 },
  gcs_channels_v2: [
    { id: 'ch-tunai', kategori: 'Tunai', aktif: true, nama: 'Tunai' },
    { id: 'ch-transfer', kategori: 'Transfer Bank', aktif: true, nama: 'Bank' },
  ],
  gcs_packages_v2: [{ id: '2', kode: 'PAKET1', harga: 150000, aktif: true, nama: 'Paket 1', tipe: 'bulanan' }],
};

function withApi(t, status = 200) {
  const capture = t.mock.fn();
  function ReadContext() { capture(useData()); return null; }
  render(ReadContext, '/pengaturan', values);
  const data = capture.mock.calls[0].arguments[0];
  const requests = [];
  const writes = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => values[key] ?? null,
    setItem: (key) => writes.push(key),
  } });
  t.after(() => { delete globalThis.localStorage; });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/admin/bootstrap') return Response.json({ registrations: [], freeTrials: [], payments: [], branches: [] });
    requests.push([url, options.method, JSON.parse(options.body)]);
    return Response.json(status === 200 ? values.gcs_settings_v2 : { message: 'Data ditolak' }, { status });
  });
  return { data, requests, writes };
}

test('Penolakan server tidak dicatat sebagai penyimpanan tarif atau pengaturan', async (t) => {
  const { data, writes } = withApi(t, 422);
  await assert.rejects(data.saveSettings({ biaya_registrasi: -1 }), /Data ditolak/);
  await assert.rejects(data.savePackage('2', { harga: -1 }), /Data ditolak/);
  assert.deepEqual(writes, []);
});

test('Panel mengirim perubahan rekening dan status tunai ke server', async (t) => {
  const { data, requests } = withApi(t);
  await data.updatePaymentChannel({ ...values.gcs_channels_v2[1], nama: 'Bank Contoh', nomor: '00123', atasNama: 'Wali' });
  await data.togglePaymentChannel('ch-tunai');
  await data.updatePaymentChannel({ ...values.gcs_channels_v2[0], instruksi: 'Saat latihan' });
  assert.deepEqual(requests, [
    ['/api/admin/settings', 'PUT', { nama_bank: 'Bank Contoh', no_rekening: '00123', atas_nama: 'Wali' }],
    ['/api/admin/settings', 'PUT', { tunai_aktif: false }],
    ['/api/admin/settings', 'PUT', { instruksi_tunai: 'Saat latihan' }],
  ]);
});

test('Panel online menjelaskan kapan tarif berlaku dan hanya menampilkan metode yang didukung', () => {
  const html = render(Settings, '/pengaturan', values);
  assert.ok(!html.includes('Tambah Rekening'));
  assert.ok(html.includes('berlaku untuk tagihan baru'));
  assert.ok(html.includes('Nonaktifkan'));
});
