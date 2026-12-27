<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreFreeTrialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'martial_art_id' => ['required', 'integer', 'exists:martial_arts,id'],
            'child_name' => ['required', 'string', 'max:120'],
            'birth_date' => ['required', 'date'],
            'child_gender' => ['required', 'in:Laki-laki,Perempuan'],
            'parent_name' => ['required', 'string', 'max:120'],
            'parent_relation' => ['required', 'in:Ayah,Ibu,Wali'],
            'wali_detail' => ['nullable', 'string', 'max:120'],
            'whatsapp' => ['required', 'string', 'max:30'],
            'trial_period_start' => ['required', 'date'],
            'trial_period_end' => ['required', 'date', 'after_or_equal:trial_period_start'],
            'max_sessions' => ['nullable', 'integer', 'min:1', 'max:3'],
            'source' => ['nullable', 'in:publik,admin'],
        ];
    }

    public function messages(): array
    {
        return [
            'martial_art_id.required' => 'Cabang bela diri wajib dipilih.',
            'child_name.required' => 'Nama anak wajib diisi.',
            'birth_date.required' => 'Tanggal lahir anak wajib diisi.',
            'child_gender.required' => 'Jenis kelamin wajib dipilih.',
            'parent_name.required' => 'Nama orang tua/wali wajib diisi.',
            'parent_relation.required' => 'Hubungan orang tua/wali wajib dipilih.',
            'whatsapp.required' => 'Nomor WhatsApp wajib diisi.',
            'trial_period_start.required' => 'Tanggal mulai periode trial wajib diisi.',
            'trial_period_end.required' => 'Tanggal selesai periode trial wajib diisi.',
            'trial_period_end.after_or_equal' => 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
            'max_sessions.max' => 'Free Trial maksimal 3x pertemuan dalam 1 minggu.',
        ];
    }
}
