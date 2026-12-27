<?php

use App\Http\Controllers\Api\AdminBridgeController;
use App\Http\Middleware\AdminApiTokenMiddleware;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')->middleware('throttle:120,1')->group(function () {
    Route::post('/login', [AdminBridgeController::class, 'login']);

    Route::middleware(AdminApiTokenMiddleware::class)->group(function () {
        Route::post('/logout', [AdminBridgeController::class, 'logout']);
        Route::get('/bootstrap', [AdminBridgeController::class, 'bootstrap']);

        Route::post('/registrations', [AdminBridgeController::class, 'storeRegistration']);
        Route::post('/registrations/import', [AdminBridgeController::class, 'importRegistrations']);
        Route::put('/registrations/{id}', [AdminBridgeController::class, 'updateRegistration'])->whereNumber('id');

        Route::post('/free-trials', [AdminBridgeController::class, 'storeFreeTrial']);
        Route::put('/free-trials/{id}', [AdminBridgeController::class, 'updateFreeTrial'])->whereNumber('id');

        Route::post('/payments', [AdminBridgeController::class, 'storePayment']);
        Route::post('/payments/{id}/approve', [AdminBridgeController::class, 'approvePayment'])->whereNumber('id');
        Route::post('/payments/{id}/reupload', [AdminBridgeController::class, 'requestReupload'])->whereNumber('id');
        Route::put('/payments/{id}/note', [AdminBridgeController::class, 'updatePaymentNote'])->whereNumber('id');

        Route::post('/users', [AdminBridgeController::class, 'upsertUser']);
        Route::patch('/users/{id}/toggle', [AdminBridgeController::class, 'toggleUser'])->whereNumber('id');
        Route::delete('/users/{id}', [AdminBridgeController::class, 'deleteUser'])->whereNumber('id');
        Route::post('/users/{id}/reset-password', [AdminBridgeController::class, 'resetUserPassword'])->whereNumber('id');

        Route::put('/settings', [AdminBridgeController::class, 'updateSettings']);
    });
});
