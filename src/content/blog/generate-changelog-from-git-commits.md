---
title: "How to Generate a CHANGELOG.md from Git Commits Automatically"
description: "Turn your Conventional Commits history into a clean CHANGELOG.md with one npx command — no config and no runtime dependencies. Covers release scripts, backfilling old releases, and monorepos."
date: 2026-12-04
updated: 2026-12-06
packages: [changelog-from-commits]
tags: [changelog, conventional-commits, git, release, cli]
tldr: "Run npx changelog-from-commits in your repo: it reads the commits since your last tag, groups Conventional Commits by type, links each entry to its PR or commit, and adds a release section to CHANGELOG.md. For releases, run it from npm’s version script so the section is committed with the version bump."
---

Run `npx changelog-from-commits` in your repository. It reads every commit since your last git tag, groups [Conventional Commits](https://www.conventionalcommits.org) by type, links each entry to its pull request or commit, and adds a new release section to the top of `CHANGELOG.md`. No config file, and nothing to install first.

The rest of this guide covers how to wire that into a release, how to backfill a changelog for a project that already has years of tags, and how to handle monorepos.

## Why generate a changelog from commits?

A hand-written changelog drifts. Someone forgets to update it, someone else writes “misc fixes”, and by the third release nobody trusts it.

If your team already writes commit messages like `feat(auth): add OAuth login` or `fix(parser): handle empty commit body`, the changelog is effectively written already — it just lives in `git log`. Generating it from there means:

- **It is never out of date.** The changelog describes exactly what is in the release range.
- **It costs nothing extra per release.** The work happened when the commit was written.
- **Breaking changes can't slip through.** A `feat!:` commit or a `BREAKING CHANGE:` footer is surfaced at the top of the release automatically.

[changelog-from-commits](/packages/changelog-from-commits) is built around two constraints: **zero configuration** and **zero runtime dependencies**. It calls `git log` directly instead of going through a git wrapper library, so installing it adds exactly one package to your tree.

## What you need

- **Node.js 18 or newer**, and `git` on your `PATH`.
- **Commits in Conventional Commits format** — `type(scope): subject`. The common types are `feat`, `fix`, `perf`, `refactor`, `docs`, `build`, `ci`, `test`, `chore` and `style`.

You don't need a perfectly clean history. Commits that don't follow the format (`wip`, `fixed stuff`) are skipped, and the CLI tells you how many it dropped.

## Generate your first changelog

Preview first, so nothing is written:

```bash
npx changelog-from-commits --dry-run
```

When the output looks right, drop `--dry-run` to write it:

```bash
npx changelog-from-commits
```

By default the range is “last tag to `HEAD`”, and the version in the heading comes from your `package.json` (or `Unreleased` if there isn't one). If your tags look like `v1.2.0`, pass `--tag-prefix v` so compare links and ranges use the right tag names.

Here is real output from a small test repository (commit hashes shortened):

```terminal title="changelog-from-commits — dry run"
$ npx changelog-from-commits --tag-prefix v --dry-run
[[yellow|Skipped 1 non-conventional commit. Use --include-all to keep them.]]
[[yellow|Cancelled 1 reverted change against its revert commit.]]
[[bold|## [1.1.0](https://github.com/acme/widgets/compare/v1.0.0...v1.1.0) (2026-12-06)]]

[[cyan|### ⚠ BREAKING CHANGES]]

* **api:** Node 18 or newer is now required. ([c885753](https://github.com/acme/widgets/commit/c885753…))

[[cyan|### Features]]

* **api:** drop Node 16 support ([c885753](https://github.com/acme/widgets/commit/c885753…))
* **cli:** add --tag-prefix flag ([2b18ac6](https://github.com/acme/widgets/commit/2b18ac6…))
* **auth:** add OAuth login ([#12](https://github.com/acme/widgets/pull/12))

[[cyan|### Bug Fixes]]

* **parser:** handle empty commit body ([20019cb](https://github.com/acme/widgets/commit/20019cb…))
```

A few things worth noticing in that output, because they all came from a deliberately messy history:

- **The breaking change appears twice** — once in the `⚠ BREAKING CHANGES` section using the text of the `BREAKING CHANGE:` footer (that's where the migration note lives), and once under Features.
- **`(#12)` in the commit subject became a PR link.** GitHub squash-merge subjects, `Merge pull request #123` and GitLab's `See merge request !123` are all recognised. Entries without a PR link to the commit instead.
- **The `✨` gitmoji prefix on the `--tag-prefix` commit was stripped** before parsing, so it still landed under Features.
- **A `feat: experimental cache` commit and its `git revert` are both missing.** When a commit and its revert are in the same range, the feature never shipped, so both are dropped.
- **A `wip stuff` commit was skipped** as non-conventional. Pass `--include-all` to collect those into an “Other Changes” section instead.

```demo changelog-flow title="From git log to CHANGELOG.md"
Seven commits since v1.0.0 become one 1.1.0 section: `wip stuff` is skipped as non-conventional, the ✨ gitmoji is stripped so `feat(cli)` still lands under Features, `feat: experimental cache` and its revert cancel out, `(#12)` turns into a pull-request link, and `feat(api)!` with a `BREAKING CHANGE:` footer is listed twice — the footer text under ⚠ BREAKING CHANGES and the subject under Features.
```

The generator also never clobbers the file: the new section is inserted after your file's intro text and before the newest existing release. If a heading for that version already exists, it writes nothing and exits with an error.

## Add it to your release workflow

The cleanest way to use it with `npm version` is npm's `version` lifecycle script. npm runs it **after** bumping `package.json` but **before** it creates the version commit and tag — exactly the moment you want:

```json
{
  "scripts": {
    "version": "changelog-from-commits --tag-prefix v && git add CHANGELOG.md"
  }
}
```

Install it as a dev dependency so the version is pinned:

```bash
npm install --save-dev changelog-from-commits
```

Now `npm version minor` bumps the version, generates the changelog section for it, and commits `CHANGELOG.md` together with the version bump in a single commit, then tags it.

> [!WARNING]
> **Order matters.** Don't chain it *after* `npm version` (`npm version minor && changelog-from-commits`). By then the new tag already points at `HEAD`, so the range since the last tag is empty and you get a section that says “No notable changes.”

Not using npm's versioning? Pass the version explicitly:

```bash
npx changelog-from-commits --version 2.0.0 --tag-prefix v
```

## Backfill a changelog for an existing project

If your project already has a dozen releases and no changelog, you don't want to hand-compute `--from`/`--to` for each one. `--all` rebuilds the whole file, one section per tag, plus an `Unreleased` section for anything after the newest tag:

```bash
# Preview the whole history first
npx changelog-from-commits --all --tag-prefix v --dry-run

# Then write it
npx changelog-from-commits --all --tag-prefix v
```

Because `--all` replaces the file rather than prepending to it, it refuses to overwrite a non-empty changelog unless you add `--force`. Releases that would come out empty — only hidden `chore` or `style` commits, say — are skipped instead of producing empty sections.

## Monorepos: one changelog per package

In a monorepo you usually want both of these flags, because they do different jobs:

- `--tag-prefix web-v` scopes the **range** — start from the last `web-v*` tag, not whichever tag is newest in the repo.
- `--path packages/web` scopes the **commits** — only commits that touched that directory are included.

```bash
npx changelog-from-commits \
  --tag-prefix web-v \
  --path packages/web \
  --output packages/web/CHANGELOG.md
```

Without `--path`, the package's changelog would list every commit in the repo since its last tag, including other packages' work.

## Customise the sections (optional)

Everything above works with zero config. If you want different section titles, emoji, or to un-hide a type, add a `changelog.config.js` to your project root (`.json`, `.mjs`, `.changelogrc` and a few other names work too — the file is searched for upward from the working directory):

```js
// changelog.config.js
module.exports = {
  tagPrefix: 'v',
  types: [
    { type: 'feat', title: '🚀 Features' },
    { type: 'fix', title: '🐛 Bug Fixes' },
    { type: 'perf', title: '⚡ Performance' },
    { type: 'chore', title: 'Chores', hidden: true },
  ],
}
```

CLI flags always win over the config file. `--dry-run`, `--all` and `--force` are flag-only on purpose, so a config file can never silently suppress writes or trigger a full rewrite.

There's also a programmatic API (CommonJS, ESM and type declarations included) if you want to render your own format — `generateChangelog`, `generateAll`, and the lower-level `parseCommit`, `groupCommits` and friends. The [docs and interactive playground](https://littleboy9.github.io/changelog-from-commits/) cover it in full.

## When to use something else

changelog-from-commits does one job: it writes the changelog. **You** decide the version number and when to release.

If you want a tool that also *decides* the next version from your commits, creates the tag and GitHub release, and publishes to npm in CI, look at [semantic-release](https://github.com/semantic-release/semantic-release) or [release-please](https://github.com/googleapis/release-please). They're larger systems that own the whole release; this is the small piece you can drop into whatever release process you already have.

## FAQ

### Does it work if my team doesn't use Conventional Commits?

Partly. Non-conventional commits are skipped by default, and the CLI reports how many. Add `--include-all` to keep them in an “Other Changes” section. Common alternate spellings like `feature:` and `bugfix:` are folded into `feat` and `fix` automatically.

### Does it work with GitLab or Bitbucket?

Yes. The repository URL is read from your `origin` remote (SSH or HTTPS), and commit, compare and merge-request links are built in the right shape for GitHub, GitLab and Bitbucket. Override with `--repo-url`, or turn links off with `--no-links`.

### How are prerelease tags like `1.1.0-beta.1` handled?

By default, a stable release starts from the last *stable* tag, so `1.1.0` still lists everything that went into the betas. A prerelease starts from the nearest tag of any kind, so `1.1.0-beta.2` covers only what changed since `beta.1`. Change this with `--prerelease-tags skip` or `include`.

### Will it overwrite my existing CHANGELOG.md?

No. Normal runs insert a new section and keep everything else, including your intro text. Only `--all` rewrites the file, and it needs `--force` if the file isn't empty.

---

Install it with `npm install --save-dev changelog-from-commits`, or just try `npx changelog-from-commits --dry-run` in a repo you already have. Source and issues are on [GitHub](https://github.com/LittleBoy9/changelog-from-commits).
