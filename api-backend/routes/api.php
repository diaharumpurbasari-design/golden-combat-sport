<?php

use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\FreeTrialController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PublicStatusController;
use App\Http\Controllers\Api\RegistrationController;
use App\Http\Controllers\Api\SettingController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Golden Combat Sport (GCS) - REST API Routes
|--------------------------------------------------------------------------
| Selaras dengan Pertemuan 5-11 & Modul Praktikum REST API Laravel 13:
| Eloquent Relationship, CRUD + Form Request, Role Middleware, Rate Limiting,
| dan REST API JSON Resource untuk React Frontend.
*/

Route::prefix('gcs')->middleware(['throttle:60,1'])->group(function () {
    // --- Endpoint Publik (Website Publik & Login) ---
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::get('/settings', [SettingController::class, 'index']);
    Route::get('/public/stats', [SettingController::class, 'publicStats']);
    Route::get('/public/status/{code}', [PublicStatusController::class, 'checkByCode']);
    Route::post('/public/upload-proof', [PublicStatusController::class, 'uploadProof']);
    Route::post('/registrations', [RegistrationController::class, 'store']);
    Route::post('/free-trials', [FreeTrialController::class, 'store']);
    Route::post('/payments', [PaymentController::class, 'store']);
    Route::post('/payments/{id}/reupload', [PaymentController::class, 'reupload']);

    // --- Endpoint Terproteksi untuk Admin & Super Admin ---
    Route::middleware(['role:super_admin,admin'])->group(function () {
        Route::get('/registrations/lookup', [RegistrationController::class, 'searchLookup']);
        Route::get('/registrations/expiring-soon', [RegistrationController::class, 'expiringSoon']);
        Route::get('/registrations', [RegistrationController::class, 'index']);
        Route::get('/registrations/{id}', [RegistrationController::class, 'show']);
        Route::put('/registrations/{id}', [RegistrationController::class, 'update']);
        Route::patch('/registrations/{id}', [RegistrationController::class, 'update']);
        Route::delete('/registrations/{id}', [RegistrationController::class, 'destroy']);
        Route::post('/registrations/{id}/restore', [RegistrationController::class, 'restore']);

        Route::get('/free-trials', [FreeTrialController::class, 'index']);
        Route::get('/free-trials/{id}', [FreeTrialController::class, 'show']);
        Route::put('/free-trials/{id}', [FreeTrialController::class, 'update']);
        Route::patch('/free-trials/{id}', [FreeTrialController::class, 'update']);

        Route::get('/payments', [PaymentController::class, 'index']);
        Route::get('/payments/{id}', [PaymentController::class, 'show']);
        Route::post('/payments/{id}/approve', [PaymentController::class, 'approve']);
        Route::post('/payments/{id}/request-reupload', [PaymentController::class, 'requestReupload']);
    });

    // --- Endpoint Khusus Super Admin ---
    Route::middleware(['role:super_admin'])->group(function () {
        Route::post('/admins/{id}/reset-password', [AuthController::class, 'resetPassword']);
        Route::post('/settings/branches', [SettingController::class, 'addBranch']);
        Route::post('/settings/channels/{id?}', [SettingController::class, 'updateChannel']);
        Route::post('/settings/tariff', [SettingController::class, 'updateTariff']);
        Route::get('/activity-logs', [ActivityLogController::class, 'index']);
    });
});
