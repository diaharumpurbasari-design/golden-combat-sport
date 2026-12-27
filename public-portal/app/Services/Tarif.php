<?php

namespace App\Services;

use App\Models\LogAktivitas;
use App\Models\Paket;
use App\Models\PengaturanPembayaran;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Tarif
{
    public static function simpanPengaturan(array $data): PengaturanPembayaran
    {
        return DB::transaction(function () use ($data) {
            // Kedua panel selalu mengunci paket sebelum memperbarui pengaturan.
            if (array_key_exists('biaya_registrasi', $data)) {
                $paket = Paket::where('kode', 'REGISTRASI')->lockForUpdate()->first()
                    ?? throw ValidationException::withMessages(['biaya_registrasi' => 'Paket REGISTRASI belum tersedia.']);
                $paket->update(['harga' => $data['biaya_registrasi']]);
            }
            $pengaturan = PengaturanPembayaran::saatIni();
            $pengaturan->update($data);
            LogAktivitas::catat('ubah_pengaturan', 'Memperbarui pengaturan rekening dan metode pembayaran');

            return $pengaturan->fresh();
        }, 3);
    }

    public static function ubahPaket(int $id, array $data): Paket
    {
        return DB::transaction(function () use ($id, $data) {
            $paket = self::kunciPaket($id, $data);
            $paket->update($data);
            if ($paket->kode === 'REGISTRASI') {
                PengaturanPembayaran::saatIni()->update(['biaya_registrasi' => $paket->harga]);
            }
            LogAktivitas::catat('ubah_paket', "Ubah paket {$paket->nama} (harga {$paket->harga})");

            return $paket;
        }, 3);
    }

    public static function hapusPaket(int $id): void
    {
        DB::transaction(function () use ($id) {
            $paket = self::kunciPaket($id, null);
            if ($paket->pendaftar()->withTrashed()->exists()) {
                throw ValidationException::withMessages(['paket' => 'Paket masih dipakai pendaftar aktif atau arsip. Nonaktifkan saja agar riwayat tetap utuh.']);
            }
            $paket->delete();
            LogAktivitas::catat('hapus_paket', "Hapus paket {$paket->nama}");
        }, 3);
    }

    private static function kunciPaket(int $id, ?array $data): Paket
    {
        // Periksa pilihan yang tersisa di bawah kunci yang sama untuk dua admin bersamaan.
        $daftar = Paket::orderBy('id')->lockForUpdate()->get();
        $paket = $daftar->find($id);
        abort_unless($paket, 404);
        $hapus = $data === null;
        $tipe = $data['tipe'] ?? $paket->tipe;
        $aktif = $data['is_active'] ?? $paket->is_active;
        if ($paket->kode === 'REGISTRASI' && ($hapus || ($data['kode'] ?? $paket->kode) !== 'REGISTRASI' || $tipe !== 'registrasi')) {
            throw ValidationException::withMessages(['kode' => 'Pertahankan kode dan tipe REGISTRASI. Nominalnya bisa diubah.']);
        }
        if ($paket->tipe === 'bulanan' && $paket->is_active && ($hapus || ! $aktif || $tipe !== 'bulanan')
            && $daftar->where('tipe', 'bulanan')->where('is_active', true)->count() <= 1) {
            throw ValidationException::withMessages(['paket' => 'Minimal harus ada satu paket bulanan aktif.']);
        }

        return $paket;
    }
}
