<?php
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (preg_match('~(?:^|/)\.|\.(sqlite|sql|ini|bak)(?:$|/)~', $path)) {
    http_response_code(404);
    return true;
}
if (str_ends_with($path, '.webmanifest')) {
    header('Content-Type: application/manifest+json');
    readfile(__DIR__ . '/../dist/manifest.webmanifest');
    return true;
}
return false;
