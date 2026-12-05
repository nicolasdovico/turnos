<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('iot:sincronizar-luces')->everyMinute();
Schedule::command('turnos:enviar-recordatorios')->everyFiveMinutes();


\Illuminate\Support\Facades\Schedule::command('turnos:liberar-impagos')->everyFiveMinutes();
