<?php

namespace App\Models;

use App\Helpers\Gcs;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Pendaftar extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'pendaftar';

    protected $fillable = [
        'no_registrasi', 'token', 'tipe',
        'nama_lengkap', 'jenis_kelamin', 'tempat_lahir', 'tanggal_lahir',
        'jalan', 'nomor_rumah', 'rt', 'rw', 'kelurahan', 'kecamatan', 'kota', 'provinsi', 'kode_pos',
        'riwayat_kesehatan', 'nama_ortu', 'whatsapp', 'instagram',
        'program_id', 'paket_id', 'jadwal_id', 'status', 'catatan_admin',
        'trial_mulai', 'trial_selesai',
    ];

    protected function casts(): array
    {
        return ['tanggal_lahir' => 'date', 'trial_mulai' => 'date', 'trial_selesai' => 'date'];
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class, 'program_id');
    }

    public function paket(): BelongsTo
    {
        return $this->belongsTo(Paket::class, 'paket_id');
    }

    public function jadwal(): BelongsTo
    {
        return $this->belongsTo(Jadwal::class, 'jadwal_id');
    }

    public function sesiLatihan(): BelongsToMany
    {
        return $this->belongsToMany(Jadwal::class, 'reservasi_jadwal', 'pendaftar_id', 'jadwal_id')->orderBy('urutan');
    }

    public function getRingkasanSesiAttribute(): string
    {
        if (! $this->memakaiKuota()) {
            return 'Tidak ada reservasi aktif';
        }

        return $this->sesiLatihan->map(fn (Jadwal $j) => $j->is_active
            ? $j->hari.', '.$j->rentang : $j->hari.' (nonaktif, hubungi admin)')->join(' dan ')
            ?: 'Menunggu penentuan admin. Belum ada tempat yang dipesan.';
    }

    public function invoice(): HasMany
    {
        return $this->hasMany(Invoice::class, 'pendaftar_id');
    }

    public function invoiceTerbaru(): HasOne
    {
        return $this->hasOne(Invoice::class, 'pendaftar_id')->latestOfMany();
    }

    public function pembayaran(): HasMany
    {
        return $this->hasMany(Pembayaran::class, 'pendaftar_id');
    }

    public function logAktivitas(): HasMany
    {
        return $this->hasMany(LogAktivitas::class, 'pendaftar_id');
    }

    public function scopeCari($query, ?string $kata)
    {
        if (! $kata) {
            return $query;
        }

        return $query->where(function ($q) use ($kata) {
            $q->where('nama_lengkap', 'like', "%{$kata}%")
                ->orWhere('no_registrasi', 'like', "%{$kata}%")
                ->orWhere('whatsapp', 'like', "%{$kata}%")
                ->orWhere('nama_ortu', 'like', "%{$kata}%");
        });
    }

    public function getIsTrialAttribute(): bool
    {
        return $this->tipe === 'free_trial';
    }

    public function memakaiKuota(bool $sebelumnya = false): bool
    {
        $arsip = $sebelumnya ? $this->getRawOriginal('deleted_at') : $this->trashed();
        $status = $sebelumnya ? $this->getRawOriginal('status') : $this->status;

        return ! $arsip && ! in_array($status, ['Draft', 'Ditolak', 'Arsip', 'Dibatalkan', 'Selesai'], true);
    }

    public function kunciIdentitas(): ?string
    {
        $wa = Gcs::nomorWa($this->whatsapp);
        if ($this->is_trial) {
            // Riwayat trial tetap berlaku sesudah selesai dan diarsipkan.
            return hash('sha256', 'free_trial|'.$wa);
        }
        if (! $this->memakaiKuota()) {
            return null;
        }

        $nama = mb_strtolower(preg_replace('/\s+/u', ' ', trim($this->nama_lengkap)));

        return hash('sha256', implode('|', ['reguler', $wa, $nama, $this->tanggal_lahir->toDateString(), $this->program_id]));
    }

    public function getUmurAttribute(): int
    {
        return $this->tanggal_lahir ? $this->tanggal_lahir->age : 0;
    }

    public function getAlamatLengkapAttribute(): string
    {
        return "{$this->jalan} No. {$this->nomor_rumah}, RT {$this->rt}/RW {$this->rw}, "
            . "{$this->kelurahan}, {$this->kecamatan}, {$this->kota}, {$this->provinsi} {$this->kode_pos}";
    }

    public function getTotalTagihanAttribute(): int
    {
        return (int) $this->invoice->sum('total');
    }
}
