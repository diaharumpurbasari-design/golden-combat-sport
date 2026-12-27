import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRegistrationCsv } from '../src/utils/registrationCsv.ts';

const header = 'Nama Anak,Jenis Kelamin (L/P),Tanggal Lahir (YYYY-MM-DD),Alamat,Nama Orang Tua,WhatsApp,Paket (paket_1/paket_2),Jadwal (kamis/sabtu/sabtu_kamis),Status (aktif/menunggu_pembayaran)';
const row = 'Anak,P,2016-02-29,Jalan Satu,Wali,081212340000,paket_1,kamis,aktif';
const parse = (data) => parseRegistrationCsv(header + '\r\n' + data);

test('Template asli dan pemisah titik koma dengan BOM dapat dibaca', () => {
  const expected = [{ child_name: 'Anak', gender: 'perempuan', birth_date: '2016-02-29', address: 'Jalan Satu',
    parent_name: 'Wali', parent_whatsapp: '081212340000', package: 'paket_1', schedule: 'kamis', status: 'aktif' }];
  assert.deepEqual(parse(row), expected);
  assert.deepEqual(parseRegistrationCsv('\uFEFF' + (header + '\n' + row).replaceAll(',', ';')), expected);
});

test('Alamat berkoma, tanda kutip ganda dan pindah baris tetap satu data', () => {
  const rows = parse(row.replace('Jalan Satu', '"Jl. Mawar, No. 3\r\nBlok ""A"""') + '\r\n' + row);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].address, 'Jl. Mawar, No. 3\nBlok "A"');
  assert.equal(rows[1].parent_whatsapp, '081212340000');
});

test('Kolom terpotong atau tanda kutip tidak lengkap membatalkan seluruh impor', () => {
  assert.throws(() => parse(row + '\nAnak,P,2016-02-29'), /baris 3/i);
  assert.throws(() => parse(row.replace('Anak', '"Anak')), /baris 2/i);
});

for (const [name, invalid] of [
  ['jenis kelamin salah', row.replace(',P,', ',X,')],
  ['status salah', row.replace('aktif', 'atiff')],
  ['tanggal kosong', row.replace('2016-02-29', '')],
  ['tanggal tidak ada', row.replace('2016-02-29', '2017-02-29')],
  ['tanggal mendatang', row.replace('2016-02-29', '2999-01-01')],
  ['Paket 2 dengan satu hari', row.replace('paket_1', 'paket_2')],
  ['Paket 1 dengan dua hari', row.replace('kamis', 'sabtu_kamis')],
]) {
  test('CSV menolak ' + name + ' di baris yang tepat', () => {
    assert.throws(() => parse(row + '\n' + invalid), /baris 3/i);
  });
}

test('Jadwal kosong mengikuti jumlah sesi paket', () => {
  assert.equal(parse(row.replace('kamis', ''))[0].schedule, 'belum_ditentukan');
  assert.equal(parse(row.replace('paket_1,kamis', 'paket_2,'))[0].schedule, 'sabtu_kamis');
});

test('CSV tanpa header tidak menghilangkan siswa pertama', () => {
  assert.throws(() => parseRegistrationCsv(row + '\n' + row), /header/i);
  assert.throws(() => parseRegistrationCsv(header.replace('Nama Anak', 'Alamat') + '\n' + row), /header/i);
});
