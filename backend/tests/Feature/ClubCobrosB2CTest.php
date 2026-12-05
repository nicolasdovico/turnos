<?php

namespace Tests\Feature;

use App\Models\Cancha;
use App\Models\Complejo;
use App\Models\Plan;
use App\Models\Turno;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ClubCobrosB2CTest extends TestCase
{
    use RefreshDatabase;

    private function crearClubConDueno(): array
    {
        $plan = Plan::firstOrCreate(
            ['slug' => 'bronce'],
            ['nombre' => 'Bronce', 'precio_mensual' => 29, 'max_canchas' => 2, 'precio_cancha_extra' => 8]
        );

        $user = User::factory()->create();
        $complejo = Complejo::create([
            'nombre' => 'Club Cobros',
            'subdominio' => 'club-cobros-' . uniqid(),
            'plan_id' => $plan->id,
            'user_id' => $user->id,
            'estado' => 'activo',
        ]);

        return [$user, $complejo];
    }

    public function test_owner_can_update_and_read_bank_transfer_settings(): void
    {
        [$user, $complejo] = $this->crearClubConDueno();

        $res = $this->actingAs($user, 'sanctum')
            ->putJson("/api/clubs/{$complejo->subdominio}/metodos-cobro", [
                'transferencia_activa' => true,
                'banco_nombre' => 'Banco Galicia',
                'titular_cuenta' => 'Club Cobros SRL',
                'cbu_cvu' => '0070001230004000500012',
                'alias' => 'CLUB.COBROS.PADEL',
            ]);

        $res->assertStatus(200)
            ->assertJsonPath('transferencia_activa', true)
            ->assertJsonPath('alias', 'CLUB.COBROS.PADEL');
    }

    public function test_oauth_flow_connects_mercadopago_and_encrypts_tokens(): void
    {
        config(['services.mercadopago.client_id' => 'TEST_CLIENT_ID']);
        [$user, $complejo] = $this->crearClubConDueno();

        $authRes = $this->actingAs($user, 'sanctum')
            ->getJson("/api/clubs/{$complejo->subdominio}/metodos-cobro/mp/auth-url");

        $authRes->assertStatus(200);
        $authUrl = $authRes->json('auth_url');
        parse_str((string) parse_url($authUrl, PHP_URL_QUERY), $query);

        Http::fake([
            'https://api.mercadopago.com/oauth/token' => Http::response([
                'access_token' => 'APP_USR-club-secret-token',
                'refresh_token' => 'TG-club-refresh-token',
                'user_id' => 987654321,
                'expires_in' => 15552000,
            ], 200),
        ]);

        $cbRes = $this->get("/api/webhooks/mercadopago/oauth/callback?code=AUTH_CODE_123&state=" . urlencode($query['state']));
        $cbRes->assertStatus(302);

        $complejo->refresh();
        $this->assertTrue((bool) $complejo->mp_activo);
        $this->assertEquals('987654321', $complejo->mp_user_id);
        $this->assertEquals('APP_USR-club-secret-token', Crypt::decryptString($complejo->mp_access_token));
    }

    public function test_owner_can_approve_and_reject_pending_transfer(): void
    {
        [$user, $complejo] = $this->crearClubConDueno();
        app()->instance('currentTenant', $complejo);

        $cancha = Cancha::create([
            'complejo_id' => $complejo->id,
            'nombre' => 'Cancha 1',
            'deporte' => 'padel',
            'superficie' => 'cesped_sintetico',
            'precio_base' => 12000,
            'estado' => 'disponible',
        ]);

        $turno = Turno::create([
            'complejo_id' => $complejo->id,
            'cancha_id' => $cancha->id,
            'fecha' => now()->addDay()->format('Y-m-d'),
            'hora_inicio' => '18:00:00',
            'hora_fin' => '19:30:00',
            'precio' => 12000,
            'monto_pagado' => 0,
            'estado' => 'bloqueado',
            'estado_pago' => 'pendiente_aprobacion',
            'cliente_nombre' => 'Juan Pérez',
        ]);

        $listRes = $this->actingAs($user, 'sanctum')
            ->getJson("/api/clubs/{$complejo->subdominio}/transferencias-pendientes");
        $listRes->assertStatus(200)->assertJsonPath('total', 1);

        $approveRes = $this->actingAs($user, 'sanctum')
            ->postJson("/api/clubs/{$complejo->subdominio}/transferencias-pendientes/{$turno->id}/aprobar");
        $approveRes->assertStatus(200);

        $turno->refresh();
        $this->assertEquals('reservado', $turno->estado);
        $this->assertEquals('pagado', $turno->estado_pago);
        $this->assertEquals(12000.0, (float) $turno->monto_pagado);
    }
}
