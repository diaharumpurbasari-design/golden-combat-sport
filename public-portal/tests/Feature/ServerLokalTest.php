<?php

namespace Tests\Feature;

use Illuminate\Filesystem\Filesystem;
use Illuminate\Support\Str;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;

class ServerLokalTest extends TestCase
{
    public function test_router_lokal_menahan_arsip_bukti_dan_melayani_aset_publik(): void
    {
        $base = dirname(__DIR__, 2);
        $router = is_file($base.'/server.php') ? $base.'/server.php'
            : $base.'/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
        $dir = $base.'/storage/framework/testing/router-'.Str::uuid();
        $fs = new Filesystem();
        try {
            $fs->ensureDirectoryExists($dir.'/uploads/bukti');
            $fs->ensureDirectoryExists($dir.'/uploads/program');
            $fs->put($dir.'/uploads/bukti/contoh.pdf', 'Bukti fiktif');
            $fs->put($dir.'/uploads/program/contoh.png', 'Gambar program');
            $fs->put($dir.'/index.php', '<?php echo "aplikasi";');
            // Seperti php -S, nilai false berarti berkas statis dilayani langsung.
            $uji = <<<'PHP'
                $_SERVER['REQUEST_URI'] = $argv[2];
                $_SERVER['REQUEST_METHOD'] = 'GET';
                $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
                $_SERVER['REMOTE_PORT'] = 1234;
                $hasil = require $argv[1];
                echo $hasil === false ? 'statis' : http_response_code();
                PHP;
            $buka = fn ($uri) => (new Process([PHP_BINARY, '-r', $uji, $router, $uri], $dir))->mustRun()->getOutput();
            $this->assertSame('statis', $buka('/uploads/program/contoh.png'));
            $this->assertStringEndsWith('aplikasi', $buka('/cek-status'));
            $this->assertSame('404', $buka('/uploads/bukti/contoh.pdf'));
        } finally {
            $fs->deleteDirectory($dir);
        }
    }
}
