<?php

namespace App\Services;

use App\Helpers\CodeGenerator;
use App\Helpers\Gcs;
use App\Models\Invoice;
use App\Models\Jadwal;
use App\Models\LogAktivitas;
use App\Models\Pendaftar;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class Pendaftaran
{
    public static function daftar(array $atribut, ?string $pengajuan = null): Pendaftar
    {
        try {
            return DB::transaction(function () use ($atribut, $pengajuan) {
                $p = new Pendaftar($atribut);
                $p->token = Str::random(32);
                $p->kunci_pengajuan = $pengajuan;
                self::simpan($p);

                if (! $p->is_trial && $p->paket) {
                    Invoice::terbitkan($p, Invoice::rincian($p->paket), 0, $p->status === 'Aktif');
                }
                $asal = $pengajuan ? 'online' : 'oleh admin';
                LogAktivitas::catat($p->is_trial ? 'tambah_trial' : 'tambah_pendaftar',
                    "Pendaftaran {$asal} {$p->nama_lengkap} ({$p->no_registrasi})", $p->id);

                return $p;
            }, 3);
        } catch (ValidationException $e) {
            // Hanya kiriman identik dari sesi asal yang boleh menerima tautan privat lagi.
            if ($pengajuan && ($lama = Pendaftar::where('kunci_pengajuan', $pengajuan)->first())) {
                return $lama;
            }
            throw $e;
        }
    }

    public static function ubah(int $id, array $data, ?bool $arsip = null): Pendaftar
    {
        return DB::transaction(function () use ($id, $data, $arsip) {
            $p = Pendaftar::withTrashed()->lockForUpdate()->findOrFail($id);
            $p->fill($data);
            if ($arsip !== null) {
                $p->deleted_at = $arsip ? now() : null;
            }
            if (! $p->is_trial && $p->isDirty(['paket_id', 'status', 'deleted_at'])) {
                self::sesuaikanTagihan($p);
            }
            self::simpan($p);
            $aksi = match ($arsip) {
                true => 'arsip', false => 'pulihkan', null => 'edit',
            };
            LogAktivitas::catat($aksi.($p->is_trial ? '_trial' : '_pendaftar'),
                ucfirst($aksi)." data {$p->nama_lengkap} ({$p->no_registrasi})", $p->id);

            return $p;
        }, 3);
    }

    private static function sesuaikanTagihan(Pendaftar $p): void
    {
        $invoice = $p->invoice()->latest('id')->lockForUpdate()->first();
        if ($p->pembayaran()->where('status', 'Menunggu Konfirmasi')->lockForUpdate()->first()) {
            throw ValidationException::withMessages(['status' => 'Verifikasi pembayaran dahulu sebelum mengubah paket, status, atau arsip.']);
        }
        if (! $p->isDirty('paket_id') || $invoice?->status !== 'Belum Dibayar') {
            return;
        }

        $durasi = $invoice->durasi();
        if (! $p->paket || $invoice->diskon > $p->paket->harga * $durasi) {
            throw ValidationException::withMessages(['package' => 'Potongan pada tagihan melebihi harga paket baru.']);
        }
        $invoice->isiRincian(Invoice::rincian($p->paket, $durasi, $invoice->perpanjangan()), $invoice->diskon);
        $invoice->save();
    }

    /** Pemanggil sudah membuka transaksi dan mengunci pendaftar bila ada. */
    public static function simpan(Pendaftar $p): void
    {
        if ($p->isDirty('whatsapp')) {
            $p->whatsapp = Gcs::nomorWa($p->whatsapp);
            if (! preg_match('/^\d{10,15}$/D', $p->whatsapp)) {
                throw ValidationException::withMessages(['whatsapp' => 'Isi nomor WhatsApp yang valid (10–15 angka).']);
            }
        }
        $p->kunci_identitas = $p->kunciIdentitas();
        if ($p->isDirty('kunci_identitas')) {
            $p->duplikat_lama = 0;
            if ($p->kunci_identitas && Pendaftar::withTrashed()->where('kunci_identitas', $p->kunci_identitas)->exists()) {
                self::duplikat($p);
            }
        }
        if ($p->exists && $p->isDirty('kunci_identitas')) {
            $p->kunci_pengajuan = null;
        }

        $aturSesi = ! $p->exists || $p->isDirty(['jadwal_id', 'paket_id', 'deleted_at'])
            || $p->memakaiKuota(true) !== $p->memakaiKuota();
        $sesi = $aturSesi ? self::kunciSesi($p) : [];
        try {
            if ($p->exists) {
                $p->save();
            } else {
                CodeGenerator::saveWithCode($p, 'no_registrasi', $p->is_trial ? 'TRL' : 'GCS');
            }
        } catch (UniqueConstraintViolationException $e) {
            $pesan = $e->errorInfo[2] ?? '';
            if (str_contains($pesan, 'identitas') || str_contains($pesan, 'pengajuan')) {
                self::duplikat($p);
            }
            throw $e;
        }

        if ($aturSesi) {
            if (! $p->wasRecentlyCreated) {
                DB::table('reservasi_jadwal')->where('pendaftar_id', $p->id)->delete();
            }
            foreach ($sesi as $id) {
                DB::table('reservasi_jadwal')->insert(['jadwal_id' => $id, 'pendaftar_id' => $p->id]);
            }
        }
    }

    private static function duplikat(Pendaftar $p): never
    {
        throw ValidationException::withMessages(['whatsapp' => $p->is_trial
            ? 'Nomor WhatsApp ini sudah pernah dipakai untuk Coba Gratis.'
            : 'Anak ini sudah terdaftar di program yang sama. Gunakan Cek Status untuk melihat pendaftaran.']);
    }

    private static function kunciSesi(Pendaftar $p): array
    {
        if (! $p->memakaiKuota()) {
            return [];
        }

        $ganda = $p->paket?->duaSesi();
        if (! $ganda && ! $p->jadwal_id) {
            // Pilihan "Admin yang menentukan" belum memesan tempat.
            return [];
        }

        $query = Jadwal::where('is_active', true)->orderBy('id');
        $ganda ? $query->whereIn('hari_ke', [4, 6]) : $query->whereKey($p->jadwal_id);
        // Kunci bersama cukup untuk sesi tanpa batas. Cek ulang jika admin baru mengubah kuota.
        $terbatas = (clone $query)->whereNotNull('kuota')->exists();
        $sesi = $query->lock($terbatas)->get();
        if (! $terbatas && $sesi->contains(fn ($j) => $j->kuota !== null)) {
            $sesi = $query->lockForUpdate()->get();
        }
        if ($ganda) {
            $sesi = $sesi->sortBy('urutan')->unique('hari_ke');
            if ($sesi->count() !== 2) {
                throw ValidationException::withMessages(['paket' => 'Sesi Kamis dan Sabtu belum lengkap. Silakan hubungi admin.']);
            }
            $p->jadwal_id = null;
        } elseif ($sesi->isEmpty()) {
            throw ValidationException::withMessages(['jadwal_id' => 'Jadwal sudah tidak tersedia. Pilih sesi lain.']);
        }

        foreach ($sesi as $jadwal) {
            if ($jadwal->kuota === null) {
                continue;
            }
            // Baca jumlah terkini walau transaksi sudah membaca data lain di MySQL REPEATABLE READ.
            $terisi = DB::table('reservasi_jadwal')->where('jadwal_id', $jadwal->id)
                ->when($p->exists, fn ($q) => $q->where('pendaftar_id', '!=', $p->id))
                ->lockForUpdate()->count();
            if ($terisi >= $jadwal->kuota) {
                throw ValidationException::withMessages([$sesi->count() > 1 ? 'paket' : 'jadwal_id' =>
                    "Sesi {$jadwal->hari}, {$jadwal->rentang} sudah penuh. Pilih sesi lain atau hubungi admin."]);
            }
        }

        return $sesi->pluck('id')->all();
    }
}
