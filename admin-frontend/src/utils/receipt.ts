import type { ExtendedPayment } from '../context/DataContext';

const receiptStatuses = {
  terkonfirmasi: 'LUNAS / DISETUJUI',
  perlu_perbaikan: 'PERLU PERBAIKAN',
  menunggu_konfirmasi: 'MENUNGGU VERIFIKASI',
  menunggu_pembayaran: 'MENUNGGU PEMBAYARAN',
  kedaluwarsa: 'KEDALUWARSA',
};

export function receiptDetails(payment: ExtendedPayment) {
  const discount = payment.discount_amount ?? 0;
  const subtotal = payment.amount + discount;
  const stored = payment.invoice_items;
  // Data lama mungkin hanya menyimpan total. Jangan menebak rincian dari harga hari ini.
  const items = stored?.length && stored.reduce((sum, item) => sum + item.jumlah, 0) === subtotal
    ? stored : [{ nama: 'Tagihan sebelum diskon', jumlah: subtotal }];
  return {
    items, subtotal, discount,
    status: receiptStatuses[payment.status],
    date: payment.payment_date || payment.created_at.slice(0, 10),
  };
}
