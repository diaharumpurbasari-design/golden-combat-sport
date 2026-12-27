<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'invoice_id' => ['required', 'integer', 'exists:invoices,id'],
            'payment_account_id' => ['nullable', 'integer', 'exists:payment_accounts,id'],
            'method' => ['required', 'in:transfer,tunai'],
            'amount' => ['required', 'numeric', 'min:1'],
            'payment_date' => ['required', 'date'],
            'proof_file_path' => ['required', 'string', 'max:255'],
            'uploaded_by' => ['nullable', 'string', 'max:100'],
            'note' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function messages(): array
    {
        return [
            'invoice_id.required' => 'Nomor tagihan (invoice) wajib dipilih.',
            'invoice_id.exists' => 'Tagihan tidak ditemukan.',
            'method.required' => 'Metode pembayaran wajib dipilih.',
            'method.in' => 'Metode pembayaran harus transfer atau tunai (manual).',
            'amount.required' => 'Nominal pembayaran wajib diisi.',
            'amount.min' => 'Nominal pembayaran minimal Rp 1.',
            'payment_date.required' => 'Tanggal pembayaran wajib diisi.',
            'proof_file_path.required' => 'Bukti pembayaran wajib diunggah (termasuk pembayaran tunai).',
        ];
    }
}
