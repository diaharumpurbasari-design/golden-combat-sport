<?php

namespace App\Http\Controllers;

use App\Models\Pendaftar;
use App\Models\PengaturanPembayaran;
use App\Services\TransaksiPembayaran;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PembayaranController extends Controller
{
    public function show(Pendaftar $pendaftar)
    {
        abort_if($pendaftar->is_trial, 404);

        $pendaftar->load(['program', 'paket', 'invoice', 'pembayaran']);

        return view('public.pembayaran', [
            'pendaftar' => $pendaftar,
            'invoice' => $pendaftar->invoice->sortByDesc('id')->first(),
            'pengaturan' => PengaturanPembayaran::saatIni(),
        ]);
    }

    public function store(Request $request, Pendaftar $pendaftar)
    {
        abort_if($pendaftar->is_trial, 404);

        $aktif = PengaturanPembayaran::saatIni()->metodeAktif();
        $data = $request->validate([
            'invoice_id' => ['required', 'integer'],
            'total_invoice' => ['sometimes', 'integer', 'min:0'],
            'metode' => ['required', Rule::in($aktif)],
            'bukti'  => ['required_if:metode,transfer', 'nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
        ], [
            'metode.required'     => 'Pilih metode pembayaran.',
            'metode.in'           => 'Metode pembayaran ini sudah tidak tersedia. Pilih metode yang masih aktif.',
            'bukti.required_if'   => 'Unggah bukti transfer.',
            'bukti.mimes'         => 'Bukti harus berupa JPG, PNG, atau PDF.',
            'bukti.max'           => 'Ukuran bukti maksimal 5 MB.',
        ]);

        if ($data['metode'] === 'tunai') {
            unset($data['bukti']);
        }
        TransaksiPembayaran::catat($pendaftar->id, $data);

        $pesan = $data['metode'] === 'transfer'
            ? 'Bukti transfer berhasil dikirim. Admin akan memverifikasi pembayaran Anda.'
            : 'Pilihan bayar tunai tercatat. Silakan bayar di lokasi latihan, admin akan mengonfirmasi.';

        return redirect()->route('pembayaran.show', $pendaftar->token)->with('success', $pesan);
    }
}
