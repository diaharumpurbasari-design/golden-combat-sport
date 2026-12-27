<?php

namespace Tests\Feature;

use App\Models\LogAktivitas;
use App\Models\Pendaftar;
use App\Models\PesanKontak;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\WebsiteTestCase;

class PerlindunganTest extends WebsiteTestCase
{
    private function petugas(string $role = 'admin'): User
    {
        return User::create(['name' => 'Petugas Uji', 'email' => $role.'@example.test', 'password' => Str::random(24),
            'phone' => '081211110000', 'role' => $role, 'is_active' => true]);
    }

    private function masukApi(User $user): void
    {
        $password = Str::random(24);
        $user->update(['password' => $password]);
        $login = $this->postJson('/api/admin/login', ['email' => $user->email, 'password' => $password])->assertOk();
        $this->withToken($login->json('token'));
    }

    public function test_skrip_terdaftar_memakai_nonce_baru_dan_tombol_pakai_data(): void
    {
        $this->post('/register', $this->form())->assertRedirect();
        $p = Pendaftar::sole();
        $this->actingAs($this->petugas());
        $nonces = [];
        foreach (['/', '/register', '/register/sukses/'.$p->token, '/invoice/'.$p->token, '/admin/dashboard',
            '/admin/program', '/admin/program/create', '/admin/pembayaran/catat', '/admin/pendaftar', '/admin/pendaftar/'.$p->id] as $url) {
            $page = $this->get($url)->assertOk();
            $policy = $page->headers->get('Content-Security-Policy');
            $this->assertStringContainsString("object-src 'none'", $policy);
            $this->assertStringContainsString("script-src-attr 'none'", $policy);
            $this->assertSame(1, preg_match("~script-src 'nonce-([^']+)'~", $policy, $match));
            $this->assertNotContains($match[1], $nonces);
            $nonces[] = $match[1];
            $html = $page->getContent();
            $this->assertGreaterThan(0, preg_match_all('~<script\b[^>]*>~i', $html, $scripts));
            foreach ($scripts[0] as $script) {
                $this->assertStringContainsString('nonce="'.$match[1].'"', $script);
            }
            $this->assertDoesNotMatchRegularExpression('~\son(?:click|change|submit)\s*=~i', $html);
        }
        $this->get('/admin/program')->assertSee('data-confirm="Hapus program ', false);
    }

    public function test_teks_kontak_dengan_tanda_baca_tetap_berupa_teks(): void
    {
        $data = ['nama' => "Lia O'Neil & Putra", 'email' => 'wali@example.test', 'whatsapp' => '081211110000',
            'subjek' => 'Grup A & B', 'pesan' => 'Usia 7 < 9 dan kelas "Pemula" > 3 orang.'];
        $this->post('/contact', $data)->assertRedirectToRoute('contact.sent');
        $this->assertDatabaseHas('pesan_kontak', $data);
        $this->actingAs($this->petugas('karyawan'));
        $this->get('/admin/pesan/'.PesanKontak::sole()->id)->assertOk()->assertSee($data['nama'])
            ->assertSee($data['pesan'])->assertDontSee($data['pesan'], false);
    }

    public function test_pencarian_mengikat_parameter_dan_mencocokkan_teks_harfiah(): void
    {
        $this->post('/register', $this->form())->assertRedirect();
        $p = Pendaftar::sole();
        $nama = "D'Angelo & Ari";
        $p->update(['nama_lengkap' => $nama]);
        $this->actingAs($this->petugas());
        $this->post('/admin/pembayaran', ['pendaftar_id' => $p->id, 'metode' => 'tunai', 'jumlah' => 300000,
            'tanggal_bayar' => today()->toDateString(), 'diterima' => 1])->assertSessionHasNoErrors();
        foreach (['/admin/pendaftar', '/admin/pembayaran'] as $url) {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->get($url.'?'.http_build_query(['cari' => "D'Angelo"]))->assertOk()->assertSee($nama);
            $queries = collect(DB::getQueryLog())->filter(fn ($q) => in_array("%D'Angelo%", $q['bindings'], true));
            DB::disableQueryLog();
            $this->assertNotEmpty($queries);
            foreach ($queries as $query) {
                $this->assertStringNotContainsString("D'Angelo", $query['query']);
            }
            foreach (['%', '_'] as $cari) {
                $this->get($url.'?'.http_build_query(['cari' => $cari]))->assertOk()->assertDontSee($p->no_registrasi);
            }
            $this->getJson($url.'?'.http_build_query(['cari' => str_repeat('w', 151)]))->assertJsonValidationErrors('cari');
        }
        $this->getJson('/admin/pendaftar?urut=lainnya')->assertJsonValidationErrors('urut');
        $this->get('/admin/pendaftar?urut=nama_az')->assertOk()->assertSee($nama);
    }

    public function test_buka_pesan_tanpa_perubahan_dan_tandai_dibaca_dengan_csrf(): void
    {
        // Hanya aktifkan kembali verifikasi token untuk tes ini. SQLite tetap di memori.
        $this->app->bind(ValidateCsrfToken::class, CsrfAktif::class);
        $this->actingAs($this->petugas('karyawan'));
        $pesan = PesanKontak::create(['nama' => 'Ratna', 'email' => 'wali@example.test', 'whatsapp' => '081211110000',
            'subjek' => 'Tanya jadwal', 'pesan' => 'Apakah ada kelas sore?']);
        $url = '/admin/pesan/'.$pesan->id;
        $page = $this->get($url)->assertOk();
        $this->assertFalse($pesan->refresh()->sudah_dibaca);
        $page->assertSee($url.'/dibaca')->assertSee('name="_token"', false);
        $this->withCookie(config('session.cookie'), session()->getId());
        $this->patch($url.'/dibaca')->assertStatus(419);
        $this->assertFalse($pesan->refresh()->sudah_dibaca);
        $this->patch($url.'/dibaca', ['_token' => session()->token()])->assertRedirect($url);
        $this->assertTrue($pesan->refresh()->sudah_dibaca);
    }

    public function test_formulir_publik_memerlukan_token_sesi_dan_menerima_kiriman_sah(): void
    {
        $this->app->bind(ValidateCsrfToken::class, CsrfAktif::class);
        $this->get('/register')->assertOk()->assertSee(session()->token());
        $this->withCookie(config('session.cookie'), session()->getId());
        $this->post('/register', $this->form())->assertStatus(419);
        $this->assertDatabaseCount('pendaftar', 0);
        $this->post('/register', $this->form() + ['_token' => session()->token()])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseCount('pendaftar', 1);
    }

    public function test_kebijakan_login_kedua_panel_memakai_pencacah_yang_sama(): void
    {
        $limiter = RateLimiter::limiter('login-petugas');
        $this->assertIsCallable($limiter);
        $web = Request::create('/admin/login', 'POST', ['email' => 'Staf@Example.test']);
        $api = Request::create('/api/admin/login', 'POST', ['email' => 'staf@example.test']);
        foreach ([$web, $api] as $req) {
            $this->assertContains('throttle:login-petugas', Route::getRoutes()->match($req)->gatherMiddleware());
        }
        [$ip, $akun] = $limiter($web);
        $this->assertSame([10, 60, 5, 300], [$ip->maxAttempts, $ip->decaySeconds, $akun->maxAttempts, $akun->decaySeconds]);
        $this->assertSame($akun->key, $limiter($api)[1]->key);
        $this->assertStringNotContainsString('@', $akun->key);
        $this->assertFalse(($akun->afterCallback)(response()->json(['ok' => true])));
        $this->assertTrue(($akun->afterCallback)(response()->json([], 401)));
        $this->assertTrue(($akun->afterCallback)(redirect()->route('login')->withErrors(['email' => 'Periksa isian.'])));
    }

    public function test_batas_permintaan_reset_memberi_waktu_tunggu_lalu_pulih(): void
    {
        $user = $this->petugas('karyawan');
        $url = '/api/admin/password-requests';
        $form = $user->only('email', 'phone');
        $first = $this->postJson($url, $form)->assertAccepted();
        $this->assertDatabaseHas('log_aktivitas', ['aksi' => 'permintaan_reset_sandi']);
        $this->postJson($url, ['email' => 'fiktif@example.test'] + $form)->assertAccepted()->assertExactJson($first->json());
        $this->postJson($url, $form)->assertAccepted();
        $this->postJson($url, $form)->assertTooManyRequests()->assertHeader('Retry-After');
        $this->travel(61)->seconds();
        $this->postJson($url, $form)->assertAccepted();
        $this->assertSame($user->password, $user->fresh()->password);
    }

    public function test_dasbor_dan_api_mengikuti_peran_petugas_aktif(): void
    {
        $user = $this->petugas('karyawan');
        $this->masukApi($user);
        $this->getJson('/api/admin/bootstrap')->assertOk()->assertJsonPath('currentUser.role', 'admin')
            ->assertJsonPath('activityLogs', [])->assertJsonPath('users', []);
        $this->getJson('/api/admin/me')->assertOk()->assertJsonPath('id', (string) $user->id)->assertJsonMissingPath('password');
        $this->actingAs($user)->get('/admin/dashboard')->assertOk();
        $this->get('/admin/log')->assertForbidden();
        $user->update(['is_active' => false]);
        $this->get('/admin/dashboard')->assertForbidden();
        $this->assertGuest();
    }

    public function test_rute_pengelolaan_memerlukan_pemilik_dan_api_memerlukan_bearer(): void
    {
        $this->actingAs($this->petugas())->getJson('/api/admin/bootstrap')->assertUnauthorized();
        $owner = ['users', 'settings', 'paket'];
        foreach (Route::getRoutes() as $route) {
            $parts = explode('/', $route->uri());
            if (!str_starts_with($route->uri(), 'api/admin/') || in_array($parts[2], ['login', 'password-requests'], true)) {
                continue;
            }
            $this->assertContains('role:admin,karyawan', $route->gatherMiddleware(), $route->uri());
            if (in_array($parts[2], $owner, true)) {
                $this->assertContains('role:admin', $route->gatherMiddleware(), $route->uri());
            }
        }
    }

    public function test_pemilik_mengelola_akun_tanpa_mengaktifkan_ulang_atau_menimpa_akun_lain(): void
    {
        $owner = $this->petugas();
        $this->masukApi($owner);
        $root = '/api/admin/users';
        $profil = ['name' => 'Staf Uji', 'email' => 'baru@example.test', 'phone' => '081200000000', 'role' => 'admin'];
        $this->postJson($root, $profil)->assertUnprocessable()->assertJsonValidationErrors('password');
        $data = $profil + ['password' => 'Contoh'.Str::random(12).'2'];
        $id = $this->postJson($root, $data)->assertCreated()->assertJsonMissingPath('password')->json('id');
        $this->postJson($root, $data)->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->patchJson("$root/$id/toggle")->assertOk()->assertJsonPath('active', false);
        $this->putJson("$root/$id", ['name' => 'Staf Kedua'] + $profil)->assertOk()->assertJsonPath('active', false);
        $this->postJson("$root/$id/reset-password", ['password' => 'Contoh'.Str::random(12).'3'])->assertOk();
        $this->getJson('/api/admin/bootstrap')->assertOk()->assertJsonCount(2, 'users')
            ->assertJsonCount(LogAktivitas::count(), 'activityLogs')->assertJsonPath('currentUser.role', 'super_admin');
        $this->deleteJson("$root/$id")->assertOk();
        $this->assertDatabaseCount('users', 1);
        $this->assertTrue($owner->fresh()->is_active);
    }

    public function test_pemilik_yang_sedang_masuk_tetap_memiliki_akses(): void
    {
        $owner = $this->petugas();
        $this->masukApi($owner);
        $url = '/api/admin/users/'.$owner->id;
        $this->patchJson($url.'/toggle')->assertUnprocessable();
        $this->deleteJson($url)->assertUnprocessable();
        $this->putJson($url, $owner->only('email', 'name', 'phone') + ['role' => 'admin'])->assertUnprocessable();
        $this->assertTrue($owner->refresh()->isAdmin() && $owner->is_active);
    }

    public function test_sesi_admin_berakhir_saat_kata_sandi_diperbarui(): void
    {
        $user = $this->petugas();
        $this->masukApi($user);
        $this->getJson('/api/admin/bootstrap')->assertOk();
        $user->update(['password' => Str::random(24)]);
        $this->getJson('/api/admin/bootstrap')->assertUnauthorized();
    }
}

class CsrfAktif extends ValidateCsrfToken
{
    protected function runningUnitTests(): bool
    {
        return false;
    }
}
