<?php

namespace Tests\Feature;

use App\Models\Cancha;
use App\Models\Complejo;
use App\Models\Modulo;
use App\Models\Plan;
use App\Models\Turno;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TorneoMultideporteTest extends TestCase
{
    use RefreshDatabase;

    private function setupTenantWithTorneos(): array
    {
        $modulo = Modulo::firstOrCreate(['slug' => 'torneos'], ['nombre' => 'Torneos']);
        $plan = Plan::create(['nombre' => 'Oro Test', 'slug' => 'oro-test', 'precio_mensual' => 99]);
        $plan->modulos()->attach($modulo->id);

        $complejo = Complejo::create([
            'nombre' => 'Club Multideporte',
            'subdominio' => 'club-multi',
            'plan_id' => $plan->id,
            'deporte_principal' => 'Padel',
        ]);

        Cancha::create([
            'complejo_id' => $complejo->id,
            'nombre' => 'Cancha Tenis 1',
            'deporte' => 'Tenis',
            'superficie' => 'Polvo de ladrillo',
            'precio_base' => 10000,
            'estado' => 'activo',
        ]);

        $user = User::factory()->create();
        Sanctum::actingAs($user);

        return [$complejo, $user];
    }

    public function test_deportes_disponibles_filtra_solo_deportes_del_complejo(): void
    {
        [$complejo] = $this->setupTenantWithTorneos();

        $res = $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->getJson('/api/torneos/deportes-disponibles');

        $res->assertStatus(200);
        $slugs = collect($res->json('data'))->pluck('slug')->all();
        $this->assertContains('padel', $slugs);
        $this->assertContains('tenis', $slugs);
        $this->assertNotContains('futbol', $slugs);
    }

    public function test_ciclo_multideporte_pago_y_programacion_con_bloqueo_de_cancha(): void
    {
        [$complejo] = $this->setupTenantWithTorneos();
        $cancha = Cancha::where('complejo_id', $complejo->id)->first();

        // 1. Crear torneo singles de tenis
        $torneoRes = $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson('/api/torneos', [
                'nombre' => 'Abierto Singles Tenis',
                'deporte' => 'Tenis',
                'modalidad' => 'individual',
                'sistema_puntuacion' => 'sets_games',
                'formato' => 'eliminacion_directa',
                'max_equipos' => 4,
                'precio_inscripcion' => 15000,
                'reglas' => 'Al mejor de 3 sets.',
                'premios' => '1ro: Trofeo + $50.000',
            ]);
        $torneoRes->assertStatus(201);
        $torneoId = $torneoRes->json('data.id');

        // 2. Inscribir 2 jugadores con restricciones y registrar pago
        $eq1 = $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson("/api/torneos/{$torneoId}/equipos", [
                'nombre' => 'Juan Perez',
                'jugadores' => [['nombre' => 'Juan Perez', 'telefono' => '1122334455']],
                'restricciones_horarias' => 'No puedo viernes antes de las 19hs',
            ])->assertStatus(201)->json('data.id');

        $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson("/api/torneos/{$torneoId}/equipos", [
                'nombre' => 'Carlos Gomez',
                'jugadores' => [['nombre' => 'Carlos Gomez', 'telefono' => '1199887766']],
            ])->assertStatus(201);

        $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson("/api/torneos/equipos/{$eq1}/pago", [
                'estado_pago' => 'pagado',
                'monto_pagado' => 15000,
                'metodo_pago' => 'efectivo',
            ])->assertStatus(200)
            ->assertJsonPath('data.estado_pago', 'pagado');

        // 3. Generar fixture y programar partido bloqueando cancha
        $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson("/api/torneos/{$torneoId}/generar-fixture")
            ->assertStatus(200);

        $bracket = $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->getJson("/api/torneos/{$torneoId}/bracket")
            ->assertStatus(200)
            ->json('data');

        $partidoId = \App\Models\PartidoTorneo::where('torneo_id', $torneoId)->first()->id;

        $progRes = $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson("/api/torneos/partidos/{$partidoId}/programar", [
                'cancha_id' => $cancha->id,
                'fecha' => '2026-12-25',
                'hora' => '18:00',
                'duracion_minutos' => 90,
            ]);
        $progRes->assertStatus(200);
        $this->assertNotNull($progRes->json('data.turno_id'));
        $this->assertDatabaseHas('turnos', [
            'id' => $progRes->json('data.turno_id'),
            'cancha_id' => $cancha->id,
            'estado' => 'reservado',
        ]);

        // 4. Baja con billetera virtual a usuario inexistente debe retornar 422 y NO borrar el equipo
        $this->withHeaders(['X-Tenant-ID' => $complejo->subdominio])
            ->postJson("/api/torneos/equipos/{$eq1}/baja", [
                'accion_pago' => 'billetera',
                'email_usuario' => 'noexiste@test.com',
            ])
            ->assertStatus(422);

        $this->assertDatabaseHas('equipos_torneo', ['id' => $eq1]);
    }
}
