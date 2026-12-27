<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pengaturan_pembayaran', function (Blueprint $table) {
            // Biaya registrasi awal dipindah dari localStorage admin ke database.
            $table->unsignedInteger('biaya_registrasi')->default(150000)->after('atas_nama');
        });
    }

    public function down(): void
    {
        Schema::table('pengaturan_pembayaran', function (Blueprint $table) {
            $table->dropColumn('biaya_registrasi');
        });
    }
};
