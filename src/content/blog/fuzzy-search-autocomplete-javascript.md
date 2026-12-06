---
title: "How to Add Fuzzy Search to an Autocomplete or Command Palette in JavaScript"
description: "Make “opn” find “Open File” as the user types, with one zero-dependency function. Covers object keys, strictness, match highlighting and its limits."
date: 2026-12-04
updated: 2026-12-06
packages: [quickfuzz]
tags: [fuzzy-search, autocomplete, javascript, typescript, frontend]
tldr: "Call createFuzzySearch(items, { key }) once and run the returned function on each keystroke. It matches characters in order (\"opn\" finds \"Open File\"), ranks exact and substring matches first, and returns match positions for highlighting. It doesn’t correct typos."
---

Pass your list to `createFuzzySearch` from quickfuzz, then call the function it returns with whatever the user has typed. You get the matching items back, best match first, and an empty query gives an empty list. A query matches when its characters appear in order, so “opn” finds “Open File…” and “tgsb” finds “Toggle Sidebar”.

This guide covers searching objects, tuning how strict the matching is, highlighting matched characters, and the cases where you want a different library. Try it first: this is quickfuzz running live on the command list used throughout the post.

```demo quickfuzz-search title="Try it: quickfuzz on a command palette"
Type anything, or pick a query. Matched letters are highlighted and the bar shows each result’s score. Drag **threshold** to see stricter matching drop the weaker results.
```

## How the matching works

It is worth knowing the scoring model before you wire it into a UI, because it decides what your users will and won’t find. [quickfuzz](/packages/quickfuzz) gives every item a score between 0 and 1:

- **Exact match** (ignoring case by default) scores 1.
- **The query appears as a substring** scores between 0.8 and 1. Matches nearer the start, and queries closer to the full length of the item, score higher.
- **Otherwise, the query’s characters must appear in the item in order.** Runs of consecutive matching characters earn more, and so do matches near the start and short items. These scores are capped at 0.79, so a substring match always beats a scattered one.

If any query character can’t be found in order, the item doesn’t match at all. That makes it a *subsequence* matcher, not a typo corrector. “aple” finds “apple”, because a‑p‑l‑e appear in that order. “appel” and “fiel” find nothing, because the letters are out of order. For autocomplete and command palettes, where people type the start of words or skip letters, that is usually what you want. If you need to forgive genuine misspellings, see the last section.

## Install and run your first search

```bash
npm install quickfuzz
```

```js
import { createFuzzySearch } from "quickfuzz";

const fruits = ["apple", "pineapple", "grape", "appletini", "banana"];
const search = createFuzzySearch(fruits);

search("aple"); // ["apple", "appletini", "pineapple"]
search("");     // []
```

`createFuzzySearch` returns a function, so build it once and call it on every keystroke. It takes four options, all optional: `key`, `threshold` (1–10, default 5), `caseSensitive` (default `false`) and `maxResults` (default unlimited). Type declarations are included, and `key` is typed as `keyof T`, so a misspelt key is a compile error in TypeScript.

## Search a command palette

Real data is usually objects. Pass the property to search as `key`, or an array of properties to search several:

```js
const commands = [
  { id: "file.new", title: "New File", category: "File" },
  { id: "file.open", title: "Open File…", category: "File" },
  { id: "file.save", title: "Save", category: "File" },
  { id: "file.saveAs", title: "Save As…", category: "File" },
  { id: "view.sidebar", title: "Toggle Sidebar", category: "View" },
  { id: "view.theme", title: "Change Color Theme", category: "Preferences" },
  { id: "git.commit", title: "Git: Commit", category: "Source Control" },
  { id: "git.push", title: "Git: Push", category: "Source Control" },
  { id: "settings.open", title: "Open Settings", category: "Preferences" },
  { id: "term.new", title: "New Terminal", category: "Terminal" },
];

const searchCommands = createFuzzySearch(commands, {
  key: ["title", "category"],
  maxResults: 5,
});
```

With several keys, each item is scored on every listed property and keeps its best score. Properties that aren’t strings are skipped. These are the real results and scores from that list with the default threshold:

```text
"save"   → Save (1.00), Save As… (0.95)
"opn"    → Open File… (0.66), Open Settings (0.65)
"nw"     → New File (0.54), New Terminal (0.53)
"comit"  → Git: Commit (0.68)
"tgsb"   → Toggle Sidebar (0.37)
"pref"   → Change Color Theme (0.94), Open Settings (0.94)   ← via category
"fiel"   → (nothing)
```

Two of these are worth a closer look. “pref” matched the two commands in the *Preferences* category, even though neither title contains those letters. That is what multi-key search is for. “fiel” matched nothing, for the in-order reason above.

`maxResults` is applied after sorting, so you always get the top N, not the first N that matched.

## Tune strictness with `threshold`

`threshold` runs from 1 (loose) to 10 (strict) and sets the minimum score an item needs. In the current release, 1 means roughly 0.05, the default 5 about 0.36, 9 about 0.66 and 10 means 0.74. Here is the fruit list from earlier searched for “aple” at each setting:

```js
// threshold 1–8 → ["apple", "appletini", "pineapple"]
// threshold 9   → ["apple"]
// threshold 10  → []
createFuzzySearch(fruits, { threshold: 9 })("aple"); // ["apple"]
```

Because scattered matches top out at 0.79, a very high threshold mostly leaves exact and substring matches. For a command palette, the default works well. For a filter over a table, where unexpected rows are confusing, try 7 or 8.

## Highlight the matched characters

Call `.search()` instead of the function itself to get scores and the positions of the matched characters:

```js
const searchTitles = createFuzzySearch(commands, { key: "title" });

searchTitles.search("opn"); // scores rounded
// [
//   { item: { id: "file.open", ... },     score: 0.6617, matches: [0, 1, 3] },
//   { item: { id: "settings.open", ... }, score: 0.6513, matches: [0, 1, 3] }
// ]
```

Turn those indices into markup, escaping the text so an item like `Save <draft>` can’t inject HTML:

```js
const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function highlight(text, indices) {
  const hit = new Set(indices);
  let html = "";
  for (let i = 0; i < text.length; i++) {
    const ch = escapeHtml(text[i]);
    html += hit.has(i) ? `<mark>${ch}</mark>` : ch;
  }
  return html;
}

highlight("Open File…", [0, 1, 3]);
// "<mark>O</mark><mark>p</mark>e<mark>n</mark> File…"
```

> [!WARNING]
> **Multiple keys and highlighting.** `matches` holds positions in whichever property scored best, and the result doesn’t say which property that was. Searching `["title", "category"]` for “pref” returns *Open Settings* with `matches: [0, 1, 2, 3]`. Those are positions in “Preferences”, not in the title. If you highlight, search the single field you display.

## Wire it to an input

A minimal vanilla version. The same shape works inside a React `useMemo`, a Vue `computed`, or a Svelte `$derived`:

```js
const input = document.querySelector("#palette-input");
const list = document.querySelector("#palette-results");
const searchTitles = createFuzzySearch(commands, { key: "title", maxResults: 8 });

input.addEventListener("input", () => {
  list.innerHTML = searchTitles
    .search(input.value)
    .map((r) => `<li data-id="${r.item.id}">${highlight(r.item.title, r.matches)}</li>`)
    .join("");
});
```

If you replace the array, for example after loading new data, call `createFuzzySearch` again with the new one.

There is no index. Every query scores every item, so cost grows linearly with the list. As a rough guide, one measurement on an Apple M3 with Node 24 averaged about 0.3 ms per query over 1,000 short strings and about 3 ms over 10,000. That is fine to run on every keystroke for the lists this library is aimed at. Measure with your own data if you are near the top of that range.

### Using it from Node without a bundler

The published package is CommonJS. Bundlers such as Vite, webpack and esbuild handle `import { createFuzzySearch } from "quickfuzz"` without complaint. Plain Node ESM (`.mjs`, or `"type": "module"`) can’t see the named export, so use the default import there:

```js
import quickfuzz from "quickfuzz";
const { createFuzzySearch } = quickfuzz;
```

`require("quickfuzz")` works as normal in CommonJS.

## When to use something else

- **You need to forgive real typos** (“bananna”, “recieve”). [Fuse.js](https://www.fusejs.io/) does approximate matching, so letters can be missing, extra or swapped. It also supports weighted keys and nested paths such as `author.name`.
- **You are searching documents, not labels.** Full-text libraries like MiniSearch or Lunr build an index, handle word boundaries and stemming, and scale to much larger collections.
- **The list lives on a server.** Search there (your database’s full-text search, or a search engine) instead of shipping the whole list to the browser.

quickfuzz is for the common case in between: a few hundred to a few thousand labels in memory, filtered as someone types.

## FAQ

### Does quickfuzz handle typos?

Only the kind where letters are left out. The query’s characters must appear in the item in the same order, so “aple” matches “apple” but “appel” doesn’t. For full typo tolerance, use an approximate matcher such as Fuse.js.

### Can I search nested properties like `author.name`?

Not directly. `key` must be a top-level property of each object. Map your data to a flat shape first, for example `books.map(b => ({ ...b, authorName: b.author.name }))`, and search `authorName`.

### Is matching case-sensitive?

No, not by default. Pass `caseSensitive: true` to make “Apple” match only “Apple”.

### What does it do with numbers or other non-string items?

Plain (non-object) items are converted with `String()`, so a list of numbers is searchable. With `key`, only properties whose values are strings are searched. Anything else is ignored.

---

Install it with `npm install quickfuzz`. Docs are at [littleboy9.github.io/quickfuzz](https://littleboy9.github.io/quickfuzz/), and the source is on [GitHub](https://github.com/LittleBoy9/quickfuzz).
