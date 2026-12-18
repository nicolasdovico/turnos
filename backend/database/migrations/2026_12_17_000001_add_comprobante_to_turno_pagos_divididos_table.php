<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('turno_pagos_divididos', function (Blueprint $table) {
            if (!Schema::hasColumn('turno_pagos_divididos', 'comprobante_url')) {
                $table->string('comprobante_url')->nullable()->after('referencia_pago');
            }
            if (!Schema::hasColumn('turno_pagos_divididos', 'monto_transferido')) {
                $table->decimal('monto_transferido', 10, 2)->nullable()->after('comprobante_url');
            }
        });
    }

    public function down(): void
    {
        Schema::table('turno_pagos_divididos', function (Blueprint $table) {
            $table->dropColumn(['comprobante_url', 'monto_transferido']);
        });
    }
};
