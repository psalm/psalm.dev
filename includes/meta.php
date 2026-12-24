<?php
require_once __DIR__ . '/asset.php';

/**
 * Prints the shared <head> tags.
 *
 * @param string|null $description text for <meta name="description">
 * @param string|false|null $canonical canonical URL, or false to omit it. When null, it is https://psalm.dev
 *        plus the request path without query, repeated slashes or a trailing slash (pages with fixed
 *        URLs pass it explicitly, since routes are case-insensitive)
 */
function page_meta(?string $description = null, string|false|null $canonical = null): void
{
    if ($canonical === null) {
        // Not parse_url(): it reads "//plugins" as a host and returns no path
        $canonical_path = rtrim((string) preg_replace('#/+#', '/', (string) strtok($_SERVER['REQUEST_URI'] ?? '/', '?')), '/');
        $canonical = 'https://psalm.dev' . ($canonical_path === '' ? '/' : $canonical_path);
    }
?>
<?php if ($description !== null && $description !== ''): ?>
<meta name="description" content="<?= htmlspecialchars($description, ENT_QUOTES) ?>" />
<?php endif ?>
<?php if ($canonical !== false && $canonical !== ''): ?>
<link rel="canonical" href="<?= htmlspecialchars($canonical, ENT_QUOTES) ?>" />
<?php endif ?>
<link rel="alternate" type="application/rss+xml" title="Psalm blog" href="https://psalm.dev/articles/feed.xml">
<meta property="og:site_name" content="Psalm" />
<meta property="og:image" content="https://psalm.dev/psalm_preview_2026.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<link rel="stylesheet" href="<?= asset_url('/assets/css/site.css') ?>">
<?php /* Fonts used above the fold on every page: request them with the stylesheet instead of after it is parsed */ ?>
<link rel="preload" href="/extra/national-2-web-bold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/extra/national-2-web-medium.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/extra/TiemposTextWeb-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" type="image/png" href="/favicon.png">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php require __DIR__ . '/speculation_rules.php'; ?>
<?php
}
