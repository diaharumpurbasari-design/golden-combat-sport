<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFreeTrialRequest;
use App\Http\Resources\FreeTrialResource;
use App\Models\FreeTrial;
use App\Services\CodeGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FreeTrialController extends Controller
{
    /**
     * Daftar peserta Free Trial dengan Search, Filter, & Pagination.
     */
    public function index(Request $request): JsonResponse
    {
        $query = FreeTrial::with('martialArt');

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($builder) use ($search) {
                $builder->where('trial_code', 'like', "%{$search}%")
                    ->orWhere('child_name', 'like', "%{$search}%")
                    ->orWhere('parent_name', 'like', "%{$search}%")
                    ->orWhere('whatsapp', 'like', "%{$search}%");
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        $perPage = min(max((int) $request->input('per_page', 10), 1), 100);
        $trials = $query->latest('id')->paginate($perPage)->withQueryString();

        return response()->json([
            'success' => true,
            'message' => 'Data Free Trial berhasil diambil.',
            'data' => FreeTrialResource::collection($trials),
            'meta' => [
                'current_page' => $trials->currentPage(),
                'last_page' => $trials->lastPage(),
                'per_page' => $trials->perPage(),
                'total' => $trials->total(),
            ],
        ]);
    }

    /**
     * Daftarkan peserta Free Trial baru (berbasis periode 1 minggu, maks 3x pertemuan).
     */
    public function store(StoreFreeTrialRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $trial = FreeTrial::create([
            'trial_code' => CodeGenerator::trialCode(),
            'martial_art_id' => $validated['martial_art_id'],
            'child_name' => $validated['child_name'],
            'birth_date' => $validated['birth_date'],
            'child_gender' => $validated['child_gender'],
            'parent_name' => $validated['parent_name'],
            'parent_relation' => $validated['parent_relation'],
            'wali_detail' => $validated['wali_detail'] ?? null,
            'whatsapp' => $validated['whatsapp'],
            'trial_period_start' => $validated['trial_period_start'],
            'trial_period_end' => $validated['trial_period_end'],
            'max_sessions' => $validated['max_sessions'] ?? 3,
            'status' => 'terjadwal',
            'source' => $validated['source'] ?? 'admin',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Peserta Free Trial berhasil didaftarkan.',
            'data' => new FreeTrialResource($trial->load('martialArt')),
        ], 201);
    }

    /**
     * Detail satu peserta Free Trial.
     */
    public function show(int $id): JsonResponse
    {
        $trial = FreeTrial::with('martialArt')->findOrFail($id);

        return response()->json([
            'success' => true,
            'message' => 'Detail Free Trial berhasil diambil.',
            'data' => new FreeTrialResource($trial),
        ]);
    }

    /**
     * Perbarui status Free Trial atau catat pengiriman pesan penawaran WhatsApp.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $trial = FreeTrial::findOrFail($id);

        $validated = $request->validate([
            'status' => ['sometimes', 'in:terjadwal,sedang_berjalan,selesai,terkonversi,dibatalkan'],
            'mark_promo_sent' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['mark_promo_sent'])) {
            $trial->promo_sent_at = now();
        }

        if (isset($validated['status'])) {
            $trial->status = $validated['status'];
        }

        $trial->save();

        return response()->json([
            'success' => true,
            'message' => 'Status Free Trial berhasil diperbarui.',
            'data' => new FreeTrialResource($trial->fresh('martialArt')),
        ]);
    }
}
