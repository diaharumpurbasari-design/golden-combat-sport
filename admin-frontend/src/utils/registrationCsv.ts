import { jakartaDate } from './calendar.ts';
import type { Package, RegistrationStatus, Schedule } from '../types';

export interface ParsedCsvRow {
  child_name: string;
  gender: 'laki_laki' | 'perempuan';
  birth_date: string;
  address: string;
  parent_name: string;
  parent_whatsapp: string;
  package: Package;
  schedule: Schedule;
  status: RegistrationStatus;
}

export const registrationHeader = 'Nama Anak,Jenis Kelamin (L/P),Tanggal Lahir (YYYY-MM-DD),Alamat,Nama Orang Tua,WhatsApp,Paket (paket_1/paket_2),Jadwal (kamis/sabtu/sabtu_kamis),Status (aktif/menunggu_pembayaran)';

function readRows(text: string) {
  const csv = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const delimiter = csv.split('\n', 1)[0].includes(';') ? ';' : ',';
  const rows: { fields: string[]; line: number }[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i <= csv.length; i++) {
    const ch = csv[i] ?? '\n';
    if (quoted) {
      if (ch === '"' && csv[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else {
        field += ch;
        if (ch === '\n') line++;
      }
    } else if (ch === delimiter || ch === '\n') {
      fields.push(field.trim());
      field = '';
      closed = false;
      if (ch === '\n') {
        if (fields.length > 1 || fields[0]) rows.push({ fields, line: start });
        fields = [];
        start = ++line;
      }
    } else if (ch === '"' && !field.trim() && !closed) {
      quoted = true;
    } else if (ch === '"' || (closed && ch.trim())) {
      throw new Error('Periksa tanda kutip pada baris ' + start + '.');
    } else {
      field += ch;
    }
  }
  if (quoted) throw new Error('Tanda kutip belum ditutup pada baris ' + start + '.');
  return rows;
}

export function parseRegistrationCsv(text: string): ParsedCsvRow[] {
  const [header, ...rows] = readRows(text);
  const normalize = (name: string) => name.split('(')[0].trim().toLowerCase();
  const labels = registrationHeader.split(',').map(normalize);
  if (header?.fields.length !== labels.length || header.fields.some((value, i) => normalize(value) !== labels[i])) {
    throw new Error('Header CSV harus mengikuti sembilan kolom template dan urutannya.');
  }
  if (!rows.length) throw new Error('Isi minimal satu baris data setelah header.');
  const today = jakartaDate();
  return rows.map(({ fields, line }) => {
    const message = 'Periksa baris ' + line + '. ';
    if (fields.length !== 9 || !fields[0] || !fields[4] || !fields[5]) {
      throw new Error(message + 'Isi sembilan kolom termasuk nama anak, nama wali dan WhatsApp.');
    }
    const [child, gender, birthDate, address, parent, whatsapp, pkg, day, status] = fields;
    const sex = gender.toLowerCase();
    if (!['p', 'perempuan', 'l', 'laki-laki', 'laki_laki'].includes(sex)) {
      throw new Error(message + 'Gunakan L atau P untuk jenis kelamin.');
    }
    const date = new Date(birthDate + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== birthDate || birthDate >= today) {
      throw new Error(message + 'Tanggal lahir harus valid, berformat YYYY-MM-DD dan sebelum hari ini.');
    }
    const plan = pkg.toLowerCase();
    const schedule = day.toLowerCase();
    const single = schedule === 'kamis' || schedule === 'sabtu';
    const empty = schedule === '' || schedule === 'belum_ditentukan';
    if ((plan !== 'paket_1' && plan !== 'paket_2') ||
        (!empty && (plan === 'paket_1' ? !single : schedule !== 'sabtu_kamis'))) {
      throw new Error(message + 'Paket 1 memakai kamis atau sabtu. Paket 2 memakai sabtu_kamis. Jadwal boleh kosong.');
    }
    const state = status.toLowerCase() || 'menunggu_pembayaran';
    if (state !== 'aktif' && state !== 'draft' && state !== 'menunggu_pembayaran') {
      throw new Error(message + 'Status harus aktif, draft atau menunggu_pembayaran.');
    }
    return {
      child_name: child, gender: sex.startsWith('p') ? 'perempuan' : 'laki_laki', birth_date: birthDate,
      address: address || '-', parent_name: parent, parent_whatsapp: whatsapp, package: plan,
      schedule: plan === 'paket_2' ? 'sabtu_kamis' : single ? schedule : 'belum_ditentukan', status: state,
    };
  });
}
