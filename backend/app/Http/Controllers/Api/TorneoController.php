<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cancha;
use App\Models\EquipoTorneo;
use App\Models\PartidoTorneo;
use App\Models\Torneo;
use App\Models\Turno;
use App\Services\TorneoFixtureService;
use App\Services\WhatsAppEvolutionService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TorneoController extends Controller
{
    public function __construct(
        protected TorneoFixtureService $fixtureService
    ) {}

    /**
     * GET /api/torneos/deportes-disponibles
     * Retorna exclusivamente los deportes propios del complejo (deporte_principal + canchas).
     */
    public function deportesDisponibles(Request $request): JsonResponse
    {
        $tenant = app('currentTenant');
        $deportes = collect();

        if (!empty($tenant?->deporte_principal)) {
            $deportes->push([
                'nombre' => $tenant->deporte_principal,
                'slug' => strtolower($tenant->deporte_principal),
            ]);
        }

        $canchasDeportes = Cancha::query()
            ->with('deporteRel')
            ->get()
            ->map(function ($cancha) {
                $nombre = $cancha->deporteRel?->nombre ?? $cancha->deporte;
                return $nombre ? [
                    'id' => $cancha->deporte_id,
                    'nombre' => $nombre,
                    'slug' => strtolower($nombre),
                ] : null;
            })
            ->filter();

        $merged = $deportes->merge($canchasDeportes)
            ->unique('slug')
            ->values();

        return response()->json([
            'data' => $merged,
        ]);
    }

    /**
     * GET /api/torneos
     * Listar torneos del club.
     */
    public function index(Request $request): JsonResponse
    {
        $torneos = Torneo::withCount([
            'equipos',
            'partidos',
            'equipos as equipos_en_revision_count' => fn ($q) => $q->where('estado_pago', 'en_revision'),
        ])->latest()->get();

        return response()->json([
            'data' => $torneos,
        ]);
    }

    /**
     * POST /api/torneos
     * Crear un nuevo torneo.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'nombre' => 'required|string|max:255',
            'deporte' => 'nullable|string|max:80',
            'deporte_id' => 'nullable|exists:deportes,id',
            'modalidad' => 'nullable|string|in:individual,parejas,equipos',
            'sistema_puntuacion' => 'nullable|string|in:sets_games,goles_puntos',
            'permite_empate' => 'nullable|boolean',
            'criterios_desempate' => 'nullable|array',
            'formato' => 'nullable|string|in:eliminacion_directa,todos_contra_todos,fase_grupos',
            'categoria' => 'nullable|string|max:50',
            'max_equipos' => 'nullable|integer|in:4,8,16,32,64',
            'fecha_inicio' => 'nullable|date',
            'fecha_fin' => 'nullable|date|after_or_equal:fecha_inicio',
            'precio_inscripcion' => 'nullable|numeric|min:0',
            'reglas' => 'nullable|string',
            'premios' => 'nullable|string',
        ]);

        $torneo = Torneo::create($validated);

        return response()->json([
            'message' => 'Torneo creado con éxito.',
            'data' => $torneo,
        ], 201);
    }

    /**
     * PUT /api/torneos/{id}
     * Actualizar un torneo existente.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $torneo = Torneo::findOrFail($id);

        $validated = $request->validate([
            'nombre' => 'required|string|max:255',
            'deporte' => 'nullable|string|max:80',
            'deporte_id' => 'nullable|exists:deportes,id',
            'modalidad' => 'nullable|string|in:individual,parejas,equipos',
            'sistema_puntuacion' => 'nullable|string|in:sets_games,goles_puntos',
            'permite_empate' => 'nullable|boolean',
            'criterios_desempate' => 'nullable|array',
            'formato' => 'nullable|string|in:eliminacion_directa,todos_contra_todos,fase_grupos',
            'categoria' => 'nullable|string|max:50',
            'max_equipos' => 'nullable|integer|in:4,8,16,32,64',
            'fecha_inicio' => 'nullable|date',
            'fecha_fin' => 'nullable|date|after_or_equal:fecha_inicio',
            'precio_inscripcion' => 'nullable|numeric|min:0',
            'reglas' => 'nullable|string',
            'premios' => 'nullable|string',
        ]);

        $torneo->update($validated);

        return response()->json([
            'message' => 'Torneo actualizado con éxito.',
            'data' => $torneo->fresh(),
        ]);
    }

    /**
     * GET /api/torneos/{id}
     * Detalle del torneo con sus equipos inscriptos.
     */
    public function show(int $id): JsonResponse
    {
        $torneo = Torneo::with(['equipos', 'partidos.cancha'])->findOrFail($id);

        return response()->json([
            'data' => $torneo,
        ]);
    }

    /**
     * POST /api/torneos/{id}/equipos
     * Inscribir un equipo o pareja en el torneo.
     */
    public function inscribirEquipo(Request $request, int $id): JsonResponse
    {
        $torneo = Torneo::findOrFail($id);

        $validated = $request->validate([
            'nombre' => 'required|string|max:255',
            'jugador_1_nombre' => 'nullable|string|max:255',
            'jugador_2_nombre' => 'nullable|string|max:255',
            'jugadores' => 'nullable|array',
            'contacto_email' => 'nullable|email|max:255',
            'contacto_telefono' => 'nullable|string|max:50',
            'restricciones_horarias' => 'nullable|string|max:500',
            'semilla' => 'nullable|integer|min:1',
            'capitan_id' => 'nullable|exists:users,id',
        ]);

        if ($torneo->equipos()->count() >= $torneo->max_equipos) {
            return response()->json([
                'error' => 'MAX_TEAMS_REACHED',
                'message' => 'El torneo ha alcanzado el límite máximo de equipos.',
            ], 422);
        }

        $equipo = $torneo->equipos()->create($validated);

        $this->notificarConfirmacionEquipo($equipo, $torneo);

        return response()->json([
            'message' => 'Equipo inscripto exitosamente.',
            'data' => $equipo,
        ], 201);
    }

    /**
     * POST /api/torneos/{id}/generar-fixture
     * Genera el cuadro de eliminación directa y las llaves iniciales.
     */
    public function generarFixture(int $id): JsonResponse
    {
        $torneo = Torneo::findOrFail($id);

        $bracket = match ($torneo->formato) {
            'todos_contra_todos' => $this->fixtureService->generarTodosContraTodos($torneo),
            'grupos_playoffs' => $this->fixtureService->generarGruposYPlayoffs($torneo),
            default => $this->fixtureService->generarLlavesEliminacionDirecta($torneo),
        };

        try {
            $wa = app(WhatsAppEvolutionService::class);
            $torneo->loadMissing(['equipos', 'complejo']);
            $clubNombre = $torneo->complejo?->nombre ?? 'el club';
            $clubDir = $torneo->complejo?->direccion ? " ({$torneo->complejo->direccion})" : '';
            $enviados = [];
            foreach ($torneo->equipos as $idx => $eq) {
                if (!empty($eq->contacto_telefono)) {
                    $tel = preg_replace('/\D/', '', $eq->contacto_telefono);
                    if (strlen($tel) === 10) {
                        $tel = '549' . $tel;
                    }
                    if (in_array($tel, $enviados, true)) {
                        continue;
                    }
                    $enviados[] = $tel;
                    if (count($enviados) > 1) {
                        usleep(random_int(1500000, 3500000));
                    }
                    $publicUrl = rtrim(request()->getSchemeAndHttpHost(), '/') . "/torneos/{$torneo->slug}";
                    $msg = "👋 ¡Hola *{$eq->nombre}*!\n\nYa se realizó el sorteo de *{$torneo->nombre}* ({$torneo->deporte}) 🏆\n📍 *Sede:* {$clubNombre}{$clubDir}\n\n🔗 *Mirá tus cruces y el cuadro en vivo acá:*\n{$publicUrl}\n\n¡Éxitos en la cancha! 🙌";
                    $wa->enviarMensajeTexto($tel, $msg);
                }
            }
        } catch (\Throwable $e) {
            // No bloquear la generación del fixture si falla WhatsApp
        }

        return response()->json([
            'message' => 'Fixture y llaves generadas exitosamente.',
            'data' => $bracket,
        ], 200);
    }

    /**
     * GET /api/torneos/{id}/bracket
     * Retorna la estructura visual de las llaves por rondas (cuartos, semis, final).
     */
    public function getBracket(int $id): JsonResponse
    {
        $torneo = Torneo::findOrFail($id);

        $rondas = $this->fixtureService->obtenerEstructuraBracket($torneo);

        return response()->json([
            'torneo' => [
                'id' => $torneo->id,
                'nombre' => $torneo->nombre,
                'estado' => $torneo->estado,
            ],
            'bracket' => $rondas,
        ]);
    }

    /**
     * GET /api/torneos/{id}/tabla-posiciones
     * Retorna la tabla de clasificación ordenada del torneo.
     */
    public function getTablaPosiciones(int $id): JsonResponse
    {
        $torneo = Torneo::findOrFail($id);

        $tabla = $this->fixtureService->calcularTablaPosiciones($torneo);

        return response()->json([
            'torneo' => [
                'id' => $torneo->id,
                'nombre' => $torneo->nombre,
            ],
            'tabla' => $tabla,
        ]);
    }

    /**
     * POST /api/torneos/partidos/{partidoId}/resultado
     * Carga el score de un partido y avanza al ganador a la siguiente ronda.
     */
    public function registrarResultado(Request $request, int $partidoId): JsonResponse
    {
        $validated = $request->validate([
            'score_local' => 'required|integer|min:0',
            'score_visitante' => 'required|integer|min:0',
            'resultado_local' => 'nullable|string|max:50',
            'resultado_visitante' => 'nullable|string|max:50',
            'resultado_detalle' => 'nullable|array',
            'es_walkover' => 'nullable|boolean',
            'ganador_id' => 'nullable|exists:equipos_torneo,id',
        ]);

        $partido = PartidoTorneo::findOrFail($partidoId);

        if (empty($partido->fecha) || empty($partido->hora)) {
            return response()->json([
                'message' => 'No se puede cargar el resultado sin programar antes la fecha, hora y cancha del partido.',
            ], 422);
        }

        $fechaHoraPartido = Carbon::parse($partido->fecha->format('Y-m-d') . ' ' . $partido->hora);
        if ($fechaHoraPartido->isFuture()) {
            return response()->json([
                'message' => 'Todavía no podés cargar el resultado: el partido está programado para el ' . $fechaHoraPartido->format('d-m-Y H:i') . ' hs.',
            ], 422);
        }

        $partidoActualizado = $this->fixtureService->registrarResultadoPartido(
            $partido,
            $validated
        );

        return response()->json([
            'message' => 'Resultado cargado exitosamente.',
            'data' => $partidoActualizado,
        ], 200);
    }

    /**
     * POST /api/torneos/equipos/{equipoId}/pago
     * Registra o actualiza el pago de inscripción de un participante/equipo.
     */
    public function registrarPagoEquipo(Request $request, int $equipoId): JsonResponse
    {
        $validated = $request->validate([
            'estado_pago' => 'required|string|in:pendiente,senado,pagado',
            'monto_pagado' => 'required|numeric|min:0',
            'metodo_pago' => 'nullable|string|max:40',
            'comprobante_url' => 'nullable|string|max:500',
        ]);

        $equipo = EquipoTorneo::findOrFail($equipoId);
        $validated['pagado_at'] = ((float) $validated['monto_pagado'] > 0) ? now() : null;
        $equipo->update($validated);

        return response()->json([
            'message' => 'Pago de inscripción registrado.',
            'data' => $equipo->fresh(),
        ]);
    }

    /**
     * POST /api/torneos/{id}/inscribirse-online
     * Inscripción pública online con inicio de pago (Mercado Pago o Transferencia Bancaria).
     */
    public function inscribirseOnline(Request $request, int $id): JsonResponse
    {
        $torneo = Torneo::findOrFail($id);

        if ($torneo->estado !== 'inscripciones_abiertas') {
            return response()->json([
                'message' => 'Las inscripciones para este torneo no se encuentran abiertas.',
            ], 422);
        }

        if ($torneo->equipos()->count() >= $torneo->max_equipos) {
            return response()->json([
                'message' => 'El torneo ya alcanzó el cupo máximo de inscriptos.',
            ], 422);
        }

        $validated = $request->validate([
            'nombre' => 'required|string|max:120',
            'jugador_1_nombre' => 'nullable|string|max:120',
            'jugador_2_nombre' => 'nullable|string|max:120',
            'jugadores' => 'nullable|array',
            'contacto_email' => 'nullable|email|max:255',
            'contacto_telefono' => 'nullable|string|max:40',
            'restricciones_horarias' => 'nullable|string|max:500',
            'metodo_pago' => 'required|string|in:mercadopago,transferencia',
        ]);

        $complejo = app('currentTenant');
        $precio = (float) $torneo->precio_inscripcion;

        $equipo = EquipoTorneo::create([
            'complejo_id' => $complejo->id,
            'torneo_id' => $torneo->id,
            'capitan_id' => $request->user()?->id,
            'nombre' => $validated['nombre'],
            'jugador_1_nombre' => $validated['jugador_1_nombre'] ?? null,
            'jugador_2_nombre' => $validated['jugador_2_nombre'] ?? null,
            'jugadores' => $validated['jugadores'] ?? null,
            'contacto_email' => $validated['contacto_email'] ?? null,
            'contacto_telefono' => $validated['contacto_telefono'] ?? null,
            'restricciones_horarias' => $validated['restricciones_horarias'] ?? null,
            'estado' => 'confirmado',
            'estado_pago' => $precio <= 0 ? 'pagado' : 'pendiente',
            'monto_pagado' => 0,
            'metodo_pago' => $validated['metodo_pago'],
            'pagado_at' => $precio <= 0 ? now() : null,
        ]);

        $initPoint = null;
        if ($precio > 0 && $validated['metodo_pago'] === 'mercadopago' && $complejo->mp_activo) {
            $backUrlBase = rtrim((string) ($request->header('Origin') ?: config('app.frontend_url', 'http://localhost:3000')), '/');
            $initPoint = app(\App\Services\MercadoPagoClubService::class)
                ->crearPreferenciaTorneo($complejo, $equipo, $torneo, $precio, $backUrlBase);
        }

        return response()->json([
            'message' => 'Inscripción registrada.',
            'data' => $equipo,
            'init_point' => $initPoint,
            'datos_transferencia' => $validated['metodo_pago'] === 'transferencia' ? [
                'banco_nombre' => $complejo->banco_nombre,
                'banco_cbu' => $complejo->banco_cbu,
                'banco_alias' => $complejo->banco_alias,
                'banco_titular' => $complejo->banco_titular,
                'monto' => $precio,
            ] : null,
        ], 201);
    }

    /**
     * POST /api/torneos/equipos/{equipoId}/comprobante
     * Sube el comprobante de transferencia para revisión del club.
     */
    public function subirComprobanteEquipo(Request $request, int $equipoId): JsonResponse
    {
        $request->validate([
            'comprobante' => 'required|file|mimes:jpg,jpeg,png,webp,pdf|max:5120',
        ]);

        $equipo = EquipoTorneo::findOrFail($equipoId);
        $complejo = app('currentTenant');

        $path = $request->file('comprobante')->store("tenants/{$complejo->subdominio}/comprobantes", 'public');
        $url = '/storage/' . $path;

        $equipo->update([
            'comprobante_url' => $url,
            'estado_pago' => 'en_revision',
            'metodo_pago' => 'transferencia',
        ]);

        return response()->json([
            'message' => 'Comprobante subido. Quedó pendiente de aprobación por el club.',
            'data' => $equipo->fresh(),
        ]);
    }

    /**
     * POST /api/torneos/equipos/{equipoId}/aprobar-pago
     * Aprueba una transferencia en revisión e impacta en CajaService.
     */
    public function aprobarPagoEquipo(Request $request, int $equipoId): JsonResponse
    {
        $validated = $request->validate([
            'monto_pagado' => 'nullable|numeric|min:0',
        ]);

        $equipo = EquipoTorneo::with('torneo')->findOrFail($equipoId);
        $monto = isset($validated['monto_pagado'])
            ? (float) $validated['monto_pagado']
            : (float) ($equipo->torneo?->precio_inscripcion ?? 0);

        $equipo->update([
            'estado_pago' => 'pagado',
            'monto_pagado' => $monto,
            'metodo_pago' => $equipo->metodo_pago ?: 'transferencia',
            'pagado_at' => now(),
        ]);

        $this->notificarConfirmacionEquipo($equipo, $equipo->torneo);

        return response()->json([
            'message' => 'Pago de inscripción aprobado.',
            'data' => $equipo->fresh(),
        ]);
    }

    /**
     * POST /api/torneos/equipos/{equipoId}/rechazar-pago
     * Rechaza un comprobante de transferencia y vuelve el estado a pendiente.
     */
    public function rechazarPagoEquipo(Request $request, int $equipoId): JsonResponse
    {
        $validated = $request->validate([
            'motivo' => 'nullable|string|max:255',
        ]);

        $equipo = EquipoTorneo::with('torneo')->findOrFail($equipoId);

        $token = $equipo->token_inscripcion ?: (string) \Illuminate\Support\Str::uuid();
        $equipo->update([
            'estado_pago' => 'pendiente',
            'comprobante_url' => null,
            'pagado_at' => null,
            'token_inscripcion' => $token,
        ]);

        $complejo = app('currentTenant');
        $torneoNombre = $equipo->torneo?->nombre ?? 'Torneo';
        $torneoSlug = $equipo->torneo?->slug ?? '';
        $baseUrl = rtrim((string) ($request->header('Origin') ?: config('app.frontend_url', 'http://localhost:3000')), '/');
        $urlReintento = $torneoSlug ? "{$baseUrl}/torneos/{$torneoSlug}?comprobante={$token}" : '';
        $linkTexto = $urlReintento ? "\n\nSubí tu nuevo comprobante acá:\n{$urlReintento}" : '';
        $motivoTexto = !empty($validated['motivo']) ? "\nMotivo: *{$validated['motivo']}*" : '';

        if (!empty($equipo->contacto_telefono)) {
            $tel = preg_replace('/\D+/', '', (string) $equipo->contacto_telefono);
            if (strlen($tel) === 10) {
                $tel = '549' . $tel;
            }
            $mensaje = "⚠️ *Comprobante rechazado* ⚠️\n\nHola *{$equipo->nombre}*, el comprobante que enviaste para *{$torneoNombre}* en *{$complejo->nombre}* no pudo ser aprobado.{$motivoTexto}{$linkTexto}";
            try {
                app(WhatsAppEvolutionService::class)->enviarMensajeTexto($tel, $mensaje);
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning("No se pudo enviar WhatsApp de rechazo de torneo: " . $e->getMessage());
            }
        }

        if (!empty($equipo->contacto_email)) {
            $motivoMail = !empty($validated['motivo']) ? "\nMotivo: {$validated['motivo']}" : '';
            $textoMail = "Hola {$equipo->nombre},\n\n"
                . "El comprobante que enviaste para {$torneoNombre} en {$complejo->nombre} no pudo ser aprobado.{$motivoMail}{$linkTexto}\n\n"
                . "Saludos,\n{$complejo->nombre}";
            try {
                \Illuminate\Support\Facades\Mail::raw($textoMail, function ($message) use ($equipo, $torneoNombre, $complejo) {
                    $message->to($equipo->contacto_email)
                        ->subject("Comprobante rechazado: {$torneoNombre} - {$complejo->nombre}");
                });
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning("No se pudo enviar email de rechazo de torneo: " . $e->getMessage());
            }
        }

        return response()->json([
            'message' => 'Comprobante rechazado. El pago volvió a estado pendiente.',
            'data' => $equipo->fresh(),
        ]);
    }

    /**
     * GET /api/torneos/inscripcion/{token}
     * Recupera los datos de una inscripción por su token para reenviar comprobante.
     */
    public function obtenerInscripcionPorToken(string $token): JsonResponse
    {
        $equipo = EquipoTorneo::with('torneo')->where('token_inscripcion', $token)->firstOrFail();
        $complejo = app('currentTenant');

        return response()->json([
            'data' => $equipo,
            'datos_transferencia' => [
                'banco_nombre' => $complejo->banco_nombre,
                'banco_cbu' => $complejo->banco_cbu,
                'banco_alias' => $complejo->banco_alias,
                'banco_titular' => $complejo->banco_titular,
                'monto' => (float) ($equipo->torneo?->precio_inscripcion ?? 0),
            ],
        ]);
    }

    /**
     * DELETE /api/torneos/equipos/{equipoId}
     * Da de baja un inscripto y resuelve qué hacer con su pago (retener, billetera o devolucion_manual).
     */
    public function darDeBajaEquipo(Request $request, int $equipoId): JsonResponse
    {
        $validated = $request->validate([
            'accion_pago' => 'nullable|string|in:retener,billetera,devolucion_manual',
            'email_usuario' => 'nullable|email|max:255',
        ], [
            'email_usuario.email' => 'Ingresá un email válido para buscar al usuario registrado.',
        ]);

        $equipo = EquipoTorneo::findOrFail($equipoId);
        $accion = $validated['accion_pago'] ?? 'retener';

        if ($accion === 'billetera') {
            $userId = $equipo->capitan_id;
            if (!$userId && !empty($validated['email_usuario'])) {
                $user = \App\Models\User::where('email', $validated['email_usuario'])->first();
                if (!$user) {
                    return response()->json([
                        'message' => 'No es posible realizar la baja ni acreditar el dinero en billetera virtual porque no existe un usuario registrado con ese email.',
                    ], 422);
                }
                $userId = $user->id;
            }

            if (!$userId) {
                return response()->json([
                    'message' => 'Debés indicar el email de un usuario registrado para acreditar a billetera.',
                ], 422);
            }

            if ($equipo->monto_pagado > 0) {
                app(\App\Services\WalletService::class)->acreditar(
                    $userId,
                    $equipo->complejo_id,
                    (float) $equipo->monto_pagado,
                    'reembolso_torneo',
                    null,
                    "Devolución por baja en torneo: {$equipo->nombre}"
                );
            }
        }

        $equipo->delete();

        return response()->json([
            'message' => 'Inscripto dado de baja correctamente.',
            'accion_pago' => $accion,
        ]);
    }

    /**
     * POST /api/torneos/partidos/{partidoId}/programar
     * Programa día, hora y cancha de un partido y bloquea el slot en la grilla horaria.
     */
    public function programarPartido(Request $request, int $partidoId): JsonResponse
    {
        $validated = $request->validate([
            'cancha_id' => 'required|exists:canchas,id',
            'fecha' => 'required|date',
            'hora' => 'required|date_format:H:i',
            'duracion_minutos' => 'nullable|integer|min:30|max:240',
        ]);

        $partido = PartidoTorneo::with('torneo')->findOrFail($partidoId);
        $duracion = (int) ($validated['duracion_minutos'] ?? 90);
        $horaInicio = $validated['hora'];
        $horaFin = Carbon::createFromFormat('H:i', $horaInicio)->addMinutes($duracion)->format('H:i');

        $partidoActualizado = DB::transaction(function () use ($partido, $validated, $horaInicio, $horaFin) {
            $conflicto = Turno::where('cancha_id', $validated['cancha_id'])
                ->where('fecha', $validated['fecha'])
                ->whereIn('estado', ['reservado', 'bloqueado'])
                ->where('hora_inicio', '<', $horaFin)
                ->where('hora_fin', '>', $horaInicio)
                ->when($partido->turno_id, fn ($q) => $q->where('id', '!=', $partido->turno_id))
                ->lockForUpdate()
                ->exists();

            if ($conflicto) {
                abort(409, 'La cancha ya se encuentra ocupada en ese horario.');
            }

            if ($partido->turno_id) {
                $turno = Turno::findOrFail($partido->turno_id);
                $turno->update([
                    'cancha_id' => $validated['cancha_id'],
                    'fecha' => $validated['fecha'],
                    'hora_inicio' => $horaInicio,
                    'hora_fin' => $horaFin,
                    'estado' => 'reservado',
                    'motivo_cancelacion' => 'torneo',
                ]);
            } else {
                $turno = Turno::create([
                    'cancha_id' => $validated['cancha_id'],
                    'fecha' => $validated['fecha'],
                    'hora_inicio' => $horaInicio,
                    'hora_fin' => $horaFin,
                    'precio' => 0,
                    'estado' => 'reservado',
                    'es_fijo' => false,
                    'motivo_cancelacion' => 'torneo',
                ]);
            }

            $partido->update([
                'cancha_id' => $validated['cancha_id'],
                'turno_id' => $turno->id,
                'fecha' => $validated['fecha'],
                'hora' => $horaInicio,
            ]);

            return $partido->fresh(['cancha', 'turno', 'equipoLocal', 'equipoVisitante', 'torneo']);
        });

        try {
            $wa = app(WhatsAppEvolutionService::class);
            $fechaFmt = Carbon::parse($validated['fecha'])->format('d-m-Y');
            $canchaNombre = $partidoActualizado->cancha?->nombre ?? 'Cancha asignada';
            $torneoNombre = $partidoActualizado->torneo?->nombre ?? 'Torneo';
            $partidoActualizado->torneo?->loadMissing('complejo');
            $clubNombre = $partidoActualizado->torneo?->complejo?->nombre ?? 'el club';
            $clubDir = $partidoActualizado->torneo?->complejo?->direccion ? " ({$partidoActualizado->torneo->complejo->direccion})" : '';
            $publicUrl = rtrim(request()->getSchemeAndHttpHost(), '/') . "/torneos/" . ($partidoActualizado->torneo?->slug ?? '');

            $local = $partidoActualizado->equipoLocal;
            $visitante = $partidoActualizado->equipoVisitante;
            $pares = [
                [$local, $visitante?->nombre ?? 'Rival por definir'],
                [$visitante, $local?->nombre ?? 'Rival por definir'],
            ];

            foreach ($pares as [$eq, $rivalNombre]) {
                if ($eq && !empty($eq->contacto_telefono)) {
                    $tel = preg_replace('/\D/', '', $eq->contacto_telefono);
                    if (strlen($tel) === 10) {
                        $tel = '549' . $tel;
                    }
                    $msg = "👋 ¡Hola *{$eq->nombre}*!\n\n¡Tu partido de *{$torneoNombre}* ya tiene horario confirmado! 🏆\n🆚 *Rival:* {$rivalNombre}\n📅 *Fecha:* {$fechaFmt}\n⏰ *Hora:* {$horaInicio} hs\n🏟️ *Cancha:* {$canchaNombre}\n📍 *Sede:* {$clubNombre}{$clubDir}\n\n🔗 *Seguí el cuadro en vivo acá:*\n{$publicUrl}\n\n¡Te esperamos en la cancha! 🙌";
                    $wa->enviarMensajeTexto($tel, $msg);
                }
            }
        } catch (\Throwable $e) {
            // No bloquear la programación si falla el envío de WhatsApp
        }

        return response()->json([
            'message' => 'Partido programado y cancha bloqueada en la grilla.',
            'data' => $partidoActualizado,
        ]);
    }

    private function notificarConfirmacionEquipo(EquipoTorneo $equipo, ?Torneo $torneo): void
    {
        $complejo = app('currentTenant');
        $torneoNombre = $torneo?->nombre ?? 'Torneo';
        $fechaInicio = $torneo?->fecha_inicio ? \Carbon\Carbon::parse($torneo->fecha_inicio)->format('d/m/Y') : null;
        $fechaWa = $fechaInicio ? "\n📅 Fecha de inicio: *{$fechaInicio}*" : '';
        $fechaMail = $fechaInicio ? "\nFecha de inicio: {$fechaInicio}" : '';

        if (!empty($equipo->contacto_telefono)) {
            $tel = preg_replace('/\D+/', '', (string) $equipo->contacto_telefono);
            if (strlen($tel) === 10) {
                $tel = '549' . $tel;
            }
            $mensaje = "🏆 *¡INSCRIPCIÓN CONFIRMADA!* 🏆\n\n¡Hola *{$equipo->nombre}*! 🙌\n\nYa tenés tu lugar asegurado en *{$torneoNombre}* de *{$complejo->nombre}*.{$fechaWa}\n\n🔥 ¡A prepararse para dejar todo en la cancha! Cualquier novedad sobre horarios y cruces te vamos a estar avisando por acá. ¡Nos vemos pronto!";
            try {
                app(WhatsAppEvolutionService::class)->enviarMensajeTexto($tel, $mensaje);
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning("No se pudo enviar WhatsApp de confirmación de torneo: " . $e->getMessage());
            }
        }

        if (!empty($equipo->contacto_email)) {
            $textoMail = "¡Hola {$equipo->nombre}!\n\n"
                . "Ya tenés tu lugar asegurado en {$torneoNombre} de {$complejo->nombre}.{$fechaMail}\n\n"
                . "¡A prepararse para dejar todo en la cancha! Cualquier novedad sobre horarios y cruces te vamos a estar avisando.\n\n"
                . "Saludos,\n{$complejo->nombre}";
            try {
                \Illuminate\Support\Facades\Mail::raw($textoMail, function ($message) use ($equipo, $torneoNombre, $complejo) {
                    $message->to($equipo->contacto_email)
                        ->subject("Inscripción confirmada: {$torneoNombre} - {$complejo->nombre}");
                });
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning("No se pudo enviar email de confirmación de torneo: " . $e->getMessage());
            }
        }
    }
}
