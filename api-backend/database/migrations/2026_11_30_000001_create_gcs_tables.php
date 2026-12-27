<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('admins', function (Blueprint $table) {
            $table->id();
            $table->string('staff_code', 30)->unique();
            $table->string('name', 100);
            $table->string('email', 150)->unique();
            $table->string('password');
            $table->enum('role', ['super_admin', 'admin'])->default('admin');
            $table->boolean('is_active')->default(true);
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::create('martial_arts', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80)->unique();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('packages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('martial_art_id')->constrained('martial_arts');
            $table->string('code', 20)->unique();
            $table->string('name', 100);
            $table->string('frequency_label', 60);
            $table->unsignedTinyInteger('sessions_per_week')->default(1);
            $table->decimal('monthly_fee', 12, 2);
            $table->string('schedule_options');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('registration_tariffs', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->decimal('amount', 12, 2);
            $table->date('effective_date');
            $table->boolean('is_active')->default(true);
            $table->string('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('payment_accounts', function (Blueprint $table) {
            $table->id();
            $table->enum('method_type', ['tunai', 'transfer', 'gateway'])->default('transfer');
            $table->string('bank_name', 60);
            $table->string('account_number', 60)->nullable();
            $table->string('account_holder', 100)->nullable();
            $table->text('instructions')->nullable();
            $table->boolean('is_primary')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('free_trials', function (Blueprint $table) {
            $table->id();
            $table->string('trial_code', 30)->unique();
            $table->foreignId('martial_art_id')->constrained('martial_arts');
            $table->string('child_name', 100);
            $table->date('birth_date')->nullable();
            $table->enum('child_gender', ['Laki-laki', 'Perempuan']);
            $table->string('parent_name', 100);
            $table->enum('parent_relation', ['Ayah', 'Ibu', 'Wali'])->default('Ibu');
            $table->string('wali_detail', 100)->nullable();
            $table->string('whatsapp', 25);
            $table->date('trial_period_start');
            $table->date('trial_period_end');
            $table->unsignedTinyInteger('max_sessions')->default(3);
            $table->enum('status', ['menunggu_konfirmasi', 'terkonfirmasi', 'sedang_berjalan', 'selesai', 'dibatalkan'])
                ->default('menunggu_konfirmasi');
            $table->timestamp('promo_sent_at')->nullable();
            $table->enum('source', ['publik', 'admin'])->default('publik');
            $table->timestamps();
        });

        Schema::create('registrations', function (Blueprint $table) {
            $table->id();
            $table->string('registration_number', 30)->unique();
            $table->foreignId('martial_art_id')->constrained('martial_arts');
            $table->foreignId('package_id')->constrained('packages');
            $table->foreignId('free_trial_id')->nullable()->constrained('free_trials')->nullOnDelete();
            $table->string('child_name', 100);
            $table->string('birth_place', 80)->nullable();
            $table->date('birth_date')->nullable();
            $table->enum('child_gender', ['Laki-laki', 'Perempuan']);
            $table->string('address')->nullable();
            $table->string('medical_notes')->nullable();
            $table->string('parent_name', 100);
            $table->enum('parent_relation', ['Ayah', 'Ibu', 'Wali'])->default('Ibu');
            $table->string('wali_detail', 100)->nullable();
            $table->string('whatsapp', 25);
            $table->string('parent_email', 150)->nullable();
            $table->string('parent_instagram', 80)->nullable();
            $table->string('schedule', 120);
            $table->enum('source', ['publik', 'admin', 'konversi_trial'])->default('publik');
            $table->enum('status', ['draft', 'menunggu_pembayaran', 'aktif', 'kedaluwarsa', 'dibatalkan'])
                ->default('menunggu_pembayaran');
            $table->date('active_until')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('admins')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->string('invoice_number', 30)->unique();
            $table->foreignId('registration_id')->constrained('registrations');
            $table->unsignedTinyInteger('duration_months')->default(1);
            $table->decimal('registration_fee', 12, 2)->default(150000);
            $table->decimal('monthly_fee_total', 12, 2);
            $table->unsignedTinyInteger('scholarship_percent')->default(0);
            $table->decimal('scholarship_amount', 12, 2)->default(0);
            $table->string('scholarship_reason')->nullable();
            $table->decimal('total_amount', 12, 2);
            $table->decimal('confirmed_paid', 12, 2)->default(0);
            $table->decimal('remaining_amount', 12, 2);
            $table->enum('status', ['belum_lunas', 'lunas'])->default('belum_lunas');
            $table->dateTime('due_date')->nullable();
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->string('transaction_number', 30)->unique();
            $table->foreignId('invoice_id')->constrained('invoices');
            $table->foreignId('payment_account_id')->nullable()->constrained('payment_accounts')->nullOnDelete();
            $table->enum('method', ['tunai', 'transfer', 'gateway']);
            $table->decimal('amount', 12, 2);
            $table->dateTime('payment_date');
            $table->enum('status', ['menunggu_verifikasi', 'perlu_perbaikan', 'terkonfirmasi', 'kedaluwarsa'])
                ->default('menunggu_verifikasi');
            $table->unsignedTinyInteger('reupload_count')->default(1);
            $table->timestamp('reupload_deadline')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->text('verification_notes')->nullable();
            $table->foreignId('verified_by')->nullable()->constrained('admins')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
        });

        Schema::create('payment_upload_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_id')->constrained('payments')->cascadeOnDelete();
            $table->unsignedTinyInteger('version_number')->default(1);
            $table->string('file_path');
            $table->string('uploaded_by', 100);
            $table->string('note')->nullable();
            $table->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('admin_id')->nullable()->constrained('admins')->nullOnDelete();
            $table->string('admin_name', 100);
            $table->string('action_type', 80);
            $table->string('reference_number', 50)->nullable();
            $table->string('summary');
            $table->text('reason')->nullable();
            $table->enum('result_status', ['berhasil', 'menunggu', 'ditolak'])->default('berhasil');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
        Schema::dropIfExists('payment_upload_logs');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('registrations');
        Schema::dropIfExists('free_trials');
        Schema::dropIfExists('payment_accounts');
        Schema::dropIfExists('registration_tariffs');
        Schema::dropIfExists('packages');
        Schema::dropIfExists('martial_arts');
        Schema::dropIfExists('admins');
    }
};
