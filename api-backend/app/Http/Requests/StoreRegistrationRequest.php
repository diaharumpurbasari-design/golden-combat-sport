<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreRegistrationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'martial_art_id' => ['required', 'integer', 'exists:martial_arts,id'],
            'package_id' => ['required', 'integer', 'exists:packages,id'],
            'free_trial_id' => ['nullable', 'integer', 'exists:free_trials,id'],
            'child_name' => ['required', 'string', 'max:120'],
            'birth_place' => ['nullable', 'string', 'max:100'],
            'birth_date' => ['required', 'date'],
            'child_gender' => ['required', 'in:Laki-laki,Perempuan'],
            'address' => ['nullable', 'string'],
            'medical_notes' => ['nullable', 'string'],
            'parent_name' => ['required', 'string', 'max:120'],
            'parent_relation' => ['required', 'in:Ayah,Ibu,Wali'],
            'wali_detail' => ['nullable', 'string', 'max:120'],
            'whatsapp' => ['required', 'string', 'max:30'],
            'parent_email' => ['nullable', 'email', 'max:120'],
            'parent_instagram' => ['nullable', 'string', 'max:80'],
            'schedule' => ['required', 'string', 'max:150'],
            'source' => ['nullable', 'in:publik,admin,konversi_trial'],
            'status' => ['nullable', 'in:draft,menunggu_pembayaran'],
            'duration_months' => ['nullable', 'integer', 'min:1', 'max:12'],
            'scholarship_percent' => ['nullable', 'integer', 'min:0', 'max:100'],
            'scholarship_reason' => ['nullable', 'string', 'max:255'],
            'created_by' => ['nullable', 'integer', 'exists:admins,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'martial_art_id.required' => 'Cabang bela diri wajib dipilih.',
            'martial_art_id.exists' => 'Cabang bela diri tidak ditemukan.',
            'package_id.required' => 'Paket latihan wajib dipilih.',
            'package_id.exists' => 'Paket latihan tidak ditemukan.',
            'child_name.required' => 'Nama lengkap anak wajib diisi.',
            'child_name.max' => 'Nama anak maksimal 120 karakter.',
            'birth_date.required' => 'Tanggal lahir anak wajib diisi.',
            'birth_date.date' => 'Format tanggal lahir tidak valid.',
            'child_gender.required' => 'Jenis kelamin anak wajib dipilih.',
            'child_gender.in' => 'Jenis kelamin harus Laki-laki atau Perempuan.',
            'parent_name.required' => 'Nama orang tua atau wali wajib diisi.',
            'parent_relation.required' => 'Hubungan orang tua/wali wajib dipilih.',
            'whatsapp.required' => 'Nomor WhatsApp aktif wajib diisi.',
            'parent_email.email' => 'Format email orang tua tidak valid.',
            'schedule.required' => 'Jadwal latihan wajib dipilih.',
        ];
    }
}
