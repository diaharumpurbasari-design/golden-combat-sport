<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    /**
     * Format JSON standar untuk transaksi pembayaran dan riwayat unggah bukti.
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'transaction_number' => $this->transaction_number,
            'method' => $this->method,
            'amount' => (float) $this->amount,
            'payment_date' => $this->payment_date,
            'status' => $this->status,
            'reupload_count' => $this->reupload_count,
            'reupload_deadline' => $this->reupload_deadline,
            'rejection_reason' => $this->rejection_reason,
            'verification_notes' => $this->verification_notes,
            'verified_at' => $this->verified_at,
            'invoice' => $this->whenLoaded('invoice'),
            'payment_account' => $this->whenLoaded('paymentAccount'),
            'upload_logs' => $this->whenLoaded('uploadLogs'),
            'verifier' => $this->whenLoaded('verifier'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
