<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Models\ActivityLog;
use App\Models\Admin;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PaymentUploadLog;
use App\Services\CodeGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentController extends Controller
{
    /**
     * Daftar pembayaran dengan Search, Filter, Sorting, Pagination, & Eager Loading.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Payment::with(['invoice.registration', 'paymentAccount', 'uploadLogs', 'verifier']);

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($builder) use ($search) {
                $builder->where('transaction_number', 'like', "%{$search}%")
                    ->orWhereHas('invoice.registration', function ($reg) use ($search) {
                        $reg->where('child_name', 'like', "%{$search}%")
                            ->orWhere('registration_number', 'like', "%{$search}%");
                    });
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        if ($method = $request->input('method')) {
            $query->where('method', $method);
        }

        $sortOptions = [
            'id' => 'ID',
            'transaction_number' => 'Nomor Transaksi',
            'amount' => 'Nominal',
            'payment_date' => 'Tanggal Bayar',
            'status' => 'Status',
        ];
        $sort = (string) $request->input('sort', 'id');
        $direction = (string) $request->input('direction', 'desc');
        $sort = array_key_exists($sort, $sortOptions) ? $sort : 'id';
        $direction = in_array($direction, ['asc', 'desc'], true) ? $direction : 'desc';

        $perPage = min(max((int) $request->input('per_page', 10), 1), 100);
        $payments = $query->orderBy($sort, $direction)
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'success' => true,
            'message' => 'Data pembayaran berhasil diambil.',
            'data' => PaymentResource::collection($payments),
            'meta' => [
                'current_page' => $payments->currentPage(),
                'last_page' => $payments->lastPage(),
                'per_page' => $payments->perPage(),
                'total' => $payments->total(),
            ],
        ]);
    }

    /**
     * Catat pembayaran baru (tunai maupun transfer wajib menyertakan file bukti).
     */
    public function store(StorePaymentRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $payment = DB::transaction(function () use ($validated) {
            $payment = Payment::create([
                'transaction_number' => CodeGenerator::transactionNumber(),
                'invoice_id' => $validated['invoice_id'],
                'payment_account_id' => $validated['payment_account_id'] ?? null,
                'method' => $validated['method'],
                'amount' => $validated['amount'],
                'payment_date' => $validated['payment_date'],
                'status' => 'menunggu_verifikasi',
                'reupload_count' => 1,
            ]);

            PaymentUploadLog::create([
                'payment_id' => $payment->id,
                'version_number' => 1,
                'file_path' => $validated['proof_file_path'],
                'uploaded_by' => $validated['uploaded_by'] ?? 'Orang Tua / Admin',
                'note' => $validated['note'] ?? 'Unggahan bukti pembayaran awal.',
            ]);

            return $payment->load(['invoice.registration', 'uploadLogs']);
        });

        return response()->json([
            'success' => true,
            'message' => 'Pembayaran dicatat dan menunggu verifikasi admin.',
            'data' => new PaymentResource($payment),
        ], 201);
    }

    /**
     * Detail satu transaksi pembayaran.
     */
    public function show(int $id): JsonResponse
    {
        $payment = Payment::with(['invoice.registration', 'paymentAccount', 'uploadLogs', 'verifier'])
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'message' => 'Detail pembayaran berhasil diambil.',
            'data' => new PaymentResource($payment),
        ]);
    }

    /**
     * Setujui pembayaran: konfirmasi transaksi, lunaskan invoice, aktifkan siswa, dan catat log.
     */
    public function approve(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_id' => ['nullable', 'integer', 'exists:admins,id'],
            'verification_notes' => ['nullable', 'string', 'max:255'],
        ]);

        $payment = Payment::with('invoice.registration')->findOrFail($id);

        if ($payment->status === 'terkonfirmasi') {
            return response()->json([
                'success' => false,
                'message' => 'Pembayaran ini sudah dikonfirmasi sebelumnya.',
            ], 422);
        }

        DB::transaction(function () use ($payment, $validated) {
            $admin = isset($validated['admin_id']) ? Admin::find($validated['admin_id']) : null;

            $payment->update([
                'status' => 'terkonfirmasi',
                'verification_notes' => $validated['verification_notes'] ?? 'Bukti pembayaran valid dan dana masuk.',
                'verified_by' => $admin?->id,
                'verified_at' => now(),
            ]);

            /** @var Invoice $invoice */
            $invoice = $payment->invoice;
            $confirmedPaid = (float) $invoice->confirmed_paid + (float) $payment->amount;
            $remaining = max(0, (float) $invoice->total_amount - $confirmedPaid);

            $invoice->update([
                'confirmed_paid' => $confirmedPaid,
                'remaining_amount' => $remaining,
                'status' => $remaining <= 0 ? 'lunas' : 'belum_lunas',
            ]);

            if ($remaining <= 0 && $invoice->registration) {
                $reg = $invoice->registration;
                $baseDate = ($reg->active_until && $reg->active_until->isFuture())
                    ? $reg->active_until
                    : now();

                $reg->update([
                    'status' => 'aktif',
                    'active_until' => $baseDate->copy()->addMonths((int) $invoice->duration_months)->toDateString(),
                ]);
            }

            ActivityLog::create([
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
                'action_type' => 'SETUJUI_PEMBAYARAN',
                'reference_number' => $payment->transaction_number,
                'summary' => "Menyetujui pembayaran {$payment->transaction_number} sebesar Rp " . number_format((float) $payment->amount, 0, ',', '.'),
                'reason' => $validated['verification_notes'] ?? 'Pembayaran terverifikasi.',
                'result_status' => 'berhasil',
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Pembayaran disetujui dan status siswa otomatis aktif.',
            'data' => new PaymentResource($payment->fresh(['invoice.registration', 'uploadLogs'])),
        ]);
    }

    /**
     * Minta unggah ulang bukti pembayaran (maksimal 3x, batas waktu 1x24 jam, alasan wajib).
     */
    public function requestReupload(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_id' => ['nullable', 'integer', 'exists:admins,id'],
            'rejection_reason' => ['required', 'string', 'min:5', 'max:255'],
        ]);

        $payment = Payment::with('invoice.registration')->findOrFail($id);

        if ($payment->reupload_count >= 3) {
            return response()->json([
                'success' => false,
                'message' => 'Batas maksimal unggah ulang (3x) telah tercapai. Transaksi ditandai kedaluwarsa.',
            ], 422);
        }

        DB::transaction(function () use ($payment, $validated) {
            $admin = isset($validated['admin_id']) ? Admin::find($validated['admin_id']) : null;
            $nextCount = $payment->reupload_count + 1;

            $payment->update([
                'status' => 'perlu_perbaikan',
                'reupload_count' => $nextCount,
                'reupload_deadline' => now()->addHours(24),
                'rejection_reason' => $validated['rejection_reason'],
                'verified_by' => $admin?->id,
                'verified_at' => now(),
            ]);

            ActivityLog::create([
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
                'action_type' => 'MINTA_UNGGAH_ULANG',
                'reference_number' => $payment->transaction_number,
                'summary' => "Meminta unggah ulang ke-{$nextCount} untuk {$payment->transaction_number}.",
                'reason' => $validated['rejection_reason'],
                'result_status' => 'ditolak',
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Permintaan unggah ulang berhasil dikirim (batas waktu 1x24 jam).',
            'data' => new PaymentResource($payment->fresh(['invoice.registration', 'uploadLogs'])),
        ]);
    }

    /**
     * Unggah ulang bukti pembayaran baru tanpa menimpa versi sebelumnya.
     */
    public function reupload(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'proof_file_path' => ['required', 'string', 'max:255'],
            'uploaded_by' => ['nullable', 'string', 'max:100'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $payment = Payment::with('uploadLogs')->findOrFail($id);

        if ($payment->reupload_deadline && now()->greaterThan($payment->reupload_deadline)) {
            $payment->update(['status' => 'kedaluwarsa']);
            return response()->json([
                'success' => false,
                'message' => 'Batas waktu unggah ulang 1x24 jam sudah berakhir.',
            ], 422);
        }

        DB::transaction(function () use ($payment, $validated) {
            $nextVersion = ($payment->uploadLogs()->max('version_number') ?? 0) + 1;

            PaymentUploadLog::create([
                'payment_id' => $payment->id,
                'version_number' => $nextVersion,
                'file_path' => $validated['proof_file_path'],
                'uploaded_by' => $validated['uploaded_by'] ?? 'Orang Tua / Admin',
                'note' => $validated['note'] ?? "Unggah ulang bukti versi ke-{$nextVersion}.",
            ]);

            $payment->update([
                'status' => 'menunggu_verifikasi',
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Bukti pembayaran baru berhasil diunggah dan menunggu verifikasi.',
            'data' => new PaymentResource($payment->fresh(['invoice.registration', 'uploadLogs'])),
        ]);
    }
}
