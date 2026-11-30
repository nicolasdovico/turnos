<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response('API TurnosFlow', 200)
        ->header('X-Robots-Tag', 'noindex, nofollow');
});
