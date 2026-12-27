import test from 'node:test';
import assert from 'node:assert/strict';
import { dateRange, addMonths, calcAge } from '../src/utils/calendar.ts';
import { paymentStatement } from '../src/utils/paymentStatement.ts';

test('Mutasi diurutkan menurut tanggal bayar, hanya dana terkonfirmasi menambah saldo', () => {
  const records = [
    ['C', '2026-03-05', 750000, 'terkonfirmasi'],
    ['D', '2026-03-06', 200000, 'menunggu_konfirmasi'],
    ['B', '2026-03-04', 150000, 'perlu_perbaikan'],
    ['A', '2026-02-27', 300000, 'terkonfirmasi'],
  ].map(([payment_number, payment_date, amount, status]) => ({
    payment_number, payment_date, amount, status, created_at: '2026-03-06T10:00:00+07:00',
  }));
  const rows = paymentStatement(records, []);
  assert.deepEqual(rows.map(({ dateIso, cells }) => [dateIso, cells[1], cells[6], cells[7]]), [
    ['2026-02-27', 'A', 300000, 300000], ['2026-03-04', 'B', 0, 300000],
    ['2026-03-05', 'C', 750000, 1050000], ['2026-03-06', 'D', 0, 1050000],
  ]);
  assert.equal(records[0].payment_number, 'C');
});

test('Rentang tanggal memakai WIB, tujuh dan tiga puluh hari mencakup hari ini', () => {
  const midnight = new Date('2026-01-01T00:01:00+07:00');
  assert.deepEqual(dateRange('today', midnight), ['2026-01-01', '2026-01-01']);
  assert.deepEqual(dateRange('7d', midnight), ['2025-12-26', '2026-01-01']);
  assert.deepEqual(dateRange('30d', midnight), ['2025-12-03', '2026-01-01']);
});

test('Periode dari akhir bulan berhenti di hari terakhir bulan tujuan', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
  assert.equal(addMonths('2026-12-31', 3), '2027-03-31');
});

test('Umur bertambah pada ulang tahun, termasuk setelah tahun kabisat', () => {
  assert.equal(calcAge('2016-12-23', '2026-12-22'), 9);
  assert.equal(calcAge('2016-12-23', '2026-12-23'), 10);
  assert.equal(calcAge('2026-09-30', '2026-12-23'), 0);
});
