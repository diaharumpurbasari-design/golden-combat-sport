<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreRegistrationRequest;
use App\Http\Resources\RegistrationResource;
use App\Models\ActivityLog;
use App\Models\Invoice;
use App\Models\Package;
use App\Models\Registration;
use App\Models\RegistrationTariff;
use App\Services\CodeGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RegistrationController extends Controller
{
    /**
     * Daftar pendaftaran dengan Search, Filter, Sorting (whitelist), Pagination, & Eager Loading.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Registration::with(['martialArt', 'package', 'invoice']);

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($builder) use ($search) {
                $builder->where('registration_number', 'like', "%{$search}%")
                    ->orWhere('child_name', 'like', "%{$search}%")
                    ->orWhere('parent_name', 'like', "%{$search}%")
                    ->orWhere('whatsapp', 'like', "%{$search}%");
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        if ($source = $request->input('source')) {
            $query->where('source', $source);
        }

        if ($martialArtId = $request->input('martial_art_id')) {
            $query->where('martial_art_id', $martialArtId);
        }

        $sortOptions = [
            'id' => 'ID',
            'registration_number' => 'Nomor Pendaftaran',
            'child_name' => 'Nama Anak',
            'status' => 'Status',
            'created_at' => 'Tanggal Daftar',
        ];
        $sort = (string) $request->input('sort', 'id');
        $direction = (string) $request->input('direction', 'desc');
        $sort = array_key_exists($sort, $sortOptions) ? $sort : 'id';
        $direction = in_array($direction, ['asc', 'desc'], true) ? $direction : 'desc';

        $perPage = min(max((int) $request->input('per_page', 10), 1), 100);
        $registrations = $query->orderBy($sort, $direction)
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'success' => true,
            'message' => 'Data pendaftar berhasil diambil.',
            'data' => RegistrationResource::collection($registrations),
            'meta' => [
                'current_page' => $registrations->currentPage(),
                'last_page' => $registrations->lastPage(),
                'per_page' => $registrations->perPage(),
                'total' => $registrations->total(),
            ],
        ]);
    }

    /**
     * Simpan pendaftaran baru (dari Publik, Admin, atau Konversi Free Trial)
     * dan otomatis buat Invoice awal dengan status menunggu_pembayaran.
     */
    public function store(StoreRegistrationRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $registration = DB::transaction(function () use ($validated) {
            $package = Package::findOrFail($validated['package_id']);
            $tariff = RegistrationTariff::where('is_active', true)
                ->latest('effective_date')
                ->first();

            $regNumber = CodeGenerator::registrationNumber();

            $registration = Registration::create([
                'registration_number' => $regNumber,
                'martial_art_id' => $validated['martial_art_id'],
                'package_id' => $package->id,
                'free_trial_id' => $validated['free_trial_id'] ?? null,
                'child_name' => $validated['child_name'],
                'birth_place' => $validated['birth_place'] ?? null,
                'birth_date' => $validated['birth_date'],
                'child_gender' => $validated['child_gender'],
                'address' => $validated['address'] ?? null,
                'medical_notes' => $validated['medical_notes'] ?? null,
                'parent_name' => $validated['parent_name'],
                'parent_relation' => $validated['parent_relation'],
                'wali_detail' => $validated['wali_detail'] ?? null,
                'whatsapp' => $validated['whatsapp'],
                'parent_email' => $validated['parent_email'] ?? null,
                'parent_instagram' => $validated['parent_instagram'] ?? null,
                'schedule' => $validated['schedule'],
                'source' => $validated['source'] ?? 'admin',
                'status' => $validated['status'] ?? 'menunggu_pembayaran',
                'created_by' => $validated['created_by'] ?? null,
            ]);

            $durationMonths = $validated['duration_months'] ?? 1;
            $registrationFee = (float) ($tariff?->amount ?? 150000);
            $monthlyFeeTotal = (float) $package->monthly_fee * $durationMonths;
            $scholarshipPercent = $validated['scholarship_percent'] ?? 0;
            $scholarshipAmount = round(($registrationFee + $monthlyFeeTotal) * ($scholarshipPercent / 100), 2);
            $totalAmount = max(0, ($registrationFee + $monthlyFeeTotal) - $scholarshipAmount);

            Invoice::create([
                'invoice_number' => CodeGenerator::invoiceNumber(),
                'registration_id' => $registration->id,
                'duration_months' => $durationMonths,
                'registration_fee' => $registrationFee,
                'monthly_fee_total' => $monthlyFeeTotal,
                'scholarship_percent' => $scholarshipPercent,
                'scholarship_amount' => $scholarshipAmount,
                'scholarship_reason' => $validated['scholarship_reason'] ?? null,
                'total_amount' => $totalAmount,
                'confirmed_paid' => 0,
                'remaining_amount' => $totalAmount,
                'status' => 'belum_lunas',
                'due_date' => now()->addDay(),
            ]);

            return $registration->load(['martialArt', 'package', 'invoice']);
        });

        return response()->json([
            'success' => true,
            'message' => 'Pendaftaran dan tagihan awal berhasil dibuat.',
            'data' => new RegistrationResource($registration),
        ], 201);
    }

    /**
     * Detail satu pendaftaran beserta tagihan dan pembayaran.
     */
    public function show(int $id): JsonResponse
    {
        $registration = Registration::with(['martialArt', 'package', 'invoice.payments.uploadLogs'])
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'message' => 'Detail pendaftar berhasil diambil.',
            'data' => new RegistrationResource($registration),
        ]);
    }

    /**
     * Perbarui data pendaftaran.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $registration = Registration::findOrFail($id);

        $validated = $request->validate([
            'child_name' => ['sometimes', 'string', 'max:120'],
            'parent_name' => ['sometimes', 'string', 'max:120'],
            'parent_relation' => ['sometimes', 'in:Ayah,Ibu,Wali'],
            'wali_detail' => ['nullable', 'string', 'max:120'],
            'whatsapp' => ['sometimes', 'string', 'max:30'],
            'parent_email' => ['nullable', 'email', 'max:120'],
            'parent_instagram' => ['nullable', 'string', 'max:80'],
            'schedule' => ['sometimes', 'string', 'max:150'],
            'status' => ['sometimes', 'in:draft,menunggu_pembayaran,aktif,kedaluwarsa,dibatalkan'],
        ]);

        $registration->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Data pendaftaran berhasil diperbarui.',
            'data' => new RegistrationResource($registration->fresh(['martialArt', 'package', 'invoice'])),
        ]);
    }

    /**
     * Soft Delete pendaftaran (HANYA diizinkan jika berstatus draft).
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $registration = Registration::findOrFail($id);

        if ($registration->status !== 'draft') {
            return response()->json([
                'success' => false,
                'message' => 'Hanya data berstatus draft yang boleh dihapus. Data aktif atau menunggu pembayaran tidak dapat dihapus.',
            ], 422);
        }

        $regNumber = $registration->registration_number;
        $childName = $registration->child_name;
        $registration->delete();

        ActivityLog::create([
            'admin_id' => $request->input('actor_admin_id'),
            'admin_name' => $request->input('actor_admin_name', 'Admin'),
            'action_type' => 'HAPUS_DRAFT',
            'reference_number' => $regNumber,
            'summary' => "Draft pendaftaran {$childName} ({$regNumber}) dihapus (soft delete).",
            'result_status' => 'berhasil',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Draft pendaftaran berhasil dihapus.',
        ]);
    }

    /**
     * Pulihkan draft pendaftaran yang pernah dihapus secara lunak (Soft Delete).
     */
    public function restore(int $id): JsonResponse
    {
        $registration = Registration::onlyTrashed()->findOrFail($id);
        $registration->restore();

        return response()->json([
            'success' => true,
            'message' => 'Draft pendaftaran berhasil dipulihkan.',
            'data' => new RegistrationResource($registration->fresh(['martialArt', 'package', 'invoice'])),
        ]);
    }

    /**
     * Pencarian cepat siswa (searchable combobox untuk form Catat Pembayaran).
     */
    public function searchLookup(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));

        $results = Registration::with(['package', 'invoice'])
            ->when($q !== '', function ($query) use ($q) {
                $query->where(function ($sub) use ($q) {
                    $sub->where('child_name', 'like', "%{$q}%")
                        ->orWhere('registration_number', 'like', "%{$q}%")
                        ->orWhere('parent_name', 'like', "%{$q}%")
                        ->orWhere('whatsapp', 'like', "%{$q}%");
                });
            })
            ->orderBy('child_name')
            ->limit(20)
            ->get();

        return response()->json([
            'success' => true,
            'data' => RegistrationResource::collection($results),
        ]);
    }

    /**
     * Daftar siswa aktif yang masa berlakunya akan habis dalam 7 hari ke depan (+ Export CSV).
     */
    public function expiringSoon(Request $request): JsonResponse|StreamedResponse
    {
        $today = now()->toDateString();
        $nextWeek = now()->addDays(7)->toDateString();

        $students = Registration::with(['martialArt', 'package'])
            ->where('status', 'aktif')
            ->whereNotNull('active_until')
            ->whereBetween('active_until', [$today, $nextWeek])
            ->orderBy('active_until', 'asc')
            ->get();

        if ($request->query('export') === 'csv') {
            $filename = "siswa-akan-berakhir-{$today}.csv";

            return response()->streamDownload(function () use ($students) {
                $out = fopen('php://output', 'w');
                fputcsv($out, ['No Pendaftaran', 'Nama Siswa', 'Orang Tua/Wali', 'WhatsApp', 'Cabang', 'Paket', 'Berakhir Pada']);
                foreach ($students as $s) {
                    fputcsv($out, [
                        $s->registration_number,
                        $s->child_name,
                        $s->parent_name,
                        $s->whatsapp,
                        $s->martialArt?->name ?? '-',
                        $s->package?->name ?? '-',
                        $s->active_until?->toDateString() ?? '-',
                    ]);
                }
                fclose($out);
            }, $filename, ['Content-Type' => 'text/csv']);
        }

        return response()->json([
            'success' => true,
            'message' => 'Daftar siswa yang akan berakhir dalam 7 hari ke depan.',
            'data' => RegistrationResource::collection($students),
            'meta' => [
                'from_date' => $today,
                'to_date' => $nextWeek,
                'total' => $students->count(),
            ],
        ]);
    }
}
