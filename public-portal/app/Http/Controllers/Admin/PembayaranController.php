<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Pembayaran;
use App\Models\Pendaftar;
use App\Models\PengaturanPembayaran;
use App\Services\TransaksiPembayaran;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PembayaranController extends Controller
{
    public function index(Request $request)
    {
        $query = Pembayaran::with(['pendaftar', 'pengonfirmasi'])
            ->when($request->query('status'), fn ($q, $v) => $q->where('status', $v))
            ->when($request->query('metode'), fn ($q, $v) => $q->where('metode', $v))
            ->when($request->query('cari'), function ($q, $kata) {
                $q->where(function ($w) use ($kata) {
                    $w->where('no_pembayaran', 'like', "%{$kata}%")
                        ->orWhereHas('pendaftar', fn ($p) => $p->where('nama_lengkap', 'like', "%{$kata}%")
                            ->orWhere('no_registrasi', 'like', "%{$kata}%"));
                });
            })
            ->latest();

        return view('admin.pembayaran.index', [
            'pembayaran' => $query->paginate(10)->withQueryString(),
            'total_terkonfirmasi' => (int) Pembayaran::where('status', 'Terkonfirmasi')->sum('jumlah'),
            'total_menunggu'      => (int) Pembayaran::where('status', 'Menunggu Konfirmasi')->sum('jumlah'),
            'jumlah_menunggu'     => Pembayaran::where('status', 'Menunggu Konfirmasi')->count(),
            'jumlah_tunai'        => Pembayaran::where('metode', 'tunai')->where('status', 'Menunggu Konfirmasi')->count(),
        ]);
    }

    /** Form "Catat Pembayaran" (tunai/transfer yang diterima langsung oleh admin). */
    public function create(Request $request)
    {
        $kandidat = Pendaftar::where('tipe', 'reguler')
            ->whereIn('status', ['Menunggu Pembayaran', 'Aktif'])
            ->whereHas('invoice', fn ($q) => $q->where('status', 'Belum Dibayar'))
            ->whereDoesntHave('pembayaran', fn ($q) => $q->where('status', 'Menunggu Konfirmasi'))
            ->with('invoice')->orderBy('nama_lengkap')->get();

        $terpilih = $kandidat->firstWhere('id', (int) $request->query('pendaftar_id'));

        $metode = PengaturanPembayaran::saatIni()->metodeAktif();

        return view('admin.pembayaran.create', compact('kandidat', 'terpilih', 'metode'));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'pendaftar_id'  => ['required', Rule::exists('pendaftar', 'id')->where('tipe', 'reguler')],
            'invoice_id'    => ['sometimes', 'required', 'integer'],
            'metode'        => ['required', Rule::in(PengaturanPembayaran::saatIni()->metodeAktif())],
            'jumlah'        => ['required', 'integer', 'min:1'],
            'tanggal_bayar' => ['required', 'date'],
            'bukti'         => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
            'catatan'       => ['nullable', 'string', 'max:1000'],
            'diterima'      => ['accepted'],
        ], [
            'pendaftar_id.required' => 'Pilih pendaftar.',
            'metode.in'             => 'Metode pembayaran sudah tidak tersedia.',
            'metode.required'       => 'Pilih metode pembayaran.',
            'jumlah.required'       => 'Jumlah diterima wajib diisi.',
            'jumlah.integer'        => 'Jumlah harus berupa angka.',
            'tanggal_bayar.required' => 'Tanggal pembayaran wajib diisi.',
            'bukti.mimes'           => 'Bukti harus JPG, PNG, atau PDF.',
            'diterima.accepted'     => 'Centang pernyataan bahwa pembayaran telah diterima.',
        ]);

        TransaksiPembayaran::catat($data['pendaftar_id'], $data, langsungLunas: true);

        return redirect()->route('admin.pendaftar.show', $data['pendaftar_id'])
            ->with('success', 'Pembayaran dicatat. Status pendaftar kini Aktif.');
    }

    public function konfirmasi(Pembayaran $pembayaran)
    {
        TransaksiPembayaran::verifikasi($pembayaran, auth()->id());

        return back()->with('success', "Pembayaran {$pembayaran->no_pembayaran} dikonfirmasi. Pendaftar menjadi Aktif.");
    }

    public function tolak(Request $request, Pembayaran $pembayaran)
    {
        $data = $request->validate([
            'catatan' => ['required', 'string', 'max:500'],
        ], ['catatan.required' => 'Isi alasan penolakan.']);

        TransaksiPembayaran::verifikasi($pembayaran, auth()->id(), $data['catatan']);

        return back()->with('success', 'Pembayaran ditolak. Pendaftar diminta mengirim ulang.');
    }
}
