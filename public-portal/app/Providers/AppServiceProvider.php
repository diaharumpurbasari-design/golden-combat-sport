<?php

namespace App\Providers;

use App\Helpers\Gcs;
use App\View\WindowsBladeCompiler;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;
use Illuminate\View\DynamicComponent;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        if (PHP_OS_FAMILY === 'Windows') {
            $this->app->singleton('blade.compiler', function ($app) {
                $blade = new WindowsBladeCompiler(
                    $app['files'], config('view.compiled'), config('view.relative_hash') ? $app->basePath() : '',
                    config('view.cache', true), config('view.compiled_extension', 'php'), config('view.check_cache_timestamps', true),
                );
                $blade->component('dynamic-component', DynamicComponent::class);

                return $blade;
            });
        }
    }

    public function boot(): void
    {
        // Satu jaringan lokasi latihan dapat dipakai banyak keluarga sekaligus.
        RateLimiter::for('form-publik', function (Request $request) {
            $aksi = $request->route()->getName();
            $tolak = function (Request $request, array $headers) {
                $pesan = 'Terlalu banyak kiriman. Coba lagi dalam '.$headers['Retry-After'].' detik.';
                if ($request->expectsJson()) {
                    return response()->json(['message' => $pesan], 429, $headers);
                }

                $kembali = match ($request->route()->getName()) {
                    'pembayaran.store' => redirect()->to($request->url()),
                    'cek-status.perpanjang' => redirect()->route('cek-status'),
                    default => back(),
                };

                return $kembali->withInput($request->except('token', '_token'))->with('error', $pesan)->withHeaders($headers);
            };

            return [
                Limit::perMinute(120)->by($aksi.':ip:'.$request->ip())->response($tolak),
                Limit::perMinute(10)->by($aksi.':sesi:'.$request->session()->getId())->response($tolak),
            ];
        });

        // Pagination memakai tampilan Bootstrap 5 (sesuai Pertemuan 6)
        Paginator::useBootstrapFive();

        // Data kontak tersedia di semua view
        View::share('kontak', (object) Gcs::KONTAK);
    }
}
