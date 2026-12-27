<?php

namespace App\Services;

use App\Helpers\CodeGenerator;
use App\Helpers\Gcs;
use App\Models\Invoice;
use App\Models\LogAktivitas;
use App\Models\Pembayaran;
use App\Models\Pendaftar;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

class TransaksiPembayaran
{
    public static function catat(int $id, array $data, bool $langsungLunas = false): Pembayaran
    {
        $bukti = $data['bukti'] ?? null;
        $path = $bukti ? self::simpanBukti($bukti) : null;
        $lampiran = [];
        try {
            // Simpan file sekali, termasuk jika transaksi MySQL harus diulang.
            foreach ($data['lampiran'] ?? [] as $item) {
                $lampiran[] = self::siapkanBukti($item['file'], $data['pengunggah'], $item['catatan'] ?? null);
            }
            return DB::transaction(function () use ($id, $data, $langsungLunas, $path, $bukti, $lampiran) {
                $p = self::kunciPendaftar($id);
                $invoice = $p->invoice()->latest('id')->lockForUpdate()->first();
                if ($p->pembayaran()->where('status', 'Menunggu Konfirmasi')->lockForUpdate()->first()) {
                    self::gagal('Pembayaran sedang menunggu konfirmasi admin.');
                }
                if ((isset($data['last_invoice_id']) && (int) $data['last_invoice_id'] !== ($invoice?->id ?? 0))
                    || (isset($data['invoice_id']) && ((int) $data['invoice_id'] !== $invoice?->id || $invoice->status !== 'Belum Dibayar'))
                    || (isset($data['total_invoice']) && (int) $data['total_invoice'] !== $invoice?->total)) {
                    self::gagal('Tagihan sudah berubah. Periksa kembali invoice terbaru.');
                }
                if (isset($data['perpanjangan'])) {
                    $invoice = self::tagihanAdmin($p, $invoice, $data);
                }
                if (! $invoice || $invoice->status !== 'Belum Dibayar') {
                    self::gagal('Tidak ada tagihan yang perlu dibayar.');
                }
                if (isset($data['jumlah']) && (int) $data['jumlah'] !== $invoice->total) {
                    self::gagal('Jumlah harus sesuai dengan tagihan '.Gcs::rupiah($invoice->total).'.');
                }

                $bayar = new Pembayaran([
                    'pendaftar_id' => $p->id,
                    'invoice_id' => $invoice->id,
                    'jenis' => $invoice->perpanjangan() ? 'Perpanjangan Iuran Bulanan' : 'Registrasi + Iuran Bulan Pertama',
                    'metode' => $data['metode'],
                    'jumlah' => $invoice->total,
                    'durasi_bulan' => $invoice->durasi(),
                    'diskon' => $invoice->diskon,
                    'status' => 'Menunggu Konfirmasi',
                    'bukti' => $path ?? $lampiran[0]['file'] ?? null,
                    'nama_file_bukti' => $bukti?->getClientOriginalName() ?? $lampiran[0]['nama_file'] ?? null,
                    'tanggal_bayar' => $data['tanggal_bayar'] ?? now()->toDateString(),
                    'catatan' => $data['catatan'] ?? null,
                ]);
                CodeGenerator::saveWithCode($bayar, 'no_pembayaran', 'PYM');
                if ($lampiran) {
                    $bayar->buktiTambahan()->createMany($lampiran);
                }
                LogAktivitas::catat(isset($data['jumlah']) ? 'catat_pembayaran' : 'pembayaran_masuk',
                    "Pembayaran {$bayar->metode} {$bayar->no_pembayaran} sebesar ".Gcs::rupiah($bayar->jumlah), $p->id);
                if ($langsungLunas) {
                    self::putuskan($p, $invoice, $bayar, auth()->id(), null);
                } else {
                    $p->update(['status' => 'Perlu Verifikasi']);
                }

                return $bayar;
            }, 3);
        } catch (Throwable $e) {
            $baru = array_column($lampiran, 'file');
            if ($path) {
                $baru[] = $path;
            }
            if ($baru) {
                Storage::disk('local')->delete($baru);
            }
            throw $e;
        }
    }

    private static function simpanBukti(UploadedFile $file): string
    {
        $path = $file->store('bukti', ['disk' => 'local', 'visibility' => 'private']);
        if ($path === false) {
            throw ValidationException::withMessages(['bukti' => 'Bukti belum tersimpan. Silakan coba lagi.']);
        }

        return $path;
    }

    private static function siapkanBukti(UploadedFile $file, string $pengunggah, ?string $catatan): array
    {
        return [
            'nama_file' => mb_substr($file->getClientOriginalName(), 0, 200),
            'diunggah_oleh' => mb_substr($pengunggah, 0, 100),
            'catatan' => $catatan,
            'file' => self::simpanBukti($file),
        ];
    }

    public static function tambahBukti(int $id, UploadedFile $file, string $pengunggah, ?string $catatan): Pembayaran
    {
        $data = self::siapkanBukti($file, $pengunggah, $catatan);
        try {
            return DB::transaction(function () use ($id, $data) {
                $bayar = Pembayaran::lockForUpdate()->findOrFail($id);
                $bayar->buktiTambahan()->create($data);
                if (! $bayar->bukti) {
                    $bayar->update(['bukti' => $data['file'], 'nama_file_bukti' => $data['nama_file']]);
                }
                LogAktivitas::catat('unggah_bukti_bayar', "Menambahkan foto bukti untuk {$bayar->no_pembayaran}", $bayar->pendaftar_id);

                return $bayar;
            }, 3);
        } catch (Throwable $e) {
            Storage::disk('local')->delete($data['file']);
            throw $e;
        }
    }

    private static function tagihanAdmin(Pendaftar $p, ?Invoice $invoice, array $data): Invoice
    {
        $perpanjang = $data['perpanjangan'];
        $durasi = $data['durasi_bulan'];
        $diskon = $data['diskon'];
        $terbit = $invoice && $invoice->status === 'Belum Dibayar';
        if ($terbit && ($invoice->perpanjangan() !== $perpanjang || ($perpanjang && $invoice->durasi() !== $durasi))) {
            self::gagal('Selesaikan tagihan yang sudah terbit sesuai jenis dan durasinya.');
        }
        $pakaiHargaInvoice = $terbit && $invoice->durasi() === $durasi;
        if (! $p->paket || $diskon > ($pakaiHargaInvoice ? $invoice->iuran() : $p->paket->harga * $durasi)) {
            self::gagal('Periksa kembali paket dan potongan iuran.');
        }
        $items = $pakaiHargaInvoice ? $invoice->items : Invoice::rincian($p->paket, $durasi, $perpanjang);
        if ($terbit) {
            if (! $pakaiHargaInvoice || $invoice->diskon !== $diskon) {
                $invoice->isiRincian($items, $diskon);
                $invoice->save();
            }

            return $invoice;
        }
        if (($invoice && ! $perpanjang) || ($perpanjang && $p->status !== 'Aktif')) {
            self::gagal('Periksa status pendaftar dan jenis tagihan.');
        }

        return Invoice::terbitkan($p, $items, $diskon);
    }

    public static function verifikasi(Pembayaran $bayar, ?int $admin, ?string $alasan = null): Pembayaran
    {
        return DB::transaction(function () use ($bayar, $admin, $alasan) {
            // Urutan kunci sama dengan pencatatan dan perpanjangan.
            $p = self::kunciPendaftar($bayar->pendaftar_id);
            $invoice = $p->invoice()->whereKey($bayar->invoice_id)->lockForUpdate()->first();
            $terkini = $p->pembayaran()->lockForUpdate()->findOrFail($bayar->id);
            if ($terkini->status !== 'Menunggu Konfirmasi') {
                self::gagal('Pembayaran ini sudah diproses. Muat ulang untuk melihat status terbaru.');
            }
            self::putuskan($p, $invoice, $terkini, $admin, $alasan);

            return $terkini;
        }, 3);
    }

    private static function putuskan(Pendaftar $p, ?Invoice $invoice, Pembayaran $bayar, ?int $admin, ?string $alasan): void
    {
        $terima = $alasan === null;
        if ($terima && (! $invoice || $invoice->status !== 'Belum Dibayar' || $invoice->total !== $bayar->jumlah)) {
            self::gagal('Invoice sudah lunas atau jumlah pembayaran tidak sesuai. Periksa kembali tagihan.');
        }
        $bayar->update([
            'status' => $terima ? 'Terkonfirmasi' : 'Ditolak',
            'catatan' => $alasan ?? $bayar->catatan,
            'dikonfirmasi_oleh' => $admin,
            'dikonfirmasi_at' => now(),
        ]);
        if ($terima) {
            $invoice->update(['status' => 'Lunas', 'lunas_at' => now()]);
            $p->update(['status' => 'Aktif']);
        } elseif ($invoice?->status !== 'Lunas' && ! $p->pembayaran()->where('status', 'Menunggu Konfirmasi')->exists()) {
            $p->update(['status' => 'Menunggu Pembayaran']);
        }
        LogAktivitas::catat($terima ? 'konfirmasi_pembayaran' : 'tolak_pembayaran',
            "Pembayaran {$bayar->no_pembayaran} {$bayar->status}", $p->id);
    }

    private static function kunciPendaftar(int $id): Pendaftar
    {
        $p = Pendaftar::where('tipe', 'reguler')->lockForUpdate()->findOrFail($id);
        if (! $p->memakaiKuota()) {
            self::gagal('Pendaftaran ini belum dapat menerima pembayaran.');
        }

        return $p;
    }

    private static function gagal(string $pesan): never
    {
        throw ValidationException::withMessages(['pembayaran' => $pesan]);
    }
}
