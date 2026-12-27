<?php

namespace Tests;

use App\Models\Jadwal;
use App\Models\Program;
use Database\Seeders\JadwalSeeder;
use Database\Seeders\PaketSeeder;
use Database\Seeders\ProgramSeeder;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Facades\DB;

abstract class WebsiteTestCase extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'app.env' => 'testing',
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
            'database.connections.sqlite.url' => null,
            'session.driver' => 'array',
            'cache.default' => 'array',
        ]);
        DB::purge('sqlite');
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
        $this->artisan('migrate', ['--database' => 'sqlite', '--force' => true])->assertSuccessful();
        $this->seed([ProgramSeeder::class, PaketSeeder::class, JadwalSeeder::class]);
    }

    protected function form(string $nama = 'Anak Pertama'): array
    {
        return [
            'tipe' => 'reguler', 'nama_lengkap' => $nama, 'jenis_kelamin' => 'Perempuan',
            'tempat_lahir' => 'Bogor', 'tanggal_lahir' => now()->subYears(10)->toDateString(),
            'jalan' => 'Jalan Contoh', 'nomor_rumah' => '3', 'rt' => '1', 'rw' => '1',
            'kelurahan' => 'Contoh', 'kecamatan' => 'Contoh', 'kota' => 'Bogor',
            'provinsi' => 'Jawa Barat', 'kode_pos' => '16111', 'nama_ortu' => 'Wali',
            'whatsapp' => '081211110000', 'program_id' => Program::aktif()->value('id'),
            'jadwal_id' => Jadwal::where('hari_ke', 4)->value('id'), 'paket' => 'PAKET1', 'setuju' => '1',
        ];
    }
}
