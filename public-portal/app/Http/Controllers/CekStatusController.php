<?php

namespace App\Http\Controllers;

use App\Helpers\Gcs;
use App\Models\Invoice;
use App\Models\LogAktivitas;
use App\Models\Paket;
use App\Models\Pendaftar;
use App\Services\Pendaftaran;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CekStatusController extends Controller
{
    public function index(Request $request)
    {
        $post = $request->isMethod('post');
        $modeForm = $post ? $request->post('mode') : $request->query('mode');
        $modeCari = $modeForm === 'lupa' ? 'lupa' : 'kode';
        // Tautan lama hanya membuka formulir. Jangan teruskan identitas dari URL.
        if (array_intersect(['q', 'wa_last4', 'wa_full', 'tanggal_lahir', 'nama_anak'], $request->query->keys())) {
            return redirect()->route('cek-status', $modeCari === 'lupa' ? ['mode' => 'lupa'] : []);
        }

        $fields = $post ? array_filter($request->post(), 'is_string') : [];
        $q = trim($fields['q'] ?? '');
        $waLast4 = preg_replace('/\D+/', '', $fields['wa_last4'] ?? '');
        $waFull = preg_replace('/\D+/', '', $fields['wa_full'] ?? '');
        $tglLahir = trim($fields['tanggal_lahir'] ?? '');
        $namaAnak = trim($fields['nama_anak'] ?? '');

        $hasil = collect();
        $recovered = collect();
        $mode = null; // 'verified' | 'need_fields'
        $rateLimited = false;
        $submitted = $post && $modeForm !== 'siapkan';

        if ($submitted) {
            $ipKey = 'cek-status-fail:' . $request->ip();
            if (RateLimiter::tooManyAttempts($ipKey, 5)) {
                $rateLimited = true;
            } else {
                if ($modeCari === 'lupa') {
                    if (strlen($waFull) < 9 || $tglLahir === '' || mb_strlen($namaAnak) < 2) {
                        $mode = 'need_fields';
                    } else {
                        $normal = Gcs::nomorWa($waFull);
                        $nomor = [$waFull, $normal];
                        if (str_starts_with($normal, '628')) {
                            $nomor[] = '0' . substr($normal, 2);
                            $nomor[] = substr($normal, 2);
                        }
                        $needleName = mb_strtolower(preg_replace('/\s+/', ' ', $namaAnak));
                        $candidates = Pendaftar::whereIn('whatsapp', $nomor)
                            ->whereDate('tanggal_lahir', $tglLahir)
                            ->latest()
                            ->get();
                        $recovered = $candidates->filter(function ($p) use ($needleName) {
                            $stored = mb_strtolower(preg_replace('/\s+/', ' ', trim((string) $p->nama_lengkap)));
                            return $stored === $needleName;
                        })->values();
                        if ($recovered->isEmpty()) {
                            RateLimiter::hit($ipKey, 600);
                        }
                        $mode = 'verified';
                    }
                } else {
                    $cleanQ = preg_replace('/[^A-Z0-9]/', '', strtoupper($q));
                    if ($cleanQ === '' || $tglLahir === '' || strlen($waLast4) !== 4) {
                        $mode = 'need_fields';
                    } else {
                        $found = Pendaftar::with(['program', 'paket', 'sesiLatihan', 'invoice', 'pembayaran'])
                            ->whereRaw("REPLACE(REPLACE(UPPER(no_registrasi), '-', ''), ' ', '') = ?", [$cleanQ])
                            ->whereDate('tanggal_lahir', $tglLahir)
                            ->get();
                        $hasil = $found->filter(function ($p) use ($waLast4) {
                            $digits = preg_replace('/\D+/', '', (string) $p->whatsapp);
                            return str_ends_with($digits, $waLast4);
                        })->values();
                        if ($hasil->isEmpty()) {
                            RateLimiter::hit($ipKey, 600);
                        }
                        $mode = 'verified';
                    }
                }
            }
        }

        $paketBulanan = Paket::where('tipe', 'bulanan')->where('is_active', true)->orderBy('urutan')->get();

        return view('public.cek-status', [
            'modeCari'      => $modeCari,
            'q'             => $q,
            'wa_last4'      => $waLast4,
            'wa_full'       => $waFull,
            'tanggal_lahir' => $tglLahir,
            'nama_anak'     => $namaAnak,
            'hasil'         => $hasil,
            'recovered'     => $recovered,
            'mode'          => $mode,
            'submitted'     => $submitted,
            'rateLimited'   => $rateLimited,
            'paketBulanan'  => $paketBulanan,
        ]);
    }

    public function perpanjang(Request $request)
    {
        $data = $request->validate([
            'token'        => ['required', 'string', 'exists:pendaftar,token'],
            'paket_id'     => ['required', 'integer', 'exists:paket,id'],
            'durasi_bulan' => ['required', 'integer', Rule::in([1, 3, 6, 12])],
        ]);

        return DB::transaction(function () use ($data) {
            $p = Pendaftar::where('token', $data['token'])->lockForUpdate()->firstOrFail();
            abort_if($p->is_trial, 403, 'Peserta Coba Gratis silakan daftar sebagai anggota penuh.');
            $terakhir = $p->invoice()->latest('id')->lockForUpdate()->first();
            if (($terakhir && $terakhir->status !== 'Lunas') || $p->pembayaran()->where('status', 'Menunggu Konfirmasi')->exists()) {
                return redirect()->route('pembayaran.show', $p->token)
                    ->with('error', 'Masih ada tagihan yang belum selesai. Periksa tagihan ini sebelum memperpanjang.');
            }
            $paket = Paket::aktif()->bulanan()->find($data['paket_id']);
            if ($p->status !== 'Aktif' || ! $paket) {
                throw ValidationException::withMessages(['paket_id' => 'Perpanjangan hanya tersedia untuk anggota dan paket bulanan yang aktif.']);
            }
            $p->paket_id = $paket->id;
            Pendaftaran::simpan($p);
            $durasi = (int) $data['durasi_bulan'];
            $invoice = Invoice::terbitkan($p, Invoice::rincian($paket, $durasi, true));
            LogAktivitas::catat('perpanjangan_paket',
                "Orang tua {$p->nama_ortu} membuat tagihan perpanjangan {$durasi} bulan ({$invoice->no_invoice})", $p->id);

            return redirect()->route('pembayaran.show', $p->token)
                ->with('success', "Tagihan perpanjangan {$durasi} bulan ({$invoice->no_invoice}) berhasil dibuat. Silakan lanjutkan pembayaran.");
        }, 3);
    }
}
