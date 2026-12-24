<?php

// RSS feed of the blog, so readers and the newsletter service notice new articles
http_response_code(500);

require_once dirname(__DIR__) . '/vendor/autoload.php';

$blog = new Muglug\Blog\MarkdownBlog(dirname(__DIR__) . '/assets/articles/');

$items = [];
foreach ($blog->articles->getAll() as $article) {
    // Cross-posts are included, and linked through their page here: a feed announces articles, it does not index them
    $url = 'https://psalm.dev/articles/' . $article->slug;
    // The front matter may hold a time of day, but not for every article, so all are dated at midnight
    $published = (new DateTimeImmutable($article->date, new DateTimeZone('America/New_York')))->setTime(0, 0);
    $items[] = [
        'title' => $article->title,
        'link' => $url,
        'pubDate' => $published->format(DATE_RSS),
        'author' => $article->author,
        'description' => $article->description,
    ];
}

http_response_code(200);
header('Content-Type: application/rss+xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>', "\n";
echo '<rss version="2.0">', "\n";
echo '<channel>', "\n";
echo '  <title>Psalm blog</title>', "\n";
echo '  <link>https://psalm.dev/articles</link>', "\n";
echo '  <description>News, release announcements and deep dives into PHP static analysis from the Psalm team.</description>', "\n";
foreach ($items as $item) {
    echo '  <item>', "\n";
    echo '    <title>', htmlspecialchars($item['title'], ENT_XML1), '</title>', "\n";
    echo '    <link>', htmlspecialchars($item['link'], ENT_XML1), '</link>', "\n";
    echo '    <guid isPermaLink="true">', htmlspecialchars($item['link'], ENT_XML1), '</guid>', "\n";
    echo '    <pubDate>', $item['pubDate'], '</pubDate>', "\n";
    echo '    <author>', htmlspecialchars($item['author'], ENT_XML1), '</author>', "\n";
    echo '    <description>', htmlspecialchars($item['description'], ENT_XML1), '</description>', "\n";
    echo '  </item>', "\n";
}
echo '</channel>', "\n";
echo '</rss>', "\n";
