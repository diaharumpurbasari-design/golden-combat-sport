<?php

use App\Http\Controllers\Admin\BuktiPembayaranController;
use App\Http\Controllers\Api\AdminBridgeController;
use App\Http\Middleware\AdminApiTokenMiddleware;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')->middleware('throttle:120,1,api-admin')->group(function () {
    Route::post('/login', [AdminBridgeController::class, 'login'])->middleware('throttle:10,1,api-admin-login');

    Route::middleware([AdminApiTokenMiddleware::class, 'role:admin,karyawan'])->group(function () {
        Route::post('/logout', [AdminBridgeController::class, 'logout']);
        Route::get('/bootstrap', [AdminBridgeController::class, 'bootstrap']);

        Route::post('/registrations', [AdminBridgeController::class, 'storeRegistration']);
        Route::post('/registrations/import', [AdminBridgeController::class, 'importRegistrations']);
        Route::put('/registrations/{id}', [AdminBridgeController::class, 'updateRegistration'])->whereNumber('id');

        Route::post('/free-trials', [AdminBridgeController::class, 'storeFreeTrial']);
        Route::put('/free-trials/{id}', [AdminBridgeController::class, 'updateFreeTrial'])->whereNumber('id');

        Route::post('/payments', [AdminBridgeController::class, 'storePayment']);
        Route::get('/payments/{id}/receipt', [AdminBridgeController::class, 'receiptLink'])->whereNumber('id');
        Route::get('/payments/{pembayaran}/proof/{lampiran?}', BuktiPembayaranController::class)
            ->whereNumber(['pembayaran', 'lampiran'])->name('api.admin.payments.proof');
        Route::post('/payments/{id}/proof', [AdminBridgeController::class, 'storePaymentProof'])->whereNumber('id');
        Route::post('/payments/{id}/approve', [AdminBridgeController::class, 'approvePayment'])->whereNumber('id');
        Route::post('/payments/{id}/reupload', [AdminBridgeController::class, 'requestReupload'])->whereNumber('id');
        Route::put('/payments/{id}/note', [AdminBridgeController::class, 'updatePaymentNote'])->whereNumber('id');

        Route::middleware('role:admin')->group(function () {
            Route::post('/users', [AdminBridgeController::class, 'upsertUser']);
            Route::patch('/users/{id}/toggle', [AdminBridgeController::class, 'toggleUser'])->whereNumber('id');
            Route::delete('/users/{id}', [AdminBridgeController::class, 'deleteUser'])->whereNumber('id');
            Route::post('/users/{id}/reset-password', [AdminBridgeController::class, 'resetUserPassword'])->whereNumber('id');

            Route::put('/settings', [AdminBridgeController::class, 'updateSettings']);
            Route::post('/paket', [AdminBridgeController::class, 'storePaket']);
            Route::put('/paket/{id}', [AdminBridgeController::class, 'updatePaket'])->whereNumber('id');
            Route::delete('/paket/{id}', [AdminBridgeController::class, 'destroyPaket'])->whereNumber('id');
        });
    });
});
