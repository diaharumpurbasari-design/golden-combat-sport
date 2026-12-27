<?php

namespace App\Http\Controllers\Api;

use App\Helpers\Gcs;
use App\Http\Controllers\Controller;
use App\Models\Jadwal;
use App\Models\LogAktivitas;
use App\Models\Paket;
use App\Models\Pembayaran;
use App\Models\Pendaftar;
use App\Models\PengaturanPembayaran;
use App\Models\Program;
use App\Models\User;
use App\Services\Pendaftaran;
use App\Services\Tarif;
use App\Services\TransaksiPembayaran;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminBridgeController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'email'    => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $email = strtolower(trim($data['email']));
        $user = User::where('email', $email)->first();

        if (! $user || ! $user->is_active || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Email atau kata sandi belum cocok.'], 401);
        }

        $token = Str::random(48);
        Cache::put('gcs_api_token:' . $token, $user->id, now()->addHours(12));

        LogAktivitas::create([
            'user_id'   => $user->id,
            'aksi'      => 'Login Sistem',
            'deskripsi' => "{$user->name} masuk ke Panel Admin React",
        ]);

        return response()->json([
            'token' => $token,
            'user'  => $this->mapUser($user),
        ]);
    }

    public function logout(Request $request)
    {
        $token = $request->bearerToken();
        if ($token) {
            Cache::forget('gcs_api_token:' . $token);
        }

        return response()->json(['ok' => true]);
    }

    public function bootstrap(Request $request)
    {
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');

        $regulerRows = Pendaftar::withTrashed()
            ->where('tipe', 'reguler')
            ->withExists(['invoice as sudah_lunas' => fn ($q) => $q->where('status', 'Lunas')])
            ->with(['program', 'paket', 'jadwal', 'sesiLatihan', 'invoiceTerbaru'])
            ->latest()
            ->get();

        $trialRows = Pendaftar::withTrashed()
            ->where('tipe', 'free_trial')
            ->with(['program', 'jadwal', 'sesiLatihan'])
            ->latest()
            ->get();

        $paymentRows = Pembayaran::with(['pendaftar', 'pengonfirmasi', 'invoice', 'buktiTambahan'])
            ->latest()
            ->get();

        $pengaturan = PengaturanPembayaran::saatIni();
        $channels = [
            [
                'id'        => 'ch-tunai',
                'kategori'  => 'Tunai',
                'nama'      => 'Tunai',
                'nomor'     => '—',
                'atasNama'  => 'Admin Golden Combat Sport',
                'instruksi' => $pengaturan->instruksi_tunai ?? 'Bayar langsung di lokasi latihan dan wajib unggah foto kwitansi.',
                'aktif'     => (bool) $pengaturan->tunai_aktif,
            ],
            [
                'id'        => 'ch-transfer',
                'kategori'  => 'Transfer Bank',
                'nama'      => $pengaturan->nama_bank ?: 'Transfer Bank BCA',
                'nomor'     => $pengaturan->no_rekening ?: 'Belum diisi',
                'atasNama'  => $pengaturan->atas_nama ?: 'Golden Combat Sport',
                'instruksi' => 'Transfer sesuai nominal tagihan lalu unggah foto bukti transfer.',
                'aktif'     => (bool) $pengaturan->transfer_aktif,
            ],
        ];

        $logs = LogAktivitas::with(['user', 'pendaftar'])
            ->latest()
            ->take(150)
            ->get()
            ->map(function (LogAktivitas $l) {
                return [
                    'id'            => (string) $l->id,
                    'admin_name'    => $l->user?->name ?? 'Sistem Publik',
                    'activity_type' => $this->mapLogCategoryLabel($l->aksi),
                    'target'        => $l->pendaftar?->no_registrasi ?? $l->aksi,
                    'detail'        => $l->deskripsi,
                    'status'        => 'terkonfirmasi',
                    'created_at'    => $l->created_at?->toIso8601String() ?? now()->toIso8601String(),
                ];
            })->values();

        $usersPayload = ($actor && $actor->role === 'admin')
            ? User::orderBy('id')->get()->map(fn (User $u) => $this->mapUser($u))->values()
            : [];

        return response()->json([
            'registrations'   => $regulerRows->map(fn (Pendaftar $p) => $this->mapRegistration($p))->values(),
            'freeTrials'      => $trialRows->map(fn (Pendaftar $p) => $this->mapFreeTrial($p))->values(),
            'payments'        => $paymentRows->map(fn (Pembayaran $pay) => $this->mapPayment($pay))->values(),
            'paymentChannels' => $channels,
            'packages'        => Paket::orderBy('urutan')->get()
                ->map(fn (Paket $pk) => $this->mapPaket($pk))->values(),
            'settings'        => $this->mapSettings($pengaturan),
            'branches'        => Program::aktif()->urut()->pluck('nama')->values(),
            'activityLogs'    => $logs,
            'users'           => $usersPayload,
        ]);
    }

    private function registrationRules(bool $edit = false): array
    {
        $required = $edit ? ['sometimes', 'required'] : ['required'];

        return [
            'child_name'       => [...$required, 'string', 'max:120'],
            'gender'           => ['nullable', 'in:laki_laki,perempuan'],
            'birth_place'      => ['nullable', 'string', 'max:100'],
            'birth_date'       => [...$required, 'date_format:Y-m-d', 'before:today'],
            'address'          => ['nullable', 'string', 'max:200'],
            'health_history'   => ['nullable', 'string', 'max:1000'],
            'parent_name'      => [...$required, 'string', 'max:120'],
            'parent_whatsapp'  => [...$required, 'string', 'max:25'],
            'parent_instagram' => ['nullable', 'string', 'max:60'],
            'package'          => ['nullable', 'in:paket_1,paket_2'],
            'schedule'         => ['nullable', 'in:kamis,sabtu,sabtu_kamis,belum_ditentukan'],
            'martial_art'      => ['nullable', 'string', 'max:100'],
            'status'           => ['nullable', $edit ? 'in:aktif,draft,menunggu_pembayaran,kedaluwarsa' : 'in:aktif,draft,menunggu_pembayaran'],
        ];
    }

    public function storeRegistration(Request $request)
    {
        $data = $request->validate($this->registrationRules());
        $created = $this->createRegulerRecord($data);

        return response()->json($this->mapRegistration($created->fresh(['program', 'paket', 'jadwal'])), 201);
    }

    public function importRegistrations(Request $request)
    {
        $rules = ['rows' => ['required', 'array', 'min:1', 'max:500'], 'rows.*' => ['array']];
        foreach ($this->registrationRules() as $field => $fieldRules) {
            $rules['rows.*.'.$field] = $fieldRules;
        }
        $payload = $request->validate($rules);

        $createdList = DB::transaction(function () use ($payload) {
            $created = [];
            foreach ($payload['rows'] as $i => $row) {
                try {
                    $created[] = $this->mapRegistration($this->createRegulerRecord($row)->load(['program', 'paket', 'jadwal']));
                } catch (ValidationException $e) {
                    throw ValidationException::withMessages(['rows.'.$i => 'Baris '.($i + 2).' gagal. '.$e->getMessage()]);
                }
            }
            LogAktivitas::catat('import_csv_siswa', 'Impor CSV '.count($created).' siswa');

            return $created;
        }, 3);

        return response()->json(['created' => $createdList], 201);
    }

    public function updateRegistration(Request $request, int $id)
    {
        $pendaftar = Pendaftar::withTrashed()->where('tipe', 'reguler')->findOrFail($id);
        $data = $request->validate($this->registrationRules(true));

        $updates = [];
        if (isset($data['child_name'])) {
            $updates['nama_lengkap'] = trim((string) $data['child_name']);
        }
        if (isset($data['gender'])) {
            $updates['jenis_kelamin'] = $data['gender'] === 'perempuan' ? 'Perempuan' : 'Laki-laki';
        }
        if (isset($data['birth_place'])) {
            $updates['tempat_lahir'] = trim((string) $data['birth_place']) ?: 'Jakarta';
        }
        if (! empty($data['birth_date'])) {
            $updates['tanggal_lahir'] = $data['birth_date'];
        }
        if (isset($data['address'])) {
            $updates['jalan'] = trim((string) $data['address']) ?: '-';
        }
        if (isset($data['health_history'])) {
            $updates['riwayat_kesehatan'] = trim((string) $data['health_history']);
        }
        if (isset($data['parent_name'])) {
            $updates['nama_ortu'] = trim((string) $data['parent_name']);
        }
        if (isset($data['parent_whatsapp'])) {
            $updates['whatsapp'] = (string) $data['parent_whatsapp'];
        }
        if (isset($data['parent_instagram'])) {
            $updates['instagram'] = trim((string) $data['parent_instagram']);
        }
        if (isset($data['package'])) {
            $paket = $this->resolvePaket($data['package']);
            $updates['paket_id'] = $paket->id;
        }
        if (isset($data['schedule'])) {
            $updates['jadwal_id'] = $this->resolveJadwal($data['schedule'], $paket ?? $pendaftar->paket)?->id;
        }
        if (isset($data['status'])) {
            $mapped = match ($data['status']) {
                'aktif'       => 'Aktif',
                'draft'       => 'Draft',
                'kedaluwarsa' => 'Ditolak',
                default       => 'Menunggu Pembayaran',
            };
            $updates['status'] = $mapped;
        }
        $arsip = isset($data['status']) ? $data['status'] === 'kedaluwarsa' : null;
        $pendaftar = Pendaftaran::ubah($pendaftar->id, $updates, $arsip);

        return response()->json($this->mapRegistration($pendaftar->load(['program', 'paket', 'jadwal'])));
    }

    private function trialRules(bool $edit = false): array
    {
        $required = $edit ? ['sometimes', 'required'] : ['required'];

        return [
            'child_name'         => [...$required, 'string', 'max:120'],
            'parent_name'        => [...$required, 'string', 'max:120'],
            'parent_whatsapp'    => [...$required, 'string', 'max:25'],
            'confirmed_schedule' => ['nullable', 'string', 'max:2000'],
            'birth_date'         => [...$required, 'date_format:Y-m-d', 'before:today'],
            'gender'             => ['nullable', 'in:Laki-laki,Perempuan'],
            'trial_period_start' => ['required_with:trial_period_end', 'date_format:Y-m-d'],
            'trial_period_end'   => ['required_with:trial_period_start', 'date_format:Y-m-d', 'after_or_equal:trial_period_start'],
            'schedule'           => ['nullable', 'in:kamis,sabtu,belum_ditentukan'],
            'martial_art'        => ['nullable', 'string', 'max:100'],
            'status'             => ['nullable', 'in:menunggu_konfirmasi,terkonfirmasi,sedang_berjalan,selesai,dibatalkan'],
        ];
    }

    public function storeFreeTrial(Request $request)
    {
        $data = $request->validate($this->trialRules());

        $program = $this->resolveProgram($data['martial_art'] ?? null);

        $pendaftar = Pendaftaran::daftar([
            'tipe'              => 'free_trial',
            'nama_lengkap'      => trim($data['child_name']),
            'jenis_kelamin'     => $data['gender'] ?? 'Laki-laki',
            'tempat_lahir'      => 'Jakarta',
            'tanggal_lahir'     => $data['birth_date'],
            'trial_mulai'       => $data['trial_period_start'] ?? null,
            'trial_selesai'     => $data['trial_period_end'] ?? null,
            'jalan'             => '-',
            'nomor_rumah'       => '-',
            'rt'                => '000',
            'rw'                => '000',
            'kelurahan'         => '-',
            'kecamatan'         => '-',
            'kota'              => 'Jakarta',
            'provinsi'          => 'DKI Jakarta',
            'kode_pos'          => '12345',
            'riwayat_kesehatan' => 'Tidak ada',
            'nama_ortu'         => trim($data['parent_name']),
            'whatsapp'          => preg_replace('/\D+/', '', $data['parent_whatsapp']),
            'program_id'        => $program->id,
            'status'            => $this->mapTrialStatusToDb($data['status'] ?? 'menunggu_konfirmasi'),
            'jadwal_id'         => $this->resolveJadwal($data['schedule'] ?? 'belum_ditentukan')?->id,
            'catatan_admin'     => trim(($data['confirmed_schedule'] ?? '') . ' [walk_in]'),
        ]);

        return response()->json($this->mapFreeTrial($pendaftar->fresh(['program', 'jadwal'])), 201);
    }

    public function updateFreeTrial(Request $request, int $id)
    {
        $pendaftar = Pendaftar::withTrashed()->where('tipe', 'free_trial')->findOrFail($id);
        $data = $request->validate($this->trialRules(true));

        $updates = [];
        if (isset($data['trial_period_start'], $data['trial_period_end'])) {
            $updates['trial_mulai'] = $data['trial_period_start'];
            $updates['trial_selesai'] = $data['trial_period_end'];
        }
        if (isset($data['child_name'])) {
            $updates['nama_lengkap'] = trim((string) $data['child_name']);
        }
        if (isset($data['parent_name'])) {
            $updates['nama_ortu'] = trim((string) $data['parent_name']);
        }
        if (isset($data['parent_whatsapp'])) {
            $updates['whatsapp'] = (string) $data['parent_whatsapp'];
        }
        if (array_key_exists('confirmed_schedule', $data)) {
            $asal = str_contains((string) $pendaftar->catatan_admin, '[walk_in]') ? ' [walk_in]' : '';
            $updates['catatan_admin'] = trim((string) $data['confirmed_schedule'].$asal);
        }
        if (isset($data['schedule'])) {
            $updates['jadwal_id'] = $this->resolveJadwal((string) $data['schedule'])?->id;
        }
        if (isset($data['status'])) {
            $updates['status'] = $this->mapTrialStatusToDb((string) $data['status']);
        }
        $arsip = isset($data['status']) ? $data['status'] === 'dibatalkan' : null;
        $pendaftar = Pendaftaran::ubah($pendaftar->id, $updates, $arsip);

        return response()->json($this->mapFreeTrial($pendaftar->load(['program', 'jadwal'])));
    }

    public function storePayment(Request $request)
    {
        $aktif = PengaturanPembayaran::saatIni()->metodeAktif();
        if (in_array('transfer', $aktif, true)) {
            $aktif[] = 'transfer_manual';
        }
        $data = $request->validate([
            'registration_id' => ['required', 'integer', 'exists:pendaftar,id'],
            'payment_type'    => ['nullable', 'string'],
            'invoice_id'      => ['sometimes', 'required', 'integer', 'min:1'],
            'last_invoice_id' => ['sometimes', 'required', 'integer', 'min:0'],
            'method'          => ['required', Rule::in($aktif)],
            'amount'          => ['required', 'integer', 'min:0'],
            'payment_date'    => ['nullable', 'date'],
            'admin_note'      => ['nullable', 'string', 'max:1000'],
            'duration_months' => ['nullable', 'integer', 'in:1,3,6,12'],
            'discount_amount' => ['nullable', 'integer', 'min:0'],
            'discount_reason' => ['nullable', 'string', 'max:120'],
            'lampiran'        => ['sometimes', 'array'],
            'lampiran.*.file' => ['required', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
            'lampiran.*.catatan' => ['nullable', 'string', 'max:255'],
        ], ['method.in' => 'Metode pembayaran sudah tidak tersedia.']);

        $durasi = (int) ($data['duration_months'] ?? 1);
        $diskon = (int) ($data['discount_amount'] ?? 0);
        $perpanjangan = ($data['payment_type'] ?? '') === 'iuran_bulan_berikutnya';
        $metode = $data['method'] === 'tunai' ? 'tunai' : 'transfer';

        $catatan = trim((string) ($data['admin_note'] ?? ''));
        if ($diskon > 0) {
            $alasan = trim((string) ($data['discount_reason'] ?? ''));
            $catatan = trim($catatan . ' Potongan ' . number_format($diskon, 0, ',', '.') . ' (' . ($alasan ?: 'beasiswa') . ').');
        }

        $pembayaran = TransaksiPembayaran::catat((int) $data['registration_id'], [
            'metode' => $metode,
            'invoice_id' => $data['invoice_id'] ?? null,
            'last_invoice_id' => $data['last_invoice_id'] ?? null,
            'perpanjangan' => $perpanjangan,
            'durasi_bulan' => $durasi,
            'diskon' => $diskon,
            'jumlah' => $data['amount'],
            'tanggal_bayar' => $data['payment_date'] ?? null,
            'catatan' => $catatan ?: null,
            'lampiran' => $data['lampiran'] ?? [],
            'pengunggah' => $request->attributes->get('api_user')?->name ?? 'Admin',
        ]);

        return response()->json($this->mapPayment($pembayaran->load(['pendaftar', 'pengonfirmasi', 'invoice'])), 201);
    }

    public function approvePayment(Request $request, int $id)
    {
        $pay = TransaksiPembayaran::verifikasi(Pembayaran::findOrFail($id), $request->attributes->get('api_user')?->id);

        return response()->json($this->mapPayment($pay->load(['pendaftar', 'pengonfirmasi', 'invoice'])));
    }

    public function requestReupload(Request $request, int $id)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $pay = TransaksiPembayaran::verifikasi(Pembayaran::findOrFail($id), $request->attributes->get('api_user')?->id,
            'Minta unggah ulang: '.trim($data['reason']));

        return response()->json($this->mapPayment($pay->load(['pendaftar', 'pengonfirmasi', 'invoice'])));
    }

    public function updatePaymentNote(Request $request, int $id)
    {
        $data = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);
        $pay = Pembayaran::findOrFail($id);
        $pay->update(['catatan' => $data['note'] ?? null]);

        LogAktivitas::catat('ubah_catatan_bayar', "Memperbarui catatan pembayaran {$pay->no_pembayaran}", $pay->pendaftar_id);

        return response()->json($this->mapPayment($pay->fresh(['pendaftar', 'pengonfirmasi', 'invoice'])));
    }

    public function upsertUser(Request $request)
    {
        $this->ensureSuperAdmin($request);
        $data = $request->validate([
            'name'     => ['required', 'string', 'max:120'],
            'email'    => ['required', 'email', 'max:150'],
            'phone'    => ['nullable', 'string', 'max:25'],
            'role'     => ['required', 'in:super_admin,admin'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        $dbRole = $data['role'] === 'super_admin' ? 'admin' : 'karyawan';
        $email = strtolower(trim($data['email']));

        if ($actor && strtolower($actor->email) === $email && $dbRole !== $actor->role) {
            return response()->json(['message' => 'Anda tidak dapat menurunkan hak akses akun sendiri.'], 422);
        }

        $payload = [
            'name'      => trim($data['name']),
            'phone'     => $data['phone'] ?? null,
            'role'      => $dbRole,
            'is_active' => true,
        ];
        if (! empty($data['password'])) {
            $payload['password'] = $data['password'];
        }

        $user = User::updateOrCreate(['email' => $email], $payload);
        LogAktivitas::catat('kelola_admin', "Menyimpan akun {$user->name} ({$user->email})");

        return response()->json($this->mapUser($user));
    }

    public function toggleUser(Request $request, int $id)
    {
        $this->ensureSuperAdmin($request);
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        $user = User::findOrFail($id);
        if ($actor && $user->id === $actor->id) {
            return response()->json(['message' => 'Anda tidak dapat menonaktifkan akun sendiri.'], 422);
        }
        $user->update(['is_active' => ! $user->is_active]);
        LogAktivitas::catat('status_admin', "Mengubah status akun {$user->email} menjadi " . ($user->is_active ? 'Aktif' : 'Nonaktif'));

        return response()->json($this->mapUser($user));
    }

    public function deleteUser(Request $request, int $id)
    {
        $this->ensureSuperAdmin($request);
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        $user = User::findOrFail($id);
        if ($actor && $user->id === $actor->id) {
            return response()->json(['message' => 'Anda tidak dapat menghapus akun sendiri.'], 422);
        }
        $email = $user->email;
        $user->delete();
        LogAktivitas::catat('hapus_admin', "Menghapus akun admin {$email}");

        return response()->json(['ok' => true]);
    }

    public function resetUserPassword(Request $request, int $id)
    {
        $this->ensureSuperAdmin($request);
        $data = $request->validate(['password' => ['required', 'string', 'min:8']]);
        $user = User::findOrFail($id);
        $user->update(['password' => $data['password']]);
        LogAktivitas::catat('reset_sandi_admin', "Mereset kata sandi akun {$user->email}");

        return response()->json(['ok' => true]);
    }

    public function updateSettings(Request $request)
    {
        $this->ensureSuperAdmin($request);
        $data = $request->validate([
            'nama_bank' => ['nullable', 'string', 'max:60'],
            'no_rekening' => ['nullable', 'string', 'max:40'],
            'atas_nama' => ['nullable', 'string', 'max:100'],
            'biaya_registrasi' => ['sometimes', 'required', 'integer', 'min:0', 'max:4294967295'],
            'transfer_aktif' => ['sometimes', 'boolean'],
            'tunai_aktif' => ['sometimes', 'boolean'],
            'instruksi_tunai' => ['nullable', 'string', 'max:1000'],
            'whatsapp_admin' => ['nullable', 'regex:/^[0-9]{10,15}$/'],
        ], ['whatsapp_admin.regex' => 'Nomor WhatsApp harus berisi 10–15 digit.']);

        return response()->json($this->mapSettings(Tarif::simpanPengaturan($data)));
    }

    public function updatePaket(Request $request, int $id)
    {
        $this->ensureSuperAdmin($request);
        $data = $request->validate([
            'nama'      => ['sometimes', 'required', 'string', 'max:80'],
            'frekuensi' => ['nullable', 'string', 'max:40'],
            'harga'     => ['sometimes', 'required', 'integer', 'min:0', 'max:4294967295'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $paket = Tarif::ubahPaket($id, $data);

        return response()->json($this->mapPaket($paket));
    }

    public function storePaket(Request $request)
    {
        $this->ensureSuperAdmin($request);
        $data = $request->validate([
            'nama'      => ['required', 'string', 'max:80'],
            'frekuensi' => ['nullable', 'string', 'max:40'],
            'harga'     => ['required', 'integer', 'min:0', 'max:4294967295'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $n = Paket::where('tipe', 'bulanan')->count() + 1;
        do {
            $kode = 'PAKET' . $n++;
        } while (Paket::where('kode', $kode)->exists());

        $paket = Paket::create([
            'kode'      => $kode,
            'nama'      => $data['nama'],
            'tipe'      => 'bulanan',
            'frekuensi' => $data['frekuensi'] ?? null,
            'harga'     => (int) $data['harga'],
            'is_active' => $data['is_active'] ?? true,
            'urutan'    => ((int) Paket::max('urutan')) + 1,
        ]);

        LogAktivitas::catat('tambah_paket', "Menambahkan paket {$paket->nama} (Rp" . number_format($paket->harga, 0, ',', '.') . ')');

        return response()->json($this->mapPaket($paket), 201);
    }

    public function destroyPaket(Request $request, int $id)
    {
        $this->ensureSuperAdmin($request);
        Tarif::hapusPaket($id);

        return response()->json(['ok' => true]);
    }

    public function storePaymentProof(Request $request, int $id)
    {
        $data = $request->validate([
            'bukti' => ['required', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
            'catatan' => ['nullable', 'string', 'max:255'],
        ], [
            'bukti.mimes' => 'Bukti harus berupa JPG, PNG, atau PDF.',
            'bukti.max'   => 'Ukuran bukti maksimal 5 MB.',
        ]);

        $pay = TransaksiPembayaran::tambahBukti($id, $data['bukti'],
            $request->attributes->get('api_user')?->name ?? 'Admin', $data['catatan'] ?? null);

        return response()->json($this->mapPayment($pay->load(['pendaftar', 'pengonfirmasi', 'invoice', 'buktiTambahan'])), 201);
    }

    private function ensureSuperAdmin(Request $request): void
    {
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        abort_unless($actor && $actor->role === 'admin', 403, 'Hanya Super Admin yang diizinkan.');
    }

    private function createRegulerRecord(array $data): Pendaftar
    {
        $program = $this->resolveProgram($data['martial_art'] ?? null);
        $paket = $this->resolvePaket((string) ($data['package'] ?? 'paket_1'));
        $jadwal = $this->resolveJadwal($data['schedule'] ?? 'belum_ditentukan', $paket);
        $dbStatus = match ($data['status'] ?? 'menunggu_pembayaran') {
            'aktif' => 'Aktif',
            'draft' => 'Draft',
            default => 'Menunggu Pembayaran',
        };

        return Pendaftaran::daftar([
            'tipe'              => 'reguler',
            'nama_lengkap'      => trim($data['child_name']),
            'jenis_kelamin'     => ($data['gender'] ?? '') === 'perempuan' ? 'Perempuan' : 'Laki-laki',
            'tempat_lahir'      => trim((string) ($data['birth_place'] ?? '')) ?: 'Jakarta',
            'tanggal_lahir'     => $data['birth_date'],
            'jalan'             => trim((string) ($data['address'] ?? '')) ?: '-',
            'nomor_rumah'       => '-',
            'rt'                => '000',
            'rw'                => '000',
            'kelurahan'         => '-',
            'kecamatan'         => '-',
            'kota'              => 'Jakarta',
            'provinsi'          => 'DKI Jakarta',
            'kode_pos'          => '12345',
            'riwayat_kesehatan' => $data['health_history'] ?? 'Tidak ada',
            'nama_ortu'         => trim($data['parent_name']),
            'whatsapp'          => preg_replace('/\D+/', '', $data['parent_whatsapp']),
            'instagram'         => $data['parent_instagram'] ?? null,
            'program_id'        => $program->id,
            'paket_id'          => $paket?->id,
            'jadwal_id'         => $jadwal?->id,
            'status'            => $dbStatus,
            'catatan_admin'     => '[walk_in]',
        ]);
    }

    private function resolveProgram(?string $nama): Program
    {
        return Program::aktif()->urut()->when($nama !== null, fn ($q) => $q->where('nama', $nama))->first()
            ?? throw ValidationException::withMessages(['martial_art' => 'Program tidak tersedia. Pilih program yang aktif.']);
    }

    private function resolvePaket(string $code): Paket
    {
        $kode = $code === 'paket_2' ? 'PAKET2' : 'PAKET1';

        return Paket::aktif()->bulanan()->where('kode', $kode)->first()
            ?? throw ValidationException::withMessages(['package' => 'Paket tidak tersedia. Pilih paket aktif.']);
    }

    private function resolveJadwal(string $schedule, ?Paket $paket = null): ?Jadwal
    {
        if ($paket?->duaSesi() || $schedule === 'belum_ditentukan') {
            return null;
        }
        if ($schedule === 'sabtu_kamis') {
            throw ValidationException::withMessages(['schedule' => 'Pilih satu hari untuk paket satu sesi.']);
        }

        return Jadwal::aktif()->where('hari', ucfirst($schedule))->orderBy('id')->first()
            ?? throw ValidationException::withMessages(['schedule' => 'Jadwal tidak tersedia. Pilih hari lain.']);
    }

    private function mapRegistration(Pendaftar $p): array
    {
        $invoice = $p->invoiceTerbaru;
        $package = $p->paket?->duaSesi() ? 'paket_2' : 'paket_1';

        $hari = strtolower((string) ($p->jadwal?->hari ?? ''));
        $schedule = $package === 'paket_2'
            ? 'sabtu_kamis'
            : ($hari ?: 'belum_ditentukan');

        $status = ($p->trashed() || in_array($p->status, ['Ditolak', 'Arsip'], true))
            ? 'kedaluwarsa'
            : match ($p->status) {
                'Aktif' => 'aktif',
                'Draft' => 'draft',
                default => 'menunggu_pembayaran',
            };

        return [
            'id'                  => (string) $p->id,
            'registration_number' => $p->no_registrasi,
            'package_code'        => $p->paket?->kode,
            'last_invoice_id'     => $invoice?->id ?? 0,
            'open_invoice'        => $invoice?->status === 'Belum Dibayar' ? [
                'id' => $invoice->id,
                'duration_months' => $invoice->durasi(),
                'renewal' => $invoice->perpanjangan(),
                'tuition' => $invoice->iuran(),
                'registration_fee' => $invoice->subtotal - $invoice->iuran(),
                'discount_amount' => $invoice->diskon,
            ] : null,
            'has_paid_registration' => $p->sudah_lunas ?? $p->invoice()->where('status', 'Lunas')->exists(),
            'child_name'          => $p->nama_lengkap,
            'gender'              => str_contains(strtolower($p->jenis_kelamin), 'perempuan') ? 'perempuan' : 'laki_laki',
            'age'                 => $p->umur ?: 8,
            'birth_place'         => $p->tempat_lahir ?: 'Jakarta',
            'birth_date'          => $p->tanggal_lahir?->toDateString() ?? '',
            'address'             => $p->alamat_lengkap,
            'health_history'      => $p->riwayat_kesehatan ?: 'Tidak ada',
            'parent_name'         => $p->nama_ortu,
            'parent_whatsapp'     => $p->whatsapp,
            'parent_email'        => '-',
            'parent_instagram'    => $p->instagram ?: '-',
            'package'             => $package,
            'schedule'            => $schedule,
            'schedule_label'      => $p->ringkasan_sesi,
            'martial_art'         => $p->program?->nama ?? 'Pencak Silat',
            'source'              => str_contains((string) $p->catatan_admin, '[walk_in]') ? 'walk_in' : 'publik',
            'status'              => $status,
            'created_at'          => $p->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updated_at'          => $p->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }

    private function mapFreeTrial(Pendaftar $p): array
    {
        $status = ($p->trashed() || in_array($p->status, ['Ditolak', 'Dibatalkan'], true))
            ? 'dibatalkan'
            : match ($p->status) {
                'Selesai'       => 'selesai',
                'Aktif'         => 'sedang_berjalan',
                'Terkonfirmasi' => 'terkonfirmasi',
                default         => 'menunggu_konfirmasi',
            };

        $start = $p->trial_mulai ?? $p->created_at ?? now();
        $end = $p->trial_selesai ?? $start->copy()->addDays(6);
        $scheduleNote = str_replace('[walk_in]', '', (string) $p->catatan_admin);

        return [
            'id'                 => (string) $p->id,
            'trial_code'         => $p->no_registrasi,
            'schedule'           => strtolower($p->jadwal?->hari ?? 'belum_ditentukan'),
            'schedule_label'     => $p->ringkasan_sesi,
            'child_name'         => $p->nama_lengkap,
            'parent_name'        => $p->nama_ortu,
            'parent_whatsapp'    => $p->whatsapp,
            'confirmed_schedule' => trim($scheduleNote),
            'total_meetings'     => 3,
            'completed_meetings' => $status === 'selesai' ? 3 : ($status === 'sedang_berjalan' ? 1 : 0),
            'status'             => $status,
            'trial_period_start' => $start->toDateString(),
            'trial_period_end'   => $end->toDateString(),
            'martial_art'        => $p->program?->nama ?? 'Pencak Silat',
            'source'             => str_contains((string) $p->catatan_admin, '[walk_in]') ? 'walk_in' : 'publik',
            'created_at'         => $p->created_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }

    public function receiptLink(int $id)
    {
        $pay = Pembayaran::findOrFail($id);
        abort_unless($pay->strukTersedia(), 404);

        return response()->json([
            'url' => URL::temporarySignedRoute('invoice.struk', now()->addDays(7), ['pembayaran' => $pay]),
        ])->header('Cache-Control', 'private, no-store');
    }

    private function mapPayment(Pembayaran $pay): array
    {
        $status = match ($pay->status) {
            'Terkonfirmasi' => 'terkonfirmasi',
            'Ditolak' => 'perlu_perbaikan',
            default         => 'menunggu_konfirmasi',
        };

        $logs = [];
        $urutan = 1;
        foreach ($pay->buktiTambahan as $bukti) {
            $logs[] = [
                'id'         => "up-{$bukti->id}",
                'version'    => 'Foto #' . $urutan++,
                'fileName'   => $bukti->nama_file ?: basename((string) $bukti->file),
                'previewUrl' => $bukti->file_url,
                'uploadedBy' => $bukti->diunggah_oleh ?: 'Admin',
                'uploadedAt' => $bukti->created_at?->toIso8601String() ?? now()->toIso8601String(),
                'note'       => $bukti->catatan ?: 'Foto bukti tambahan',
            ];
        }
        $buktiUtama = $pay->bukti ? route('api.admin.payments.proof', $pay->id, false) : null;
        if ($buktiUtama && ! $pay->buktiTambahan->contains('file', $pay->bukti)) {
            $logs[] = [
                'id'         => "utama-{$pay->id}",
                'version'    => 'Foto #' . $urutan,
                'fileName'   => $pay->nama_file_bukti ?: basename((string) $pay->bukti),
                'previewUrl' => $buktiUtama,
                'uploadedBy' => 'Orang Tua / Wali',
                'uploadedAt' => $pay->created_at?->toIso8601String() ?? now()->toIso8601String(),
                'note'       => $pay->catatan ?: 'Diunggah oleh orang tua dari Website Publik',
            ];
        }

        return [
            'id'              => (string) $pay->id,
            'payment_number'  => $pay->no_pembayaran,
            'registration_id' => (string) $pay->pendaftar_id,
            'payment_type'    => str_contains(strtolower($pay->jenis), 'perpanjangan')
                ? 'iuran_bulan_berikutnya'
                : 'registrasi_iuran_pertama',
            'method'          => $pay->metode === 'tunai' ? 'tunai' : 'transfer_manual',
            'amount'          => (int) $pay->jumlah,
            'invoice_items'   => $pay->status !== 'Ditolak' && $pay->sesuaiInvoice() ? $pay->invoice->items : null,
            'payment_date'    => $pay->tanggal_bayar?->toDateString() ?? now()->toDateString(),
            'status'          => $status,
            'proof_image_url' => $buktiUtama,
            'admin_note'      => $pay->catatan,
            'recorded_by'     => $pay->pengonfirmasi?->name ?? 'Orang Tua / Wali',
            'duration_months' => (int) ($pay->durasi_bulan ?: 1),
            'discount_amount' => (int) $pay->diskon,
            'upload_logs'     => $logs,
            'reupload_count'  => count($logs) ?: 1,
            'created_at'      => $pay->created_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }

    private function mapPaket(Paket $pk): array
    {
        return [
            'id'        => (string) $pk->id,
            'kode'      => $pk->kode,
            'nama'      => $pk->nama,
            'frekuensi' => $pk->frekuensi,
            'harga'     => (int) $pk->harga,
            'tipe'      => $pk->tipe,
            'aktif'     => (bool) $pk->is_active,
        ];
    }

    private function mapSettings(PengaturanPembayaran $pengaturan): array
    {
        return [
            'nama_bank'        => $pengaturan->nama_bank,
            'no_rekening'      => $pengaturan->no_rekening,
            'atas_nama'        => $pengaturan->atas_nama,
            'biaya_registrasi' => (int) ($pengaturan->biaya_registrasi ?? 0),
            'whatsapp_admin'   => $pengaturan->whatsapp_admin,
            'transfer_aktif'   => (bool) $pengaturan->transfer_aktif,
            'tunai_aktif'      => (bool) $pengaturan->tunai_aktif,
        ];
    }

    private function mapUser(User $u): array
    {
        $role = $u->role === 'admin' ? 'super_admin' : 'admin';
        $parts = preg_split('/\s+/', trim($u->name)) ?: [];
        $initials = strtoupper(substr($parts[0] ?? 'A', 0, 1) . substr($parts[1] ?? '', 0, 1));

        return [
            'id'        => (string) $u->id,
            'name'      => $u->name,
            'email'     => $u->email,
            'phone'     => $u->phone,
            'role'      => $role,
            'roleLabel' => $role === 'super_admin' ? 'Super Admin' : 'Admin',
            'initials'  => $initials ?: 'AD',
            'active'    => (bool) $u->is_active,
        ];
    }

    private function mapTrialStatusToDb(string $status): string
    {
        return match ($status) {
            'terkonfirmasi'   => 'Terkonfirmasi',
            'sedang_berjalan' => 'Aktif',
            'selesai'         => 'Selesai',
            'dibatalkan'      => 'Ditolak',
            default           => 'Menunggu Review',
        };
    }

    private function mapLogCategoryLabel(string $aksi): string
    {
        return match ($aksi) {
            'pembayaran_masuk', 'catat_pembayaran' => 'Pembayaran Masuk',
            'konfirmasi_pembayaran'                => 'Setujui Pembayaran',
            'tolak_pembayaran'                     => 'Minta Unggah Ulang Bukti',
            'perpanjangan_paket'                   => 'Perpanjangan Paket',
            'tambah_pendaftar', 'import_csv_siswa', 'edit_pendaftar', 'arsip_pendaftar' => 'Pendaftaran Siswa',
            'tambah_trial', 'edit_trial', 'arsip_trial' => 'Coba Gratis',
            default                                => ucwords(str_replace('_', ' ', $aksi)),
        };
    }
}
