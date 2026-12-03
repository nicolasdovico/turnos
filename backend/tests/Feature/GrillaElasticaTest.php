<?php

namespace Tests\Feature;

use App\Models\Cancha;
use App\Models\Complejo;
use App\Models\HorarioAtencion;
use App\Models\Plan;
use App\Models\Turno;
use App\Services\DisponibilidadService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GrillaElasticaTest extends TestCase
{
    use RefreshDatabase;

    private function crearComplejoConHorario(string $apertura = '15:30', string $cierre = '23:00', int $duracion = 90): Complejo
    {
        $plan = Plan::firstOrCreate(
            ['slug' => 'bronce'],
            ['nombre' => 'Bronce', 'precio_mensual' => 29, 'max_canchas' => 2, 'precio_cancha_extra' => 8]
        );

        $complejo = Complejo::create([
            'nombre' => 'Club Elástico',
            'subdominio' => 'club-elastico-' . uniqid(),
            'plan_id' => $plan->id,
            'estado' => 'activo',
        ]);

        app()->instance('currentTenant', $complejo);

        $fecha = Carbon::tomorrow();
        HorarioAtencion::create([
            'complejo_id' => $complejo->id,
            'dia_semana' => $fecha->dayOfWeek,
            'hora_apertura' => $apertura,
            'hora_cierre' => $cierre,
            'duracion_turno_minutos' => $duracion,
        ]);

        return $complejo;
    }

    public function test_cancha_sin_grilla_elastica_usa_bloques_fijos(): void
    {
        $complejo = $this->crearComplejoConHorario('15:30', '21:30', 90);
        $cancha = Cancha::create([
            'complejo_id' => $complejo->id,
            'nombre' => 'Cancha Fija',
            'deporte' => 'padel',
            'superficie' => 'cesped_sintetico',
            'precio_base' => 10000,
            'duracion_minutos' => 90,
            'permite_duracion_flexible' => false,
            'grilla_elastica' => false,
            'anti_baches_activo' => true,
            'estado' => 'activa',
        ]);

        $service = app(DisponibilidadService::class);
        $fecha = Carbon::tomorrow()->format('Y-m-d');
        $slots = $service->obtenerSlotsDisponibles($cancha->id, $fecha);
        $this->assertNotEmpty($slots, json_encode($service->obtenerDisponibilidadCompleta($cancha->id, $fecha)));

        $horas = array_column($slots, 'hora_inicio');
        $this->assertEquals(['15:30', '17:00', '18:30', '20:00'], $horas);
    }

    public function test_cancha_con_grilla_elastica_genera_slots_cada_30_minutos(): void
    {
        $complejo = $this->crearComplejoConHorario('18:30', '21:30', 90);
        $cancha = Cancha::create([
            'complejo_id' => $complejo->id,
            'nombre' => 'Cancha Elástica',
            'deporte' => 'padel',
            'superficie' => 'cesped_sintetico',
            'precio_base' => 10000,
            'duracion_minutos' => 90,
            'permite_duracion_flexible' => false,
            'grilla_elastica' => true,
            'anti_baches_activo' => true,
            'estado' => 'activa',
        ]);

        $service = app(DisponibilidadService::class);
        $fecha = Carbon::tomorrow()->format('Y-m-d');
        $slots = $service->obtenerSlotsDisponibles($cancha->id, $fecha);
        $this->assertNotEmpty($slots, json_encode($service->obtenerDisponibilidadCompleta($cancha->id, $fecha)));

        $horas = array_column($slots, 'hora_inicio');
        // 18:30 (0 min gap to 21:30? Wait: 18:30-20:00 leaves 90 min), 19:00-20:30 leaves 60 min (<90), 20:00-21:30 leaves 0 min
        $this->assertContains('18:30', $horas);
        $this->assertContains('20:00', $horas);
    }

    public function test_grilla_elastica_con_reserva_previa_ofrece_19_00_si_no_deja_bache(): void
    {
        $complejo = $this->crearComplejoConHorario('18:30', '22:00', 90);
        $cancha = Cancha::create([
            'complejo_id' => $complejo->id,
            'nombre' => 'Cancha Elástica 2',
            'deporte' => 'padel',
            'superficie' => 'cesped_sintetico',
            'precio_base' => 10000,
            'duracion_minutos' => 90,
            'permite_duracion_flexible' => false,
            'grilla_elastica' => true,
            'anti_baches_activo' => true,
            'estado' => 'activa',
        ]);

        $fecha = Carbon::tomorrow()->format('Y-m-d');
        // Reserva de 20:30 a 22:00
        Turno::create([
            'complejo_id' => $complejo->id,
            'cancha_id' => $cancha->id,
            'fecha' => $fecha,
            'hora_inicio' => '20:30:00',
            'hora_fin' => '22:00:00',
            'precio' => 10000,
            'estado' => 'reservado',
        ]);

        $service = app(DisponibilidadService::class);
        $slots = $service->obtenerSlotsDisponibles($cancha->id, $fecha);
        $this->assertNotEmpty($slots, json_encode($service->obtenerDisponibilidadCompleta($cancha->id, $fecha)));

        $horas = array_column($slots, 'hora_inicio');
        // 19:00-20:30 encaja exacto antes de 20:30
        $this->assertContains('19:00', $horas);
    }
}
