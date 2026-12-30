<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('Content-Type: application/json');

const VERIFY_KEY = <<<'PEM'
-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEvQjSm4RSSdupQIGcOWELigCUF+so
ls1op7AZ0brLHsyj6CqaVzimGNWpC//6zSUvmXJQFBqv4h+7+4EHoichBQ==
-----END PUBLIC KEY-----
PEM;

function finish(int $status, string $result): never {
    http_response_code($status);
    echo json_encode(['result' => $result]);
    exit;
}

if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off' ||
    $_SERVER['HTTP_HOST'] !== 'mail.acs-unmsm.org' || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    finish(404, 'unavailable');
}
$signature = base64_decode($_SERVER['HTTP_X_ACS_SIGNATURE'] ?? '', true);
if (!$signature || strlen($signature) > 80) finish(403, 'signature');
$body = file_get_contents('php://input', false, null, 0, 8388609);
if (!$body || strlen($body) > 8388608) finish(413, 'size');
if (openssl_verify($body, $signature, VERIFY_KEY, OPENSSL_ALGO_SHA256) !== 1) finish(403, 'signature');
$job = json_decode($body, true, 4);
unset($body);
if (!is_array($job) || ($job['aud'] ?? '') !== 'acs-certificates-v1' ||
    !is_int($job['time'] ?? null) || abs(time() - $job['time']) > 90 ||
    !preg_match('/^[a-f0-9]{32}$/D', $job['id'] ?? '')) finish(403, 'expired');
$from = $job['from'] ?? '';
$to = $job['to'] ?? '';
$mode = $job['mode'] ?? '';
if (!in_array($from, ['chief.human.resources@acs-unmsm.org','project.manager@acs-unmsm.org'], true) ||
    !filter_var($to, FILTER_VALIDATE_EMAIL) || preg_match('/[\s<>\\\\"]/', $to) ||
    !in_array($mode, ['check','send'], true)) finish(422, 'envelope');
$mime = base64_decode($job['mime'] ?? '', true);
unset($job['mime']);
if (!$mime || !str_contains($mime, "\r\n\r\n") || !str_contains($mime, 'application/pdf') ||
    preg_match('/(?<!\r)\n|\r(?!\n)|\x00/', $mime)) finish(422, 'message');

// Atomic one-use IDs outside public_html. Keep them beyond the full clock window.
$dir = dirname(__DIR__) . '/.acs-certificates-v1';
if (!is_dir($dir) && !@mkdir($dir, 0700) && !is_dir($dir)) finish(503, 'storage');
$lock = @fopen($dir . '/' . $job['id'], 'x');
if (!$lock) finish(409, 'duplicate');
fclose($lock);
if (random_int(1, 20) === 1) {
    foreach (glob($dir . '/*') ?: [] as $path) {
        if (preg_match('/^[a-f0-9]{32}$/D', basename($path)) && filemtime($path) < time()-600) @unlink($path);
    }
}

function writeAll($socket, string $text): void {
    for ($offset=0; $offset < strlen($text); $offset += $count) {
        $count = fwrite($socket, substr($text, $offset));
        if (!$count) finish(502, 'connection');
    }
}
function exchange($socket, string $command, int $expected, string $stage): void {
    if ($command !== '') writeAll($socket, $command . "\r\n");
    do {
        $line = fgets($socket, 1024);
        if (!$line || strlen($line) < 4) finish(502, 'connection');
    } while ($line[3] === '-');
    $code = (int)substr($line, 0, 3);
    if ($code !== $expected) finish(502, $stage . '-' . $code);
}

// Only the hosting account's local MTA. Never accept a host or port from callers.
$smtp = @stream_socket_client('tcp://127.0.0.1:25', $errno, $err, 4);
if (!$smtp) finish(502, 'connection');
stream_set_timeout($smtp, 10);
exchange($smtp, '', 220, 'greeting');
exchange($smtp, 'EHLO www.acs-unmsm.org', 250, 'hello');
exchange($smtp, "MAIL FROM:<$from>", 250, 'sender');
exchange($smtp, "RCPT TO:<$to>", 250, 'recipient');
if ($mode === 'check') {
    exchange($smtp, 'RSET', 250, 'reset');
    fclose($smtp);
    finish(200, 'checked');
}
exchange($smtp, 'DATA', 354, 'data');
writeAll($smtp, preg_replace('/^\./m', '..', rtrim($mime, "\r\n")) . "\r\n.\r\n");
exchange($smtp, '', 250, 'accept');
fclose($smtp);
finish(200, 'accepted');
