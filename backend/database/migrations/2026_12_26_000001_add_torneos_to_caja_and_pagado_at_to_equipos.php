<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('equipos_torneo', function (Blueprint $table) {
            $table->timestamp('pagado_at')->nullable()->after('comprobante_url');
        });

        Schema::table('cajas_sesiones', function (Blueprint $table) {
            $table->decimal('total_ingresos_torneos', 12, 2)->default(0)->after('total_ingresos_turnos');
        });
    }

    public function down(): void
    {
        Schema::table('equipos_torneo', function (Blueprint $table) {
            $table->dropColumn('pagado_at');
        });

        Schema::table('cajas_sesiones', function (Blueprint $table) {
            $table->dropColumn('total_ingresos_torneos');
        });
    }
};
