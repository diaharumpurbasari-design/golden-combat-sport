<?php

namespace App\Http\Controllers\Admin;

use App\Helpers\Gcs;
use App\Http\Controllers\Controller;
use App\Models\Jadwal;
use App\Models\Paket;
use App\Models\Pendaftar;
use App\Models\Program;
use App\Services\Pendaftaran;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PendaftarController extends Controller
{
    /** Search, filter, sorting, pagination (Pertemuan 6). */
    public function index(Request $request)
    {
        $urutanBoleh = [
            'terbaru'  => ['created_at', 'desc'],
            'terlama'  => ['created_at', 'asc'],
            'nama_az'  => ['nama_lengkap', 'asc'],
            'nama_za'  => ['nama_lengkap', 'desc'],
        ];
        $urut = $request->query('urut', 'terbaru');
        [$kolom, $arah] = $urutanBoleh[$urut] ?? $urutanBoleh['terbaru'];

        $query = Pendaftar::with(['program', 'paket', 'jadwal']);

        if ($request->boolean('arsip')) {
            $query->onlyTrashed();
        }

        $query->cari((string) $request->query('cari', ''))
            ->when($request->query('status'), fn ($q, $v) => $q->where('status', $v))
            ->when($request->query('tipe'), fn ($q, $v) => $q->where('tipe', $v))
            ->when($request->query('program_id'), fn ($q, $v) => $q->where('program_id', $v))
            ->when($request->query('paket_id'), fn ($q, $v) => $q->where('paket_id', $v))
            ->orderBy($kolom, $arah);

        return view('admin.pendaftar.index', [
            'pendaftar'  => $query->paginate(10)->withQueryString(),
            'statusList' => array_unique([...Gcs::STATUS_PENDAFTAR, ...Gcs::STATUS_TRIAL, 'Draft']),
            'programs'   => Program::urut()->get(),
            'paketList'  => Paket::bulanan()->get(),
            'urutList'   => ['terbaru' => 'Terbaru', 'terlama' => 'Terlama', 'nama_az' => 'Nama A–Z', 'nama_za' => 'Nama Z–A'],
        ]);
    }

    public function show(Pendaftar $pendaftar)
    {
        $pendaftar->load(['program', 'paket', 'jadwal', 'invoice', 'pembayaran.pengonfirmasi', 'logAktivitas.user']);

        $teks = "Halo {$pendaftar->nama_ortu}, kami dari Golden Combat Sports terkait pendaftaran "
            . "{$pendaftar->nama_lengkap} ({$pendaftar->no_registrasi}).";

        return view('admin.pendaftar.show', [
            'pendaftar'  => $pendaftar,
            'statusList' => $this->statusList($pendaftar),
            'jadwalList' => Jadwal::aktif()->withCount('reservasi')->get(),
            'waLink'     => Gcs::waLink($pendaftar->whatsapp, $teks),
        ]);
    }

    private function statusList(Pendaftar $pendaftar): array
    {
        return $pendaftar->is_trial ? Gcs::STATUS_TRIAL : [...Gcs::STATUS_PENDAFTAR, 'Draft'];
    }

    public function update(Request $request, Pendaftar $pendaftar)
    {
        $data = $request->validate([
            'status'        => ['required', Rule::in($this->statusList($pendaftar))],
            'jadwal_id' => ['nullable', 'integer', Rule::exists('jadwal', 'id')->where('is_active', true)],
            'catatan_admin' => ['nullable', 'string', 'max:2000'],
        ], [
            'status.required' => 'Status wajib dipilih.',
            'status.in'       => 'Status tidak valid.',
            'catatan_admin.max' => 'Catatan maksimal 2000 karakter.',
        ]);

        Pendaftaran::ubah($pendaftar->id, $data);

        return back()->with('success', 'Data pendaftar berhasil diperbarui.');
    }

    /** Soft delete: data diarsipkan, bisa dipulihkan. */
    public function destroy(Pendaftar $pendaftar)
    {
        Pendaftaran::ubah($pendaftar->id, [], true);

        return redirect()->route('admin.pendaftar.index')->with('success', 'Pendaftar dipindahkan ke arsip.');
    }

    public function restore(Pendaftar $pendaftar)
    {
        Pendaftaran::ubah($pendaftar->id, [], false);

        return redirect()->route('admin.pendaftar.show', $pendaftar)->with('success', 'Pendaftar berhasil dipulihkan.');
    }
}
