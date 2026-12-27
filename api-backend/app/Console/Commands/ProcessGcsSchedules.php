<?php

namespace App\Console\Commands;

use App\Models\ActivityLog;
use App\Models\FreeTrial;
use App\Models\Payment;
use App\Models\Registration;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ProcessGcsSchedules extends Command
{
    /**
     * Nama perintah Artisan untuk dijalankan oleh Laravel Scheduler / Cron Job.
     */
    protected $signature = 'gcs:process-schedules';

    /**
     * Deskripsi perintah.
     */
    protected $description = 'Proses otomatis periode Free Trial, batas unggah ulang 1x24 jam, dan kedaluwarsa pendaftaran GCS.';

    public function handle(): int
    {
        $today = now()->toDateString();
        $now = now();

        DB::transaction(function () use ($today, $now) {
            // 1. Free Trial: terjadwal -> sedang_berjalan saat periode dimulai
            $startedCount = FreeTrial::where('status', 'terjadwal')
                ->whereDate('trial_period_start', '<=', $today)
                ->whereDate('trial_period_end', '>=', $today)
                ->update(['status' => 'sedang_berjalan']);

            // 2. Free Trial: selesai saat periode berakhir -> catat promo_sent_at & log WhatsApp
            $finishedTrials = FreeTrial::whereIn('status', ['terjadwal', 'sedang_berjalan'])
                ->whereDate('trial_period_end', '<', $today)
                ->get();

            foreach ($finishedTrials as $trial) {
                $trial->update([
                    'status' => 'selesai',
                    'promo_sent_at' => $trial->promo_sent_at ?? $now,
                ]);

                ActivityLog::create([
                    'admin_id' => null,
                    'admin_name' => 'Sistem (Cron Job)',
                    'action_type' => 'CRON_PROMO_TRIAL',
                    'reference_number' => $trial->trial_code,
                    'summary' => "Periode Free Trial {$trial->child_name} ({$trial->trial_code}) selesai; penawaran paket resmi siap dikirim ke {$trial->whatsapp}.",
                    'result_status' => 'berhasil',
                ]);
            }

            // 3. Pembayaran: batas unggah ulang 1x24 jam habis -> kedaluwarsa
            $expiredPayments = Payment::where('status', 'perlu_perbaikan')
                ->whereNotNull('reupload_deadline')
                ->where('reupload_deadline', '<', $now)
                ->get();

            foreach ($expiredPayments as $payment) {
                $payment->update(['status' => 'kedaluwarsa']);

                ActivityLog::create([
                    'admin_id' => null,
                    'admin_name' => 'Sistem (Cron Job)',
                    'action_type' => 'CRON_EXPIRE_PAYMENT',
                    'reference_number' => $payment->transaction_number,
                    'summary' => "Transaksi {$payment->transaction_number} kedaluwarsa karena melewati batas unggah ulang 1x24 jam.",
                    'result_status' => 'berhasil',
                ]);
            }

            // 4. Pendaftaran & Tagihan: melewati due_date tanpa pembayaran aktif -> kedaluwarsa
            $expiredRegistrations = Registration::where('status', 'menunggu_pembayaran')
                ->whereHas('invoice', function ($query) use ($now) {
                    $query->where('status', 'belum_lunas')
                        ->whereNotNull('due_date')
                        ->where('due_date', '<', $now)
                        ->whereDoesntHave('payments', function ($pay) {
                            $pay->whereIn('status', ['menunggu_verifikasi', 'terkonfirmasi']);
                        });
                })
                ->get();

            foreach ($expiredRegistrations as $registration) {
                $registration->update(['status' => 'kedaluwarsa']);

                ActivityLog::create([
                    'admin_id' => null,
                    'admin_name' => 'Sistem (Cron Job)',
                    'action_type' => 'CRON_EXPIRE_REGISTRATION',
                    'reference_number' => $registration->registration_number,
                    'summary' => "Pendaftaran {$registration->child_name} ({$registration->registration_number}) kedaluwarsa karena melewati batas pembayaran.",
                    'result_status' => 'berhasil',
                ]);
            }

            // 5. Pengingat Harian: siswa aktif yang akan habis masa berlakunya dalam 7 hari ke depan
            $nextWeek = now()->addDays(7)->toDateString();
            $expiringSoon = Registration::where('status', 'aktif')
                ->whereNotNull('active_until')
                ->whereBetween('active_until', [$today, $nextWeek])
                ->get();

            foreach ($expiringSoon as $student) {
                $alreadyLogged = ActivityLog::where('action_type', 'CRON_EXPIRING_SOON_7_DAYS')
                    ->where('reference_number', $student->registration_number)
                    ->whereDate('created_at', $today)
                    ->exists();

                if (! $alreadyLogged) {
                    ActivityLog::create([
                        'admin_id' => null,
                        'admin_name' => 'Sistem (Cron Job)',
                        'action_type' => 'CRON_EXPIRING_SOON_7_DAYS',
                        'reference_number' => $student->registration_number,
                        'summary' => "Pengingat 7 hari: masa aktif {$student->child_name} ({$student->registration_number}) berakhir pada {$student->active_until?->toDateString()}.",
                        'result_status' => 'berhasil',
                    ]);
                }
            }

            $this->info("Selesai: {$startedCount} trial dimulai, {$finishedTrials->count()} trial selesai, {$expiredPayments->count()} pembayaran kedaluwarsa, {$expiredRegistrations->count()} pendaftaran kedaluwarsa, {$expiringSoon->count()} siswa berakhir <= 7 hari.");
        });

        return self::SUCCESS;
    }
}
