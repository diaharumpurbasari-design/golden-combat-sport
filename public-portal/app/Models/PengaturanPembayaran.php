<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PengaturanPembayaran extends Model
{
    protected $table = 'pengaturan_pembayaran';

    protected $fillable = [
        'nama_bank', 'no_rekening', 'atas_nama', 'biaya_registrasi', 'transfer_aktif', 'tunai_aktif',
        'instruksi_tunai', 'lokasi_tunai', 'whatsapp_admin',
    ];

    protected function casts(): array
    {
        return ['transfer_aktif' => 'boolean', 'tunai_aktif' => 'boolean', 'biaya_registrasi' => 'integer'];
    }

    public function metodeAktif(): array
    {
        return array_keys(array_filter(['tunai' => $this->tunai_aktif, 'transfer' => $this->transfer_aktif]));
    }

    public static function saatIni(): self
    {
        // Dua kunjungan pertama dapat tiba bersamaan pada instalasi tanpa seeder.
        return static::first() ?? static::unguarded(fn () => static::createOrFirst(['id' => 1], [
            'nama_bank'       => 'BCA',
            'no_rekening'     => '1234567890',
            'atas_nama'       => 'Isaac Abdika Deviraldy',
            'biaya_registrasi' => 150000,
            'tunai_aktif'     => true,
            'transfer_aktif'  => true,
            'instruksi_tunai' => 'Datang langsung ke lokasi latihan dan serahkan pembayaran kepada admin pada jam latihan.',
            'lokasi_tunai'    => 'Jl. Bintaro Raya No.16, RT.2/RW.10, Jakarta Selatan',
            'whatsapp_admin'  => '6281807851183',
        ]));
    }
}
