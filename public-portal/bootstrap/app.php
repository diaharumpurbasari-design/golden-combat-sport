<?php

use App\Http\Middleware\PrivasiRespons;
use App\Http\Middleware\RoleMiddleware;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(PrivasiRespons::class);

        // Alias middleware khusus (Pertemuan 7): dipakai di routes sebagai 'role:admin,karyawan'
        $middleware->alias([
            'role' => RoleMiddleware::class,
        ]);

        // Pengunjung yang belum login diarahkan ke halaman login admin
        $middleware->redirectGuestsTo(fn () => route('login'));

        // Pengguna yang sudah login & membuka halaman login diarahkan ke dashboard
        $middleware->redirectUsersTo(fn () => route('admin.dashboard'));
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontFlash(['token']);
        // Halaman privat tidak mengirim Referer. URL terakhir sesi dapat berasal dari tab lain.
        $exceptions->render(function (ValidationException $error, Request $request): void {
            if ($request->routeIs('pembayaran.store')) {
                $error->redirectTo($request->url());
            } elseif ($request->routeIs('cek-status.perpanjang')) {
                $error->redirectTo(route('cek-status'));
            }
        });
    })->create();
