<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class AdminApiTokenMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        if (! $token) {
            return response()->json(['message' => 'Token otorisasi diperlukan.'], 401);
        }

        $userId = Cache::get('gcs_api_token:' . $token);
        if (! $userId) {
            return response()->json(['message' => 'Sesi token sudah berakhir, silakan login ulang.'], 401);
        }

        $user = User::where('id', $userId)->where('is_active', true)->first();
        if (! $user) {
            Cache::forget('gcs_api_token:' . $token);
            return response()->json(['message' => 'Akun admin tidak aktif atau tidak ditemukan.'], 401);
        }

        Cache::put('gcs_api_token:' . $token, $user->id, now()->addHours(12));
        Auth::setUser($user);
        $request->attributes->set('api_user', $user);

        return $next($request);
    }
}
