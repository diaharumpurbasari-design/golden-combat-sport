<?php

namespace App\Http\Controllers;

use App\Models\Pembayaran;
use App\Models\Pendaftar;
use App\Models\PengaturanPembayaran;

class InvoiceController extends Controller
{
    public function show(Pendaftar $pendaftar)
    {
        $invoice = $pendaftar->invoice()->latest('id')->firstOrFail();
        $latestPay = $invoice->pembayaran()->whereIn('status', ['Menunggu Konfirmasi', 'Terkonfirmasi'])->latest('id')->first();
        $pengaturan = PengaturanPembayaran::saatIni();

        return view('public.invoice', compact('pendaftar', 'invoice', 'latestPay', 'pengaturan') + ['dibagikan' => false]);
    }

    public function struk(Pembayaran $pembayaran)
    {
        abort_unless($pembayaran->strukTersedia(), 404);

        return response()->view('public.invoice', [
            'pendaftar' => $pembayaran->pendaftar,
            'invoice' => $pembayaran->invoice,
            'latestPay' => $pembayaran,
            'pengaturan' => PengaturanPembayaran::saatIni(),
            'dibagikan' => true,
        ])->header('Cache-Control', 'private, no-store')->header('Referrer-Policy', 'no-referrer');
    }
}
