<!--
  title: How we closed 3,000 Psalm issues
  date: 2026-12-24
  author: Alies Lapatsin
  canonical: https://alies.dev/articles/closing-3000-issues/
-->

[Cross-posted from Alies's blog &raquo;](https://alies.dev/articles/closing-3000-issues/).

On October 28, 2026, Psalm had 1,957 open issues on GitHub, and today it has 589. Since October 1, we have closed 3,097 issues, more than in the five years from 2021 to 2025 combined.

![Chart of Psalm from January 2024 to December 24, 2026. Open issues rose slowly from 1,544 to 1,957 on October 28, 2026, then fell to 589. Pull requests merged per month stayed at 107 or below through September 2026, then rose to 355 in October, 1,576 in November and 1,944 in December.](https://psalm.dev/assets/articles/closing-3000-issues-open-issues.png)

AI slop? Fair question. Coding agents wrote a large part of this code, and volume alone says nothing about quality. In November we missed a slowdown in WordPress analysis. I added WordPress to our checks. In December it was my own pull request that failed. Below is how we check changes, how missed problems improve our tools, and what still gets through.

Of the 3,097 closed issues, almost half came from the old backlog, some dating back to 2018. The rest opened during the same 12 weeks, mostly filed by us. In total, the team itself filed more than half of the issues it closed, making us our own busiest bug reporters. About 8% were duplicates or declined, and Psalm 7 had already fixed some old bugs. About one in eight pull requests closed since October 1 was not merged.

![Bar chart of Psalm issues opened and closed per week, September 28 to December 20, 2026. Since the week of October 26, more issues were closed than opened every week, with a peak of 483 closed in the week of November 9. Vertical lines mark October 26, AGENTS.md and skills by Daniil; October 31, real project check and faster CI; November 2, Psalm 7.0 release; November 22, WordPress in that check; November 23, profiler; and November 26, AI review bot and faster unit test startup.](https://psalm.dev/assets/articles/closing-3000-issues-issues-per-week.png)

## The project

Psalm is a static analysis tool that finds bugs and security vulnerabilities in PHP code without running it. For some time it was hard to add maintainers and the project slowed down, though that is now solved. I ([@alies-dev](https://github.com/alies-dev)) [joined the team](https://psalm.dev/articles/psalm-7) and am one of three active maintainers alongside Daniil ([@danog](https://github.com/danog)) and [@orklah](https://github.com/orklah). Daniil and I build most of the big new features, while @orklah wrote many of the performance optimisations and also merges most of the contributors' pull requests. Pull requests by one contributor, Jiří ([@jirkace](https://github.com/jirkace)), have closed 1,221 issues since October.

In October, I also suggested a single Telegram group where all maintainers could discuss the roadmap, and Daniil set it up. Putting three maintainers in one group chat is not advanced engineering, yet we got to know each other better.

## Humans own ideas and review, agents own implementation

On Psalm, people decide what to build, how it should behave and what gets merged, while coding agents write most of the code and tests.

![A bar in three parts: idea, implementation, review. Humans own the idea and the review, coding agents own the implementation. AI review and CI checks help the human reviewer.](https://psalm.dev/assets/articles/closing-3000-issues-humans-and-agents.png)

At least two thirds of commits since October 1 (excluding merge commits) name Claude, Anthropic's AI model, as co-author; the real share is higher, though commits can't show it. A disclosure: I told the team about Anthropic's [open source program](https://claude.com/contact-sales/claude-for-oss), and @orklah and I applied and got six months of Claude Max 20x for free.

Human triage also saved a lot of agent work. Many old issues include a code snippet that reproduces the bug, so before calling a model, a script ran those snippets on current Psalm and compared the output with the original report. Models inspected only issues whose output had changed, and a person read the result. That first run cost about 12 dollars and led to [one pull request](https://github.com/vimeo/psalm/pull/13063) closing 92 issues Psalm 7 had already fixed. The pull request had no code changes, 34 of the 92 issues were already covered by a test, and we added no tests for the rest.

**When you speed up a project with AI, the bottleneck moves.** Implementation became fast for us, making pull request review the slowest step, and I expect many teams will see the same. Coding agents should therefore find and fix as many problems as possible before a person looks. A maintainer decides on every contributor's pull request, helped by automated AI review and CI checks. Maintainers usually merge their own pull requests without a second human approval, and at this pace nobody can study every line with the same care. That real risk is why the two quality gates below matter.

## Gate one: a pull request must be easy to review

In October, Daniil added [`AGENTS.md`](https://github.com/vimeo/psalm/blob/master/AGENTS.md) and our first "skills", replacing each maintainer's local `AGENTS.md` with one shared version. Three rules matter most to me:

1. **The regression test must fail on the base branch and pass with the change.** A test that already passes on the existing code proves nothing.
2. **Keep the description short:** one sentence on the problem, then before-and-after code from that test.
3. **Fix the root cause,** never hiding a problem by suppressing the error.

Here is [one of my pull requests](https://github.com/vimeo/psalm/pull/17449) in that format. PHP's `in_array()` compares loosely by default, so `in_array("10", ["1e1"])` is true, a common source of bugs that Psalm missed.

**Before**

```php
/** @param list<string> $h */
function f(string $n, array $h): bool {
    return in_array($n, $h); // no issue
}
```

**After**

```php
    return in_array($n, $h); // error: MissingStrictParameter
```

Psalm also checks its own code at its strictest level. Since October 1, that code doubled in size, yet our baseline shrank by 45%. Test cases grew from about 7,900 to about 29,000.

An automated AI reviewer also checks pull requests until it finds nothing new, though not always up to the last commit. With Orca automations, I set up another bot that reviews pull requests from outside contributors, helping the human reviewer while people decide what to merge. In my experience, though I haven't measured it, a model from another vendor finds more problems in code written by a different model. So for bigger changes, a model from OpenAI and a model from Anthropic both check the code. In [one review](https://github.com/vimeo/psalm/pull/17129#pullrequestreview-6398779270), the bot found two blocking problems and Jiří pushed a fix.

## Gate two: regression testing on real projects

Unit tests cover only the cases you thought of. A small change in Psalm can pass them all and still produce false positives in somebody's application, which a reviewer can't spot in a diff.

In June, I built [a check for Psalm's Laravel plugin](https://github.com/psalm/psalm-plugin-laravel/pull/1079) comparing reported issues across eight real Laravel projects before and after a change. In October, I added [a similar one](https://github.com/vimeo/psalm/pull/12838) to Psalm's CI pipeline, and the team has improved it since.

It runs Psalm on pinned versions of [13 open source projects](https://github.com/vimeo/psalm/blob/master/bin/perf/corpus.yml), including Laravel, Symfony, Drupal and WordPress. Each project is analysed twice on the same machine: with the merge base and with the pull request. A bot then posts the difference in peak memory, run time and reported issues.

![Comment by the GitHub Actions bot on pull request 17449: performance unchanged, 678 issues added and none removed, and a table with memory, time and issue counts for 13 PHP projects](https://psalm.dev/assets/articles/closing-3000-issues-perf-comment-17449.png)

In [the report](https://github.com/vimeo/psalm/pull/17449#issuecomment-7806452962) for the `in_array()` change, Psalm found 678 calls to `in_array()` and similar functions without the strict parameter across six of the 13 projects. No other issues changed, and memory and run time stayed nearly the same. Whether users want so many new messages needs a human decision, which I made before the check ran. Psalm reports these calls only at its strictest level, and `strict: false` remains a valid explicit choice. The report then showed how much real code the change affects. Of the pull requests with a report so far, 31% changed results on real projects, on purpose or by mistake.

In December, the gate caught me too. I opened [a pull request](https://github.com/vimeo/psalm/pull/17543) to make the security analysis faster, and the check failed when peak memory on WordPress grew by 5.7%, above the 5% limit. It is hard to argue with a quality gate you built yourself. My code kept data in memory that it no longer needed; less than two hours later the check was green (the bot updates its comment, leaving the failed run in the edit history).

Because the pipeline runs code from strangers, it follows the principle of least privilege, giving that code only the minimum access needed: a read-only token and no secrets. A [separate workflow](https://github.com/vimeo/psalm/blob/master/.github/workflows/perf-comment.yml) posts the comment and treats the report as untrusted input.

## The loop: every problem improves the tools

In each pull request, our rule for coding agents is to watch the CI checks, fix what they report, and after every push ask for an automated review [until it finds nothing new](https://github.com/vimeo/psalm/blob/master/.agents/skills/bugbot-review/SKILL.md) before a person reviews. CI also reports changes in memory, run time and issues on real projects.

When a problem still gets through, we improve our tools so agents get better feedback next time:

1. In November, a merged change slowed WordPress analysis from 90 seconds to 133, unnoticed because WordPress was not yet in our project list.
2. I [fixed it](https://github.com/vimeo/psalm/pull/14653) and [added WordPress to the CI check](https://github.com/vimeo/psalm/pull/14656) the same day.
3. The next day, I [added a profiler to Psalm](https://github.com/vimeo/psalm/pull/14737), a tool that measures where a program spends time and memory. A day later, the CI report [used its data](https://github.com/vimeo/psalm/pull/14787) to list files that got slower.
4. In December, that WordPress check caught my own pull request from the story above.

One missed problem led to a better check, which caught the next one. Speed work uses the same loop: the profiler shows a slow step, an agent writes the fix, and CI checks real projects. Run Psalm with `--profile=perf.json` and open the file in the [web viewer](https://psalm.dev/profile/) to try it.

![Timeline from Psalm's profile viewer for WordPress: 16 parallel analysis workers, 15 of them finish after 9 to 10 seconds and wait while worker 11 runs for 18 seconds. The whole run takes 26 seconds.](https://psalm.dev/assets/articles/closing-3000-issues-profile-wordpress.png)

*WordPress on my laptop: 26 seconds for 1,645 files, security analysis included. The profile shows what to fix next: the other workers wait while one spends 16 seconds on a single big file. [Open this profile in the viewer](https://psalm.dev/profile/?file=wordpress).*

In the month since the profiler arrived, we have merged more than 90 optimisation pull requests for speed and memory, with people and agents using the profiler for most of them. It also helped us speed up the PHPUnit, Laravel and Symfony plugins; one step in the PHPUnit plugin now takes [71 milliseconds instead of 809](https://github.com/psalm/psalm-plugin-phpunit/pull/290) on a test project.

## What still gets through

The gates don't catch everything. Since the 7.0 release on November 2, 34 issues have been filed with "regression" in the title, only three of them by users. All 34 are closed, half within about five hours, though the real number is probably higher. Since 7.0.0, there have been 69 stable releases, 7.0.0 included, so a fix doesn't have to wait long for a release.

The check also sees only the 13 projects we gave it. It fails when Psalm crashes, times out or uses too much memory, never because reported issues changed. A failed check does not lock the merge button, and at least five times we merged anyway.

## What this means for Psalm users

If you left Psalm because it was heavy, try it again. In our CI reports, peak memory on WordPress fell from about 2.0 GB in November to about 0.9 GB in December. On a big private Laravel project with about 9,000 files, median CI peak memory fell from 11.6 GB in October to 6.3 GB in early December.

[Security analysis is on by default](https://psalm.dev/articles/psalm-7), detecting prompt injection and [following unsafe data through the database](https://psalm.dev/articles/psalm-7-15). PHPStan users can run Psalm alongside it for that. Coding agents can also use Psalm directly through [its MCP server](https://psalm.dev/docs/running_psalm/ai_agents/).

## Find your bottleneck

Over 12 weeks, we closed about 3,000 issues while coding agents wrote most of the code, humans owned product decisions and review, and automated checks tested the changes.

* People decide what to build and what to merge, while coding agents write most of the code and tests.
* Speeding up implementation with AI moves the bottleneck to pull request review.
* Two quality gates keep review practical: strict pull request rules and automated checks on 13 real PHP projects.
* Give coding agents detailed feedback from CI and tools so they fix what they can before a person reviews, and improve those tools after every missed problem.

I can't tell how much of our faster development came from the rules, the checks, AI or a bigger team. My advice is still to find your bottleneck, address it before producing more code, and look for it again after every improvement.

Try Psalm 7 on your project, report what it gets wrong on GitHub, and join us on [Discord](https://discord.gg/RwH8rEpxt9) and [Telegram](https://t.me/psalmphp).
