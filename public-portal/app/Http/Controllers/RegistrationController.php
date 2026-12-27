<?php

namespace App\Http\Controllers;

use App\Helpers\Gcs;
use App\Http\Requests\StorePendaftaranRequest;
use App\Models\Jadwal;
use App\Models\Paket;
use App\Models\Pendaftar;
use App\Models\Program;
use App\Services\Pendaftaran;
use Illuminate\Http\Request;

class RegistrationController extends Controller
{
    public function create(Request $request)
    {
        $isTrial = $request->query('type') === 'trial';
        $programs = Program::urut()->get();

        $programDipilih = $programs->firstWhere('slug', $request->query('program'));
        if (! $programDipilih || ! $programDipilih->isAktif()) {
            $programDipilih = $programs->firstWhere('status', 'aktif');
        }

        $paketList = Paket::aktif()->bulanan()->get();
        $paketDipilih = $paketList->firstWhere('kode', $request->query('paket')) ?? $paketList->first();

        return view('public.register', [
            'isTrial' => $isTrial,
            'programs' => $programs,
            'programDipilih' => $programDipilih,
            'paketList' => $paketList,
            'paketDipilih' => $paketDipilih,
            'jadwalList' => Jadwal::aktif()->withCount('reservasi')->get(),
            'provinsiList' => Gcs::PROVINSI,
            'registrasi' => Paket::where('kode', 'REGISTRASI')->first(),
        ]);
    }

    public function store(StorePendaftaranRequest $request)
    {
        $data = $request->validated();
        $isTrial = $data['tipe'] === 'free_trial';

        $paket = $isTrial ? null : Paket::aktif()->bulanan()->where('kode', $data['paket'])->firstOrFail();
        // Identitas sesi berasal dari Laravel. Data pribadi saja tidak cukup untuk membuka hasil lama.
        $pengajuan = hash('sha256', $request->session()->getId().'|'.json_encode($data, JSON_THROW_ON_ERROR));
        unset($data['paket'], $data['setuju']);
        $pendaftar = Pendaftaran::daftar($data + [
            'paket_id' => $paket?->id,
            'status' => $isTrial ? 'Menunggu Review' : 'Menunggu Pembayaran',
        ], $pengajuan);

        return redirect()->route('register.success', $pendaftar->token)->with('pendaftaran_selesai', $pendaftar->id);
    }

    public function success(Pendaftar $pendaftar)
    {
        $pendaftar->load(['program', 'paket', 'sesiLatihan', 'invoice']);

        $teks = "Halo admin Golden Combat Sports, saya sudah mendaftar dengan nomor registrasi {$pendaftar->no_registrasi} "
            . "atas nama {$pendaftar->nama_lengkap}. Mohon konfirmasinya.";

        return view('public.register-success', [
            'pendaftar' => $pendaftar,
            'waLink' => Gcs::waLink(null, $teks),
        ]);
    }
}
