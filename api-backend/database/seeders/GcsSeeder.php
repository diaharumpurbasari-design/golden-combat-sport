<?php

namespace Database\Seeders;

use App\Models\Admin;
use App\Models\MartialArt;
use App\Models\Package;
use App\Models\PaymentAccount;
use App\Models\RegistrationTariff;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class GcsSeeder extends Seeder
{
    /**
     * Seed data master awal Golden Combat Sport (GCS).
     */
    public function run(): void
    {
        // 1. Akun Admin & Super Admin (hanya 2 role)
        Admin::updateOrCreate(
            ['email' => 'raka@gcs.id'],
            [
                'staff_code' => 'ADM-001',
                'name' => 'Raka Pratama',
                'password' => Hash::make('AdminGCS2026!'),
                'role' => 'super_admin',
                'is_active' => true,
            ]
        );

        Admin::updateOrCreate(
            ['email' => 'nadia@gcs.id'],
            [
                'staff_code' => 'ADM-002',
                'name' => 'Nadia Putri',
                'password' => Hash::make('StaffGCS2026!'),
                'role' => 'admin',
                'is_active' => true,
            ]
        );

        // 2. Cabang Bela Diri
        $pencakSilat = MartialArt::updateOrCreate(
            ['name' => 'Pencak Silat'],
            ['is_active' => true]
        );

        // 3. Paket Latihan Resmi
        Package::updateOrCreate(
            ['code' => 'PKT-1'],
            [
                'martial_art_id' => $pencakSilat->id,
                'name' => 'Paket 1',
                'frequency_label' => '1x / minggu (4x / bulan)',
                'sessions_per_week' => 1,
                'monthly_fee' => 150000.00,
                'schedule_options' => json_encode([
                    'Kamis (Sore, 16.30-18.00 WIB)',
                    'Sabtu (Pagi, 08.00-09.30 WIB)',
                ]),
                'is_active' => true,
            ]
        );

        Package::updateOrCreate(
            ['code' => 'PKT-2'],
            [
                'martial_art_id' => $pencakSilat->id,
                'name' => 'Paket 2',
                'frequency_label' => '2x / minggu (8x / bulan)',
                'sessions_per_week' => 2,
                'monthly_fee' => 250000.00,
                'schedule_options' => json_encode([
                    'Kamis (Sore, 16.30-18.00 WIB) & Sabtu (Pagi, 08.00-09.30 WIB)',
                ]),
                'is_active' => true,
            ]
        );

        // 4. Tarif Registrasi Awal
        RegistrationTariff::updateOrCreate(
            ['name' => 'Biaya Registrasi Awal Member Baru'],
            [
                'amount' => 150000.00,
                'effective_date' => '2026-01-01',
                'is_active' => true,
                'notes' => 'Biaya registrasi standar satu kali untuk siswa baru.',
            ]
        );

        // 5. Rekening & Kanal Pembayaran
        PaymentAccount::updateOrCreate(
            ['account_number' => '1234567890'],
            [
                'method_type' => 'transfer',
                'bank_name' => 'BCA',
                'account_holder' => 'Golden Combat Sport',
                'instructions' => 'Transfer sesuai nominal tagihan dan unggah foto bukti transfer yang jelas.',
                'is_primary' => true,
                'is_active' => true,
            ]
        );

        PaymentAccount::updateOrCreate(
            ['method_type' => 'tunai', 'bank_name' => 'Kas Lokasi Latihan'],
            [
                'account_number' => 'TUNAI-LOKASI',
                'account_holder' => 'Admin Golden Combat Sport',
                'instructions' => 'Pembayaran tunai langsung di lokasi latihan; admin wajib mengunggah foto bukti kuitansi/penerimaan tunai.',
                'is_primary' => false,
                'is_active' => true,
            ]
        );
    }
}
