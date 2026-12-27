<?php

use Illuminate\Support\Facades\Schedule;

/*
|--------------------------------------------------------------------------
| Golden Combat Sport (GCS) - Scheduled Cron Jobs (Laravel 11/12/13)
|--------------------------------------------------------------------------
| Menjalankan pengecekan otomatis:
| 1. Perubahan status Free Trial (terjadwal -> sedang_berjalan -> selesai)
|    dan penandaan kirim penawaran WhatsApp otomatis.
| 2. Pembayaran yang melewati batas unggah ulang 1x24 jam -> kedaluwarsa.
| 3. Pendaftaran yang melewati jatuh tempo tagihan -> kedaluwarsa.
*/

Schedule::command('gcs:process-schedules')->hourly();
