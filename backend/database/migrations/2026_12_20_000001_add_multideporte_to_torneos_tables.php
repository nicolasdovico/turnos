<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('torneos', function (Blueprint $table) {
            if (!Schema::hasColumn('torneos', 'deporte_id')) {
                $table->foreignId('deporte_id')->nullable()->after('deporte')->constrained('deportes')->nullOnDelete();
            }
            if (!Schema::hasColumn('torneos', 'modalidad')) {
                $table->string('modalidad', 30)->default('parejas')->after('deporte_id');
            }
            if (!Schema::hasColumn('torneos', 'sistema_puntuacion')) {
                $table->string('sistema_puntuacion', 30)->default('sets_games')->after('modalidad');
            }
            if (!Schema::hasColumn('torneos', 'permite_empate')) {
                $table->boolean('permite_empate')->default(false)->after('sistema_puntuacion');
            }
            if (!Schema::hasColumn('torneos', 'criterios_desempate')) {
                $table->json('criterios_desempate')->nullable()->after('permite_empate');
            }
            if (!Schema::hasColumn('torneos', 'premios')) {
                $table->text('premios')->nullable()->after('reglas');
            }
        });

        Schema::table('equipos_torneo', function (Blueprint $table) {
            if (!Schema::hasColumn('equipos_torneo', 'jugadores')) {
                $table->json('jugadores')->nullable()->after('jugador_2_nombre');
            }
            if (!Schema::hasColumn('equipos_torneo', 'restricciones_horarias')) {
                $table->text('restricciones_horarias')->nullable()->after('contacto_telefono');
            }
            if (!Schema::hasColumn('equipos_torneo', 'estado_pago')) {
                $table->string('estado_pago', 30)->default('pendiente')->after('estado');
            }
            if (!Schema::hasColumn('equipos_torneo', 'monto_pagado')) {
                $table->decimal('monto_pagado', 10, 2)->default(0)->after('estado_pago');
            }
            if (!Schema::hasColumn('equipos_torneo', 'metodo_pago')) {
                $table->string('metodo_pago', 40)->nullable()->after('monto_pagado');
            }
            if (!Schema::hasColumn('equipos_torneo', 'comprobante_url')) {
                $table->string('comprobante_url')->nullable()->after('metodo_pago');
            }
        });

        Schema::table('partidos_torneo', function (Blueprint $table) {
            if (!Schema::hasColumn('partidos_torneo', 'resultado_detalle')) {
                $table->json('resultado_detalle')->nullable()->after('score_visitante');
            }
            if (!Schema::hasColumn('partidos_torneo', 'es_walkover')) {
                $table->boolean('es_walkover')->default(false)->after('resultado_detalle');
            }
        });
    }

    public function down(): void
    {
        Schema::table('partidos_torneo', function (Blueprint $table) {
            $table->dropColumn(['resultado_detalle', 'es_walkover']);
        });

        Schema::table('equipos_torneo', function (Blueprint $table) {
            $table->dropColumn([
                'jugadores',
                'restricciones_horarias',
                'estado_pago',
                'monto_pagado',
                'metodo_pago',
                'comprobante_url',
            ]);
        });

        Schema::table('torneos', function (Blueprint $table) {
            $table->dropConstrainedForeignId('deporte_id');
            $table->dropColumn([
                'modalidad',
                'sistema_puntuacion',
                'permite_empate',
                'criterios_desempate',
                'premios',
            ]);
        });
    }
};
