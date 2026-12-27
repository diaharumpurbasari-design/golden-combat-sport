<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\MartialArt;
use App\Models\Package;
use App\Models\Registration;
use App\Services\CodeGenerator;
use Database\Seeders\GcsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GcsApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(GcsSeeder::class);
    }

    public function test_public_can_get_settings(): void
    {
        $this->getJson('/api/gcs/settings')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'martial_arts',
                    'packages',
                    'registration_tariffs',
                    'payment_accounts',
                ],
            ]);
    }

    public function test_public_can_create_registration_and_auto_generate_invoice(): void
    {
        $martialArt = MartialArt::firstOrFail();
        $package = Package::firstOrFail();

        $payload = [
            'martial_art_id' => $martialArt->id,
            'package_id' => $package->id,
            'child_name' => 'Rizal Fauzan',
            'birth_date' => '2016-05-12',
            'child_gender' => 'Laki-laki',
            'parent_name' => 'Asep Kurniawan',
            'parent_relation' => 'Ayah',
            'whatsapp' => '081234567890',
            'schedule' => 'Kamis (Sore, 16.30-18.00 WIB)',
            'source' => 'publik',
        ];

        $this->postJson('/api/gcs/registrations', $payload)
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.child_name', 'Rizal Fauzan')
            ->assertJsonPath('data.status', 'menunggu_pembayaran');

        $this->assertDatabaseHas('registrations', [
            'child_name' => 'Rizal Fauzan',
            'status' => 'menunggu_pembayaran',
        ]);
    }

    public function test_registration_validation_fails_returns_422(): void
    {
        $this->postJson('/api/gcs/registrations', [
            'child_name' => '',
            'parent_email' => 'bukan-email',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors([
                'martial_art_id',
                'package_id',
                'child_name',
                'parent_email',
            ]);
    }

    public function test_admin_endpoint_requires_role_header_or_auth(): void
    {
        $this->getJson('/api/gcs/registrations')
            ->assertStatus(401);
    }

    public function test_admin_can_list_and_search_registrations(): void
    {
        $martialArt = MartialArt::firstOrFail();
        $package = Package::firstOrFail();

        $this->postJson('/api/gcs/registrations', [
            'martial_art_id' => $martialArt->id,
            'package_id' => $package->id,
            'child_name' => 'Nayla Putri',
            'birth_date' => '2017-03-10',
            'child_gender' => 'Perempuan',
            'parent_name' => 'Siti Rahayu',
            'parent_relation' => 'Ibu',
            'whatsapp' => '081398765432',
            'schedule' => 'Sabtu (Pagi, 08.00-09.30 WIB)',
        ])->assertCreated();

        $this->withHeaders(['X-Admin-Role' => 'admin'])
            ->getJson('/api/gcs/registrations?search=Nayla')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.child_name', 'Nayla Putri');
    }

    public function test_only_draft_registration_can_be_soft_deleted(): void
    {
        $martialArt = MartialArt::firstOrFail();
        $package = Package::firstOrFail();

        $res = $this->postJson('/api/gcs/registrations', [
            'martial_art_id' => $martialArt->id,
            'package_id' => $package->id,
            'child_name' => 'Draft Siswa',
            'birth_date' => '2018-01-01',
            'child_gender' => 'Laki-laki',
            'parent_name' => 'Budi',
            'parent_relation' => 'Ayah',
            'whatsapp' => '0811111111',
            'schedule' => 'Kamis (Sore, 16.30-18.00 WIB)',
            'status' => 'draft',
        ])->assertCreated();

        $id = $res->json('data.id');

        $this->withHeaders(['X-Admin-Role' => 'admin'])
            ->deleteJson("/api/gcs/registrations/{$id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSoftDeleted('registrations', ['id' => $id]);
    }

    public function test_payment_approve_activates_registration(): void
    {
        $martialArt = MartialArt::firstOrFail();
        $package = Package::firstOrFail();
        $admin = Admin::where('role', 'admin')->firstOrFail();

        $regRes = $this->postJson('/api/gcs/registrations', [
            'martial_art_id' => $martialArt->id,
            'package_id' => $package->id,
            'child_name' => 'Ahmad Rizky',
            'birth_date' => '2015-08-17',
            'child_gender' => 'Laki-laki',
            'parent_name' => 'Budi Santoso',
            'parent_relation' => 'Ayah',
            'whatsapp' => '08123456789',
            'schedule' => 'Kamis (Sore, 16.30-18.00 WIB)',
        ])->assertCreated();

        $invoiceId = $regRes->json('data.invoice.id');
        $totalAmount = $regRes->json('data.invoice.total_amount');

        $payRes = $this->postJson('/api/gcs/payments', [
            'invoice_id' => $invoiceId,
            'method' => 'transfer',
            'amount' => $totalAmount,
            'payment_date' => now()->toDateTimeString(),
            'proof_file_path' => 'uploads/bukti-transfer-01.jpg',
        ])->assertCreated();

        $paymentId = $payRes->json('data.id');

        $this->withHeaders(['X-Admin-Role' => 'admin'])
            ->postJson("/api/gcs/payments/{$paymentId}/approve", [
                'admin_id' => $admin->id,
                'verification_notes' => 'Dana masuk ke rekening BCA.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'terkonfirmasi');

        $this->assertDatabaseHas('registrations', [
            'id' => $regRes->json('data.id'),
            'status' => 'aktif',
        ]);
    }

    public function test_generated_codes_have_valid_check_digits_and_public_status_works(): void
    {
        $martialArt = MartialArt::firstOrFail();
        $package = Package::firstOrFail();

        $res = $this->postJson('/api/gcs/registrations', [
            'martial_art_id' => $martialArt->id,
            'package_id' => $package->id,
            'child_name' => 'Zahra Aulia',
            'birth_date' => '2016-09-20',
            'child_gender' => 'Perempuan',
            'parent_name' => 'Hendra',
            'parent_relation' => 'Ayah',
            'whatsapp' => '081222333444',
            'schedule' => 'Kamis (Sore, 16.30-18.00 WIB)',
        ])->assertCreated();

        $regNumber = $res->json('data.registration_number');
        $this->assertTrue(CodeGenerator::isValidCheckDigit($regNumber));

        // Cek status publik tanpa login
        $this->getJson("/api/gcs/public/status/{$regNumber}")
            ->assertOk()
            ->assertJsonPath('data.child_name', 'Zahra Aulia');

        // Pencarian cepat (searchable combobox)
        $this->withHeaders(['X-Admin-Role' => 'admin'])
            ->getJson('/api/gcs/registrations/lookup?q=Zahra')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // Public stats untuk sinkronisasi Website Publik
        $this->getJson('/api/gcs/public/stats')
            ->assertOk()
            ->assertJsonStructure(['data' => ['stats', 'martial_arts', 'active_tariff', 'payment_accounts']]);
    }
}
