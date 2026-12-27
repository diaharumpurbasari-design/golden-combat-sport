<?php

// Uji lokal lewat kernel Laravel. Selalu buat MySQL sementara, tanpa membaca .env proyek.
use Illuminate\Filesystem\Filesystem;
use Symfony\Component\Process\Process;

require dirname(__DIR__, 2).'/vendor/autoload.php';

function cek(bool $ok, string $pesan): void
{
    if (! $ok) {
        throw new RuntimeException($pesan);
    }
}

function proses(array $args, array $env = []): Process
{
    $proc = new Process($args, dirname(__DIR__, 2), $env, null, 120);
    $proc->start();

    return $proc;
}

function gelombang(int $mulai, int $jumlah, bool $terbatas, array $env): void
{
    $dir = $env['GCS_TEMP'];
    $pekerja = [];
    for ($i = $mulai; $i < $mulai + $jumlah; ++$i) {
        $pekerja[$i] = proses([PHP_BINARY, __DIR__.'/peserta.php', $i, $mulai, (int) $terbatas], $env);
    }
    $batas = time() + 70;
    foreach ($pekerja as $i => $proc) {
        while (! is_file($dir.'/siap-'.$i)) {
            cek($proc->isRunning(), 'Persiapan gagal. '.$proc->getErrorOutput().$proc->getOutput());
            cek(time() < $batas, 'Waktu persiapan habis.');
            usleep(10000);
        }
    }
    touch($dir.'/mulai-'.$mulai);
    $durasi = [];
    $status = [];
    foreach ($pekerja as $i => $proc) {
        cek($proc->wait() === 0, 'Proses '.$i.' gagal. '.$proc->getErrorOutput().$proc->getOutput());
        [$kode, $ms] = json_decode($proc->getOutput(), true, flags: JSON_THROW_ON_ERROR);
        $status[$kode] = ($status[$kode] ?? 0) + 1;
        $durasi[] = $ms;
    }
    sort($durasi);
    printf("%d proses, %d sukses, %d kuota penuh, p95 POST %.1f ms\n", $jumlah, $status[302] ?? 0, $status[422] ?? 0, $durasi[(int) ceil(.95 * $jumlah) - 1]);
    cek(($status[302] ?? 0) === ($terbatas ? 1 : $jumlah), 'Jumlah pendaftar yang diterima tidak sesuai.');
}

$root = realpath(sys_get_temp_dir());
cek($root !== false && ! is_file(dirname(__DIR__, 2).'/bootstrap/cache/config.php'), 'Gunakan folder sementara dan konfigurasi Laravel tanpa cache.');
$dir = $root.DIRECTORY_SEPARATOR.'gcs-local-'.bin2hex(random_bytes(8));
cek(mkdir($dir, 0700), 'Folder sementara gagal dibuat.');
$fs = new Filesystem();
$server = $db = null;
try {
    $data = $dir.DIRECTORY_SEPARATOR.'data';
    $fs->makeDirectory($data);
    foreach (['cache/data', 'sessions', 'views'] as $folder) {
        $fs->makeDirectory($dir.'/framework/'.$folder, 0700, true);
    }
    $socket = stream_socket_server('tcp://127.0.0.1:0');
    $port = (int) explode(':', stream_socket_get_name($socket, false))[1];
    fclose($socket);
    $base = ['mysqld', '--no-defaults', '--datadir='.$data, '--console', '--innodb-buffer-pool-size=64M'];
    $init = proses([...$base, '--initialize-insecure']);
    cek($init->wait() === 0, 'Inisialisasi MySQL gagal. '.$init->getErrorOutput());
    $password = bin2hex(random_bytes(24));
    file_put_contents($dir.'/init.sql', "ALTER USER 'root'@'localhost' IDENTIFIED BY '$password';\nCREATE DATABASE gcs_uji;\n");
    $server = proses([...$base, '--bind-address=127.0.0.1', '--port='.$port, '--mysqlx=OFF', '--skip-log-bin', '--init-file='.$dir.'/init.sql']);
    for ($i = 0; $i < 60; $i++) {
        cek($server->isRunning(), 'Server sementara gagal menyala. '.$server->getErrorOutput());
        try {
            $db = new PDO("mysql:host=127.0.0.1;port=$port;dbname=gcs_uji", 'root', $password, [PDO::ATTR_TIMEOUT => 1]);
            break;
        } catch (PDOException) {
            usleep(250000);
        }
    }
    cek($db && realpath($db->query('SELECT @@datadir')->fetchColumn()) === realpath($data), 'Direktori MySQL sementara tidak cocok.');
    $env = ['GCS_TEMP' => $dir, 'GCS_PORT' => $port, 'GCS_PASS' => $password, 'GCS_KEY' => 'base64:'.base64_encode(random_bytes(32))];
    $setup = proses([PHP_BINARY, __DIR__.'/peserta.php', 'setup'], $env);
    cek($setup->wait() === 0, 'Skema uji gagal. '.$setup->getErrorOutput().$setup->getOutput());
    echo 'MySQL '.$db->query('SELECT VERSION()')->fetchColumn().', PHP '.PHP_VERSION.', Laravel '.Illuminate\Foundation\Application::VERSION."\n";
    echo "Setiap gelombang berisi 25 reguler dan 25 Coba Gratis.\n";
    gelombang(1, 50, false, $env);
    gelombang(51, 50, false, $env);
    $hasil = [
        'pendaftar' => ['SELECT COUNT(*) FROM pendaftar', 100],
        'nomor unik' => ['SELECT COUNT(DISTINCT no_registrasi) FROM pendaftar', 100],
        'coba gratis' => ["SELECT COUNT(*) FROM pendaftar WHERE tipe = 'free_trial'", 50],
        'invoice' => ['SELECT COUNT(*) FROM invoice', 50],
        'invoice unik' => ['SELECT COUNT(DISTINCT no_invoice) FROM invoice', 50],
        'reguler bertagihan benar' => ["SELECT COUNT(DISTINCT p.id) FROM pendaftar p JOIN invoice i ON i.pendaftar_id=p.id WHERE p.tipe='reguler' AND i.total=300000", 50],
        'reservasi Kamis' => ['SELECT COUNT(DISTINCT r.pendaftar_id) FROM reservasi_jadwal r JOIN jadwal j ON j.id=r.jadwal_id WHERE j.hari_ke=4', 100],
    ];
    foreach ($hasil as $nama => [$sql, $target]) {
        $nilai = (int) $db->query($sql)->fetchColumn();
        echo "$nama = $nilai\n";
        cek($nilai === $target, 'Hasil tidak sesuai untuk '.$nama);
    }
    $db->exec('UPDATE jadwal SET kuota=1 WHERE hari_ke=6');
    echo "Enam pendaftar reguler untuk satu kursi Sabtu.\n";
    gelombang(101, 6, true, $env);
    foreach (['pendaftar' => 101, 'invoice' => 51, 'reservasi_jadwal' => 101] as $tabel => $jumlah) {
        cek((int) $db->query("SELECT COUNT(*) FROM $tabel")->fetchColumn() === $jumlah, 'Periksa jumlah baris '.$tabel);
        echo "$tabel akhir = $jumlah\n";
    }
    echo "LULUS. Setiap halaman sukses cocok dengan pendaftar masing-masing.\n";
} finally {
    if ($server && $server->isRunning()) {
        if ($db && realpath($db->query('SELECT @@datadir')->fetchColumn()) === realpath($data)) {
            $db->exec('SHUTDOWN');
            $db = null;
            $server->wait();
        } else {
            $server->stop(5);
        }
    }
    if (realpath($dir) === $dir && dirname($dir) === $root && preg_match('/^gcs-local-[a-f0-9]{16}$/', basename($dir))) {
        cek($fs->deleteDirectory($dir), 'Folder uji masih tersisa.');
        echo "Proses MySQL uji berhenti dan folder sementara dibersihkan.\n";
    }
}
