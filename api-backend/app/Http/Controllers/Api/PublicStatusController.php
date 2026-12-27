<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\PaymentAccount;
use App\Models\PaymentUploadLog;
use App\Models\Registration;
use App\Services\CodeGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicStatusController extends Controller
{
    /**
     * Cek status pendaftaran & pembayaran menggunakan Nomor Pendaftaran
     * (tanpa login orang tua) beserta daftar rekening pembayaran manual aktif.
     */
    public function checkByCode(string $code): JsonResponse
    {
        $normalized = strtoupper(trim($code));

        $registration = Registration::with([
            'martialArt',
            'package',
            'invoice.payments' => fn ($q) => $q->latest('id')->with('uploadLogs'),
        ])
            ->where('registration_number', $normalized)
            ->first();

        if (! $registration) {
            return response()->json([
                'success' => false,
                'message' => 'Nomor pendaftaran tidak ditemukan. Periksa kembali kode Anda.',
            ], 404);
        }

        $latestPayment = $registration->invoice?->payments->first();

        return response()->json([
            'success' => true,
            'message' => 'Status pendaftaran dan pembayaran ditemukan.',
            'data' => [
                'registration_number' => $registration->registration_number,
                'child_name' => $registration->child_name,
                'parent_name' => $registration->parent_name,
                'status' => $registration->status,
                'active_until' => $registration->active_until?->toDateString(),
                'martial_art' => $registration->martialArt?->name,
                'package' => $registration->package?->name,
                'schedule' => $registration->schedule,
                'invoice' => $registration->invoice ? [
                    'invoice_number' => $registration->invoice->invoice_number,
                    'total_amount' => (float) $registration->invoice->total_amount,
                    'confirmed_paid' => (float) $registration->invoice->confirmed_paid,
                    'remaining_amount' => (float) $registration->invoice->remaining_amount,
                    'status' => $registration->invoice->status,
                    'due_date' => $registration->invoice->due_date,
                ] : null,
                'latest_payment' => $latestPayment ? [
                    'id' => $latestPayment->id,
                    'transaction_number' => $latestPayment->transaction_number,
                    'method' => $latestPayment->method,
                    'amount' => (float) $latestPayment->amount,
                    'status' => $latestPayment->status,
                    'reupload_count' => $latestPayment->reupload_count,
                    'reupload_deadline' => $latestPayment->reupload_deadline,
                    'rejection_reason' => $latestPayment->rejection_reason,
                    'verification_notes' => $latestPayment->verification_notes,
                    'upload_logs' => $latestPayment->uploadLogs,
                ] : null,
                'payment_accounts' => PaymentAccount::where('is_active', true)->get(),
            ],
        ]);
    }

    /**
     * Unggah atau unggah ulang bukti pembayaran manual oleh orang tua via Nomor Pendaftaran.
     */
    public function uploadProof(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'registration_number' => ['required', 'string', 'max:40'],
            'payment_account_id' => ['nullable', 'integer', 'exists:payment_accounts,id'],
            'method' => ['required', 'in:transfer,tunai'],
            'amount' => ['required', 'numeric', 'min:1'],
            'proof_file_path' => ['required', 'string', 'max:255'],
            'note' => ['nullable', 'string', 'max:255'],
        ], [
            'registration_number.required' => 'Nomor pendaftaran wajib diisi.',
            'method.in' => 'Metode pembayaran hanya transfer atau tunai.',
            'proof_file_path.required' => 'Bukti pembayaran wajib diunggah.',
        ]);

        $registration = Registration::with('invoice.payments')
            ->where('registration_number', strtoupper(trim($validated['registration_number'])))
            ->firstOrFail();

        $invoice = $registration->invoice;
        if (! $invoice) {
            return response()->json([
                'success' => false,
                'message' => 'Tagihan tidak ditemukan untuk nomor pendaftaran ini.',
            ], 404);
        }

        $pendingReupload = $invoice->payments()
            ->where('status', 'perlu_perbaikan')
            ->latest('id')
            ->first();

        if ($pendingReupload) {
            if ($pendingReupload->reupload_deadline && now()->greaterThan($pendingReupload->reupload_deadline)) {
                $pendingReupload->update(['status' => 'kedaluwarsa']);
                return response()->json([
                    'success' => false,
                    'message' => 'Batas waktu unggah ulang 1x24 jam telah berakhir.',
                ], 422);
            }

            DB::transaction(function () use ($pendingReupload, $validated, $registration) {
                $nextVersion = ($pendingReupload->uploadLogs()->max('version_number') ?? 0) + 1;
                PaymentUploadLog::create([
                    'payment_id' => $pendingReupload->id,
                    'version_number' => $nextVersion,
                    'file_path' => $validated['proof_file_path'],
                    'uploaded_by' => $registration->parent_name,
                    'note' => $validated['note'] ?? "Unggah ulang bukti ke-{$nextVersion} via halaman publik.",
                ]);
                $pendingReupload->update(['status' => 'menunggu_verifikasi']);
            });

            return response()->json([
                'success' => true,
                'message' => 'Bukti pembayaran ulang berhasil dikirim dan menunggu verifikasi admin.',
                'data' => $pendingReupload->fresh('uploadLogs'),
            ]);
        }

        $payment = DB::transaction(function () use ($invoice, $validated, $registration) {
            $payment = Payment::create([
                'transaction_number' => CodeGenerator::transactionNumber(),
                'invoice_id' => $invoice->id,
                'payment_account_id' => $validated['payment_account_id'] ?? null,
                'method' => $validated['method'],
                'amount' => $validated['amount'],
                'payment_date' => now(),
                'status' => 'menunggu_verifikasi',
                'reupload_count' => 1,
            ]);

            PaymentUploadLog::create([
                'payment_id' => $payment->id,
                'version_number' => 1,
                'file_path' => $validated['proof_file_path'],
                'uploaded_by' => $registration->parent_name,
                'note' => $validated['note'] ?? 'Unggahan bukti pembayaran via halaman publik.',
            ]);

            return $payment->load('uploadLogs');
        });

        return response()->json([
            'success' => true,
            'message' => 'Bukti pembayaran berhasil dikirim dan menunggu verifikasi admin.',
            'data' => $payment,
        ], 201);
    }
}
