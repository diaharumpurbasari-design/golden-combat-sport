<?php

// php artisan serve tidak membaca aturan Apache di public/.htaccess.
$path = rawurldecode(explode('?', $_SERVER['REQUEST_URI'], 2)[0]);
$path = str_replace('\\', '/', $path);
$file = str_contains($path, "\0") ? false : realpath(getcwd().'/'.ltrim($path, '/'));
$arsip = realpath(getcwd().'/uploads/bukti');

if (preg_match('~^/+uploads/+bukti(?:/|$)~i', $path)
    || ($arsip && $file && str_starts_with(strtolower($file), strtolower($arsip).DIRECTORY_SEPARATOR))) {
    http_response_code(404);
    header('Cache-Control: private, no-store');

    return true;
}

return require __DIR__.'/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
