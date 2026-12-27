<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pembayaran', function (Blueprint $table) {
            // Durasi iuran yang dibayar (1/3/6/12 bulan) dan potongan beasiswa.
            // Sebelumnya hanya hidup di localStorage admin, jadi hilang setelah sinkron.
            $table->unsignedTinyInteger('durasi_bulan')->default(1)->after('jumlah');
            $table->unsignedInteger('diskon')->default(0)->after('durasi_bulan');
        });
    }

    public function down(): void
    {
        Schema::table('pembayaran', function (Blueprint $table) {
            $table->dropColumn(['durasi_bulan', 'diskon']);
        });
    }
};
