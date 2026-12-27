import type { ExtendedPayment, ExtendedRegistration } from '../context/DataContext';
import { formatPaymentMethod, formatPaymentType } from './formatters.ts';

export function paymentStatement(allPayments: ExtendedPayment[], registrations: ExtendedRegistration[]) {
  let saldo = 0;
  const students = new Map(registrations.map((r) => [r.id, r]));
  const byDate = [...allPayments].sort((a, b) => a.payment_date.localeCompare(b.payment_date)
    || a.created_at.localeCompare(b.created_at)
    || a.payment_number.localeCompare(b.payment_number));
  return byDate.map((p) => {
    const reg = students.get(p.registration_id);
    const kredit = p.status === 'terkonfirmasi' ? p.amount : 0;
    saldo += kredit;
    return {
      dateIso: p.payment_date,
      cells: [
        p.payment_date,
        p.payment_number,
        `${reg?.child_name ?? 'Siswa'} (${reg?.registration_number ?? '-'}) — ${formatPaymentType(p.payment_type)}`,
        formatPaymentMethod(p.method),
        p.status === 'terkonfirmasi' ? 'Disetujui' : p.status === 'perlu_perbaikan' ? 'Perlu Unggah Ulang' : 'Menunggu Cek Admin',
        0,
        kredit,
        saldo,
      ],
    };
  });
}
