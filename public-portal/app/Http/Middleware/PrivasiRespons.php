<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PrivasiRespons
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $headers = $response->headers;
        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('X-Frame-Options', 'DENY');
        $headers->set('Content-Security-Policy', "base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'", false);
        $headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        // Cakup juga pengalihan dan halaman kesalahan sebelum controller berjalan.
        $pribadi = $request->is('admin', 'admin/*', 'api/admin/*', 'register/sukses/*',
            'pembayaran/*', 'invoice/*', 'struk-pembayaran/*', 'cek-status', 'cek-status/*', 'contact/terkirim');
        // Formulir admin memakai back() dari beberapa halaman dalam situs yang sama.
        $panel = $request->is('admin', 'admin/*') && ! $request->routeIs('admin.pembayaran.bukti');
        $headers->set('Referrer-Policy', $pribadi && ! $panel ? 'no-referrer' : 'same-origin');
        if ($pribadi) {
            $headers->set('X-Robots-Tag', 'noindex, nofollow');
        }
        if ($pribadi || $request->is('register', 'contact')) {
            $headers->set('Cache-Control', 'private, no-store');
        }

        return $response;
    }
}
