<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('turnos', function (Blueprint $table) {
            $table->string('comprobante_url')->nullable()->after('estado_pago');
            $table->string('comprobante_referencia')->nullable()->after('comprobante_url');
        });
    }

    public function down(): void
    {
        Schema::table('turnos', function (Blueprint $table) {
            $table->dropColumn(['comprobante_url', 'comprobante_referencia']);
        });
    }
};
