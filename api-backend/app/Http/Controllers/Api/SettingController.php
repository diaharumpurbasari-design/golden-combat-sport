<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\FreeTrial;
use App\Models\MartialArt;
use App\Models\Package;
use App\Models\PaymentAccount;
use App\Models\Registration;
use App\Models\RegistrationTariff;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingController extends Controller
{
    /**
     * Ambil seluruh data master pengaturan: cabang, paket, tarif, dan rekening.
     */
    public function index(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => [
                'martial_arts' => MartialArt::with('packages')->get(),
                'packages' => Package::with('martialArt')->get(),
                'registration_tariffs' => RegistrationTariff::latest('effective_date')->get(),
                'payment_accounts' => PaymentAccount::all(),
            ],
        ]);
    }

    /**
     * Tambah cabang bela diri baru beserta paket latihan opsional.
     */
    public function addBranch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80', 'unique:martial_arts,name'],
            'is_active' => ['sometimes', 'boolean'],
            'actor_admin_id' => ['nullable', 'integer', 'exists:admins,id'],
            'actor_admin_name' => ['nullable', 'string', 'max:100'],
        ]);

        $branch = MartialArt::create([
            'name' => $validated['name'],
            'is_active' => $validated['is_active'] ?? true,
        ]);

        ActivityLog::create([
            'admin_id' => $validated['actor_admin_id'] ?? null,
            'admin_name' => $validated['actor_admin_name'] ?? 'Super Admin',
            'action_type' => 'TAMBAH_CABANG',
            'reference_number' => "CAB-{$branch->id}",
            'summary' => "Menambahkan cabang bela diri baru: {$branch->name}.",
            'result_status' => 'berhasil',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Cabang bela diri berhasil ditambahkan.',
            'data' => $branch,
        ], 201);
    }

    /**
     * Tambah atau perbarui kanal/rekening pembayaran.
     */
    public function updateChannel(Request $request, ?int $id = null): JsonResponse
    {
        $validated = $request->validate([
            'method_type' => ['required', 'in:transfer,tunai,qris'],
            'bank_name' => ['required', 'string', 'max:60'],
            'account_number' => ['required', 'string', 'max:60'],
            'account_holder' => ['required', 'string', 'max:100'],
            'instructions' => ['nullable', 'string'],
            'is_primary' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account = $id
            ? tap(PaymentAccount::findOrFail($id))->update($validated)
            : PaymentAccount::create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Kanal pembayaran berhasil disimpan.',
            'data' => $account->fresh(),
        ]);
    }

    /**
     * Perbarui atau buat tarif registrasi awal dan catat ke ActivityLog.
     */
    public function updateTariff(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'amount' => ['required', 'numeric', 'min:0'],
            'effective_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:255'],
            'actor_admin_id' => ['nullable', 'integer', 'exists:admins,id'],
            'actor_admin_name' => ['nullable', 'string', 'max:100'],
        ]);

        RegistrationTariff::where('is_active', true)->update(['is_active' => false]);

        $tariff = RegistrationTariff::create([
            'name' => $validated['name'],
            'amount' => $validated['amount'],
            'effective_date' => $validated['effective_date'],
            'is_active' => true,
            'notes' => $validated['notes'] ?? null,
        ]);

        ActivityLog::create([
            'admin_id' => $validated['actor_admin_id'] ?? null,
            'admin_name' => $validated['actor_admin_name'] ?? 'Super Admin',
            'action_type' => 'UBAH_TARIF_REGISTRASI',
            'reference_number' => "TRF-{$tariff->id}",
            'summary' => "Tarif registrasi diperbarui menjadi Rp " . number_format((float) $tariff->amount, 0, ',', '.'),
            'reason' => $validated['notes'] ?? 'Pembaruan tarif registrasi.',
            'result_status' => 'berhasil',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Tarif registrasi berhasil diperbarui.',
            'data' => $tariff,
        ]);
    }

    /**
     * Statistik live & data master aktif untuk sinkronisasi Website Publik.
     */
    public function publicStats(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => [
                'stats' => [
                    'active_students' => Registration::where('status', 'aktif')->count(),
                    'total_branches' => MartialArt::where('is_active', true)->count(),
                    'free_trials_count' => FreeTrial::count(),
                ],
                'martial_arts' => MartialArt::where('is_active', true)
                    ->with(['packages' => fn ($q) => $q->where('is_active', true)])
                    ->get(),
                'active_tariff' => RegistrationTariff::where('is_active', true)
                    ->latest('effective_date')
                    ->first(),
                'payment_accounts' => PaymentAccount::where('is_active', true)->get(),
            ],
        ]);
    }
}
