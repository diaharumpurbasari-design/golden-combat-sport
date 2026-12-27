<?php

use App\Models\Jadwal;
use App\Models\Pendaftar;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pendaftar', function (Blueprint $table) {
            $table->char('kunci_pengajuan', 64)->nullable()->unique();
            $table->char('kunci_identitas', 64)->nullable();
            $table->unsignedBigInteger('duplikat_lama')->default(0);
            $table->date('trial_mulai')->nullable();
            $table->date('trial_selesai')->nullable();
            $table->unique(['kunci_identitas', 'duplikat_lama'], 'pendaftar_identitas_unique');
        });
        Schema::table('jadwal', fn (Blueprint $table) => $table->unsignedInteger('kuota')->nullable());
        Schema::create('reservasi_jadwal', function (Blueprint $table) {
            $table->foreignId('jadwal_id')->constrained('jadwal')->restrictOnDelete();
            $table->foreignId('pendaftar_id')->constrained('pendaftar')->cascadeOnDelete();
            $table->primary(['jadwal_id', 'pendaftar_id']);
            $table->index('pendaftar_id');
        });

        $hariGanda = Jadwal::aktif()->whereIn('hari_ke', [4, 6])->orderBy('id')->get()
            ->unique('hari_ke')->pluck('id')->all();
        Pendaftar::withTrashed()->with('paket')->chunkById(250, function ($rows) use ($hariGanda) {
            $kursi = [];
            foreach ($rows as $p) {
                $key = $p->kunciIdentitas();
                if ($key !== null) {
                    // Pertahankan seluruh riwayat. Hanya duplikat lama yang mendapat penanda nonnol.
                    $duplicate = DB::table('pendaftar')->where('kunci_identitas', $key)->exists();
                    DB::table('pendaftar')->where('id', $p->id)->update([
                        'kunci_identitas' => $key,
                        'duplikat_lama' => $duplicate ? $p->id : 0,
                    ]);
                }
                if ($p->memakaiKuota()) {
                    $ids = $p->paket?->duaSesi() && $hariGanda ? $hariGanda : array_filter([$p->jadwal_id]);
                    foreach ($ids as $id) {
                        $kursi[] = ['jadwal_id' => $id, 'pendaftar_id' => $p->id];
                    }
                }
            }
            if ($kursi) {
                DB::table('reservasi_jadwal')->insert($kursi);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reservasi_jadwal');
        Schema::table('jadwal', fn (Blueprint $table) => $table->dropColumn('kuota'));
        Schema::table('pendaftar', function (Blueprint $table) {
            $table->dropUnique('pendaftar_identitas_unique');
            $table->dropUnique(['kunci_pengajuan']);
            $table->dropColumn(['kunci_pengajuan', 'kunci_identitas', 'duplikat_lama', 'trial_mulai', 'trial_selesai']);
        });
    }
};
