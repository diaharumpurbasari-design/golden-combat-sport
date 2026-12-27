# Golden Combat Sport (GCS) — Laravel Backend (Pertemuan 1–11)

Paket modul backend **Laravel 12/13 (PHP 8.2+)** dan **ES6+ API Client** untuk sistem administrasi **Golden Combat Sport (GCS)** yang disusun sesuai materi mata kuliah *Pemrograman Web Tingkat Mahir* (**Pertemuan 1–11 & Modul Praktikum REST API Laravel 13**) serta selaras dengan skema database MySQL `golden_combat_sports_clean.sql`.

---

## Cakupan Materi yang Sudah Diimplementasikan

- **Pertemuan 1–4 (MVC, Routing, Controller, Migration, Eloquent, Seeder)**:
  - `database/migrations/2026_11_30_000001_create_gcs_tables.php` — 11 tabel utama GCS.
  - `database/seeders/GcsSeeder.php` — Data master awal (Super Admin, Admin, Cabang Pencak Silat, Paket 1 & 2, Tarif Registrasi Rp 150.000, Rekening Transfer & Kas Tunai).
- **Pertemuan 5 (Eloquent Relationship & Eager Loading)**:
  - Relasi `HasOne`, `HasMany`, dan `BelongsTo` bertipe eksplisit di `app/Models/` serta Eager Loading (`with(...)`) di seluruh Controller.
- **Pertemuan 6 (CRUD Kompleks: Form Request, Search, Filter, Sorting, Pagination, Soft Delete)**:
  - `app/Http/Requests/` (`StoreRegistrationRequest`, `StoreFreeTrialRequest`, `StorePaymentRequest`) lengkap dengan pesan validasi Bahasa Indonesia (`messages()`).
  - `index()` mendukung `search`, filter (`status`, `source`, `method`), `sort` + `direction` (*whitelist*), dan `paginate()->withQueryString()`.
  - `SoftDeletes` (`deleted_at`) pada `Registration` beserta endpoint `restore`.
- **Pertemuan 7 (Authentication & Authorization / Role Middleware)**:
  - `app/Http/Middleware/RoleMiddleware.php` dan registrasi alias `'role'` di `bootstrap/app.php`.
  - Pemisahan route publik vs `role:super_admin,admin` vs `role:super_admin` di `routes/api.php`.
- **Pertemuan 8 & Modul Praktikum REST API Laravel 13**:
  - `app/Http/Resources/` (`RegistrationResource`, `PaymentResource`, `FreeTrialResource`).
  - `bootstrap/app.php` dilengkapi `shouldRenderJsonWhen` dan handler `NotFoundHttpException` agar seluruh error `/api/*` selalu mengembalikan JSON (404, 422, 401, 403, 500).
  - `config/cors.php` mengizinkan React Vite (`http://localhost:5173`) & Vercel produksi, serta rate limiting `throttle:60,1` di `routes/api.php`.
  - `tests/Feature/GcsApiTest.php` — Uji otomatis PHPUnit (`RefreshDatabase`) untuk semua skenario utama GCS.
- **Pertemuan 10–11 (JavaScript Modern ES6+ & React Integration)**:
  - `client-sdk/gcsApi.js` — Modul ES6+ (`import`/`export`, `async`/`await`, `fetch()`, Arrow Functions, Destructuring, Spread) siap diimpor ke proyek React Vite.

---

## Cara Memasang ke Proyek Laravel 12 / 13 Baru

1. **Buat proyek Laravel baru** (pastikan PHP 8.2+ dan Composer sudah terpasang):
   ```bash
   composer create-project laravel/laravel gcs-backend
   cd gcs-backend
   ```

2. **Aktifkan API routing** (khusus Laravel 11/12/13):
   ```bash
   php artisan install:api
   ```

3. **Salin seluruh isi folder ini** (`app/`, `bootstrap/`, `config/`, `database/`, `routes/`, `tests/`) ke dalam folder proyek `gcs-backend` Anda (timpa jika diminta).

4. **Atur koneksi MySQL di file `.env`**:
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=golden_combat_sports
   DB_USERNAME=root
   DB_PASSWORD=
   ```
   *(Buat database kosong bernama `golden_combat_sports` terlebih dahulu di phpMyAdmin / MySQL).*

5. **Jalankan Migration, Seeder, & Feature Test**:
   ```bash
   php artisan migrate
   php artisan db:seed --class=GcsSeeder
   php artisan test --filter=GcsApiTest
   ```

6. **Jalankan Server Lokal**:
   ```bash
   php artisan serve
   ```
   Endpoint API siap diakses di `http://127.0.0.1:8000/api/gcs/...`.

   > **Catatan Pengujian API Terproteksi**: Untuk menguji endpoint admin melalui Postman/Thunder Client sebelum integrasi token Sanctum, sertakan header `X-Admin-Role: super_admin` atau `X-Admin-Role: admin`.

---

## Akun Default Seeder

| Role | Email | Kata Sandi |
| :--- | :--- | :--- |
| `super_admin` | `raka@gcs.id` | `AdminGCS2026!` |
| `admin` | `nadia@gcs.id` | `StaffGCS2026!` |
