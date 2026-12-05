<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('complejos', function (Blueprint $table) {
            if (!Schema::hasColumn('complejos', 'transferencia_activa')) {
                $table->boolean('transferencia_activa')->default(false);
            }
            if (!Schema::hasColumn('complejos', 'banco_nombre')) {
                $table->string('banco_nombre')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'titular_cuenta')) {
                $table->string('titular_cuenta')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'cbu_cvu')) {
                $table->string('cbu_cvu')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'alias')) {
                $table->string('alias')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'instrucciones_transferencia')) {
                $table->text('instrucciones_transferencia')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'mp_activo')) {
                $table->boolean('mp_activo')->default(false);
            }
            if (!Schema::hasColumn('complejos', 'mp_access_token')) {
                $table->text('mp_access_token')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'mp_refresh_token')) {
                $table->text('mp_refresh_token')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'mp_user_id')) {
                $table->string('mp_user_id')->nullable();
            }
            if (!Schema::hasColumn('complejos', 'mp_token_expires_at')) {
                $table->timestamp('mp_token_expires_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('complejos', function (Blueprint $table) {
            $cols = array_filter([
                'transferencia_activa',
                'mp_activo',
                'mp_access_token',
                'mp_refresh_token',
                'mp_user_id',
                'mp_token_expires_at',
                'instrucciones_transferencia',
            ], fn ($c) => Schema::hasColumn('complejos', $c));

            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
