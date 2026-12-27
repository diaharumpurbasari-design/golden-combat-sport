<?php

namespace App\Models;

use App\Helpers\CodeGenerator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends Model
{
    protected $table = 'invoice';

    protected $fillable = [
        'no_invoice', 'pendaftar_id', 'items', 'subtotal', 'diskon', 'total',
        'status', 'diterbitkan_at', 'lunas_at',
    ];

    protected function casts(): array
    {
        return [
            'items'          => 'array',
            'subtotal'       => 'integer',
            'diskon'         => 'integer',
            'total'          => 'integer',
            'diterbitkan_at' => 'datetime',
            'lunas_at'       => 'datetime',
        ];
    }

    public static function rincian(Paket $paket, int $durasi = 1, bool $perpanjangan = false): array
    {
        $items = [];
        if (! $perpanjangan && ($biaya = Paket::where('kode', 'REGISTRASI')->first())) {
            $items[] = ['nama' => 'Biaya Registrasi Awal', 'jumlah' => $biaya->harga];
        }
        $nama = $perpanjangan ? "Perpanjangan {$paket->nama} ({$durasi} Bulan)"
            : ($durasi === 1 ? 'Iuran Bulan Pertama — '.$paket->nama : "Iuran {$paket->nama} ({$durasi} Bulan)");
        $items[] = ['nama' => $nama, 'jumlah' => $paket->harga * $durasi];

        return $items;
    }

    public static function terbitkan(Pendaftar $p, array $items, int $diskon = 0, bool $lunas = false): self
    {
        $invoice = new self([
            'pendaftar_id' => $p->id,
            'status' => $lunas ? 'Lunas' : 'Belum Dibayar',
            'diterbitkan_at' => now(),
            'lunas_at' => $lunas ? now() : null,
        ]);
        $invoice->isiRincian($items, $diskon);
        CodeGenerator::saveWithCode($invoice, 'no_invoice', 'INV');

        return $invoice;
    }

    public function isiRincian(array $items, int $diskon): void
    {
        $this->items = $items;
        $this->subtotal = array_sum(array_column($items, 'jumlah'));
        $this->diskon = $diskon;
        $this->total = max(0, $this->subtotal - $diskon);
    }

    public function perpanjangan(): bool
    {
        return str_contains(strtolower($this->items[0]['nama'] ?? ''), 'perpanjangan');
    }

    public function iuran(): int
    {
        // rincian() selalu menempatkan iuran di baris terakhir, setelah biaya registrasi.
        return (int) (collect($this->items)->last()['jumlah'] ?? 0);
    }

    public function durasi(): int
    {
        $nama = collect($this->items)->last()['nama'] ?? '';

        return preg_match('/\((\d+)\s*Bulan\)/i', $nama, $m) ? (int) $m[1] : 1;
    }

    public function pendaftar(): BelongsTo
    {
        return $this->belongsTo(Pendaftar::class, 'pendaftar_id');
    }

    public function pembayaran(): HasMany
    {
        return $this->hasMany(Pembayaran::class, 'invoice_id');
    }
}
