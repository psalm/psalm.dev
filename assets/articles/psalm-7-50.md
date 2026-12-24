<!--
  title: Psalm 7.50: tagged shape unions, leaked-secret checks and an MCP server
  date: 2026-12-24
  author: Alies Lapatsin
-->

[Psalm 7.15](https://psalm.dev/articles/psalm-7-15) came out on November 21. Since then, the Psalm team and community shipped **43 releases in 33 days**, from 7.16.0 to 7.50.0, with almost 2,500 merged pull requests from more than 50 contributors. Psalm now understands tagged and recursive array shapes, finds leaked application secrets and works directly with coding agents. On large projects, it runs faster and uses about half the peak memory of 7.15.

<!-- newsletter -->

Here are the biggest changes:

- **types for real data**: tagged unions of array shapes, recursive `@psalm-type` aliases, per-key shape error messages and narrower types from literal builtins;
- **generics and overloads**: `@template-contravariant`, call-site variance, `Foo<*>` star projections, generic closures and `@psalm-overload`;
- **leaked secrets and personal data**: taint checks for hardcoded keys, secrets compared with `===`, missing `#[\SensitiveParameter]` attributes and logged PII;
- **checks for silent mistakes**: `UnanalyzedCode` after missing classes, `MissingTypeArguments`, loose equality and missing strict flags;
- **less memory and time**: 39 to 52% less peak memory than 7.15, faster cold runs on large frameworks and a built-in profiler;
- **coding agents and the editor**: a `psalm-mcp` server, agent-aware CLI output, experimental file overlays and multi-threaded language server scans;
- **strict rules step by step**: baseline-only unsuppressible issues, locked baselines and method rules in `<forbiddenFunctions>`.

## Types for real data

APIs, webhooks and configuration files often pass structured arrays where one field decides which other fields exist. Psalm 7.15 merged a union of array shapes into one shape with optional keys. Checking `$method['type'] === 'card'` still reported `PossiblyUndefinedArrayOffset` on `$method['last4']`.

```php
<?php
/** @param array{type: "card", last4: string}|array{type: "bank", iban: string} $method */
function describe(array $method): string {
    if ($method['type'] === 'card') {
        return 'Card ' . $method['last4']; // no issue
    }
    return 'Bank ' . $method['last4'];     // InvalidArrayOffset: only 'type' and 'iban' exist here
}
```

Tagged unions work after an upgrade wherever your docblocks already list union shapes ([#15156](https://github.com/vimeo/psalm/pull/15156)). Operations such as `array_map()`, `array_filter()`, `array_merge()`, `+` and array spread keep the shapes separate too ([#15768](https://github.com/vimeo/psalm/pull/15768), [#15770](https://github.com/vimeo/psalm/pull/15770)). By default Psalm keeps up to 8 shapes apart. Set `maxDisjointShapes` in `psalm.xml` if a union has more variants ([#16297](https://github.com/vimeo/psalm/pull/16297)). When an array argument fails to match a shape, the error now names the missing key or wrong offset without extra configuration ([#16625](https://github.com/vimeo/psalm/pull/16625)).

Tree data such as JSON, menus, comment threads and configuration had another limit. In Psalm 7.15, a `@psalm-type` alias could not refer to itself. Psalm treated the alias name inside its own definition as a class that does not exist and reported `UndefinedDocblockClass`.

```php
<?php
/** @psalm-type Tree = array{value: int, children: list<Tree>} */
final class Forest {
    /** @param Tree $tree */
    public static function sum(array $tree): int {
        $sum = $tree['value'];
        foreach ($tree['children'] as $child) {
            $sum += self::sum($child); // no issue
        }
        return $sum;
    }
}

Forest::sum(['value' => 1, 'children' => [['value' => 2, 'children' => []]]]);   // no issue
Forest::sum(['value' => 1, 'children' => [['value' => 'x', 'children' => []]]]); // InvalidArgument
```

You opt in to recursive aliases by writing a self-referential `@psalm-type` ([#17762](https://github.com/vimeo/psalm/pull/17762)). The same support types nested request input automatically on upgrade ([#17901](https://github.com/vimeo/psalm/pull/17901)). `$_POST['address']['home']['city']` used to be `mixed`. Now it is a string or an array of input at any depth, so `strlen()` on it reports `PossiblyInvalidArgument`.

String parsing and binary unpacking also returned wide types even when you passed literal patterns or formats. Previously, the `$matches` of `preg_match()` was `array<array-key, string>`, and `unpack()` gave `array<array-key, mixed>|false`.

```php
<?php
function inferred(string $tag, string $bytes): void {
    if (preg_match('/^v(\d+)\.(\d+)(-rc\d+)?$/', $tag, $m)) {
        $major = $m[1];                           // non-empty-string
        $rc = $m[3] ?? null;                      // non-empty-string|null
    }
    $header = unpack('Cversion/nlength', $bytes); // array{length: int<0, 65535>, version: int<0, 255>}|false
    $last = array_slice(['a', 'b', 'c'], -1);     // list{'c'}
    $weekday = date('N');                         // '1'|'2'|'3'|'4'|'5'|'6'|'7'
}
```

These literal return types require no annotations and work after an upgrade:

- `preg_match()` infers exact group offsets and optional captures from literal patterns ([#17085](https://github.com/vimeo/psalm/pull/17085)).
- `unpack()` infers named keys and integer ranges from format strings ([#17768](https://github.com/vimeo/psalm/pull/17768)).
- `array_slice()` preserves known list elements for literal offsets and lengths ([#17177](https://github.com/vimeo/psalm/pull/17177)).
- `date()` narrows its return value from literal format strings ([#17292](https://github.com/vimeo/psalm/pull/17292)).
- Around 20 pure builtins such as `sprintf()` and `str_repeat()` evaluate literal arguments directly ([#17157](https://github.com/vimeo/psalm/pull/17157)).

## Generics and overloads

When an interface both returns and accepts a template type `T`, `T` is invariant. A function that only reads from `Handler<Node>` could not accept `Handler<Leaf>`. Code that did not care which type `Handler` held also had no wildcard syntax for `T`.

```php
<?php
class Node {}
final class Leaf extends Node {}

/** @template T */
interface Handler {
    /** @return T */
    public function subject(): object;
    /** @param T $node */
    public function handle(object $node): void;
}

/** @param Handler<Node> $handler */
function exact(Handler $handler): void {}

/** @param Handler<covariant Node> $handler */
function register(Handler $handler): void {
    $node = $handler->subject();  // Node
    $handler->handle(new Leaf()); // InvalidArgument: it may handle another kind of node
}

/** @param Handler<*> $handler */
function describe(Handler $handler): string { return $handler::class; }

/** @param Handler<Leaf> $leaves */
function demo(Handler $leaves): void {
    exact($leaves);    // InvalidArgument
    register($leaves); // no issue
    describe($leaves); // no issue
}
```

These variance and projection features are opt-in through docblock annotations in the [template documentation](https://psalm.dev/docs/annotating_code/templated_annotations/):

- Call-site variance (`Handler<covariant Node>`) lets one parameter accept a generic of any subtype without changing the class ([#15096](https://github.com/vimeo/psalm/pull/15096)).
- Star projection (`Handler<*>`, syntax from Kotlin) means a `Handler` of something, for code that does not care which type it is ([#14598](https://github.com/vimeo/psalm/pull/14598)).
- `@template-contravariant` marks classes that only take values, such as handlers, writers and mappers, so `Sink<Animal>` fits where `Sink<Dog>` is expected ([#14669](https://github.com/vimeo/psalm/pull/14669)).

Previously, you could make a function generic, but you could not write a type for a closure that is generic itself.

```php
<?php
/** @param Closure<T>(T): T $tap */
function tap(Closure $tap): void {
    $int = $tap(1);      // 1
    $string = $tap('a'); // 'a'
}
```

Write `Closure<T>(T): T` in docblocks to type a generic closure ([#15508](https://github.com/vimeo/psalm/pull/15508)).

Some functions, methods and constructors also accept several distinct argument combinations, each with its own return type.

```php
<?php
final class User { public function __construct(public int $id) {} }

/**
 * @psalm-overload (int $id): User
 * @psalm-overload (list<int> $id): list<User>
 */
function find(int|array $id): User|array {
    return is_int($id) ? new User($id) : array_map(static fn(int $i): User => new User($i), $id);
}

echo find(1)->id;         // no issue
echo count(find([1, 2])); // no issue
echo find([1, 2])->id;    // InvalidPropertyFetch: list<User> is no object
```

Add [`@psalm-overload`](https://psalm.dev/docs/annotating_code/supported_annotations/#psalm-overload) annotations above a function, method or constructor ([#13353](https://github.com/vimeo/psalm/pull/13353), [#13355](https://github.com/vimeo/psalm/pull/13355)). A call returns the result of the first signature that its arguments fit.

## Leaked secrets and personal data

Until 7.15, Psalm's [security analysis](https://psalm.dev/docs/security_analysis/) mostly followed attacker input into the application. Applications also leak their own secrets when code embeds cryptographic keys, compares hashes with `===`, or sends tokens and personal data to logs and stack traces.

```php
<?php
final class Webhook {
    private const KEY = 'd41d8cd98f00b204e9800998ecf8427e';

    public function isValid(string $body, string $signature): bool {
        $expected = hash_hmac('sha256', $body, self::KEY); // TaintedHardcodedSecret
        return $expected === $signature;                   // TaintedTimingComparison: use hash_equals()
    }

    public function isValidSafely(string $body, string $signature): bool {
        $expected = hash_hmac('sha256', $body, (string) getenv('WEBHOOK_KEY'));
        return hash_equals($expected, $signature);         // no issue
    }
}
```

Security analysis is on by default in Psalm 7. After an upgrade alone, `TaintedHardcodedSecret` (CWE-321, [#16441](https://github.com/vimeo/psalm/pull/16441)) and `TaintedTimingComparison` (CWE-208, [#15166](https://github.com/vimeo/psalm/pull/15166)) report built-in cases without annotations. Psalm follows keys, IVs, nonces and salts written in code through constants, properties and function calls.

To follow your own application secrets and personal data, mark where those values come from.

```php
<?php
final class Customer {
    /** @psalm-taint-source pii */
    public function getEmail(): string { return ''; }
    /** @psalm-taint-source user_secret */
    public function getToken(): string { return ''; }
}

function signIn(Customer $customer): void {
    error_log('Login of ' . $customer->getEmail());                 // TaintedPii
    error_log('Login of ' . hash('sha256', $customer->getEmail())); // no issue
    connect($customer->getToken());
    connectSafely($customer->getToken());
}

function connect(string $token): void {}                              // TaintedStackTrace
function connectSafely(#[\SensitiveParameter] string $token): void {} // no issue
```

We also extended security analysis for personal data, stack traces, HTTP clients and CI reports:

- `TaintedPii` reports values marked with `@psalm-taint-source pii` on methods or properties when they reach logs, debug output, stack traces, Monolog or PSR-3 loggers ([#17419](https://github.com/vimeo/psalm/pull/17419), [#17421](https://github.com/vimeo/psalm/pull/17421)).
- `TaintedStackTrace` reports secrets marked with `@psalm-taint-source user_secret` passed to parameters without `#[\SensitiveParameter]` when analysing PHP 8.2 or later ([#16934](https://github.com/vimeo/psalm/pull/16934)).
- Symfony HttpClient responses are now treated as input, and its request URL is an SSRF sink without extra annotations ([#14950](https://github.com/vimeo/psalm/pull/14950)).
- The GitHub report now shows the whole taint trace ([#17338](https://github.com/vimeo/psalm/pull/17338)).

## Checks for silent mistakes

Before 7.46, if code referenced an undefined class, Psalm reported `UndefinedClass` and stopped analysing the rest of that scope without saying so. Mistakes further down in the function went unchecked.

```php
<?php // errorLevel="1"
final class User { public string $name = ''; }
/** @template T */
final class Collection {}

/** @param list<string> $roles */
function check(string $role, array $roles, User $user, string $property): bool {
    if ($role == 'admin') { return true; } // LooseEqualityComparison: Psalter can write === here
    $user->$property = 'x';                // DynamicPropertyAssignment
    return in_array($role, $roles);        // MissingStrictParameter
}

function all(Collection $items): void {}   // MissingTypeArguments: write Collection<Foo> or Collection<*>

function run(): void {
    $worker = MissingWorker::create();     // UndefinedClass
    $worker->run();                        // UnanalyzedCode: Psalm stops here, the rest is unchecked
    strlen([]);
}
```

`UnanalyzedCode` now marks the place where Psalm stopped ([#17716](https://github.com/vimeo/psalm/pull/17716)). "No issues" and "not checked" are now different results. The issue is an error at every level.

We also added checks for missing declarations and loose comparisons:

- `MissingTypeArguments` reports generic classes used without type arguments and is an error at levels 1 and 2 ([#17726](https://github.com/vimeo/psalm/pull/17726)).
- `MissingExtensionRequirement` reports calls such as `mb_strlen()` when `ext-mbstring` is missing from `composer.json` ([#14234](https://github.com/vimeo/psalm/pull/14234)).
- `UnusedExpression` reports standalone expressions such as `$a + $b;` when `findUnusedCode` is on, which is the default ([#18173](https://github.com/vimeo/psalm/pull/18173)).
- `LooseEqualityComparison` and `MissingStrictParameter` are info issues at the default level 2 and become errors at `errorLevel="1"` ([#17465](https://github.com/vimeo/psalm/pull/17465), [#17449](https://github.com/vimeo/psalm/pull/17449)).

## Less memory and time

On large projects, Psalm 7.50 uses 39 to 52% less peak memory than 7.15, while running more checks. Symfony takes 34 seconds instead of 66, and Laravel takes 17 seconds instead of 28. From 7.15.0 to 7.50.0:

| Project | Time | Memory |
|---|---:|---:|
| Laravel | 28 s → 17 s | 1.6 → 0.8 GB |
| Symfony | 66 s → 34 s | 2.7 → 1.4 GB |
| Drupal | 49 s → 39 s | 4.1 → 2.0 GB |
| WordPress | 57 s → 25 s | 1.3 → 0.8 GB |

We measured these runs on an Apple M1 Pro with PHP 8.5, 8 threads, no cache, taint analysis on, `errorLevel="1"` and no plugins, using Psalm's [performance corpus](https://github.com/vimeo/psalm/blob/master/bin/perf/corpus.yml). Times are averages of two runs. Memory is the peak PHP memory printed by Psalm at the end, not the sum of all worker processes.

On WordPress, 7.15 had a slowdown that we fixed in 7.16 ([#14653](https://github.com/vimeo/psalm/pull/14653)). Psalm 7.50 is still slower on WordPress than 7.0.0 (25 s against 18 s, one run of 7.0.0) and does more checks. Small projects see little difference in time, and `doctrine/orm` with one thread went from 12.4 s to 13.1 s.

We also sped up some extreme single-file cases:

- A ternary nested 20 levels deep dropped from 58 s to 0.8 s ([#17597](https://github.com/vimeo/psalm/pull/17597)).
- A `match` with 400 enum arms dropped from 30.5 s to 1.5 s ([#15161](https://github.com/vimeo/psalm/pull/15161)).
- A `foreach` over an enum with 9,072 cases dropped from 25 s to under 1 s ([#16611](https://github.com/vimeo/psalm/pull/16611)).

To find bottlenecks in your own project, run `vendor/bin/psalm --no-cache --profile=psalm-perf.json` ([#14737](https://github.com/vimeo/psalm/pull/14737)). Drop the JSON file onto the [profile viewer](https://psalm.dev/profile/) to inspect stages, workers, plugins and the slowest files and functions ([WordPress example](https://psalm.dev/profile/?file=wordpress), [performance docs](https://psalm.dev/docs/running_psalm/performance/)). The page reads the file in your browser and sends it nowhere.

## Coding agents and the editor

An agent that edits PHP needs to know what it broke, in a form that is short and exact. We added several features that connect Psalm to [coding agents](https://psalm.dev/docs/running_psalm/ai_agents/):

- The `psalm-mcp` server (`php vendor/bin/psalm-mcp`) exposes 12 MCP tools to check files, inspect inferred types, find references and implementations, trace taint paths, and preview fixes, renames or moves, where only `psalm_apply` writes files ([#15004](https://github.com/vimeo/psalm/pull/15004), [#15554](https://github.com/vimeo/psalm/pull/15554)).
- Psalm ships an agent skill with documented workflows for running Psalm, fixing issues and writing annotations ([#13152](https://github.com/vimeo/psalm/pull/13152)).
- Ready plugins for Claude Code, OpenCode and Gemini CLI are available at [psalm/agent-plugins](https://github.com/psalm/agent-plugins), while Codex, Cursor and other MCP clients can run `psalm-mcp` directly.
- When Psalm detects that it runs under an agent, it prints one line per issue without a progress bar and marks what `--alter` can fix ([#15069](https://github.com/vimeo/psalm/pull/15069)).
- `psalm --explain=PossiblyNullArgument` prints the documentation for an issue offline, for both people and agents ([#15066](https://github.com/vimeo/psalm/pull/15066)).

We added overlay analysis for mutation testing. A tool such as [Infection](https://infection.github.io/) makes small changes to your code, called mutants, and checks whether your tests notice them. If a mutant passes the tests but adds a type error, static analysis can catch it, so you don't need another test for it. For that, Psalm has to answer one question for each mutant: which new issues would the project have if this file had different contents? Our [pull request to Infection](https://github.com/infection/infection/pull/4039) that adds Psalm support is open.

Editors and coding agents can ask the same question before they change a file on disk. Suppose `Cart::total(): int` in another file returns `$price->cents()`, and `/tmp/Price.php` changes `cents()` to return `?int`:

```bash
vendor/bin/psalm --record-references                     # once, and again after changes on disk
vendor/bin/psalm --overlay=src/Price.php=/tmp/Price.php
# src/Cart.php:6:42 InvalidNullableReturnType
# src/Cart.php:6:55 NullableReturnStatement
# exit code 2
```

[Overlay analysis](https://psalm.dev/docs/running_psalm/overlays/) is experimental ([#13777](https://github.com/vimeo/psalm/pull/13777)). Run `--record-references` first and refresh it after changes on disk. Unused code and taints are not checked unless the request asks for the whole project, and the docs list the remaining limits.

We also improved the built-in language server for editors:

- It answers hover and other requests while it analyses open files ([#15569](https://github.com/vimeo/psalm/pull/15569)).
- It scans with multiple threads, cutting startup on Psalm's own code from 17.7 s to 10.6 s with 8 threads ([#15531](https://github.com/vimeo/psalm/pull/15531)).
- It supports document symbols ([#15503](https://github.com/vimeo/psalm/pull/15503)).

## Strict rules step by step

When you tighten rules on an existing codebase, you often need to keep known issues in the baseline while stopping new suppressions, baseline growth or calls to functions you want to phase out.

```xml
<psalm errorBaseline="psalm-baseline.xml" allowAddBaselineEntries="false">
    <unsuppressibleIssues>
        <issue name="PossiblyNullReference" allowBaseline="true" />
    </unsuppressibleIssues>
    <forbiddenFunctions>
        <function name="error_log" message="Use the PSR logger." />
        <function name="App\Mailer::sendNow" message="Queue mail with Mailer::queue()." />
    </forbiddenFunctions>
</psalm>
```

We added configuration options and CLI flags for gradual adoption and CI runs:

- `allowBaseline="true"` inside `<unsuppressibleIssues>` keeps old issues in the baseline while forbidding `@psalm-suppress` on new code ([#17409](https://github.com/vimeo/psalm/pull/17409)).
- `allowAddBaselineEntries="false"` ensures that the baseline only shrinks ([#16554](https://github.com/vimeo/psalm/pull/16554)).
- `<forbiddenFunctions>` now accepts class methods and custom messages ([#16057](https://github.com/vimeo/psalm/pull/16057)).
- `psalter --issues=UnusedPsalmSuppress` removes suppressions that nothing needs ([#17612](https://github.com/vimeo/psalm/pull/17612)).
- `--threads` accepts negative offsets such as `-2`, percentages such as `50%`, and a container-aware `auto` mode ([#17891](https://github.com/vimeo/psalm/pull/17891)).
- `--read-only-cache` uses an existing cache without writing to it ([#17945](https://github.com/vimeo/psalm/pull/17945)), and `--no-taint-analysis` skips security checks for a quick local run ([#15078](https://github.com/vimeo/psalm/pull/15078)).

## Upgrading

```bash
composer require --dev vimeo/psalm:^7.50 -W
```

With the default level 2, expect new errors from `MissingTypeArguments`, `UnanalyzedCode`, `UnusedExpression` and `MissingExtensionRequirement`, as well as new security issues. Fix them or add them to your baseline with `--set-baseline`. Plugin authors can check the [release notes](https://github.com/vimeo/psalm/releases) for plugin API changes marked `[BC]`, or review the [full 7.15.0 to 7.50.0 changelog](https://github.com/vimeo/psalm/compare/7.15.0...7.50.0).

## Thanks

These releases are the work of the whole Psalm team and community. Thanks to everyone who contributed, and welcome to the 39 people who made their first contribution to Psalm. Most of the merged pull requests came from [@orklah](https://github.com/orklah) (953), [@jirkace](https://github.com/jirkace) (857), [@alies-dev](https://github.com/alies-dev) (192) and [@danog](https://github.com/danog) (190). Special thanks also to [@shu-chen-dot-ca](https://github.com/shu-chen-dot-ca), [@pcbeingused33](https://github.com/pcbeingused33), [@Asimmirzac](https://github.com/Asimmirzac), [@alex00010](https://github.com/alex00010), [@skybleak333](https://github.com/skybleak333), [@arsalankhan786777](https://github.com/arsalankhan786777), [@sanketpatel32](https://github.com/sanketpatel32), [@tm1000](https://github.com/tm1000), [@pawell67](https://github.com/pawell67), [@babyakd](https://github.com/babyakd), [@HawkForge](https://github.com/HawkForge), [@jarstelfox](https://github.com/jarstelfox) and [@roxblnfk](https://github.com/roxblnfk).

Follow us via the [newsletter](https://psalm.dev/newsletter), [Telegram news channel](https://t.me/psalmphp) and [Discord](https://discord.gg/RwH8rEpxt9), and report bugs on [GitHub issues](https://github.com/vimeo/psalm/issues).
