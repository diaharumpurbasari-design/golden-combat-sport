<?php

use App\Models\Jadwal;
use App\Models\Pendaftar;
use App\Models\Program;
use Database\Seeders\JadwalSeeder;
use Database\Seeders\PaketSeeder;
use Database\Seeders\ProgramSeeder;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require dirname(__DIR__, 2).'/vendor/autoload.php';

$dir = getenv('GCS_TEMP');
if (! $dir || dirname($dir) !== realpath(sys_get_temp_dir()) || ! preg_match('/^gcs-local-[a-f0-9]{16}$/', basename($dir))
    || ! is_dir($dir.'/data') || ! getenv('GCS_KEY') || ! getenv('GCS_PASS') || ! getenv('GCS_PORT')) {
    exit('Jalankan melalui tests/Concurrency/pendaftaran.php.');
}
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->useEnvironmentPath($dir)->loadEnvironmentFrom('.env.uji');
$app->useStoragePath($dir);
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();
config([
    'app.env' => 'local', 'app.key' => getenv('GCS_KEY'), 'app.url' => 'http://localhost',
    'logging.default' => 'null', 'session.driver' => 'file', 'cache.default' => 'file',
    'database.default' => 'mysql', 'database.connections.mysql.url' => null,
    'database.connections.mysql.host' => '127.0.0.1', 'database.connections.mysql.port' => (int) getenv('GCS_PORT'),
    'database.connections.mysql.database' => 'gcs_uji', 'database.connections.mysql.unix_socket' => '',
    'database.connections.mysql.username' => 'root', 'database.connections.mysql.password' => getenv('GCS_PASS'),
]);
DB::purge('mysql');
if (realpath(DB::selectOne('SELECT @@datadir AS path')->path) !== realpath($dir.'/data') || DB::connection()->getDatabaseName() !== 'gcs_uji') {
    throw new RuntimeException('Koneksi bukan ke database sementara.');
}
if ($argv[1] === 'setup') {
    if (Artisan::call('migrate', ['--database' => 'mysql', '--force' => true]) !== 0) {
        throw new RuntimeException(Artisan::output());
    }
    foreach ([ProgramSeeder::class, PaketSeeder::class, JadwalSeeder::class] as $seeder) {
        (new $seeder())->run();
    }
    exit(0);
}

$id = (int) $argv[1];
$mulai = (int) $argv[2];
$terbatas = (bool) $argv[3];
$trial = ! $terbatas && $id % 2 === 0;
$cookies = [];
$kirim = function (string $url, array $form = []) use ($kernel, &$cookies) {
    $request = Request::create($url, $form ? 'POST' : 'GET', $form, $cookies, [], [
        'REMOTE_ADDR' => '127.0.0.1', 'HTTP_ACCEPT' => $form ? 'application/json' : 'text/html',
    ]);
    $res = $kernel->handle($request);
    foreach ($res->headers->getCookies() as $cookie) {
        $cookies[$cookie->getName()] = $cookie->getValue();
    }
    $kernel->terminate($request, $res);

    return $res;
};
$page = $kirim('/register');
if ($page->getStatusCode() !== 200 || ! preg_match('/name="_token"[^>]*value="([^"]+)"/', $page->getContent(), $m)) {
    throw new RuntimeException('Formulir gagal dibuka. HTTP '.$page->getStatusCode());
}
$form = [
    '_token' => $m[1], 'tipe' => $trial ? 'free_trial' : 'reguler', 'nama_lengkap' => 'Siswa Uji '.$id,
    'jenis_kelamin' => 'Perempuan', 'tempat_lahir' => 'Bogor', 'tanggal_lahir' => today()->subYears(10)->toDateString(),
    'jalan' => 'Contoh', 'nomor_rumah' => '1', 'rt' => '1', 'rw' => '2', 'kelurahan' => 'Contoh',
    'kecamatan' => 'Contoh', 'kota' => 'Bogor', 'provinsi' => 'Jawa Barat', 'kode_pos' => '16111',
    'nama_ortu' => 'Wali '.$id, 'whatsapp' => sprintf('08121000%04d', $id), 'program_id' => Program::aktif()->value('id'),
    'jadwal_id' => Jadwal::where('hari_ke', $terbatas ? 6 : 4)->value('id'),
    'paket' => $trial ? null : 'PAKET1', 'setuju' => '1',
];
touch($dir.'/siap-'.$id);
$batas = time() + 80;
while (! is_file($dir.'/mulai-'.$mulai)) {
    if (time() > $batas) {
        throw new RuntimeException('Waktu tunggu habis.');
    }
    usleep(5000);
}
$start = hrtime(true);
$res = $kirim('/register', $form);
$ms = (hrtime(true) - $start) / 1e6;
$status = $res->getStatusCode();
if ($status === 302) {
    $p = Pendaftar::where('nama_lengkap', $form['nama_lengkap'])->sole();
    $sukses = $kirim($res->headers->get('Location'));
    if ($sukses->getStatusCode() !== 200 || ! str_contains($sukses->getContent(), $p->no_registrasi)) {
        throw new RuntimeException('Halaman sukses tidak sesuai untuk peserta '.$id);
    }
} elseif (! $terbatas || $status !== 422 || ! str_contains($res->getContent(), 'sudah penuh')) {
    throw new RuntimeException('Pendaftaran gagal untuk peserta '.$id.' dengan HTTP '.$status);
}
echo json_encode([$status, $ms], JSON_THROW_ON_ERROR);
