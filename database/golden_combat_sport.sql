-- ============================================================================
-- Database Lengkap: golden_combat_sport (Sesuai Website Publik & Admin Terbaru)
-- Siap Import di phpMyAdmin (XAMPP / MariaDB / MySQL)
-- Hanya untuk pemasangan baru. Pada database yang sudah dipakai, jalankan php artisan migrate.
-- ============================================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+07:00";
/*!40101 SET NAMES utf8mb4 */;

CREATE DATABASE IF NOT EXISTS `golden_combat_sport`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE `golden_combat_sport`;

-- Hapus tabel lama jika ada (urutan anak -> induk agar bebas error FK)
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `reservasi_jadwal`;
DROP TABLE IF EXISTS `pembayaran_bukti`;
DROP TABLE IF EXISTS `log_aktivitas`;
DROP TABLE IF EXISTS `pembayaran`;
DROP TABLE IF EXISTS `invoice`;
DROP TABLE IF EXISTS `pendaftar`;
DROP TABLE IF EXISTS `pesan_kontak`;
DROP TABLE IF EXISTS `pengaturan_pembayaran`;
DROP TABLE IF EXISTS `jadwal`;
DROP TABLE IF EXISTS `paket`;
DROP TABLE IF EXISTS `program`;
DROP TABLE IF EXISTS `pelatih`;
DROP TABLE IF EXISTS `password_reset_tokens`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `migrations`;
SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 0. Tabel migrations (Penanda migrasi Laravel)
-- ----------------------------------------------------------------------------
CREATE TABLE `migrations` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES
(1, '2026_01_01_000001_create_users_table', 1),
(2, '2026_01_01_000002_create_pelatih_table', 1),
(3, '2026_01_01_000003_create_program_table', 1),
(4, '2026_01_01_000004_create_paket_table', 1),
(5, '2026_01_01_000005_create_jadwal_table', 1),
(6, '2026_01_01_000006_create_pendaftar_table', 1),
(7, '2026_01_01_000007_create_invoice_table', 1),
(8, '2026_01_01_000008_create_pembayaran_table', 1),
(9, '2026_01_01_000009_create_pesan_kontak_table', 1),
(10, '2026_01_01_000010_create_log_aktivitas_table', 1),
(11, '2026_01_01_000011_create_pengaturan_pembayaran_table', 1),
(12, '2026_12_20_000001_add_durasi_diskon_to_pembayaran_table', 2),
(13, '2026_12_20_000002_create_pembayaran_bukti_table', 2),
(14, '2026_12_20_000003_add_biaya_registrasi_to_pengaturan_pembayaran_table', 2),
(15, '2026_12_22_000001_amankan_pendaftaran_dan_kuota', 3);

-- ----------------------------------------------------------------------------
-- 1. Tabel users (Akun Pemilik / Admin & Karyawan)
-- ----------------------------------------------------------------------------
CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `email` varchar(120) NOT NULL,
  `password` varchar(255) NOT NULL,
  `role` varchar(20) NOT NULL DEFAULT 'karyawan',
  `phone` varchar(20) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `remember_token` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `phone`, `is_active`, `remember_token`, `created_at`, `updated_at`) VALUES
(1, 'Isaac Abdika Deviraldy', 'admin@gcs.test', '$2y$12$bOiL6aUCtwB3QnhgUBb6vut0D.JQITIFJ8WTA5/kzG18Wm/DiC5U.', 'admin', '6281807851183', 1, NULL, '2026-12-06 09:00:00', '2026-12-06 09:00:00'),
(2, 'Karyawan GCS', 'karyawan@gcs.test', '$2y$12$u6Mv6rroPj0Ig1Y84mNz7uEN8T5ysxFLTcxPzd8fVTB6lmaBOxYcK', 'karyawan', '6281290001122', 1, NULL, '2026-12-06 09:05:00', '2026-12-06 09:05:00');

CREATE TABLE `password_reset_tokens` (
  `email` varchar(255) NOT NULL,
  `token` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Tabel pelatih (Profil Coach)
-- ----------------------------------------------------------------------------
CREATE TABLE `pelatih` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `julukan` varchar(60) DEFAULT NULL,
  `jabatan` varchar(150) DEFAULT NULL,
  `perguruan` varchar(100) DEFAULT NULL,
  `ringkasan` text DEFAULT NULL,
  `profil` longtext DEFAULT NULL,
  `perjalanan` text DEFAULT NULL,
  `pencapaian` text DEFAULT NULL,
  `sekolah_binaan` text DEFAULT NULL,
  `foto` varchar(255) DEFAULT NULL,
  `foto_2` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `urutan` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pelatih_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `pelatih` (`id`, `nama`, `slug`, `julukan`, `jabatan`, `perguruan`, `ringkasan`, `profil`, `perjalanan`, `pencapaian`, `sekolah_binaan`, `foto`, `foto_2`, `is_active`, `urutan`, `created_at`, `updated_at`) VALUES
(1, 'Isaac Abdika Deviraldy', 'isaac-abdika-deviraldy', 'Coach Isaac', 'Pelatih dan Owner Golden Combat Sport', 'Pencak Silat Merpati Putih',
'Berasal dari perguruan Pencak Silat Merpati Putih, kini menjadi pelatih sekaligus owner Golden Combat Sport.',
'Isaac Abdika Deviraldy, atau Coach Isaac, berasal dari perguruan Pencak Silat Merpati Putih. Saat ini ia menjadi pelatih sekaligus owner Golden Combat Sport.
Coach Isaac aktif di Pencak Silat sejak kelas 7 SMP dan mulai melatih pada tahun 2019, awalnya sebagai asisten pelatih. Hingga kini ia membina siswa di empat sekolah: SDN Bintaro 12, SDN Petukangan Selatan 02, SMPN 110 Jakarta, dan SMPN 29 Jakarta.',
'Kelas 7 SMP|Mulai aktif di Pencak Silat
2019|Mulai melatih, awalnya sebagai asisten pelatih
2020|Juara 3 Paku Bumi Open 2020 (tingkat internasional)
Kini|Pelatih sekaligus owner Golden Combat Sport',
'Juara 3 Pertandingan Pencak Silat Tingkat Internasional Paku Bumi Open 2020',
'SDN Bintaro 12
SDN Petukangan Selatan 02
SMPN 110 Jakarta
SMPN 29 Jakarta',
'images/coach-isaac.jpg', 'images/coach-isaac-2.jpg', 1, 1, '2026-12-06 09:10:00', '2026-12-06 09:10:00');

-- ----------------------------------------------------------------------------
-- 3. Tabel program (Program Bela Diri)
-- ----------------------------------------------------------------------------
CREATE TABLE `program` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` varchar(80) NOT NULL,
  `nama` varchar(60) NOT NULL,
  `asal` varchar(60) DEFAULT NULL,
  `usia` varchar(40) DEFAULT NULL,
  `deskripsi_singkat` varchar(200) DEFAULT NULL,
  `deskripsi` longtext DEFAULT NULL,
  `manfaat` text DEFAULT NULL,
  `foto` varchar(255) DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'segera_hadir',
  `urutan` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `program_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `program` (`id`, `slug`, `nama`, `asal`, `usia`, `deskripsi_singkat`, `deskripsi`, `manfaat`, `foto`, `status`, `urutan`, `created_at`, `updated_at`) VALUES
(1, 'silat', 'Silat', 'Indonesia', '6-15 tahun', 'Pencak Silat untuk anak usia 6-15 tahun',
'Pencak Silat adalah seni bela diri tradisional Indonesia. Anak belajar kuda-kuda, gerakan dasar, dan etika berlatih secara bertahap.
Di Golden Combat Sports, latihan Silat menggabungkan teknik pencak silat tradisional dan metode latihan modern untuk membangun karakter positif anak sejak dini.',
'Melatih kedisiplinan dan sopan santun
Meningkatkan kemampuan motorik dan koordinasi
Membangun percaya diri dan keberanian
Aktivitas fisik yang positif dan menyenangkan',
'images/program-silat.jpg', 'aktif', 1, '2026-12-06 09:15:00', '2026-12-06 09:15:00'),
(2, 'muay-thai', 'Muay Thai', 'Thailand', '6-15 tahun', 'Seni bela diri asal Thailand',
'Program Muay Thai di Golden Combat Sports akan segera dibuka.',
'Melatih kekuatan dan daya tahan
Meningkatkan kelincahan dan refleks
Membangun fokus dan mental tangguh',
'images/program-muay-thai.jpg', 'segera_hadir', 2, '2026-12-06 09:15:00', '2026-12-06 09:15:00'),
(3, 'karate', 'Karate', 'Jepang', '6-15 tahun', 'Seni bela diri asal Jepang',
'Program Karate di Golden Combat Sports akan segera dibuka.',
'Melatih disiplin dan etika
Meningkatkan konsentrasi
Melatih teknik dasar yang terstruktur',
'images/program-karate.jpg', 'segera_hadir', 3, '2026-12-06 09:15:00', '2026-12-06 09:15:00'),
(4, 'taekwondo', 'Taekwondo', 'Korea', '6-15 tahun', 'Seni bela diri asal Korea',
'Program Taekwondo di Golden Combat Sports akan segera dibuka.',
'Melatih kelenturan dan keseimbangan
Meningkatkan kekuatan kaki dan koordinasi
Membangun sportivitas',
'images/program-taekwondo.jpg', 'segera_hadir', 4, '2026-12-06 09:15:00', '2026-12-06 09:15:00');

-- ----------------------------------------------------------------------------
-- 4. Tabel paket (Biaya Registrasi & Paket Latihan)
-- ----------------------------------------------------------------------------
CREATE TABLE `paket` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `kode` varchar(30) NOT NULL,
  `nama` varchar(80) NOT NULL,
  `tipe` varchar(20) NOT NULL DEFAULT 'bulanan',
  `deskripsi` varchar(255) DEFAULT NULL,
  `frekuensi` varchar(40) DEFAULT NULL,
  `harga` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `is_unggulan` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `urutan` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `paket_kode_unique` (`kode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `paket` (`id`, `kode`, `nama`, `tipe`, `deskripsi`, `frekuensi`, `harga`, `is_unggulan`, `is_active`, `urutan`, `created_at`, `updated_at`) VALUES
(1, 'REGISTRASI', 'Biaya Registrasi Awal', 'registrasi', 'Dibayar sekali saat mendaftar', 'sekali', 150000, 0, 1, 0, '2026-12-06 09:20:00', '2026-12-06 09:20:00'),
(2, 'PAKET1', 'Paket 1', 'bulanan', '1 kali latihan per minggu', '1x / minggu', 150000, 0, 1, 1, '2026-12-06 09:20:00', '2026-12-06 09:20:00'),
(3, 'PAKET2', 'Paket 2', 'bulanan', '2 kali latihan per minggu', '2x / minggu', 250000, 1, 1, 2, '2026-12-06 09:20:00', '2026-12-06 09:20:00');

-- ----------------------------------------------------------------------------
-- 5. Tabel jadwal (Jadwal Latihan Aktif)
-- ----------------------------------------------------------------------------
CREATE TABLE `jadwal` (
  `kuota` int UNSIGNED DEFAULT NULL,
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `hari` varchar(20) NOT NULL,
  `hari_ke` tinyint(3) UNSIGNED NOT NULL,
  `jam_mulai` varchar(5) NOT NULL,
  `jam_selesai` varchar(5) NOT NULL,
  `label` varchar(120) NOT NULL,
  `kelompok_usia` varchar(60) DEFAULT NULL,
  `lokasi` varchar(150) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `urutan` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `jadwal` (`id`, `hari`, `hari_ke`, `jam_mulai`, `jam_selesai`, `label`, `kelompok_usia`, `lokasi`, `is_active`, `urutan`, `created_at`, `updated_at`) VALUES
(1, 'Kamis', 4, '16:00', '18:00', 'Latihan Silat Sore', 'Anak 6-15 tahun', 'Jl. Bintaro Raya No.16, Jakarta Selatan', 1, 1, '2026-12-06 09:25:00', '2026-12-06 09:25:00'),
(2, 'Sabtu', 6, '07:30', '09:30', 'Latihan Silat Pagi', 'Anak 6-15 tahun', 'Jl. Bintaro Raya No.16, Jakarta Selatan', 1, 2, '2026-12-06 09:25:00', '2026-12-06 09:25:00');

-- ----------------------------------------------------------------------------
-- 6. Tabel pendaftar (Siswa Reguler & Peserta Coba Gratis)
-- ----------------------------------------------------------------------------
CREATE TABLE `pendaftar` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `no_registrasi` varchar(30) NOT NULL,
  `token` varchar(40) NOT NULL,
  `kunci_pengajuan` char(64) DEFAULT NULL,
  `kunci_identitas` char(64) DEFAULT NULL,
  `duplikat_lama` bigint UNSIGNED NOT NULL DEFAULT 0,
  `trial_mulai` date DEFAULT NULL,
  `trial_selesai` date DEFAULT NULL,
  `tipe` varchar(20) NOT NULL DEFAULT 'reguler',
  `nama_lengkap` varchar(120) NOT NULL,
  `jenis_kelamin` varchar(12) NOT NULL,
  `tempat_lahir` varchar(100) NOT NULL,
  `tanggal_lahir` date NOT NULL,
  `jalan` varchar(200) NOT NULL,
  `nomor_rumah` varchar(30) NOT NULL,
  `rt` varchar(5) NOT NULL,
  `rw` varchar(5) NOT NULL,
  `kelurahan` varchar(100) NOT NULL,
  `kecamatan` varchar(100) NOT NULL,
  `kota` varchar(100) NOT NULL,
  `provinsi` varchar(100) NOT NULL,
  `kode_pos` varchar(5) NOT NULL,
  `riwayat_kesehatan` text DEFAULT NULL,
  `nama_ortu` varchar(120) NOT NULL,
  `whatsapp` varchar(20) NOT NULL,
  `instagram` varchar(60) DEFAULT NULL,
  `program_id` bigint(20) UNSIGNED DEFAULT NULL,
  `paket_id` bigint(20) UNSIGNED DEFAULT NULL,
  `jadwal_id` bigint(20) UNSIGNED DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'Menunggu Review',
  `catatan_admin` text DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pendaftar_no_registrasi_unique` (`no_registrasi`),
  UNIQUE KEY `pendaftar_token_unique` (`token`),
  UNIQUE KEY `pendaftar_kunci_pengajuan_unique` (`kunci_pengajuan`),
  UNIQUE KEY `pendaftar_identitas_unique` (`kunci_identitas`, `duplikat_lama`),
  KEY `pendaftar_whatsapp_index` (`whatsapp`),
  KEY `pendaftar_status_index` (`status`),
  KEY `pendaftar_program_id_foreign` (`program_id`),
  KEY `pendaftar_paket_id_foreign` (`paket_id`),
  KEY `pendaftar_jadwal_id_foreign` (`jadwal_id`),
  CONSTRAINT `pendaftar_program_id_foreign` FOREIGN KEY (`program_id`) REFERENCES `program` (`id`) ON DELETE SET NULL,
  CONSTRAINT `pendaftar_paket_id_foreign` FOREIGN KEY (`paket_id`) REFERENCES `paket` (`id`) ON DELETE SET NULL,
  CONSTRAINT `pendaftar_jadwal_id_foreign` FOREIGN KEY (`jadwal_id`) REFERENCES `jadwal` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `pendaftar` (`id`, `no_registrasi`, `token`, `tipe`, `nama_lengkap`, `jenis_kelamin`, `tempat_lahir`, `tanggal_lahir`, `jalan`, `nomor_rumah`, `rt`, `rw`, `kelurahan`, `kecamatan`, `kota`, `provinsi`, `kode_pos`, `riwayat_kesehatan`, `nama_ortu`, `whatsapp`, `instagram`, `program_id`, `paket_id`, `jadwal_id`, `status`, `catatan_admin`, `deleted_at`, `created_at`, `updated_at`) VALUES
(1, 'GCS-26-481920-2', 'a8K9mP2xQ7vL4nR1zB6wC3yT5fH0jD8sE', 'reguler', 'Ahmad Rizky Pratama', 'Laki-laki', 'Jakarta', '2016-05-14', 'Jl. Bintaro Melati', '12A', '003', '007', 'Bintaro', 'Pesanggrahan', 'Jakarta Selatan', 'DKI Jakarta', '12330', 'Tidak ada', 'Budi Santoso', '081234567890', '@budisantoso', 1, 2, 1, 'Aktif', 'Siswa aktif latihan Kamis sore.', NULL, '2026-12-07 10:00:00', '2026-12-08 11:00:00'),
(2, 'GCS-26-539204-3', 'b7N4kM8pW2qZ5vX1cY9tL6rD3hF0jG4sA', 'reguler', 'Nayla Putri Maharani', 'Perempuan', 'Tangerang', '2017-08-22', 'Jl. Kesehatan Raya', '28', '002', '005', 'Bintaro', 'Pesanggrahan', 'Jakarta Selatan', 'DKI Jakarta', '12330', 'Alergi debu ringan', 'Siti Rahayu', '081398765432', '@sitirahayu', 1, 3, 2, 'Perlu Verifikasi', 'Sudah unggah bukti transfer BCA.', NULL, '2026-12-09 14:20:00', '2026-12-10 09:15:00'),
(3, 'GCS-26-672015-0', 'c5J2hG9fD4sA7kL1mN8bV3cX6zQ0wE5rT', 'reguler', 'Fajar Nugraha', 'Laki-laki', 'Jakarta', '2015-11-03', 'Jl. RC Veteran', '45', '004', '002', 'Bintaro', 'Pesanggrahan', 'Jakarta Selatan', 'DKI Jakarta', '12330', NULL, 'Andi Wijaya', '085711223344', NULL, 1, 2, 1, 'Menunggu Pembayaran', NULL, NULL, '2026-12-11 16:00:00', '2026-12-11 16:00:00'),
(4, 'TRL-26-194827-7', 'd9P1oI7uY3tR5eW2qA8sD4fG6hJ0kL3zX', 'free_trial', 'Bilqis Humaira', 'Perempuan', 'Jakarta', '2018-02-19', 'Jl. Pondok Betung', '7', '001', '004', 'Pondok Betung', 'Pondok Aren', 'Tangerang Selatan', 'Banten', '15221', 'Tidak ada', 'Dewi Anggraini', '087833445566', '@dewi.ang', 1, NULL, 2, 'Aktif', 'Hadir coba gratis sesi 1.', NULL, '2026-12-08 08:30:00', '2026-12-10 09:30:00'),
(5, 'TRL-26-305912-3', 'e4Z6xC8vB2nM5kL9jH1gF7dS3aP0oI6uY', 'free_trial', 'Dimas Arya Sena', 'Laki-laki', 'Depok', '2016-09-10', 'Jl. Deplu Raya', '19B', '006', '003', 'Bintaro', 'Pesanggrahan', 'Jakarta Selatan', 'DKI Jakarta', '12330', NULL, 'Joko Prasetyo', '081288990011', NULL, 1, NULL, 1, 'Menunggu Review', NULL, NULL, '2026-12-12 13:10:00', '2026-12-12 13:10:00');

-- ----------------------------------------------------------------------------
-- 7. Tabel invoice (Tagihan Resmi Pendaftar)
-- ----------------------------------------------------------------------------
CREATE TABLE `invoice` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `no_invoice` varchar(30) NOT NULL,
  `pendaftar_id` bigint(20) UNSIGNED NOT NULL,
  `items` json NOT NULL,
  `subtotal` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `diskon` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `total` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `status` varchar(20) NOT NULL DEFAULT 'Belum Dibayar',
  `diterbitkan_at` timestamp NULL DEFAULT NULL,
  `lunas_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoice_no_invoice_unique` (`no_invoice`),
  KEY `invoice_pendaftar_id_foreign` (`pendaftar_id`),
  CONSTRAINT `invoice_pendaftar_id_foreign` FOREIGN KEY (`pendaftar_id`) REFERENCES `pendaftar` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `invoice` (`id`, `no_invoice`, `pendaftar_id`, `items`, `subtotal`, `diskon`, `total`, `status`, `diterbitkan_at`, `lunas_at`, `created_at`, `updated_at`) VALUES
(1, 'INV-26-710293-7', 1, '[{"nama":"Biaya Registrasi Awal","jumlah":150000},{"nama":"Iuran Bulan Pertama - Paket 1","jumlah":150000}]', 300000, 0, 300000, 'Lunas', '2026-12-07 10:00:00', '2026-12-08 11:00:00', '2026-12-07 10:00:00', '2026-12-08 11:00:00'),
(2, 'INV-26-824156-9', 2, '[{"nama":"Biaya Registrasi Awal","jumlah":150000},{"nama":"Iuran Bulan Pertama - Paket 2","jumlah":250000}]', 400000, 0, 400000, 'Belum Dibayar', '2026-12-09 14:20:00', NULL, '2026-12-09 14:20:00', '2026-12-09 14:20:00'),
(3, 'INV-26-935481-7', 3, '[{"nama":"Biaya Registrasi Awal","jumlah":150000},{"nama":"Iuran Bulan Pertama - Paket 1","jumlah":150000}]', 300000, 0, 300000, 'Belum Dibayar', '2026-12-11 16:00:00', NULL, '2026-12-11 16:00:00', '2026-12-11 16:00:00');

-- ----------------------------------------------------------------------------
-- 8. Tabel pembayaran (Transaksi & Bukti Transfer/Tunai)
-- ----------------------------------------------------------------------------
CREATE TABLE `pembayaran` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `no_pembayaran` varchar(30) NOT NULL,
  `pendaftar_id` bigint(20) UNSIGNED NOT NULL,
  `invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `jenis` varchar(80) NOT NULL DEFAULT 'Registrasi + Iuran Bulan Pertama',
  `metode` varchar(20) NOT NULL,
  `jumlah` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `durasi_bulan` tinyint UNSIGNED NOT NULL DEFAULT 1,
  `diskon` int UNSIGNED NOT NULL DEFAULT 0,
  `status` varchar(25) NOT NULL DEFAULT 'Menunggu Konfirmasi',
  `bukti` varchar(255) DEFAULT NULL,
  `nama_file_bukti` varchar(255) DEFAULT NULL,
  `tanggal_bayar` date DEFAULT NULL,
  `catatan` text DEFAULT NULL,
  `dikonfirmasi_oleh` bigint(20) UNSIGNED DEFAULT NULL,
  `dikonfirmasi_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pembayaran_no_pembayaran_unique` (`no_pembayaran`),
  KEY `pembayaran_pendaftar_id_foreign` (`pendaftar_id`),
  KEY `pembayaran_invoice_id_foreign` (`invoice_id`),
  KEY `pembayaran_dikonfirmasi_oleh_foreign` (`dikonfirmasi_oleh`),
  CONSTRAINT `pembayaran_pendaftar_id_foreign` FOREIGN KEY (`pendaftar_id`) REFERENCES `pendaftar` (`id`) ON DELETE CASCADE,
  CONSTRAINT `pembayaran_invoice_id_foreign` FOREIGN KEY (`invoice_id`) REFERENCES `invoice` (`id`) ON DELETE SET NULL,
  CONSTRAINT `pembayaran_dikonfirmasi_oleh_foreign` FOREIGN KEY (`dikonfirmasi_oleh`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `pembayaran` (`id`, `no_pembayaran`, `pendaftar_id`, `invoice_id`, `jenis`, `metode`, `jumlah`, `status`, `bukti`, `nama_file_bukti`, `tanggal_bayar`, `catatan`, `dikonfirmasi_oleh`, `dikonfirmasi_at`, `created_at`, `updated_at`) VALUES
(1, 'PYM-26-118492-3', 1, 1, 'Registrasi + Iuran Bulan Pertama', 'transfer', 300000, 'Terkonfirmasi', 'bukti/sample-transfer-ahmad.jpg', 'transfer-bca-ahmad.jpg', '2026-12-08', 'Bukti transfer BCA sesuai nominal.', 1, '2026-12-08 11:00:00', '2026-12-08 10:30:00', '2026-12-08 11:00:00'),
(2, 'PYM-26-249501-3', 2, 2, 'Registrasi + Iuran Bulan Pertama', 'transfer', 400000, 'Menunggu Konfirmasi', 'bukti/sample-transfer-nayla.jpg', 'bukti-bca-nayla.jpg', '2026-12-10', 'Menunggu verifikasi admin.', NULL, NULL, '2026-12-10 09:15:00', '2026-12-10 09:15:00');

-- ----------------------------------------------------------------------------
-- 9. Tabel pesan_kontak (Pesan Pengunjung Halaman Kontak)
-- ----------------------------------------------------------------------------
CREATE TABLE `pesan_kontak` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama` varchar(120) NOT NULL,
  `email` varchar(120) NOT NULL,
  `whatsapp` varchar(20) NOT NULL,
  `subjek` varchar(150) NOT NULL,
  `pesan` text NOT NULL,
  `sudah_dibaca` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `pesan_kontak` (`id`, `nama`, `email`, `whatsapp`, `subjek`, `pesan`, `sudah_dibaca`, `created_at`, `updated_at`) VALUES
(1, 'Ibu Rina Kartika', 'rina.kartika@gmail.com', '082155667788', 'Tanya Jadwal Latihan Silat Anak 8 Tahun', 'Halo Coach, anak saya usia 8 tahun ingin ikut coba gratis hari Sabtu apakah tersedia?', 1, '2026-12-09 10:15:00', '2026-12-09 11:00:00'),
(2, 'Bapak Hendra', 'hendra.putra@gmail.com', '081944556677', 'Seragam Latihan Siswa Baru', 'Apakah seragam latihan Pencak Silat dibeli terpisah setelah aktif?', 0, '2026-12-12 15:40:00', '2026-12-12 15:40:00');

-- ----------------------------------------------------------------------------
-- 10. Tabel log_aktivitas (Audit Trail Aktivitas Admin)
-- ----------------------------------------------------------------------------
CREATE TABLE `log_aktivitas` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `pendaftar_id` bigint(20) UNSIGNED DEFAULT NULL,
  `aksi` varchar(50) NOT NULL,
  `deskripsi` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `log_aktivitas_user_id_foreign` (`user_id`),
  KEY `log_aktivitas_pendaftar_id_foreign` (`pendaftar_id`),
  CONSTRAINT `log_aktivitas_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `log_aktivitas_pendaftar_id_foreign` FOREIGN KEY (`pendaftar_id`) REFERENCES `pendaftar` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `log_aktivitas` (`id`, `user_id`, `pendaftar_id`, `aksi`, `deskripsi`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'Konfirmasi Pembayaran', 'Menyetujui pembayaran PYM-26-118492-3 sebesar Rp300.000 dan mengaktifkan siswa Ahmad Rizky Pratama.', '2026-12-08 11:00:00', '2026-12-08 11:00:00'),
(2, 2, 4, 'Konfirmasi Coba Gratis', 'Mengonfirmasi jadwal Coba Gratis Bilqis Humaira pada hari Sabtu pagi.', '2026-12-10 09:30:00', '2026-12-10 09:30:00'),
(3, 1, NULL, 'Ubah Pengaturan Pembayaran', 'Memperbarui nomor rekening BCA dan nomor WhatsApp admin resmi.', '2026-12-11 08:45:00', '2026-12-11 08:45:00');

-- ----------------------------------------------------------------------------
-- 11. Tabel pengaturan_pembayaran (Rekening Bank & Info Pembayaran)
-- ----------------------------------------------------------------------------
CREATE TABLE `pengaturan_pembayaran` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_bank` varchar(60) DEFAULT NULL,
  `no_rekening` varchar(40) DEFAULT NULL,
  `atas_nama` varchar(100) DEFAULT NULL,
  `biaya_registrasi` int UNSIGNED NOT NULL DEFAULT 150000,
  `transfer_aktif` tinyint(1) NOT NULL DEFAULT 1,
  `tunai_aktif` tinyint(1) NOT NULL DEFAULT 1,
  `instruksi_tunai` text DEFAULT NULL,
  `lokasi_tunai` varchar(200) DEFAULT NULL,
  `whatsapp_admin` varchar(20) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `pengaturan_pembayaran` (`id`, `nama_bank`, `no_rekening`, `atas_nama`, `transfer_aktif`, `tunai_aktif`, `instruksi_tunai`, `lokasi_tunai`, `whatsapp_admin`, `created_at`, `updated_at`) VALUES
(1, 'BCA', '1234567890', 'Isaac Abdika Deviraldy', 1, 1, 'Datang langsung ke lokasi latihan dan serahkan pembayaran kepada admin pada jam latihan.', 'Jl. Bintaro Raya No.16, RT.2/RW.10, Jakarta Selatan', '6281807851183', '2026-12-06 09:30:00', '2026-12-06 09:30:00');

CREATE TABLE `pembayaran_bukti` (
  `id` bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  `pembayaran_id` bigint UNSIGNED NOT NULL,
  `file` varchar(200) NOT NULL,
  `nama_file` varchar(200) DEFAULT NULL,
  `diunggah_oleh` varchar(100) DEFAULT NULL,
  `catatan` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `pembayaran_bukti_pembayaran_id_foreign` FOREIGN KEY (`pembayaran_id`) REFERENCES `pembayaran` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `reservasi_jadwal` (
  `jadwal_id` bigint UNSIGNED NOT NULL,
  `pendaftar_id` bigint UNSIGNED NOT NULL,
  PRIMARY KEY (`jadwal_id`, `pendaftar_id`),
  KEY `reservasi_jadwal_pendaftar_id_index` (`pendaftar_id`),
  CONSTRAINT `reservasi_jadwal_jadwal_id_foreign` FOREIGN KEY (`jadwal_id`) REFERENCES `jadwal` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `reservasi_jadwal_pendaftar_id_foreign` FOREIGN KEY (`pendaftar_id`) REFERENCES `pendaftar` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Terapkan aturan identitas dan jadwal pada lima contoh bawaan.
UPDATE pendaftar SET kunci_identitas = SHA2(CONCAT(tipe, '|',
  CASE WHEN whatsapp LIKE '0%' THEN CONCAT('62', SUBSTRING(whatsapp, 2))
       WHEN whatsapp LIKE '8%' THEN CONCAT('62', whatsapp) ELSE REPLACE(whatsapp, '+', '') END,
  IF(tipe = 'free_trial', '', CONCAT('|', LOWER(TRIM(nama_lengkap)), '|', tanggal_lahir, '|', program_id))
), 256);

INSERT INTO reservasi_jadwal (jadwal_id, pendaftar_id)
SELECT j.id, p.id FROM pendaftar p
LEFT JOIN paket pk ON pk.id = p.paket_id
JOIN jadwal j ON IF(pk.kode = 'PAKET2', j.hari_ke IN (4, 6), j.id = p.jadwal_id)
WHERE p.deleted_at IS NULL AND p.status NOT IN ('Draft', 'Ditolak', 'Arsip', 'Dibatalkan', 'Selesai');

COMMIT;
