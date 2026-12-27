<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Pembayaran extends Model
{
    protected $table = 'pembayaran';

    protected $fillable = [
        'no_pembayaran', 'pendaftar_id', 'invoice_id', 'jenis', 'metode', 'jumlah',
        'durasi_bulan', 'diskon', 'status',
        'bukti', 'nama_file_bukti', 'tanggal_bayar', 'catatan', 'dikonfirmasi_oleh', 'dikonfirmasi_at',
    ];

    protected function casts(): array
    {
        return [
            'jumlah'          => 'integer',
            'durasi_bulan'    => 'integer',
            'diskon'          => 'integer',
            'tanggal_bayar'   => 'date',
            'dikonfirmasi_at' => 'datetime',
        ];
    }

    public function pendaftar(): BelongsTo
    {
        return $this->belongsTo(Pendaftar::class, 'pendaftar_id')->withTrashed();
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class, 'invoice_id');
    }

    /** Riwayat foto bukti tambahan; unggahan baru tidak menimpa yang lama. */
    public function buktiTambahan(): HasMany
    {
        return $this->hasMany(PembayaranBukti::class, 'pembayaran_id')->latest('id');
    }

    public function sesuaiInvoice(): bool
    {
        return $this->invoice && $this->invoice->pendaftar_id === $this->pendaftar_id
            && $this->invoice->total === $this->jumlah && $this->invoice->diskon === $this->diskon
            && $this->invoice->durasi() === $this->durasi_bulan;
    }

    public function strukTersedia(): bool
    {
        return $this->status === 'Terkonfirmasi' && $this->sesuaiInvoice() && $this->invoice->status === 'Lunas';
    }

    public function pengonfirmasi(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dikonfirmasi_oleh');
    }

    public function getBuktiUrlAttribute(): ?string
    {
        return $this->bukti ? route('admin.pembayaran.bukti', $this->id) : null;
    }
}
