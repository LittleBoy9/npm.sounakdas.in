---
title: "How to Find the Riskiest Files in Your Codebase from Git History"
description: "Find churn hotspots, single-owner files and files that always change together with one npx command that reads nothing but your repo’s git log."
date: 2026-12-04
updated: 2026-12-06
packages: [git-vision]
tags: [git, code-quality, technical-debt, cli, devtools]
tldr: "Run npx git-vision in a repository. From git history alone it ranks files by churn × size, flags files with a single owner and files that always change together, and scores the repo from 0 to 100. git-vision diff main scores a branch, and its GitHub Action does that on every pull request."
---

Run `npx git-vision` inside your repository. It reads your `git log`, ranks files by how often they change multiplied by how big they are, flags files where one person made most of the commits, lists files that keep changing together, and rolls it all into a 0–100 health score. No API tokens, no config file, and nothing leaves your machine.

The rest of this guide shows what the output means, how to ask one question at a time, and how to run it in CI.

## Why git history finds risk that linters miss

A linter looks at one snapshot of the code. Your git history records how the code has *behaved*: which files get edited every sprint, who edits them, and which files are always touched in the same commit. That is the idea behind Adam Tornhill’s *Your Code as a Crime Scene*, and [git-vision](/packages/git-vision) is built on that approach.

Three questions come out of history cheaply:

- **Where will the next bug be?** A large file that changes constantly is a better bet than a large file nobody touches.
- **Who can maintain this?** If one person made almost every commit to `billing/invoice.js`, that knowledge lives in one head.
- **What is secretly connected?** Two files in different folders that change together in commit after commit have a dependency your import graph doesn’t show.

You could answer all three with `git log`, `git shortlog` and a spreadsheet. git-vision does the counting for you.

## What you need

- **Node.js 18 or newer** and `git` on your `PATH`.
- **A repository with real history.** In CI, that means a full clone, not a shallow one. A depth-1 checkout has one commit, so every file looks brand new and single-owner.

## Run your first analysis

From the root of any git repository:

```bash
npx git-vision
```

Here is real output from a small test repository with about two years of history from three authors. It is trimmed to the top of the report, with the table borders removed so it fits here:

```terminal title="git-vision — repository health report"
$ npx git-vision
╭────────────────────────────────────────────╮
│ git-vision  Repository Health Report       │
│ 29 commits · 3 contributors · branch: main │
╰────────────────────────────────────────────╯

  [[bold|HEALTH SCORE]]
  [[red|33/100  F — Critical]]

  Hotspots      ░░░░░░░░ 0/100
  Bus Factor    ░░░░░░░░ 0/100
  Coupling      ████████ 100/100
  Code Age      ██░░░░░░ 29/100
  Team          ███████░ 85/100

  [[bold|* HOTSPOTS]]
  [[dim|File                     Churn   LOC   Authors]]
  [[red|src/billing/invoice.js      18   317         2]]
  src/api/routes.js           11   130         3
  src/billing/tax.js           9    88         1
  src/ui/Button.jsx            7    66         2
```

Below that come sections for bus factor, change coupling, code age, contributors and knowledge loss, and finally a short list of plain-English recommendations, such as:

```terminal title="git-vision — recommendations"
  [[red|!!]] src/billing/invoice.js is your #1 hotspot (changed 18 times, 317 lines).
     Consider splitting it into smaller modules.
  [[yellow|! ]] src/ui/Button.jsx has a sudden spike in changes (5 commits in last 30 days
     vs 0.2/month average). Keep an eye on it.
```

## How to read each section

Each number has a precise definition. Knowing them stops you from over-reading the report.

- **Hotspots.** Score = number of commits touching the file × its non-empty lines today. Scores are scaled so the top file is 100. Test files count at 0.3×, and tooling config such as `tsconfig.json` or `vite.config.*` is skipped. Lock files, `node_modules`, `dist` and other generated output are left out of the hotspot, ownership and age analyses by default.
- **Bus factor.** Only files with at least three commits are considered. A file is flagged when one author made 80% or more of its commits. The “Bus Factor” column is the number of distinct people who have committed to the file. A file can show 3 there and still be flagged, because one of those three did 82% of the work.
- **Change coupling.** Two files are coupled when they appear together in at least 5 commits *and* in at least 30% of the commits of whichever file changes less often. Commits that touch more than 50 files, such as a big rename or formatting pass, are skipped. Pairs in different top-level folders are listed first, because those are the surprising ones.
- **Code age.** Files are bucketed as `ancient` (no change in over a year), `stale` (6 months), `aging` (3 months), `active` or `volatile`. A file is volatile when its commits in the last 30 days are more than twice its monthly average, with at least 3 of them.
- **Knowledge loss.** For each file, any author who hasn’t touched *that file* in 180 days counts as departed. It doesn’t know who left the company. It tells you nobody who wrote this code has been in it for six months.
- **Health score.** A weighted blend: hotspots 30%, bus factor 25%, coupling 20%, code age 15%, team distribution 10%. Grades go A (90+), B (75+), C (60+), D (40+) and F. Treat it as a trend to watch, not a verdict.

```demo hotspot-formula title="Hotspot score = churn × size"
A hotspot score is commits touching the file × its non-empty lines: invoice.js 18 × 317 = 5,706, routes.js 11 × 130 = 1,430, tax.js 9 × 88 = 792 and Button.jsx 7 × 66 = 462, scaled so the top file is 100 (100, 25, 14, 8). Test files count at 0.3×. With --since 6months only recent commits count, and Button.jsx becomes the top hotspot.
```

## Ask one question at a time

The full report is long. Each analysis is also its own subcommand:

```bash
npx git-vision hotspots        # churn × size
npx git-vision bus-factor      # single-owner files
npx git-vision coupling        # files that change together
npx git-vision age             # stale and volatile files
npx git-vision contributors    # who works where
npx git-vision knowledge-loss  # authors who stopped touching a file
npx git-vision trends          # last 3 months vs the 3 before
```

The global flags work with all of them:

```bash
# Only the last six months, top 5 results
npx git-vision hotspots --since 6months --top 5

# Leave out folders you don't care about
npx git-vision --ignore "docs/**,scripts/**"

# Analyse a repo somewhere else on disk
npx git-vision --path ../other-repo
```

`--since` is handed straight to `git log --since`, so anything git understands works there. On the test repo above, `--since 6months` changed the top hotspot from `invoice.js` to `Button.jsx`, because that is where the recent work is.

### Check ownership with git blame

Commit counts can mislead. Ten one-line typo fixes look like more ownership than one commit that wrote the whole file. `blame` runs `git blame` on the files and counts surviving lines per author instead:

```bash
npx git-vision blame
```

In the test repo, `src/api/routes.js` has commits from three people, but blame shows one of them still owns 92% of its lines. That makes it a single-owner file in practice. Blame is slower than the log-based analyses, so it is opt-in. Add `--blame` to include it in the full report.

## Run it in CI

`--format json` prints the same data as structured JSON, with `healthScore`, `hotspots`, `busFactor`, `coupling`, `codeAge`, `contributors` and `knowledgeLoss` keys. The full analysis also **exits with code 1 when the health score is below 40**, so it works as a gate. Single-module subcommands don’t compute a health score and exit 0.

```yaml
# .github/workflows/git-vision.yml
name: Repo health
on:
  schedule:
    - cron: "0 6 * * 1"
jobs:
  health:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # full history, or every result is wrong
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx git-vision --format json > git-vision.json
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: git-vision
          path: git-vision.json
```

If you want the report without failing the job, append `|| true` to the `run` line.

For a report to read in a browser, `--format html` writes a self-contained HTML file to your system temp directory and opens it. It includes a treemap of the hotspots. That is for your laptop, not for CI.

## Check a pull request before you merge it

The same history can score a branch. From the branch you’re working on, run:

```bash
npx git-vision diff main
```

It looks at the files your branch changes compared with `main` and flags the risky ones: hotspot files, files with a single owner, files whose usual partners (from the coupling analysis) are missing from the change, very large edits, and branches that touch more than 20 files. The result is a 0–100 risk score with a level from `low` to `critical`. On the test repository from earlier, a three-commit branch touching the two busiest files came out like this (trimmed):

```terminal title="git-vision diff — pull request risk"
$ npx git-vision diff main
  [[bold|PR RISK ANALYSIS]]

╭────────────────────────╮
│ Risk: 77/100  CRITICAL │
│ Analyzing main...HEAD  │
│ 2 files · +6/-0 lines  │
╰────────────────────────╯

  2 hotspots hit · 2 bus-factor risks

  Risks:
  !! Bus factor 1 — Alice owns 100%
  !! Hotspot file (risk score 100/100, changed 9 times)
```

You can also compare two branches directly with `npx git-vision diff main..feature`. Like the full report, `diff` **exits with code 1 when the risk is critical**, and `--format json` gives you the same data for scripts.

To run it on every pull request, the repository ships a GitHub Action that posts the result as a PR comment and updates it on each push:

```yaml
# .github/workflows/pr-risk.yml
name: PR risk
on:
  pull_request:
    branches: [main]
permissions:
  pull-requests: write
jobs:
  git-vision:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # full history
      - uses: LittleBoy9/git-vision@v2
        with:
          base-branch: main
```

The action fails the check on a critical score by default; set `fail-on-critical: "false"` to keep it informational. Use git-vision 2.0.4 or later for `diff`. Earlier versions printed an empty report, and couldn’t find the base branch in a pull request checkout, where only `origin/main` exists.

## Tune it with a config file (optional)

`npx git-vision init` looks at your project (Node.js, Next.js, Python, Go, Rust, Java, Ruby or PHP), then writes a `.gitvisionrc.json` with matching ignore patterns. You can also write one by hand:

```json
{
  "ignore": ["docs/**", "*.generated.ts"],
  "thresholds": {
    "busFactor": { "ownershipThreshold": 0.9 },
    "coupling": { "minSharedCommits": 3, "minCouplingDegree": 0.5 }
  }
}
```

You can also set `top` and `format` there. Flags on the command line override anything in the file. (In versions before 2.0.3, `top` and `format` in the file were ignored, so upgrade if they don’t seem to apply.)

There is also a `monorepo` subcommand (or `--workspace`) that finds npm, yarn, pnpm and lerna workspaces and scores each package separately. There is a `remote <owner/repo>` command that does a blobless clone into a temp folder, analyses it, and deletes it. For very large repositories, cloning normally and pointing `--path` at it is more dependable.

## When to use something else

- **For a single question about a single file**, plain git is enough: `git log --oneline -- path/to/file` and `git shortlog -sn -- path/to/file`.
- **For code-level complexity** (deep nesting, long functions, duplicated logic), use a static analyser such as SonarQube or your linter’s complexity rules. git-vision uses line count as its size measure, so it won’t tell you *why* a file is hard to work in.
- **For the full behavioural-analysis approach with a hosted dashboard**, there is CodeScene, the commercial product from Adam Tornhill’s company. His open-source code-maat does the raw mining if you want to build your own reports.

## FAQ

### Does git-vision send my code anywhere?

No. It runs `git log` (and `git blame`, if you ask for it) on your local clone and reads files from disk to count lines. It calls no external services and needs no tokens. The only network access is the `remote` command, which clones the repository you name.

### Why is a file with three authors on the bus-factor list?

Because the check is about commit *share*, not head count. A file is flagged when one person made at least 80% of its commits. Change the cut-off with `thresholds.busFactor.ownershipThreshold` in `.gitvisionrc.json`.

### Why does it say a contributor “departed” when they still work here?

Knowledge loss is measured per file. If someone hasn’t committed to a particular file in 180 days, they count as departed *for that file*. That is still useful, because their memory of that code is fading, but it isn’t an HR signal.

### Is the health score comparable between repositories?

Not really. It is relative to each repo. For example, hotspot scores are scaled against that repo’s own worst file. Use it to track one codebase over time, and pair it with `npx git-vision trends` to see which way things are moving.

---

Try it with `npx git-vision` in any repository, or install it with `npm install --save-dev git-vision`. The [docs](https://littleboy9.github.io/git-vision/) and [source on GitHub](https://github.com/LittleBoy9/git-vision) have the full command list.
