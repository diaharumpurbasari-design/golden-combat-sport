<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Jadwal;
use App\Models\Paket;
use App\Models\Pembayaran;
use App\Models\Pendaftar;
use App\Models\PengaturanPembayaran;
use App\Models\Program;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\WebsiteTestCase;

class PendaftaranTest extends WebsiteTestCase
{
    private function anggota(): Pendaftar
    {
        $this->post('/register', $this->form())->assertSessionHasNoErrors()->assertRedirect();

        return Pendaftar::sole();
    }

    private function admin(): User
    {
        $user = User::create(['name' => 'Admin', 'email' => 'admin@example.test', 'password' => Str::random(), 'role' => 'admin', 'is_active' => true]);
        $token = Str::random();
        Cache::put('gcs_api_token:'.$token, $user->id, 60);
        $this->withToken($token);

        return $user;
    }

    public function test_pengiriman_ulang_dan_dua_anak_satu_wali(): void
    {
        $this->get('/register')->assertOk();
        $p = $this->anggota();
        $this->withCookie(config('session.cookie'), session()->getId());
        $this->post('/register', $this->form())->assertRedirect(route('register.success', $p->token));
        $this->assertDatabaseCount('invoice', 1)->assertDatabaseCount('log_aktivitas', 1);
        $this->assertSame(300000, Invoice::sole()->total);
        $this->get(route('register.success', $p->token))->assertOk()->assertSee($p->no_registrasi);
        $this->post('/register', $this->form('Anak Kedua'))->assertSessionHasNoErrors();
        $this->assertDatabaseCount('pendaftar', 2)->assertDatabaseCount('invoice', 2);
    }

    public function test_identitas_sama_tanpa_sesi_asal_hanya_mendapat_pesan_validasi(): void
    {
        $p = $this->anggota();
        $this->app['session']->invalidate();
        $this->postJson('/register', $this->form())->assertUnprocessable()->assertJsonValidationErrors('whatsapp')->assertDontSee($p->token);
        $this->assertDatabaseCount('pendaftar', 1)->assertDatabaseCount('invoice', 1);
    }

    public function test_trial_arsip_dan_admin_memakai_aturan_nomor_yang_sama(): void
    {
        $form = array_replace($this->form(), ['tipe' => 'free_trial', 'paket' => null]);
        $this->post('/register', $form)->assertSessionHasNoErrors();
        $this->admin();
        $id = Pendaftar::sole()->id;
        $this->putJson("/api/admin/free-trials/$id", ['status' => 'dibatalkan'])->assertOk();
        $data = ['child_name' => 'Kedua', 'parent_name' => 'Wali', 'parent_whatsapp' => '+62 812-1111-0000', 'birth_date' => '2016-01-15'];
        $this->postJson('/api/admin/free-trials', $data)->assertUnprocessable()->assertJsonValidationErrors('whatsapp');
        $data['parent_whatsapp'] = '081211110002';
        $id = $this->postJson('/api/admin/free-trials', $data)->assertCreated()->json('id');
        $this->putJson("/api/admin/free-trials/$id", ['parent_whatsapp' => '081211110000'])->assertUnprocessable();
        $this->assertDatabaseCount('invoice', 0)->assertDatabaseCount('reservasi_jadwal', 0);
    }

    public function test_kuota_dua_sesi_arsip_dan_pemulihan(): void
    {
        Jadwal::query()->update(['kuota' => 1]);
        $this->post('/register', array_replace($this->form(), ['paket' => 'PAKET2', 'jadwal_id' => null]))->assertSessionHasNoErrors();
        $this->assertDatabaseCount('reservasi_jadwal', 2);
        $this->assertSame(400000, Invoice::sole()->total);
        $p = Pendaftar::sole();
        $this->postJson('/register', $this->form('Adik'))->assertJsonValidationErrors('jadwal_id');
        $this->actingAs($this->admin());
        $this->get('/admin/jadwal')->assertOk()->assertSee('Terisi');
        $this->get('/admin/jadwal/1/edit')->assertOk()->assertSee('Kuota peserta');
        $this->get('/admin/pendaftar/'.$p->id)->assertOk();
        $this->delete('/admin/pendaftar/'.$p->id)->assertRedirect();
        $this->assertDatabaseCount('reservasi_jadwal', 0);
        $this->post('/register', $this->form('Adik'))->assertSessionHasNoErrors();
        $this->patch('/admin/pendaftar/'.$p->id.'/pulihkan')->assertSessionHasErrors('paket');
        $this->assertSoftDeleted($p)->assertDatabaseCount('reservasi_jadwal', 1);
    }

    public function test_impor_dibatalkan_utuh_bila_salah_satu_baris_gagal(): void
    {
        $this->admin();
        Jadwal::query()->update(['kuota' => 1]);
        $row = ['child_name' => 'Satu', 'parent_name' => 'Wali', 'parent_whatsapp' => '081211110000', 'birth_date' => '2016-01-15', 'schedule' => 'kamis'];
        $this->postJson('/api/admin/registrations/import', ['rows' => [$row, array_replace($row, ['child_name' => 'Dua'])]])
            ->assertUnprocessable()->assertJsonValidationErrors('rows.1');
        $this->assertDatabaseCount('pendaftar', 0)->assertDatabaseCount('reservasi_jadwal', 0)->assertDatabaseCount('invoice', 0);
        $this->postJson('/api/admin/registrations', $row)->assertCreated();
        $this->postJson('/api/admin/registrations', $row)->assertUnprocessable();
        $this->assertDatabaseCount('invoice', 1);
    }

    public function test_tolak_kirim_ulang_setujui_dan_perpanjang_sekali(): void
    {
        $p = $this->anggota();
        $url = '/pembayaran/'.$p->token;
        $this->get($url)->assertOk()->assertSee('invoice_id');
        $data = ['metode' => 'tunai', 'invoice_id' => Invoice::sole()->id];
        $this->post($url, $data)->assertSessionHas('success');
        $this->postJson($url, $data)->assertJsonValidationErrors('pembayaran');
        $this->admin();
        $id = Pembayaran::sole()->id;
        $this->postJson("/api/admin/payments/$id/reupload", ['reason' => 'Coba lagi'])->assertOk()->assertJsonPath('status', 'perlu_perbaikan');
        $this->postJson("/api/admin/payments/$id/approve")->assertUnprocessable();
        $this->post($url, $data)->assertSessionHas('success');
        $baru = Pembayaran::latest('id')->first()->id;
        $this->postJson("/api/admin/payments/$baru/approve")->assertOk();
        $this->postJson("/api/admin/payments/$baru/reupload", ['reason' => 'Terlambat'])->assertUnprocessable();
        $this->assertSame('Aktif', $p->fresh()->status);
        $this->assertSame('Lunas', Invoice::sole()->status);
        $renewal = ['token' => $p->token, 'paket_id' => Paket::where('kode', 'PAKET2')->value('id'), 'durasi_bulan' => 3];
        $this->post('/cek-status/perpanjang', $renewal)->assertRedirect($url);
        $this->post('/cek-status/perpanjang', $renewal)->assertRedirect($url);
        $this->assertDatabaseCount('invoice', 2)->assertDatabaseCount('reservasi_jadwal', 2);
        $this->postJson($url, $data)->assertJsonValidationErrors('pembayaran');
        $data['invoice_id'] = Invoice::latest('id')->value('id');
        $this->post($url, $data)->assertSessionHas('success');
        $this->assertDatabaseHas('pembayaran', ['durasi_bulan' => 3, 'jumlah' => 750000]);
    }

    public function test_pembayaran_admin_memakai_invoice_yang_sama(): void
    {
        $p = $this->anggota();
        $id = Invoice::sole()->id;
        $this->admin();
        $data = ['registration_id' => $p->id, 'method' => 'tunai', 'amount' => 375000, 'duration_months' => 3, 'discount_amount' => 225000];
        $this->postJson('/api/admin/payments', $data)->assertCreated();
        $this->postJson('/api/admin/payments', $data)->assertUnprocessable();
        $this->assertSame($id, Invoice::sole()->id);
        $this->assertSame(375000, Invoice::sole()->total);
        $this->assertSame($id, Pembayaran::sole()->invoice_id);
        $this->assertSame(3, Pembayaran::sole()->durasi_bulan);
    }

    public function test_ubah_paket_dan_kuota_menjaga_isi_tagihan(): void
    {
        $p = $this->anggota();
        $this->admin();
        $url = '/api/admin/registrations/'.$p->id;
        $lama = Invoice::sole();
        $kamis = $p->jadwal_id;
        $sabtu = Jadwal::where('hari_ke', 6)->firstOrFail();
        $sabtu->update(['kuota' => 1]);
        $this->post('/register', array_replace($this->form('Adik'), ['jadwal_id' => $sabtu->id]))->assertSessionHasNoErrors();
        $baru = ['package' => 'paket_2', 'schedule' => 'sabtu_kamis'];
        $this->putJson($url, $baru)->assertUnprocessable()->assertJsonValidationErrors('paket');
        $this->assertSame(300000, $lama->fresh()->total);
        $this->assertSame($kamis, $p->fresh()->jadwal_id);
        $this->assertDatabaseCount('reservasi_jadwal', 2);

        $sabtu->update(['kuota' => 2]);
        $this->putJson($url, $baru)->assertOk()->assertJsonPath('schedule', 'sabtu_kamis');
        $this->assertSame(400000, $lama->fresh()->total);
        $this->assertDatabaseCount('reservasi_jadwal', 3)->assertDatabaseCount('invoice', 2);
        $bayar = ['metode' => 'tunai', 'invoice_id' => $lama->id, 'total_invoice' => 300000];
        $this->postJson('/pembayaran/'.$p->token, $bayar)->assertJsonValidationErrors('pembayaran');
        $this->assertDatabaseCount('pembayaran', 0);
        $bayar['total_invoice'] = 400000;
        $this->post('/pembayaran/'.$p->token, $bayar)->assertSessionHas('success');
        $this->putJson($url, ['package' => 'paket_1'])->assertJsonValidationErrors('status');
        $this->putJson($url, ['status' => 'kedaluwarsa'])->assertJsonValidationErrors('status');
        $this->assertSame('Perlu Verifikasi', $p->fresh()->status);
        $this->assertSame(400000, Pembayaran::sole()->jumlah);
    }

    public function test_admin_tidak_mendapat_paket_pengganti_atau_jadwal_salah(): void
    {
        $this->admin();
        $row = ['child_name' => 'Anak', 'parent_name' => 'Wali', 'parent_whatsapp' => '081211110000', 'birth_date' => '2016-01-15'];
        $this->postJson('/api/admin/registrations', $row + ['schedule' => 'sabtu_kamis'])->assertJsonValidationErrors('schedule');
        Paket::where('kode', 'PAKET2')->update(['is_active' => false]);
        $this->postJson('/api/admin/registrations', $row + ['package' => 'paket_2'])->assertJsonValidationErrors('package');
        $this->assertDatabaseCount('pendaftar', 0);
        $id = $this->postJson('/api/admin/registrations', $row)->assertCreated()->assertJsonPath('schedule', 'belum_ditentukan')->json('id');
        $this->assertDatabaseCount('reservasi_jadwal', 0);
        $this->putJson('/api/admin/registrations/'.$id, ['address' => str_repeat('a', 201)])->assertJsonValidationErrors('address');
        $this->putJson('/api/admin/registrations/'.$id, ['schedule' => 'sabtu'])->assertOk();
        $this->assertDatabaseCount('reservasi_jadwal', 1);
    }

    private function folderBuktiUji(): string
    {
        $dir = storage_path('framework/testing/gcs-'.Str::uuid());
        File::ensureDirectoryExists($dir.'/public');
        $this->beforeApplicationDestroyed(static fn () => File::deleteDirectory($dir));
        $this->app->usePublicPath($dir.'/public');
        config(['filesystems.disks.local.root' => $dir.'/private']);
        Storage::forgetDisk('local');

        return $dir;
    }

    public function test_bukti_transfer_wali_disimpan_privat_dan_dapat_dibuka_kedua_panel(): void
    {
        $dir = $this->folderBuktiUji();
        $p = $this->anggota();
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
        File::put($dir.'/bukti.png', $png);
        $this->post('/pembayaran/'.$p->token, [
            'invoice_id' => Invoice::sole()->id, 'metode' => 'transfer',
            'bukti' => new UploadedFile($dir.'/bukti.png', 'contoh.png', 'image/png', null, true),
        ])->assertSessionHasNoErrors()->assertSessionHas('success');
        $bayar = Pembayaran::sole();
        $this->assertCount(0, File::allFiles(public_path()));
        $this->assertSame($png, Storage::disk('local')->get($bayar->bukti));
        $web = '/admin/pembayaran/'.$bayar->id.'/bukti';
        $api = '/api/admin/payments/'.$bayar->id.'/proof';
        $this->get($web)->assertRedirect(route('login'));
        $this->getJson($api)->assertUnauthorized();
        $this->actingAs($this->admin());
        $this->get('/admin/pendaftar/'.$p->id)->assertOk()->assertSee(url($web))->assertDontSee($bayar->bukti);
        $this->getJson('/api/admin/bootstrap')->assertOk()->assertJsonPath('payments.0.proof_image_url', $api)
            ->assertJsonPath('payments.0.upload_logs.0.previewUrl', $api);
        foreach ([$web, $api] as $url) {
            $res = $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/png');
            $this->assertHalamanPribadi($res);
            $this->assertSame($png, File::get($res->baseResponse->getFile()->getPathname()));
        }
    }

    public function test_bukti_lama_tetap_terbaca_dari_panel_setelah_disalin_ke_penyimpanan_privat(): void
    {
        $this->folderBuktiUji();
        $p = $this->anggota();
        $this->post('/pembayaran/'.$p->token, ['invoice_id' => Invoice::sole()->id, 'metode' => 'tunai'])->assertSessionHas('success');
        $bayar = Pembayaran::sole();
        $bayar->update(['bukti' => 'uploads/bukti/bukti-contoh.pdf']);
        File::ensureDirectoryExists(public_path('uploads/bukti'));
        File::put(public_path($bayar->bukti), "%PDF-1.4\n% lama\n%%EOF\n");
        $this->actingAs($this->admin());
        $url = '/admin/pembayaran/'.$bayar->id.'/bukti';
        $this->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $salinan = "%PDF-1.4\n% privat\n%%EOF\n";
        Storage::disk('local')->put('bukti/bukti-contoh.pdf', $salinan);
        $res = $this->get($url)->assertOk();
        $this->assertSame($salinan, File::get($res->baseResponse->getFile()->getPathname()));
        $this->assertSame('uploads/bukti/bukti-contoh.pdf', $bayar->fresh()->bukti);
    }

    public function test_pembayaran_dan_bukti_admin_tersimpan_bersama_tanpa_file_ganda(): void
    {
        $dir = $this->folderBuktiUji();
        $p = $this->anggota();
        $this->admin();
        $bukti = function (string $nama) use ($dir) {
            $path = $dir.'/'.$nama;
            File::put($path, "%PDF-1.4\n% $nama\n%%EOF\n");

            return new UploadedFile($path, $nama, 'application/pdf', null, true);
        };
        $data = ['registration_id' => $p->id, 'method' => 'tunai', 'amount' => 300000];
        $lampiran = [['file' => $bukti('satu.pdf')], ['file' => $bukti('dua.pdf')]];
        $res = $this->post('/api/admin/payments', $data + ['lampiran' => $lampiran], ['Accept' => 'application/json']);
        $res->assertCreated()->assertJsonCount(2, 'upload_logs');
        $awal = Storage::disk('local')->files('bukti');
        $this->assertCount(2, $awal);
        $this->assertDatabaseCount('pembayaran_bukti', 2);
        $this->post('/api/admin/payments', $data + ['lampiran' => [['file' => $bukti('ulang.pdf')]]], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('pembayaran');
        $this->assertSame($awal, Storage::disk('local')->files('bukti'));
        $this->assertDatabaseCount('pembayaran', 1)->assertDatabaseCount('pembayaran_bukti', 2);
        $id = Pembayaran::sole()->id;
        $res = $this->post("/api/admin/payments/$id/proof", ['bukti' => $bukti('tiga.pdf')])->assertCreated()->assertJsonCount(3, 'upload_logs');
        $this->assertCount(3, Storage::disk('local')->files('bukti'));
        $this->assertCount(0, File::allFiles(public_path()));
        foreach ($res->json('upload_logs') as $log) {
            $url = $log['previewUrl'];
            $this->assertMatchesRegularExpression("~^/api/admin/payments/$id/proof/[0-9]+$~", $url);
            $pdf = $this->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf');
            $this->assertHalamanPribadi($pdf);
            $this->assertStringContainsString($log['fileName'], File::get($pdf->baseResponse->getFile()->getPathname()));
        }
    }

    public function test_periode_trial_dan_reservasi_sesuai_di_admin_dan_cek_status(): void
    {
        $this->actingAs($this->admin());
        $mulai = today()->addWeek();
        $sampai = $mulai->copy()->addDays(6)->toDateString();
        $tanggal = today()->subYears(9)->toDateString();
        $data = [
            'child_name' => 'Anak', 'parent_name' => 'Wali', 'parent_whatsapp' => '081211110000',
            'birth_date' => $tanggal, 'gender' => 'Perempuan', 'schedule' => 'kamis', 'status' => 'terkonfirmasi',
            'trial_period_start' => $mulai->toDateString(), 'trial_period_end' => $sampai,
        ];
        $this->postJson('/api/admin/free-trials', $data)->assertCreated()->assertJsonPath('trial_period_end', $sampai);
        $p = Pendaftar::sole();
        $this->assertSame('Perempuan', $p->jenis_kelamin);
        $this->assertDatabaseCount('reservasi_jadwal', 1);
        $this->getJson('/api/admin/bootstrap')->assertOk()->assertJsonPath('freeTrials.0.trial_period_start', $mulai->toDateString());
        $this->post('/cek-status', ['q' => $p->no_registrasi, 'tanggal_lahir' => $tanggal, 'wa_last4' => '0000'])
            ->assertOk()->assertSeeText($p->no_registrasi)->assertSee('Kamis');
        $p->jadwal->update(['is_active' => false]);
        $this->get('/admin/pendaftar/'.$p->id)->assertOk()->assertSee('nonaktif')->assertSee('Terkonfirmasi');
        $this->put('/admin/pendaftar/'.$p->id, ['status' => 'Terkonfirmasi', 'catatan_admin' => 'Uji'])->assertSessionHasNoErrors();
        $this->assertDatabaseCount('reservasi_jadwal', 1);
        $this->putJson('/api/admin/free-trials/'.$p->id, ['status' => 'selesai'])->assertOk();
        $this->assertDatabaseCount('reservasi_jadwal', 0);
    }

    private function formulirStatus(TestResponse $halaman, string $kolom): array
    {
        $doc = new \DOMDocument();
        $doc->loadHTML($halaman->assertOk()->getContent(), LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
        $xpath = new \DOMXPath($doc);
        $form = $xpath->query("//form[.//input[@name='$kolom']]")->item(0);
        $this->assertNotNull($form, 'Formulir untuk '.$kolom);
        $this->assertSame('POST', strtoupper($form->getAttribute('method')));
        $this->assertSame(url('/cek-status'), $form->getAttribute('action'));
        $input = [];
        foreach ($xpath->query('.//input[@name]', $form) as $item) {
            $input[$item->getAttribute('name')] = $item->getAttribute('value');
        }
        $this->assertNotEmpty($input['_token']);

        return $input;
    }

    public function test_tombol_sukses_dan_cek_status_memakai_formulir_tanpa_identitas_di_url(): void
    {
        $p = $this->anggota();
        $sukses = $this->get(route('register.success', $p->token));
        $siapkan = $this->formulirStatus($sukses, 'q');
        $form = $this->formulirStatus($this->post('/cek-status', $siapkan)->assertDontSeeText($p->nama_lengkap), 'wa_last4');
        $this->assertSame($p->no_registrasi, $form['q']);
        $form['q'] = str_replace('-', '', $form['q']);
        $form['tanggal_lahir'] = $this->form()['tanggal_lahir'];
        $form['wa_last4'] = '0000';
        $this->post('/cek-status', $form)->assertOk()->assertSeeText($p->nama_lengkap)->assertSeeText(Invoice::sole()->no_invoice);
    }

    public function test_lupa_nomor_meneruskan_pilihan_tanpa_parameter_pribadi_di_url(): void
    {
        $p = $this->anggota();
        $cari = $this->formulirStatus($this->get('/cek-status?mode=lupa'), 'nama_anak');
        $cari['nama_anak'] = $p->nama_lengkap;
        $cari['wa_full'] = $this->form()['whatsapp'];
        $cari['tanggal_lahir'] = $this->form()['tanggal_lahir'];
        $hasil = $this->post('/cek-status', $cari)->assertSeeText($p->no_registrasi);
        $pilihan = $this->formulirStatus($hasil, 'q');
        $lanjut = $this->post('/cek-status', $pilihan)->assertDontSeeText(Invoice::sole()->no_invoice);
        $form = $this->formulirStatus($lanjut, 'wa_last4');
        $this->assertSame($p->no_registrasi, $form['q']);
        $this->assertSame($cari['tanggal_lahir'], $form['tanggal_lahir']);
        $this->assertSame('', $form['wa_last4']);
    }

    public function test_tautan_cek_status_lama_diarahkan_ke_formulir_bersih(): void
    {
        $p = $this->anggota();
        $lama = ['q' => $p->no_registrasi, 'tanggal_lahir' => $this->form()['tanggal_lahir'], 'wa_last4' => '0000'];
        $this->get('/cek-status?'.http_build_query($lama))->assertRedirect('/cek-status')->assertDontSee($p->token);
        $this->get('/cek-status?mode=lupa&nama_anak=Contoh')->assertRedirect('/cek-status?mode=lupa');
        $this->get('/cek-status')->assertOk()->assertDontSee($p->no_registrasi);
    }

    public function test_kesalahan_pembayaran_kembali_ke_formulir_asal_meski_tab_lain_dibuka(): void
    {
        $p = $this->anggota();
        $url = '/pembayaran/'.$p->token;
        $this->withCookie(config('session.cookie'), session()->getId());
        $this->get($url)->assertOk();
        $this->get('/cek-status')->assertOk();
        $this->post($url, ['invoice_id' => Invoice::sole()->id, 'metode' => 'transfer'])
            ->assertSessionHasErrors('bukti')->assertRedirect($url);
        $this->assertDatabaseCount('pembayaran', 0);
    }

    public function test_gagal_perpanjangan_kembali_ke_cek_status_tanpa_menyalin_token_ke_isian_lama(): void
    {
        $p = $this->anggota();
        $this->withCookie(config('session.cookie'), session()->getId());
        $this->get('/register')->assertOk();
        $this->post('/cek-status/perpanjang', ['token' => $p->token])->assertSessionHasErrors('paket_id')
            ->assertRedirect('/cek-status')->assertSessionMissing('_old_input.token');
    }

    public function test_pesan_batas_pembayaran_tetap_kembali_ke_tagihan_yang_dikirim(): void
    {
        $p = $this->anggota();
        $url = '/pembayaran/'.$p->token;
        $this->withCredentials()->withCookie(config('session.cookie'), session()->getId());
        $this->get('/cek-status')->assertOk();
        for ($i = 0; $i < 10; $i++) {
            $this->postJson($url, [])->assertUnprocessable();
        }
        $this->post($url)->assertRedirect($url)->assertHeader('Retry-After')->assertSessionHas('error');
    }

    private function assertHalamanPribadi(TestResponse $response, string $referrer = 'no-referrer'): void
    {
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $this->assertTrue($response->headers->hasCacheControlDirective('private'));
        $response->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertHeader('Referrer-Policy', $referrer);
    }

    public function test_halaman_wali_dan_admin_meminta_browser_tidak_menyimpan_respons(): void
    {
        $p = $this->anggota();
        foreach (['/cek-status', '/register/sukses/'.$p->token, '/pembayaran/'.$p->token, '/invoice/'.$p->token] as $url) {
            $this->assertHalamanPribadi($this->get($url)->assertOk());
        }
        $this->assertHalamanPribadi($this->get('/admin/login')->assertOk(), 'same-origin');
        $this->actingAs($this->admin());
        $this->assertHalamanPribadi($this->get('/admin/pendaftar/'.$p->id)->assertOk(), 'same-origin');
        $this->assertHalamanPribadi($this->getJson('/api/admin/bootstrap')->assertOk());
    }

    public function test_halaman_publik_membatasi_frame_dan_tujuan_formulir_tanpa_menutup_indeks(): void
    {
        $response = $this->get('/register')->assertOk()->assertHeaderMissing('X-Robots-Tag')
            ->assertHeader('X-Frame-Options', 'DENY')->assertHeader('X-Content-Type-Options', 'nosniff');
        $policy = $response->headers->get('Content-Security-Policy');
        $this->assertStringContainsString("frame-ancestors 'none'", $policy);
        $this->assertStringContainsString("form-action 'self'", $policy);
        $this->assertStringContainsString("base-uri 'none'", $policy);
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
    }

    public function test_pembayaran_langsung_admin_tidak_dapat_dicatat_dua_kali(): void
    {
        $p = $this->anggota();
        $this->actingAs($this->admin());
        $data = ['pendaftar_id' => $p->id, 'metode' => 'tunai', 'jumlah' => 300000,
            'tanggal_bayar' => today()->toDateString(), 'diterima' => 1];
        $this->get('/admin/pembayaran/catat')->assertOk()->assertSee($p->no_registrasi);
        $this->post('/admin/pembayaran', $data)->assertSessionHasNoErrors()->assertRedirect();
        $this->postJson('/admin/pembayaran', $data)->assertUnprocessable()->assertJsonValidationErrors('pembayaran');
        $this->assertSame('Terkonfirmasi', Pembayaran::sole()->status);
        $this->assertSame('Lunas', Invoice::sole()->status);
        $this->assertSame('Aktif', $p->fresh()->status);
    }

    public function test_batas_kiriman_terpisah_untuk_setiap_aksi(): void
    {
        $p = $this->anggota();
        $this->withCredentials()->withCookie(config('session.cookie'), session()->getId());
        for ($i = 0; $i < 9; $i++) {
            $this->postJson('/register', [])->assertUnprocessable();
        }
        $this->postJson('/register', [])->assertStatus(429)->assertHeader('Retry-After');
        $this->post('/pembayaran/'.$p->token, ['metode' => 'tunai', 'invoice_id' => Invoice::sole()->id])->assertSessionHas('success');
    }

    private function bayarLaluPerpanjang(): Pendaftar
    {
        $p = $this->anggota();
        $this->post('/pembayaran/'.$p->token, ['metode' => 'tunai', 'invoice_id' => Invoice::sole()->id])->assertSessionHas('success');
        $this->admin();
        $this->postJson('/api/admin/payments/'.Pembayaran::sole()->id.'/approve')->assertOk();
        $this->post('/cek-status/perpanjang', [
            'token' => $p->token, 'paket_id' => Paket::where('kode', 'PAKET2')->value('id'), 'durasi_bulan' => 3,
        ])->assertRedirect('/pembayaran/'.$p->token);

        return $p;
    }

    public function test_invoice_perpanjangan_tidak_memakai_metode_invoice_lama(): void
    {
        $p = $this->bayarLaluPerpanjang();
        $url = '/invoice/'.$p->token;
        $id = Invoice::latest('id')->firstOrFail()->id;
        $this->get($url)->assertOk()->assertSeeText('Menunggu Pembayaran');
        $this->post('/pembayaran/'.$p->token, ['metode' => 'tunai', 'invoice_id' => $id])->assertSessionHas('success');
        $this->get($url)->assertOk()->assertSeeText('Tunai');
        $this->postJson('/api/admin/payments/'.Pembayaran::latest('id')->value('id').'/reupload', ['reason' => 'Ulangi'])->assertOk();
        $this->get($url)->assertOk()->assertSeeText('Menunggu Pembayaran');
    }

    public function test_struk_tetap_merujuk_invoice_asli_setelah_ganti_paket_dan_harga(): void
    {
        $p = $this->bayarLaluPerpanjang();
        Paket::whereIn('kode', ['REGISTRASI', 'PAKET1'])->update(['harga' => 200000]);
        $this->getJson('/api/admin/bootstrap')->assertOk()
            ->assertJsonPath('payments.0.invoice_items.0.jumlah', 150000)
            ->assertJsonPath('payments.0.invoice_items.1.jumlah', 150000)
            ->assertJsonPath('payments.0.amount', 300000);
        $this->assertSame('PAKET2', $p->fresh()->paket->kode);
    }

    public function test_tautan_struk_menampilkan_transaksi_yang_dibagikan_setelah_perpanjangan(): void
    {
        $p = $this->bayarLaluPerpanjang();
        $link = $this->getJson('/api/admin/payments/'.Pembayaran::sole()->id.'/receipt')->assertOk()->json('url');
        $this->assertIsString($link);
        $struk = $this->withoutToken()->get($link)->assertOk()->assertSeeText(Invoice::oldest('id')->value('no_invoice'))
            ->assertSeeText(Pembayaran::sole()->no_pembayaran)->assertSeeText('LUNAS')
            ->assertDontSee(Invoice::latest('id')->value('no_invoice'))->assertDontSee($p->token);
        $this->assertHalamanPribadi($struk);
        $this->travel(8)->days();
        $this->assertHalamanPribadi($this->get($link)->assertForbidden());
    }

    public function test_metode_yang_dinonaktifkan_setelah_form_dibuka_tidak_bisa_dipilih(): void
    {
        $p = $this->anggota();
        $url = '/pembayaran/'.$p->token;
        $this->get($url)->assertOk()->assertSee('value="tunai"', false);
        PengaturanPembayaran::saatIni()->update(['tunai_aktif' => false, 'transfer_aktif' => false]);
        $this->postJson($url, ['invoice_id' => Invoice::sole()->id, 'metode' => 'tunai'])->assertUnprocessable()->assertJsonValidationErrors('metode');
        $this->postJson($url, ['invoice_id' => Invoice::sole()->id, 'metode' => 'transfer'])->assertJsonValidationErrors('metode');
        $this->get($url)->assertOk()->assertSeeText('Belum ada metode pembayaran aktif')->assertDontSee('name="invoice_id"', false);
        $this->assertDatabaseCount('pembayaran', 0);
    }

    public function test_diskon_mengikuti_harga_invoice_terbit_dan_tanggal_pembayaran_admin(): void
    {
        $p = $this->anggota();
        $this->admin();
        Paket::where('kode', 'PAKET1')->update(['harga' => 200000]);
        $tanggal = now()->subDay()->toDateString();
        $this->postJson('/api/admin/payments', [
            'registration_id' => $p->id, 'method' => 'tunai', 'amount' => 250000, 'payment_date' => $tanggal,
            'duration_months' => 1, 'discount_amount' => 50000,
        ])->assertCreated()->assertJsonPath('invoice_items.1.jumlah', 150000)->assertJsonPath('discount_amount', 50000)
            ->assertJsonPath('payment_date', $tanggal);
        $this->getJson('/api/admin/payments/'.Pembayaran::sole()->id.'/receipt')->assertNotFound();
        $this->assertSame(300000, Invoice::sole()->subtotal);
        $this->assertSame(250000, Invoice::sole()->total);
    }

    public function test_jadwal_terisi_tidak_bisa_dihapus_dipindah_atau_diperkecil_melewati_kuota(): void
    {
        $p = $this->anggota();
        $this->post('/register', $this->form('Adik'))->assertSessionHasNoErrors();
        $this->actingAs($this->admin());
        $url = '/admin/jadwal/'.$p->jadwal_id;
        $jadwal = ['hari' => 'Kamis', 'jam_mulai' => '16:30', 'jam_selesai' => '18:00', 'label' => 'Sore', 'is_active' => true];
        $this->putJson($url, $jadwal + ['kuota' => 1])->assertJsonValidationErrors('kuota');
        $this->putJson($url, array_replace($jadwal, ['hari' => 'Jumat']))->assertJsonValidationErrors('hari');
        $this->deleteJson($url)->assertJsonValidationErrors('jadwal');
        $this->put($url, $jadwal + ['kuota' => 2])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertDatabaseHas('jadwal', ['id' => $p->jadwal_id, 'hari' => 'Kamis', 'kuota' => 2]);
        $this->assertDatabaseCount('reservasi_jadwal', 2);
    }

    public function test_kasir_menerima_durasi_dan_harga_perpanjangan_yang_sudah_terbit(): void
    {
        $this->bayarLaluPerpanjang();
        Paket::where('kode', 'PAKET2')->update(['harga' => 300000]);
        $this->getJson('/api/admin/bootstrap')->assertOk()
            ->assertJsonPath('registrations.0.open_invoice.duration_months', 3)
            ->assertJsonPath('registrations.0.open_invoice.renewal', true)
            ->assertJsonPath('registrations.0.open_invoice.tuition', 750000)
            ->assertJsonPath('registrations.0.open_invoice.registration_fee', 0);
    }

    public function test_admin_tidak_memilih_program_yang_belum_aktif_atau_salah_nama(): void
    {
        $this->admin();
        $row = ['child_name' => 'Anak', 'parent_name' => 'Wali', 'parent_whatsapp' => '081211110000', 'birth_date' => '2016-01-15'];
        $this->getJson('/api/admin/bootstrap')->assertOk()->assertJsonPath('branches', ['Silat']);
        $this->postJson('/api/admin/registrations', $row + ['martial_art' => 'Karate'])->assertJsonValidationErrors('martial_art');
        $this->postJson('/api/admin/free-trials', $row + ['martial_art' => 'Sliat'])->assertJsonValidationErrors('martial_art');
        $this->postJson('/api/admin/registrations/import', ['rows' => [$row, $row + ['martial_art' => 'Karate']]])
            ->assertJsonValidationErrors('rows.1');
        $this->assertDatabaseCount('pendaftar', 0)->assertDatabaseCount('invoice', 0);
        $this->postJson('/api/admin/registrations', $row + ['martial_art' => 'Silat'])->assertCreated()->assertJsonPath('martial_art', 'Silat');
        Program::query()->update(['status' => 'segera_hadir']);
        $this->postJson('/api/admin/free-trials', $row)->assertJsonValidationErrors('martial_art');
    }

    public function test_admin_dan_impor_tidak_mengisi_tanggal_lahir_fiktif(): void
    {
        $this->admin();
        $row = ['child_name' => 'Anak', 'parent_name' => 'Wali', 'parent_whatsapp' => '081211110000'];
        $this->postJson('/api/admin/registrations', $row)->assertJsonValidationErrors('birth_date');
        $this->postJson('/api/admin/free-trials', $row)->assertJsonValidationErrors('birth_date');
        $this->postJson('/api/admin/registrations/import', ['rows' => [$row]])->assertJsonValidationErrors('rows.0.birth_date');
        $this->assertDatabaseCount('pendaftar', 0)->assertDatabaseCount('invoice', 0);
    }

    public function test_perubahan_biaya_dari_dua_panel_sinkron_dan_tidak_mengubah_invoice_lama(): void
    {
        $this->anggota();
        $this->actingAs($this->admin());
        $reg = Paket::where('kode', 'REGISTRASI')->firstOrFail();
        $data = $reg->only(['kode', 'nama', 'tipe', 'is_active']);
        $this->put('/admin/paket/'.$reg->id, $data + ['harga' => 170000])->assertSessionHasNoErrors();
        $this->getJson('/api/admin/bootstrap')->assertJsonPath('settings.biaya_registrasi', 170000);
        $this->putJson('/api/admin/settings', ['biaya_registrasi' => 0])->assertOk()->assertJsonPath('biaya_registrasi', 0);
        $this->assertSame(0, $reg->fresh()->harga);
        $this->assertSame(300000, Invoice::sole()->total);
        $this->post('/register', $this->form('Adik'))->assertSessionHasNoErrors();
        $this->assertSame(150000, Invoice::latest('id')->firstOrFail()->total);
        $this->deleteJson('/admin/paket/'.$reg->id)->assertUnprocessable();
        $this->assertNotNull($reg->fresh());
    }

    public function test_paket_terakhir_dan_riwayat_pendaftar_arsip_tetap_ada(): void
    {
        $p = $this->anggota();
        $this->actingAs($this->admin());
        $this->delete('/admin/pendaftar/'.$p->id)->assertSessionHasNoErrors();
        $url = '/api/admin/paket/'.$p->paket_id;
        $this->deleteJson($url)->assertUnprocessable();
        $this->assertSame($p->paket_id, Pendaftar::withTrashed()->sole()->paket_id);
        $this->putJson($url, ['is_active' => false])->assertOk();
        $last = Paket::aktif()->bulanan()->sole();
        $this->putJson('/api/admin/paket/'.$last->id, ['is_active' => false])->assertUnprocessable();
        $this->deleteJson('/admin/paket/'.$last->id)->assertUnprocessable();
        $this->assertTrue($last->fresh()->is_active);
    }

    public function test_pengaturan_menolak_data_salah_dan_metode_tersimpan_setelah_muat_ulang(): void
    {
        $this->admin();
        $url = '/api/admin/settings';
        $this->putJson($url, ['biaya_registrasi' => -1, 'whatsapp_admin' => 'salah', 'nama_bank' => str_repeat('A', 61)])
            ->assertUnprocessable()->assertJsonValidationErrors(['biaya_registrasi', 'whatsapp_admin', 'nama_bank']);
        $this->putJson($url, ['tunai_aktif' => false, 'nama_bank' => 'Bank Contoh', 'no_rekening' => '00123',
            'atas_nama' => 'Wali', 'instruksi_tunai' => 'Bayar saat latihan'])->assertOk();
        $this->getJson('/api/admin/bootstrap')->assertOk()->assertJsonPath('settings.biaya_registrasi', 150000)
            ->assertJsonPath('paymentChannels.0.aktif', false)->assertJsonPath('paymentChannels.0.instruksi', 'Bayar saat latihan')
            ->assertJsonPath('paymentChannels.1.nama', 'Bank Contoh')->assertJsonPath('paymentChannels.1.nomor', '00123');
        $p = $this->anggota();
        $this->get('/pembayaran/'.$p->token)->assertOk()->assertSeeText('Bank Contoh')->assertDontSee('value="tunai"', false);
    }

    public function test_data_kasir_lama_tidak_bisa_membayar_invoice_baru_dengan_nominal_sama(): void
    {
        $p = $this->bayarLaluPerpanjang();
        $data = [
            'registration_id' => $p->id, 'method' => 'tunai', 'amount' => 750000, 'duration_months' => 3,
            'payment_type' => 'iuran_bulan_berikutnya', 'invoice_id' => Invoice::latest('id')->value('id'),
        ];
        $id = $this->postJson('/api/admin/payments', $data)->assertCreated()->json('id');
        $this->postJson("/api/admin/payments/$id/approve")->assertOk();
        $this->post('/cek-status/perpanjang', [
            'token' => $p->token, 'paket_id' => $p->fresh()->paket_id, 'durasi_bulan' => 3,
        ])->assertSessionHas('success');
        $this->assertDatabaseCount('invoice', 3);
        $this->postJson('/api/admin/payments', $data)->assertUnprocessable()->assertJsonValidationErrors('pembayaran');
        $this->assertDatabaseCount('pembayaran', 2);
    }

    public function test_form_kasir_untuk_invoice_lunas_tidak_otomatis_membuat_tagihan_baru(): void
    {
        $p = $this->bayarLaluPerpanjang();
        $data = [
            'registration_id' => $p->id, 'method' => 'tunai', 'amount' => 750000, 'duration_months' => 3,
            'payment_type' => 'iuran_bulan_berikutnya', 'invoice_id' => Invoice::latest('id')->value('id'),
        ];
        $id = $this->postJson('/api/admin/payments', $data)->assertCreated()->json('id');
        $this->postJson("/api/admin/payments/$id/approve")->assertOk();
        $this->postJson('/api/admin/payments', $data)->assertUnprocessable()->assertJsonValidationErrors('pembayaran');
        $this->assertDatabaseCount('invoice', 2)->assertDatabaseCount('pembayaran', 2);
    }

    public function test_kasir_panel_laravel_mengirim_identitas_invoice_yang_dipilih(): void
    {
        $p = $this->anggota();
        $this->actingAs($this->admin());
        $this->get('/admin/pembayaran/catat')->assertOk()->assertSee('data-invoice="'.Invoice::sole()->id.'"', false);
        $data = ['pendaftar_id' => $p->id, 'metode' => 'tunai', 'jumlah' => 300000, 'invoice_id' => 123456,
            'tanggal_bayar' => today()->toDateString(), 'diterima' => 1];
        $this->postJson('/admin/pembayaran', $data)->assertJsonValidationErrors('pembayaran');
        $this->assertDatabaseCount('pembayaran', 0);
    }

    public function test_metode_nonaktif_ditolak_di_kedua_panel_kasir(): void
    {
        $p = $this->anggota();
        $this->actingAs($this->admin());
        PengaturanPembayaran::saatIni()->update(['tunai_aktif' => false]);
        $this->postJson('/api/admin/payments', ['registration_id' => $p->id, 'method' => 'tunai', 'amount' => 300000])
            ->assertJsonValidationErrors('method');
        $this->get('/admin/pembayaran/catat')->assertOk()->assertDontSee('value="tunai"', false);
        $this->postJson('/admin/pembayaran', ['pendaftar_id' => $p->id, 'metode' => 'tunai', 'jumlah' => 300000,
            'tanggal_bayar' => today()->toDateString(), 'diterima' => 1])->assertJsonValidationErrors('metode');
        $this->assertDatabaseCount('pembayaran', 0);
    }

    public function test_kasir_yang_membuka_form_sebelum_tagihan_baru_harus_memuat_ulang(): void
    {
        $p = $this->bayarLaluPerpanjang();
        $this->postJson('/api/admin/payments', [
            'registration_id' => $p->id, 'method' => 'tunai', 'amount' => 750000, 'duration_months' => 3,
            'payment_type' => 'iuran_bulan_berikutnya', 'last_invoice_id' => Invoice::oldest('id')->value('id'),
        ])->assertUnprocessable()->assertJsonValidationErrors('pembayaran');
        $this->assertDatabaseCount('pembayaran', 1);
    }
}
