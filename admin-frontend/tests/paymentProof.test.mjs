import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './render.mjs';

const { default: Detail } = await import('../src/pages/DetailPembayaranPage.tsx');
const api = await import('../src/utils/apiClient.ts');
const path = '/api/admin/payments/8/proof/42';

function paymentPage(previewUrl) {
  const log = { id: 'up-42', fileName: 'transfer.png', uploadedAt: '2026-04-02', previewUrl };
  const payment = {
    id: '8', registration_id: '2', payment_number: 'PAY-008', payment_date: '2026-04-02',
    amount: 300000, status: 'menunggu_konfirmasi', method: 'transfer_manual', upload_logs: [log],
  };
  return render(Detail, '/pembayaran/8', { gcs_payments_v2: [payment] });
}

test('Detail pembayaran menunggu pratinjau privat tanpa membuka URL API sebagai gambar', () => {
  const html = paymentPage(path);
  assert.match(html, /transfer.png/);
  assert.ok(!html.includes(path));
  assert.match(html, /Memuat bukti/);
});

test('Pratinjau gambar lokal tetap tersedia tanpa API', () => {
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  assert.ok(paymentPage(image).includes('src="' + image + '"'));
});

function prepareApi(t) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => key === 'gcs_api_token_v1' ? 'sesi-uji' : null,
  } });
  t.after(() => { delete globalThis.localStorage; });
}

test('Pratinjau gambar dan PDF meminta data dengan otorisasi, tanpa cache', async (t) => {
  prepareApi(t);
  const files = new Map([
    ['/api/admin/payments/8/proof', 'image/png'],
    [path, 'application/pdf'],
  ]);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.headers.get('Authorization') !== 'Bearer sesi-uji') return new Response(null, { status: 401 });
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    return new Response('berkas uji', { headers: { 'Content-Type': files.get(url) } });
  });
  for (const [url, mime] of files) {
    const file = await api.fetchPaymentProof(url);
    assert.equal(file.type, mime);
    assert.equal(await file.text(), 'berkas uji');
  }
});

test('Bukti yang tidak tersedia tidak ditampilkan sebagai gambar', async (t) => {
  prepareApi(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message: 'Belum tersedia' }));
  await assert.rejects(api.fetchPaymentProof(path), /format bukti/i);
  await assert.rejects(api.fetchPaymentProof('/uploads/bukti/arsip.png'), /alamat bukti/i);
});
