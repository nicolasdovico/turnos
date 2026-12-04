<?php

namespace Tests\Unit;

use App\Models\Cancha;
use App\Models\Complejo;
use App\Models\HorarioAtencion;
use App\Models\Plan;
use App\Models\Turno;
use App\Services\DisponibilidadService;
use Database\Seeders\ModuloSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Redis;
use Tests\TestCase;

class DisponibilidadServiceTest extends TestCase
{
    use RefreshDatabase;

    protected DisponibilidadService $service;
    protected Complejo $complejo;
    protected Cancha $cancha;
    protected string $fechaLunes = '2026-08-31'; // A Monday (dia_semana = 1)
    protected string $fechaDomingo = '2026-08-30'; // A Sunday (dia_semana = 0)

    protected function setUp(): void
    {
        parent::setUp();
        Redis::flushdb();

        $this->seed([
            ModuloSeeder::class,
            PlanSeeder::class,
        ]);

        $this->service = app(DisponibilidadService::class);

        $planOro = Plan::where('slug', 'oro')->firstOrFail();

        $this->complejo = Complejo::create([
            'nombre' => 'Club Padel Pro',
            'subdominio' => 'padelpro',
            'plan_id' => $planOro->id,
            'estado' => 'activo',
        ]);

        app()->instance('currentTenant', $this->complejo);

        $this->cancha = Cancha::create([
            'nombre' => 'Cancha 1 Panoramica',
            'deporte' => 'padel',
            'superficie' => 'sintetico',
            'techada' => true,
            'precio_base' => 12000.00,
            'estado' => 'activo',
        ]);

        // Set deterministic test time
        \Carbon\Carbon::setTestNow(\Carbon\Carbon::parse('2026-08-31 07:00:00', 'America/Argentina/Buenos_Aires'));

        // Monday schedule: 08:00 to 12:00, 60-minute duration (Slots: 08:00, 09:00, 10:00, 11:00)
        HorarioAtencion::create([
            'dia_semana' => 1, // Lunes
            'hora_apertura' => '08:00',
            'hora_cierre' => '12:00',
            'duracion_turno_minutos' => 60,
        ]);
    }

    protected function tearDown(): void
    {
        \Carbon\Carbon::setTestNow();
        Redis::flushdb();
        parent::tearDown();
    }

    /**
     * Test returns all slots when no reservations or locks exist.
     */
    public function test_obtener_slots_disponibles_sin_reservas(): void
    {
        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaLunes);

        $this->assertCount(4, $slots);
        $this->assertEquals(['08:00', '09:00', '10:00', '11:00'], array_column($slots, 'hora_inicio'));
        $this->assertEquals(['09:00', '10:00', '11:00', '12:00'], array_column($slots, 'hora_fin'));
        $this->assertEquals(12000.00, $slots[0]['precio']);
        $this->assertEquals('disponible', $slots[0]['estado']);
    }

    /**
     * Test active database reservation excludes the slot from available list.
     */
    public function test_slot_ocupado_por_reserva_en_db_se_excluye(): void
    {
        Turno::create([
            'cancha_id' => $this->cancha->id,
            'fecha' => $this->fechaLunes,
            'hora_inicio' => '09:00',
            'hora_fin' => '10:00',
            'precio' => 12000.00,
            'estado' => 'reservado',
        ]);

        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaLunes);

        $this->assertCount(3, $slots);
        $this->assertEquals(['08:00', '10:00', '11:00'], array_column($slots, 'hora_inicio'));
    }

    /**
     * Test temporary Redis lock excludes the slot from available list.
     */
    public function test_slot_bloqueado_en_redis_se_excluye(): void
    {
        $lockKey = DisponibilidadService::getLockKey($this->cancha->id, $this->fechaLunes, '10:00');
        Redis::setex($lockKey, 600, 'session_123');

        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaLunes);

        $this->assertCount(3, $slots);
        $this->assertEquals(['08:00', '09:00', '11:00'], array_column($slots, 'hora_inicio'));

        // Clean up Redis key
        Redis::del($lockKey);
    }

    /**
     * Test combination of DB reservations and Redis locks.
     */
    public function test_slots_ocupados_en_db_y_redis_simultaneamente(): void
    {
        // 09:00 reserved in DB
        Turno::create([
            'cancha_id' => $this->cancha->id,
            'fecha' => $this->fechaLunes,
            'hora_inicio' => '09:00',
            'hora_fin' => '10:00',
            'precio' => 12000.00,
            'estado' => 'reservado',
        ]);

        // 10:00 locked in Redis
        $lockKey = DisponibilidadService::getLockKey($this->cancha->id, $this->fechaLunes, '10:00');
        Redis::setex($lockKey, 600, 'session_456');

        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaLunes);

        $this->assertCount(2, $slots);
        $this->assertEquals(['08:00', '11:00'], array_column($slots, 'hora_inicio'));

        // Clean up Redis key
        Redis::del($lockKey);
    }

    /**
     * Test cancelled reservation keeps slot available.
     */
    public function test_turno_cancelado_permanece_disponible(): void
    {
        Turno::create([
            'cancha_id' => $this->cancha->id,
            'fecha' => $this->fechaLunes,
            'hora_inicio' => '08:00',
            'hora_fin' => '09:00',
            'precio' => 12000.00,
            'estado' => 'cancelado',
        ]);

        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaLunes);

        $this->assertCount(4, $slots);
        $this->assertEquals(['08:00', '09:00', '10:00', '11:00'], array_column($slots, 'hora_inicio'));
    }

    /**
     * Test closed day returns empty array.
     */
    public function test_dia_sin_horario_de_atencion_retorna_vacio(): void
    {
        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaDomingo);

        $this->assertEmpty($slots);
    }

    /**
     * Test inactive court returns empty array.
     */
    public function test_cancha_inactiva_retorna_vacio(): void
    {
        $this->cancha->update(['estado' => 'mantenimiento']);

        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $this->fechaLunes);

        $this->assertEmpty($slots);
    }

    /**
     * Test API endpoint GET /api/canchas/{id}/disponibilidad.
     */
    public function test_endpoint_canchas_disponibilidad(): void
    {
        $response = $this->withHeader('X-Tenant-ID', $this->complejo->uuid)
            ->getJson("/api/canchas/{$this->cancha->id}/disponibilidad?fecha={$this->fechaLunes}");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'cancha_id',
                'cancha_nombre',
                'fecha',
                'slots_disponibles' => [
                    '*' => [
                        'cancha_id',
                        'fecha',
                        'hora_inicio',
                        'hora_fin',
                        'precio',
                        'estado',
                    ],
                ],
            ])
            ->assertJson([
                'cancha_id' => $this->cancha->id,
                'cancha_nombre' => 'Cancha 1 Panoramica',
                'fecha' => $this->fechaLunes,
            ]);

        $this->assertCount(4, $response->json('slots_disponibles'));
    }

    /**
     * Test past date (yesterday or earlier) returns empty available slots.
     */
    public function test_fecha_pasada_retorna_slots_vacios(): void
    {
        $fechaPasada = '2020-01-06'; // A past Monday
        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, $fechaPasada);

        $this->assertEmpty($slots);

        $response = $this->withHeader('X-Tenant-ID', $this->complejo->uuid)
            ->getJson("/api/canchas/{$this->cancha->id}/disponibilidad?fecha={$fechaPasada}");

        $response->assertStatus(200);
        $this->assertEmpty($response->json('slots_disponibles'));
    }

    /**
     * Test locking or confirming a past slot returns 422 Unprocessable Entity.
     */
    public function test_bloqueo_y_confirmacion_rechaza_horarios_pasados(): void
    {
        $fechaPasada = '2020-01-06';

        // 1. Bloqueo temporal en el pasado
        $lockRes = $this->withHeader('X-Tenant-ID', $this->complejo->uuid)
            ->postJson('/api/turnos/bloquear-temporal', [
                'cancha_id' => $this->cancha->id,
                'fecha' => $fechaPasada,
                'hora_inicio' => '10:00',
            ]);

        $lockRes->assertStatus(422)
            ->assertJson([
                'error' => 'PAST_SLOT_NOT_ALLOWED',
            ]);

        // 2. Confirmación directa en el pasado
        $confirmRes = $this->withHeader('X-Tenant-ID', $this->complejo->uuid)
            ->postJson('/api/turnos/confirmar', [
                'cancha_id' => $this->cancha->id,
                'fecha' => $fechaPasada,
                'hora_inicio' => '10:00',
                'hora_fin' => '11:00',
                'cliente_nombre' => 'Jugador Pasado',
            ]);

        $confirmRes->assertStatus(422)
            ->assertJson([
                'error' => 'PAST_SLOT_NOT_ALLOWED',
            ]);
    }

    /**
     * Test availability calculation respects the complex local timezone (e.g. America/Argentina/Buenos_Aires)
     * and shows upcoming evening slots (e.g. 18:00 when local time is 17:30).
     */
    public function test_disponibilidad_respeta_timezone_local_del_complejo(): void
    {
        // Configurar complejo con timezone de Argentina
        $this->complejo->update(['timezone' => 'America/Argentina/Buenos_Aires']);

        // Horario de domingo: 08:00 a 23:00
        HorarioAtencion::create([
            'complejo_id' => $this->complejo->id,
            'dia_semana' => 0, // Domingo
            'hora_apertura' => '08:00',
            'hora_cierre' => '23:00',
            'duracion_turno_minutos' => 60,
        ]);

        // Simular que en Argentina son las 17:30 del domingo (equivalente a 20:30 UTC)
        \Carbon\Carbon::setTestNow(\Carbon\Carbon::parse('2026-08-30 17:30:00', 'America/Argentina/Buenos_Aires'));

        $slots = $this->service->obtenerSlotsDisponibles($this->cancha->id, '2026-08-30');

        // Los horarios de 18:00 a 22:00 deben estar disponibles
        $horasInicio = array_column($slots, 'hora_inicio');
        $this->assertContains('18:00', $horasInicio);
        $this->assertContains('19:00', $horasInicio);
        $this->assertContains('20:00', $horasInicio);
        $this->assertContains('21:00', $horasInicio);
        $this->assertContains('22:00', $horasInicio);

        // Los horarios anteriores a las 17:30 NO deben mostrarse
        $this->assertNotContains('17:00', $horasInicio);
        $this->assertNotContains('16:00', $horasInicio);
        $this->assertNotContains('08:00', $horasInicio);

        // Limpiar mock de tiempo
        \Carbon\Carbon::setTestNow();
    }

    public function test_disponibilidad_retorna_turnos_retenidos_con_ttl(): void
    {
        \Carbon\Carbon::setTestNow(\Carbon\Carbon::parse('2026-08-31 07:00:00', 'America/Argentina/Buenos_Aires'));

        // Simular dos bloqueos atómicos en Redis para los turnos de 09:00 y 11:00
        $key1 = \App\Services\ReservaLockService::getLockKey($this->cancha->id, $this->fechaLunes, '09:00');
        $key2 = \App\Services\ReservaLockService::getLockKey($this->cancha->id, $this->fechaLunes, '11:00');
        Redis::set($key1, 'token-1', 'EX', 400);
        Redis::set($key2, 'token-2', 'EX', 550);

        // 1. Consulta disponibilidad
        $res = $this->service->obtenerDisponibilidadCompleta($this->cancha->id, $this->fechaLunes, 60, true);
        $this->assertCount(2, $res['turnos_retenidos']);
        
        $horasDisponibles = array_column($res['slots'], 'hora_inicio');
        $this->assertNotContains('09:00', $horasDisponibles);
        $this->assertNotContains('11:00', $horasDisponibles);
        $this->assertContains('08:00', $horasDisponibles);
        $this->assertContains('10:00', $horasDisponibles);

        $horasRetenidas = array_column($res['turnos_retenidos'], 'hora_inicio');
        $this->assertContains('09:00', $horasRetenidas);
        $this->assertContains('11:00', $horasRetenidas);

        $retenido09 = collect($res['turnos_retenidos'])->firstWhere('hora_inicio', '09:00');
        $this->assertGreaterThan(0, $retenido09['ttl_segundos']);
        $this->assertEquals('bloqueado_temporal', $retenido09['estado']);

        \Carbon\Carbon::setTestNow();
    }

    /**
     * Test Anti-Baches gap calculation formats reasons with correct local timezone times (e.g. 08:00 not 11:00 UTC).
     */
    public function test_optimizacion_anti_baches_formatea_motivos_con_timezone_local_correcto(): void
    {
        $this->complejo->update(['timezone' => 'America/Argentina/Buenos_Aires']);
        $this->cancha->update([
            'permite_duracion_flexible' => true,
            'anti_baches_activo' => true,
            'duracion_minutos' => 60,
        ]);

        // Schedule: 08:00 to 23:00
        HorarioAtencion::where('complejo_id', $this->complejo->id)->where('dia_semana', 1)->delete();
        HorarioAtencion::create([
            'complejo_id' => $this->complejo->id,
            'dia_semana' => 1, // Lunes
            'hora_apertura' => '08:00',
            'hora_cierre' => '23:00',
            'duracion_turno_minutos' => 60,
        ]);

        // Occupied Turno at 11:00 to 12:00 and 19:00 to 20:00
        Turno::create([
            'cancha_id' => $this->cancha->id,
            'fecha' => $this->fechaLunes,
            'hora_inicio' => '11:00',
            'hora_fin' => '12:00',
            'precio' => 12000.00,
            'estado' => 'reservado',
        ]);

        Turno::create([
            'cancha_id' => $this->cancha->id,
            'fecha' => $this->fechaLunes,
            'hora_inicio' => '19:00',
            'hora_fin' => '20:00',
            'precio' => 12000.00,
            'estado' => 'reservado',
        ]);

        \Carbon\Carbon::setTestNow(\Carbon\Carbon::parse('2026-08-31 07:00:00', 'America/Argentina/Buenos_Aires'));

        $res = $this->service->obtenerDisponibilidadCompleta($this->cancha->id, $this->fechaLunes, 60, true);

        $this->assertTrue($res['optimizacion_anti_baches']['activa']);
        $horariosProtegidos = $res['optimizacion_anti_baches']['horarios_protegidos'];

        $this->assertNotEmpty($horariosProtegidos);

        // Verify slot 08:30 has correct opening gap (08:00 a 08:30), not UTC shifted (11:00 a 08:30)
        $prot0830 = collect($horariosProtegidos)->firstWhere('hora_inicio', '08:30');
        $this->assertNotNull($prot0830);
        $this->assertStringContainsString('08:00 a 08:30', $prot0830['motivo']);
        $this->assertStringNotContainsString('11:00 a 08:30', $prot0830['motivo']);

        // Verify slot 09:30 has correct next-turno gap (10:30 a 11:00), not UTC shifted (10:30 a 14:00)
        $prot0930 = collect($horariosProtegidos)->firstWhere('hora_inicio', '09:30');
        $this->assertNotNull($prot0930);
        $this->assertStringContainsString('10:30 a 11:00', $prot0930['motivo']);
        $this->assertStringNotContainsString('10:30 a 14:00', $prot0930['motivo']);

        // Verify slot 12:30 has correct prev-turno gap (12:00 a 12:30), not UTC shifted (15:00 a 12:30)
        $prot1230 = collect($horariosProtegidos)->firstWhere('hora_inicio', '12:30');
        $this->assertNotNull($prot1230);
        $this->assertStringContainsString('12:00 a 12:30', $prot1230['motivo']);
        $this->assertStringNotContainsString('15:00 a 12:30', $prot1230['motivo']);

        // Verify slot 17:30 has correct next-turno gap (18:30 a 19:00), not UTC shifted (18:30 a 22:00)
        $prot1730 = collect($horariosProtegidos)->firstWhere('hora_inicio', '17:30');
        $this->assertNotNull($prot1730);
        $this->assertStringContainsString('18:30 a 19:00', $prot1730['motivo']);
        $this->assertStringNotContainsString('18:30 a 22:00', $prot1730['motivo']);

        \Carbon\Carbon::setTestNow();
    }

    public function test_grilla_elastica_genera_slots_cada_30_min_y_respeta_anti_baches(): void
    {
        $this->cancha->update([
            'duracion_minutos' => 90,
            'permite_duracion_flexible' => false,
            'grilla_elastica' => true,
            'anti_baches_activo' => true,
        ]);

        // Lunes próximo (HorarioAtencion en setUp: 08:00 a 12:00)
        $lunes = \Carbon\Carbon::now()->next(\Carbon\Carbon::MONDAY)->format('Y-m-d');
        $slots = app(DisponibilidadService::class)->obtenerSlotsDisponibles($this->cancha->id, $lunes);

        $horas = array_column($slots, 'hora_inicio');
        // Con paso 30 min y duración 90 min (08:00 a 12:00): 08:00, 08:30, 09:00, 10:30 (09:30 y 10:00 dejarían bache < 90 min antes de 12:00)
        $this->assertContains('08:00', $horas);
        $this->assertContains('08:30', $horas);
        $this->assertContains('10:30', $horas);
    }
}
