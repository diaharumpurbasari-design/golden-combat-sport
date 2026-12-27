<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PembayaranBukti extends Model
{
    protected $table = 'pembayaran_bukti';

    protected $fillable = ['pembayaran_id', 'file', 'nama_file', 'diunggah_oleh', 'catatan'];

    public function pembayaran(): BelongsTo
    {
        return $this->belongsTo(Pembayaran::class, 'pembayaran_id');
    }

    public function getFileUrlAttribute(): ?string
    {
        return $this->file ? route('api.admin.payments.proof', [$this->pembayaran_id, $this->id], false) : null;
    }
}
