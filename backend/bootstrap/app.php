<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->trustProxies(at: '*');

        $middleware->api(prepend: [
            \App\Http\Middleware\TenantContextMiddleware::class,
            \App\Http\Middleware\NoIndexApiMiddleware::class,
        ]);

        $middleware->alias([
            'tenant.context' => \App\Http\Middleware\TenantContextMiddleware::class,
            'tenant.has_module' => \App\Http\Middleware\CheckTenantModule::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->report(function (\Throwable $e) {
            error_log("[UNHANDLED EXCEPTION] " . get_class($e) . ": " . $e->getMessage() . " in " . $e->getFile() . ":" . $e->getLine());
            error_log($e->getTraceAsString());
        });
    })->create();
