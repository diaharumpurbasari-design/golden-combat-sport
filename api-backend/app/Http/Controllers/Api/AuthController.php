<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Admin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    /**
     * Login admin atau super_admin.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $admin = Admin::where('email', $validated['email'])
            ->where('is_active', true)
            ->first();

        if (! $admin || ! Hash::check($validated['password'], $admin->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Email atau kata sandi salah, atau akun tidak aktif.',
            ], 401);
        }

        ActivityLog::create([
            'admin_id' => $admin->id,
            'admin_name' => $admin->name,
            'action_type' => 'LOGIN',
            'reference_number' => $admin->staff_code,
            'summary' => "Login berhasil sebagai {$admin->role}.",
            'result_status' => 'berhasil',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil.',
            'data' => [
                'admin' => $admin,
            ],
        ]);
    }

    /**
     * Reset password akun admin oleh Super Admin dan catat di ActivityLog.
     */
    public function resetPassword(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'new_password' => ['required', 'string', 'min:8'],
            'actor_admin_id' => ['nullable', 'integer', 'exists:admins,id'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $targetAdmin = Admin::findOrFail($id);
        $actor = isset($validated['actor_admin_id'])
            ? Admin::find($validated['actor_admin_id'])
            : null;

        $targetAdmin->update([
            'password' => Hash::make($validated['new_password']),
        ]);

        ActivityLog::create([
            'admin_id' => $actor?->id,
            'admin_name' => $actor?->name ?? 'Super Admin',
            'action_type' => 'RESET_PASSWORD_ADMIN',
            'reference_number' => $targetAdmin->staff_code,
            'summary' => "Reset kata sandi untuk akun {$targetAdmin->name} ({$targetAdmin->email}).",
            'reason' => $validated['reason'] ?? 'Permintaan reset kata sandi oleh Super Admin.',
            'result_status' => 'berhasil',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Kata sandi admin berhasil direset.',
        ]);
    }
}
