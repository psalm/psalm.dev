<?php declare(strict_types=1);

/**
 * Rebuilds the HTML docs from vendor/vimeo/psalm/docs: POST /webhooks/rebuild-docs with the token in X-Deploy-Token.
 *
 * Called by a GitHub Actions workflow of vimeo/psalm, whose logs are public: responses must not contain
 * server paths or full command output. The request only decides whether the build runs, never what runs.
 */

// SHA-256 of the PSALM_DEV_DEPLOY_TOKEN Actions secret of vimeo/psalm. Safe to publish only because the token
// is 32 random bytes; never use a chosen password. To rotate it, replace both. An empty hash rejects every request.
const DEPLOY_TOKEN_SHA256 = '11e60c4828b0c8f8ab2d8ed54569c1cebd35eb9b2b4e98986be03732f4df11bb';

ini_set('display_errors', '0');
error_reporting(E_ALL);
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    exit;
}

if (!hash_equals(DEPLOY_TOKEN_SHA256, hash('sha256', $_SERVER['HTTP_X_DEPLOY_TOKEN'] ?? ''))) {
    http_response_code(403);
    echo "Forbidden\n";
    exit;
}

function respond(int $status, string $message): never
{
    http_response_code($status);
    echo $message, "\n";
    exit;
}

// The server's Composer job can replace vendor/ at any time. Read as JSON: opcache could return an old installed.php
function installed_psalm_commit(string $root): string
{
    /** @var array{packages: list<array{name: string, source?: array{reference: string}}>} $installed */
    $installed = json_decode(
        (string) file_get_contents($root . '/vendor/composer/installed.json'),
        true,
        flags: JSON_THROW_ON_ERROR,
    );

    return array_column($installed['packages'], null, 'name')['vimeo/psalm']['source']['reference'] ?? '';
}

// The line of the output that names the error, without paths: nobody can read the server's error log
function mkdocs_error(string $output): string
{
    $lines = array_values(array_filter(array_map('trim', explode("\n", $output))));
    $errors = preg_grep('/^(?:[\w.]+(?:Error|Exception)\b|Error\b|ERROR\b)/', $lines) ?: array_slice($lines, -1);
    $error = preg_replace(['~[^\s\'"]*[/\\\\][^\s\'"]*~', '/[^\x20-\x7E]/'], ['<path>', '?'], (string) end($errors));

    return substr((string) $error, 0, 160);
}

$root = dirname(__DIR__);
$live = $root . '/docs';
$next = $root . '/.docs-next';
$previous = $root . '/.docs-previous';

if (!function_exists('proc_open')) {
    respond(500, 'PHP may not run commands on this server (proc_open is disabled)');
}

$lock = fopen(__FILE__, 'r');
if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
    respond(409, 'A rebuild is already running');
}

// Finish even if the caller or the proxy gives up waiting
ignore_user_abort(true);
set_time_limit(0);

// A previous run stopped while swapping the directories
if (is_dir($previous)) {
    rename($previous, is_dir($live) ? $next : $live);
}

$commit = installed_psalm_commit($root);

// PHP-FPM usually clears the environment, and mkdocs may be installed for this user only
$home = function_exists('posix_getpwuid') ? (posix_getpwuid(posix_geteuid())['dir'] ?? $root) : $root;
$env = [
    'PATH' => '/usr/local/bin:/usr/bin:/bin:' . $home . '/.local/bin',
    'HOME' => $home,
    // mkdocs refuses to run without a UTF-8 locale, and C.UTF-8 is missing on older systems
    'LC_ALL' => setlocale(LC_CTYPE, 'C.UTF-8', 'en_US.UTF-8', 'en_GB.UTF-8') ?: 'en_US.UTF-8',
];

// Built next to the live docs: a failed build leaves them untouched
$process = proc_open(
    ['/usr/bin/env', 'timeout', '300', 'mkdocs', 'build', '--clean', '--site-dir', $next],
    [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['redirect', 1]],
    $pipes,
    $root,
    $env,
);
if ($process === false) {
    respond(500, 'Could not start mkdocs');
}
fclose($pipes[0]);
$output = (string) stream_get_contents($pipes[1]);
fclose($pipes[1]);
$exit_code = proc_close($process);

if ($exit_code !== 0 || !is_file($next . '/index.html')) {
    error_log('rebuild-docs: mkdocs exited with ' . $exit_code . ': ' . substr($output, -4000));
    respond(500, match ($exit_code) {
        124 => 'mkdocs did not finish within 5 minutes',
        126, 127 => 'mkdocs was not found or may not be run',
        default => 'mkdocs failed (exit code ' . $exit_code . '): ' . mkdocs_error($output),
    });
}

if (installed_psalm_commit($root) !== $commit) {
    respond(503, 'Psalm was updated during the build, try again');
}

// mkdocs empties .docs-next at the next build, so the replaced docs need no cleanup
if ((is_dir($live) && !rename($live, $previous)) || !rename($next, $live)) {
    if (!is_dir($live) && is_dir($previous)) {
        rename($previous, $live);
    }
    respond(500, 'Could not replace the docs directory');
}
if (is_dir($previous)) {
    rename($previous, $next);
}

respond(200, 'Docs rebuilt from vimeo/psalm ' . $commit);
