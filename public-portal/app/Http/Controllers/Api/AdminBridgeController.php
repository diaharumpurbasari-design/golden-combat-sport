<?php

namespace App\Http\Controllers\Api;

use App\Helpers\CodeGenerator;
use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Jadwal;
use App\Models\LogAktivitas;
use App\Models\Paket;
use App\Models\Pembayaran;
use App\Models\Pendaftar;
use App\Models\PengaturanPembayaran;
use App\Models\Program;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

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
            ->with(['program', 'paket', 'jadwal'])
            ->latest()
            ->get();

        $trialRows = Pendaftar::withTrashed()
            ->where('tipe', 'free_trial')
            ->with(['program', 'jadwal'])
            ->latest()
            ->get();

        $paymentRows = Pembayaran::with(['pendaftar', 'pengonfirmasi', 'invoice'])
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
            'branches'        => Program::urut()->pluck('nama')->values(),
            'activityLogs'    => $logs,
            'users'           => $usersPayload,
        ]);
    }

    public function storeRegistration(Request $request)
    {
        $data = $request->validate([
            'child_name'       => ['required', 'string', 'max:120'],
            'gender'           => ['nullable', 'string'],
            'birth_place'      => ['nullable', 'string', 'max:100'],
            'birth_date'       => ['nullable', 'date'],
            'address'          => ['nullable', 'string', 'max:250'],
            'health_history'   => ['nullable', 'string', 'max:500'],
            'parent_name'      => ['required', 'string', 'max:120'],
            'parent_whatsapp'  => ['required', 'string', 'max:25'],
            'parent_instagram' => ['nullable', 'string', 'max:60'],
            'package'          => ['nullable', 'string'],
            'schedule'         => ['nullable', 'string'],
            'martial_art'      => ['nullable', 'string'],
            'status'           => ['nullable', 'string'],
        ]);

        $created = $this->createRegulerRecord($data);

        LogAktivitas::catat(
            'tambah_pendaftar',
            "Admin mendaftarkan {$created->nama_lengkap} ({$created->no_registrasi})",
            $created->id
        );

        return response()->json($this->mapRegistration($created->fresh(['program', 'paket', 'jadwal'])), 201);
    }

    public function importRegistrations(Request $request)
    {
        $payload = $request->validate([
            'rows'                    => ['required', 'array', 'min:1'],
            'rows.*.child_name'       => ['required', 'string', 'max:120'],
            'rows.*.gender'           => ['nullable', 'string'],
            'rows.*.birth_date'       => ['nullable', 'date'],
            'rows.*.address'          => ['nullable', 'string', 'max:250'],
            'rows.*.parent_name'      => ['required', 'string', 'max:120'],
            'rows.*.parent_whatsapp'  => ['required', 'string', 'max:25'],
            'rows.*.package'          => ['nullable', 'string'],
            'rows.*.schedule'         => ['nullable', 'string'],
            'rows.*.status'           => ['nullable', 'string'],
        ]);

        $createdList = [];
        foreach ($payload['rows'] as $row) {
            $createdList[] = $this->mapRegistration(
                $this->createRegulerRecord($row)->fresh(['program', 'paket', 'jadwal'])
            );
        }

        LogAktivitas::catat(
            'import_csv_siswa',
            'Import CSV: menambahkan ' . count($createdList) . ' data siswa lama ke database',
            null
        );

        return response()->json(['created' => $createdList], 201);
    }

    public function updateRegistration(Request $request, int $id)
    {
        $pendaftar = Pendaftar::withTrashed()->where('tipe', 'reguler')->findOrFail($id);
        $data = $request->all();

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
            $updates['whatsapp'] = preg_replace('/[^0-9+]/', '', (string) $data['parent_whatsapp']);
        }
        if (isset($data['parent_instagram'])) {
            $updates['instagram'] = trim((string) $data['parent_instagram']);
        }
        if (isset($data['package'])) {
            $paket = $this->resolvePaket((string) $data['package']);
            if ($paket) {
                $updates['paket_id'] = $paket->id;
            }
        }
        if (isset($data['schedule'])) {
            $jadwal = $this->resolveJadwal((string) $data['schedule']);
            if ($jadwal) {
                $updates['jadwal_id'] = $jadwal->id;
            }
        }
        if (isset($data['status'])) {
            $mapped = match ($data['status']) {
                'aktif'       => 'Aktif',
                'draft'       => 'Draft',
                'kedaluwarsa' => 'Ditolak',
                default       => 'Menunggu Pembayaran',
            };
            $updates['status'] = $mapped;

            if ($data['status'] === 'kedaluwarsa' && ! $pendaftar->trashed()) {
                $pendaftar->update($updates);
                $pendaftar->delete();
                LogAktivitas::catat('arsip_pendaftar', "Mengarsipkan data {$pendaftar->nama_lengkap} ({$pendaftar->no_registrasi})", $pendaftar->id);
                return response()->json($this->mapRegistration($pendaftar->fresh(['program', 'paket', 'jadwal'])));
            }

            if ($data['status'] !== 'kedaluwarsa' && $pendaftar->trashed()) {
                $pendaftar->restore();
            }
        }

        if (! empty($updates)) {
            $pendaftar->update($updates);
            LogAktivitas::catat('edit_pendaftar', "Memperbarui data {$pendaftar->nama_lengkap} ({$pendaftar->no_registrasi})", $pendaftar->id);
        }

        return response()->json($this->mapRegistration($pendaftar->fresh(['program', 'paket', 'jadwal'])));
    }

    public function storeFreeTrial(Request $request)
    {
        $data = $request->validate([
            'child_name'         => ['required', 'string', 'max:120'],
            'parent_name'        => ['required', 'string', 'max:120'],
            'parent_whatsapp'    => ['required', 'string', 'max:25'],
            'confirmed_schedule' => ['nullable', 'string', 'max:255'],
            'martial_art'        => ['nullable', 'string', 'max:60'],
            'status'             => ['nullable', 'string'],
        ]);

        $program = Program::where('nama', $data['martial_art'] ?? 'Pencak Silat')->first()
            ?? Program::aktif()->first()
            ?? Program::first();

        do {
            $code = CodeGenerator::generate('TRL');
        } while (Pendaftar::withTrashed()->where('no_registrasi', $code)->exists());

        $pendaftar = Pendaftar::create([
            'no_registrasi'     => $code,
            'token'             => Str::random(32),
            'tipe'              => 'free_trial',
            'nama_lengkap'      => trim($data['child_name']),
            'jenis_kelamin'     => 'Laki-laki',
            'tempat_lahir'      => 'Jakarta',
            'tanggal_lahir'     => '2017-01-01',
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
            'program_id'        => $program?->id,
            'status'            => $this->mapTrialStatusToDb($data['status'] ?? 'menunggu_konfirmasi'),
            'catatan_admin'     => trim(($data['confirmed_schedule'] ?? '') . ' [walk_in]'),
        ]);

        LogAktivitas::catat('tambah_trial', "Mendaftarkan Coba Gratis {$pendaftar->nama_lengkap} ({$pendaftar->no_registrasi})", $pendaftar->id);

        return response()->json($this->mapFreeTrial($pendaftar->fresh(['program', 'jadwal'])), 201);
    }

    public function updateFreeTrial(Request $request, int $id)
    {
        $pendaftar = Pendaftar::withTrashed()->where('tipe', 'free_trial')->findOrFail($id);
        $data = $request->all();

        $updates = [];
        if (isset($data['child_name'])) {
            $updates['nama_lengkap'] = trim((string) $data['child_name']);
        }
        if (isset($data['parent_name'])) {
            $updates['nama_ortu'] = trim((string) $data['parent_name']);
        }
        if (isset($data['parent_whatsapp'])) {
            $updates['whatsapp'] = preg_replace('/[^0-9+]/', '', (string) $data['parent_whatsapp']);
        }
        if (array_key_exists('confirmed_schedule', $data)) {
            $updates['catatan_admin'] = trim((string) $data['confirmed_schedule']);
        }
        if (isset($data['status'])) {
            $updates['status'] = $this->mapTrialStatusToDb((string) $data['status']);
            if ($data['status'] === 'dibatalkan' && ! $pendaftar->trashed()) {
                $pendaftar->update($updates);
                $pendaftar->delete();
                LogAktivitas::catat('arsip_trial', "Mengarsipkan Coba Gratis {$pendaftar->nama_lengkap} ({$pendaftar->no_registrasi})", $pendaftar->id);
                return response()->json($this->mapFreeTrial($pendaftar->fresh(['program', 'jadwal'])));
            }
            if ($data['status'] !== 'dibatalkan' && $pendaftar->trashed()) {
                $pendaftar->restore();
            }
        }

        if (! empty($updates)) {
            $pendaftar->update($updates);
            LogAktivitas::catat('edit_trial', "Memperbarui Coba Gratis {$pendaftar->nama_lengkap} ({$pendaftar->no_registrasi})", $pendaftar->id);
        }

        return response()->json($this->mapFreeTrial($pendaftar->fresh(['program', 'jadwal'])));
    }

    public function storePayment(Request $request)
    {
        $data = $request->validate([
            'registration_id' => ['required', 'integer', 'exists:pendaftar,id'],
            'payment_type'    => ['nullable', 'string'],
            'method'          => ['required', 'string'],
            'amount'          => ['required', 'integer', 'min:0'],
            'payment_date'    => ['nullable', 'date'],
            'admin_note'      => ['nullable', 'string', 'max:1000'],
        ]);

        $pendaftar = Pendaftar::findOrFail($data['registration_id']);
        $invoice = $pendaftar->invoice()->latest('id')->first();

        do {
            $noPembayaran = CodeGenerator::generate('PYM');
        } while (Pembayaran::where('no_pembayaran', $noPembayaran)->exists());

        $metode = $data['method'] === 'tunai' ? 'tunai' : 'transfer';
        $jenis = ($data['payment_type'] ?? '') === 'iuran_bulan_berikutnya'
            ? 'Perpanjangan Iuran Bulanan'
            : 'Registrasi + Iuran Bulan Pertama';

        $pay = Pembayaran::create([
            'no_pembayaran' => $noPembayaran,
            'pendaftar_id'  => $pendaftar->id,
            'invoice_id'    => $invoice?->id,
            'jenis'         => $jenis,
            'metode'        => $metode,
            'jumlah'        => (int) $data['amount'],
            'status'        => 'Menunggu Konfirmasi',
            'tanggal_bayar' => $data['payment_date'] ?? now()->toDateString(),
            'catatan'       => $data['admin_note'] ?? null,
        ]);

        LogAktivitas::catat(
            'catat_pembayaran',
            "Mencatat pembayaran {$noPembayaran} sebesar Rp" . number_format((int) $data['amount'], 0, ',', '.'),
            $pendaftar->id
        );

        return response()->json($this->mapPayment($pay->fresh(['pendaftar', 'pengonfirmasi', 'invoice'])), 201);
    }

    public function approvePayment(Request $request, int $id)
    {
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        $pay = Pembayaran::with(['pendaftar', 'invoice'])->findOrFail($id);

        DB::transaction(function () use ($pay, $actor) {
            $pay->update([
                'status'            => 'Terkonfirmasi',
                'dikonfirmasi_oleh' => $actor?->id,
                'dikonfirmasi_at'   => now(),
            ]);

            $pay->invoice?->update([
                'status'   => 'Lunas',
                'lunas_at' => now(),
            ]);

            $pay->pendaftar?->update(['status' => 'Aktif']);

            LogAktivitas::catat(
                'konfirmasi_pembayaran',
                "Menyetujui pembayaran {$pay->no_pembayaran} dan mengaktifkan {$pay->pendaftar?->nama_lengkap}",
                $pay->pendaftar_id
            );
        });

        return response()->json($this->mapPayment($pay->fresh(['pendaftar', 'pengonfirmasi', 'invoice'])));
    }

    public function requestReupload(Request $request, int $id)
    {
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $pay = Pembayaran::with(['pendaftar'])->findOrFail($id);
        $pay->update([
            'status'            => 'Ditolak',
            'catatan'           => 'Minta unggah ulang: ' . trim($data['reason']),
            'dikonfirmasi_oleh' => $actor?->id,
            'dikonfirmasi_at'   => now(),
        ]);

        $pay->pendaftar?->update(['status' => 'Menunggu Pembayaran']);

        LogAktivitas::catat(
            'tolak_pembayaran',
            "Meminta unggah ulang bukti {$pay->no_pembayaran}: {$data['reason']}",
            $pay->pendaftar_id
        );

        return response()->json($this->mapPayment($pay->fresh(['pendaftar', 'pengonfirmasi', 'invoice'])));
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

        $dbRole = $data['role'] === 'super_admin' ? 'admin' : 'karyawan';
        $email = strtolower(trim($data['email']));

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
        $user = User::findOrFail($id);
        $user->update(['is_active' => ! $user->is_active]);
        LogAktivitas::catat('status_admin', "Mengubah status akun {$user->email} menjadi " . ($user->is_active ? 'Aktif' : 'Nonaktif'));

        return response()->json($this->mapUser($user));
    }

    public function deleteUser(Request $request, int $id)
    {
        $this->ensureSuperAdmin($request);
        $user = User::findOrFail($id);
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
        $pengaturan = PengaturanPembayaran::saatIni();
        $data = $request->only(['nama_bank', 'no_rekening', 'atas_nama', 'transfer_aktif', 'tunai_aktif', 'instruksi_tunai', 'whatsapp_admin']);
        $pengaturan->update($data);
        LogAktivitas::catat('ubah_pengaturan', 'Memperbarui pengaturan rekening/metode pembayaran');

        return response()->json($pengaturan);
    }

    private function ensureSuperAdmin(Request $request): void
    {
        /** @var User|null $actor */
        $actor = $request->attributes->get('api_user');
        abort_unless($actor && $actor->role === 'admin', 403, 'Hanya Super Admin yang diizinkan.');
    }

    private function createRegulerRecord(array $data): Pendaftar
    {
        $program = Program::where('nama', $data['martial_art'] ?? 'Pencak Silat')->first()
            ?? Program::aktif()->first()
            ?? Program::first();
        $paket = $this->resolvePaket((string) ($data['package'] ?? 'paket_1'));
        $jadwal = $this->resolveJadwal((string) ($data['schedule'] ?? 'kamis'));
        $biayaRegistrasi = Paket::where('kode', 'REGISTRASI')->first();

        return DB::transaction(function () use ($data, $program, $paket, $jadwal, $biayaRegistrasi) {
            do {
                $code = CodeGenerator::generate('GCS');
            } while (Pendaftar::withTrashed()->where('no_registrasi', $code)->exists());

            $dbStatus = match ($data['status'] ?? 'menunggu_pembayaran') {
                'aktif' => 'Aktif',
                'draft' => 'Draft',
                default => 'Menunggu Pembayaran',
            };

            $pendaftar = Pendaftar::create([
                'no_registrasi'     => $code,
                'token'             => Str::random(32),
                'tipe'              => 'reguler',
                'nama_lengkap'      => trim($data['child_name']),
                'jenis_kelamin'     => ($data['gender'] ?? '') === 'perempuan' ? 'Perempuan' : 'Laki-laki',
                'tempat_lahir'      => trim((string) ($data['birth_place'] ?? '')) ?: 'Jakarta',
                'tanggal_lahir'     => ! empty($data['birth_date']) ? $data['birth_date'] : '2017-01-01',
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
                'program_id'        => $program?->id,
                'paket_id'          => $paket?->id,
                'jadwal_id'         => $jadwal?->id,
                'status'            => $dbStatus,
                'catatan_admin'     => '[walk_in]',
            ]);

            if ($paket) {
                $items = [];
                if ($biayaRegistrasi) {
                    $items[] = ['nama' => 'Biaya Registrasi Awal', 'jumlah' => $biayaRegistrasi->harga];
                }
                $items[] = ['nama' => 'Iuran Bulan Pertama — ' . $paket->nama, 'jumlah' => $paket->harga];
                $subtotal = array_sum(array_column($items, 'jumlah'));

                do {
                    $noInvoice = CodeGenerator::generate('INV');
                } while (Invoice::where('no_invoice', $noInvoice)->exists());

                Invoice::create([
                    'no_invoice'     => $noInvoice,
                    'pendaftar_id'   => $pendaftar->id,
                    'items'          => $items,
                    'subtotal'       => $subtotal,
                    'diskon'         => 0,
                    'total'          => $subtotal,
                    'status'         => $dbStatus === 'Aktif' ? 'Lunas' : 'Belum Dibayar',
                    'diterbitkan_at' => now(),
                ]);
            }

            return $pendaftar;
        });
    }

    private function resolvePaket(string $code): ?Paket
    {
        $isPaket2 = str_contains(strtolower($code), '2');
        return Paket::bulanan()
            ->get()
            ->first(fn (Paket $pk) => $isPaket2 ? str_contains($pk->kode . $pk->nama, '2') : str_contains($pk->kode . $pk->nama, '1'))
            ?? Paket::bulanan()->first();
    }

    private function resolveJadwal(string $schedule): ?Jadwal
    {
        $all = Jadwal::aktif()->get();
        if ($schedule === 'sabtu') {
            return $all->first(fn (Jadwal $j) => str_contains(strtolower($j->hari), 'sabtu')) ?? $all->first();
        }
        return $all->first(fn (Jadwal $j) => str_contains(strtolower($j->hari), 'kamis')) ?? $all->first();
    }

    private function mapRegistration(Pendaftar $p): array
    {
        $paketName = strtolower((string) ($p->paket?->kode . ' ' . $p->paket?->nama));
        $package = str_contains($paketName, '2') ? 'paket_2' : 'paket_1';

        $hari = strtolower((string) ($p->jadwal?->hari ?? ''));
        $schedule = $package === 'paket_2'
            ? 'sabtu_kamis'
            : (str_contains($hari, 'sabtu') ? 'sabtu' : 'kamis');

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
            'child_name'          => $p->nama_lengkap,
            'gender'              => str_contains(strtolower($p->jenis_kelamin), 'perempuan') ? 'perempuan' : 'laki_laki',
            'age'                 => $p->umur ?: 8,
            'birth_place'         => $p->tempat_lahir ?: 'Jakarta',
            'birth_date'          => $p->tanggal_lahir?->toDateString() ?? '2017-01-01',
            'address'             => $p->alamat_lengkap,
            'health_history'      => $p->riwayat_kesehatan ?: 'Tidak ada',
            'parent_name'         => $p->nama_ortu,
            'parent_whatsapp'     => $p->whatsapp,
            'parent_email'        => '-',
            'parent_instagram'    => $p->instagram ?: '-',
            'package'             => $package,
            'schedule'            => $schedule,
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

        $start = ($p->created_at ?? now())->toDateString();
        $end = ($p->created_at ?? now())->copy()->addDays(6)->toDateString();
        $scheduleNote = str_replace('[walk_in]', '', (string) $p->catatan_admin);

        return [
            'id'                 => (string) $p->id,
            'trial_code'         => $p->no_registrasi,
            'child_name'         => $p->nama_lengkap,
            'parent_name'        => $p->nama_ortu,
            'parent_whatsapp'    => $p->whatsapp,
            'confirmed_schedule' => trim($scheduleNote) ?: ($p->jadwal ? "{$p->jadwal->hari}, {$p->jadwal->rentang}" : ''),
            'total_meetings'     => 3,
            'completed_meetings' => $status === 'selesai' ? 3 : ($status === 'sedang_berjalan' ? 1 : 0),
            'status'             => $status,
            'trial_period_start' => $start,
            'trial_period_end'   => $end,
            'martial_art'        => $p->program?->nama ?? 'Pencak Silat',
            'source'             => str_contains((string) $p->catatan_admin, '[walk_in]') ? 'walk_in' : 'publik',
            'created_at'         => $p->created_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }

    private function mapPayment(Pembayaran $pay): array
    {
        $status = match ($pay->status) {
            'Terkonfirmasi' => 'terkonfirmasi',
            default         => 'menunggu_konfirmasi',
        };

        $logs = [];
        if ($pay->bukti_url) {
            $logs[] = [
                'id'         => "up-{$pay->id}",
                'version'    => 'Foto #1',
                'fileName'   => $pay->nama_file_bukti ?: basename((string) $pay->bukti),
                'previewUrl' => $pay->bukti_url,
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
            'payment_date'    => $pay->tanggal_bayar?->toDateString() ?? now()->toDateString(),
            'status'          => $status,
            'proof_image_url' => $pay->bukti_url,
            'admin_note'      => $pay->catatan,
            'recorded_by'     => $pay->pengonfirmasi?->name ?? 'Orang Tua / Wali',
            'duration_months' => 1,
            'discount_amount' => 0,
            'upload_logs'     => $logs,
            'reupload_count'  => count($logs) ?: 1,
            'created_at'      => $pay->created_at?->toIso8601String() ?? now()->toIso8601String(),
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
