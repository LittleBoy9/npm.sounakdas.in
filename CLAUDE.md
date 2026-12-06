# npm.sounakdas.in — Claude Instructions

## What this project is
A static npm author portfolio site — a registry-style showcase of public npm packages published by Sounak Das. Built with React + TypeScript + Vite. No backend, no database, no auth.

## Stack
- **Framework:** React 19 + TypeScript + Vite
- **Animations:** Framer Motion
- **Package manager:** Bun
- **Fonts:** Space Grotesk (body), JetBrains Mono (code/mono)
- **Styling:** Plain CSS modules (one `.css` per component, no Tailwind, no CSS-in-JS)

## Key commands
```bash
bun run dev       # local dev server
bun run build     # tsc + client build + SSR build + prerender (no network calls)
bun run sync      # fetch live data from npm API → regenerate src/data/ + public/
bun run deploy    # sync + build (what CI should run)
bun run prerender # re-run just the prerender step against an existing dist/
```

## Data layer
All content lives in two JSON files — no API calls at runtime.

- `src/data/packages.json` — one object per package: name, description, version, weeklyDownloads, totalDownloads, publishedAt, tags, npm/github/homepage URLs, color, icon
- `src/data/site.json` — author info (name, github, website, npm, tagline) and meta (title, description, verifiedAt)

`scripts/sync-packages.js` iterates the entries already in `packages.json` (it does not discover new packages) and refreshes only `version`, `weeklyDownloads`, `totalDownloads` and `publishedAt` from the npm downloads + registry APIs. Everything else (description, tags, color, icon, links) is hand-maintained. It also sets `site.meta.verifiedAt` to today and regenerates `public/sitemap.xml`, `public/llms.txt` and the package count in `public/og.svg`/`og.png`. Requests are sequential per package with 429 backoff; a failed endpoint keeps the existing values instead of failing the sync.

Hand-written copy that names specific packages (not driven by `packages.json`):
- `src/components/CategoriesSection.tsx` — the `categories` array lists package names per category
- `src/data/faqs.ts` — several answers recommend specific packages

## Adding a new package
1. Add an entry to `src/data/packages.json` (sync only updates existing entries):
```json
{
  "id": "package-name",
  "name": "package-name",
  "description": "One sentence description.",
  "version": "1.0.0",
  "weeklyDownloads": 0,
  "totalDownloads": 0,
  "license": "MIT",
  "tags": ["tag1", "tag2"],
  "npm": "https://www.npmjs.com/package/package-name",
  "github": "https://github.com/LittleBoy9/package-name",
  "homepage": "https://...",
  "publishedAt": "2026-01-01",
  "color": "#hexcolor",
  "icon": "PN"
}
```
2. Pick a distinct hex `color` (used for card accents, icon backgrounds). `icon` is a 2-letter abbreviation shown in the card avatar.
3. Add the package name to the right category in `src/components/CategoriesSection.tsx`, and consider a FAQ entry in `src/data/faqs.ts`.
4. Run `bun run sync` to populate real download counts and regenerate sitemap / llms.txt / OG count. The package page route is picked up automatically by `routes()`.

## Blog
Package-focused posts (tutorials, comparisons, "why I built X"). General tech writing belongs on sounakdas.in/blog, not here — don't publish the same post on both.

Posts are markdown files: `src/content/blog/<slug>.md`. The file name is the URL slug (`/blog/<slug>`), lowercase-kebab-case. Front matter is a tiny YAML subset (`key: value`, `"quoted"`, `[a, b]` lists) parsed by `scripts/lib/posts.js`, which fails the build on anything it can't read:

```markdown
---
title: "How to Do X with package-name"
description: "One or two sentences — used as meta description, card text and lead paragraph."
date: 2026-12-04
updated: 2026-12-20        # optional; drives dateModified + sitemap lastmod
packages: [package-name]   # ids from packages.json — links the post from those package pages
tags: [tag1, tag2]
tldr: "One or two sentences that answer the title — shown in the 'In short' box, BlogPosting abstract, llms.txt and RSS. No double quotes inside."
draft: true                # optional; excluded from build, sitemap and llms.txt
---
```

### Markdown extensions (scripts/lib/markdown.js)
- **Code blocks** are highlighted with Shiki at build time (no JS shipped) and get a language label + Copy button.
- **Callouts:** `> [!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!IMPORTANT]`, `[!CAUTION]` as the first line of a blockquote.
- **Terminal replays:** a ```` ```terminal title="…" ```` block. Lines starting with `$ ` are commands (typed out); the rest is output, revealed line by line when scrolled into view, with a Replay button. `[[cyan|text]]` colours a span (red, green, yellow, blue, magenta, cyan, gray, dim, bold). **Only paste real output** captured from the package — never invent it.
- **Live demos / animated diagrams:** a ```` ```demo <name> title="…" ```` block mounts `src/blog/demos/<name>.tsx` (default-exported component, own `.css`, unique class prefix) when it nears the viewport. The block body is the caption: it's the crawlable text and the no-JS fallback, so it must describe the insight, not "click here". Shared hooks (`useInViewOnce`, `useStepper`, `usePrefersReducedMotion`) live in `src/blog/demo-kit/` — outside `demos/` so the loader doesn't treat them as demos. Develop a demo at `/__demo/<name>` (dev-only route, never built). Every demo must respect `prefers-reduced-motion` and work at 360px. Article typography in `BlogPage.css` is kept at element-level specificity (`:where(.blog-prose) p`), and article link styles skip `.post-demo-stage`, so a demo's own single-class rules always win. Set `font-variant-ligatures: none` where literal symbol runs like `***` matter.
- **FAQ:** the `### questions` under a post's `## FAQ` heading become that post's `FAQPage` JSON-LD automatically — keep answers self-contained.

Everything above renders fully in the prerendered HTML; `src/blog/enhance.ts` only adds behaviour (copy, terminal playback, demo mounting) and cleans up on unmount.

How it is wired:
- A Vite plugin in `vite.config.ts` compiles each `.md` at build time via `scripts/lib/markdown.js` (`marked` + `shiki`, devDependencies) — no markdown parser or highlighter ships to the browser. Each post is two modules: `post.md?meta` (front matter, eager) and `post.md` (`{ html, headings, faq }`, its own code-split chunk), so the main bundle doesn't grow with the blog. Editing `markdown.js` restarts the dev server (it's imported by the Vite config).
- `src/blog/posts.ts` exposes `posts` (metadata) plus `getPostBody` / `loadPostBody`. On a direct visit to `/blog/<slug>`, `main.tsx` loads that body *before* `createRoot` (otherwise React would replace the prerendered article with an empty one); on client-side navigation `BlogPostPage` loads it. `entry-server.tsx` registers every body eagerly for `renderToString`.
- Drafts get no route, no sitemap/llms.txt entry, and in production builds an empty body chunk — a draft's text never ships.
- `routes()` prerenders `/blog` and every post; `buildBlogIndexMeta` / `buildPostMeta` in `meta.ts` emit `Blog` / `BlogPosting` JSON-LD (abstract from `tldr`, wordCount, `about` → the package's `SoftwareSourceCode`, image → the post's cover PNG) plus `FAQPage` from the post's FAQ, and `article:*` Open Graph tags. Package pages list their posts as `subjectOf`.
- **Covers:** `scripts/covers.js` (`bun run covers`, also run by `sync`) writes `public/blog/covers/<slug>.svg` (title-free art for cards and the post banner, with a per-package motif) and `<slug>-og.svg/.png` (social card with the title). PNGs need `rsvg-convert` and are compressed with `pngquant` (`scripts/lib/images.js`; `brew install librsvg pngquant`). Vercel has neither, so **commit the PNGs**. `src/data/covers.json` maps each slug to content hashes `{ art, og }` (`og` is null without a PNG); they become `?v=` cache-busters on cover URLs, and `meta.ts` only uses a PNG listed there. Re-run `bun run covers` locally after adding a post or changing a title.
- `bun run sync` adds posts to `sitemap.xml`, `llms.txt` (with each post's tldr), `llms-full.txt` (every post's full text, demos as captions) and `public/blog/rss.xml` (via the same `scripts/lib/posts.js`).
- Posts show on `/blog`, in "From the blog" on the home page (latest 3), and in "Guides & articles" on each listed package's page.

Writing guidance: title the post as the question people search; answer it in the first two sentences (answer engines quote the opening); use question-style h2/h3s in a closing FAQ; link to `/packages/<id>`. Verify every command and output against the real package before publishing.

## Routing & structure
React Router v7 (`react-router-dom`). Routes are declared in `src/App.tsx`: `/` → `HomePage`, `/packages/:id` → `PackagePage`, `/blog` → `BlogIndexPage`, `/blog/:slug` → `BlogPostPage`, `*` → `NotFoundPage`. `main.tsx` wraps the app in `BrowserRouter`; `entry-server.tsx` renders it in a `MemoryRouter` for prerendering.

```
src/
  App.tsx                    — layout (Header/Footer) + routes; reads both JSON data files
  main.tsx                   — client entry (createRoot)
  entry-server.tsx           — render() + routes() for the prerender step
  types.ts                   — Package, Post, SiteData
  blog/posts.ts              — loads compiled posts; findPost, postsForPackage, cover URLs, formatDate
  blog/enhance.ts            — progressive enhancement of a post body (copy, terminals, demos)
  blog/demos/*.tsx           — live demos and animated diagrams (```demo blocks), one chunk each
  blog/demo-kit/hooks.ts     — shared hooks for demos
  content/blog/*.md          — blog posts
  pages/
    HomePage.tsx             — Hero → About → Categories → PackageGrid → LatestPosts → FAQ
    PackagePage.tsx / .css   — per-package detail page (install, links, stats, related posts)
    BlogIndexPage.tsx        — /blog (styles in BlogPage.css)
    BlogPostPage.tsx         — /blog/:slug: cover, header, In-short box, TOC, prose, related package cards
    DemoPlayground.tsx       — dev-only /__demo/:name page for building demos
    NotFoundPage.tsx         — reuses PackagePage.css
  components/
    Header.tsx / .css        — sticky nav
    HeroScene.tsx / .css     — hero with stats panel, cycling npm command, marquee ticker
    AboutStrip.tsx / .css    — author bio (hardcoded copy)
    CategoriesSection.tsx / .css — static category cards (hardcoded package names)
    PackageGrid.tsx / .css   — tag-filterable grid; cards link to /packages/:id
    FaqSection.tsx / .css    — <details> accordion from data/faqs.ts
    Footer.tsx / .css        — footer with verifiedAt
    PostCard.tsx / .css      — blog post card with cover (stacked on home, row layout on /blog)
    ReadingProgress.tsx/.css — reading progress bar on post pages
    LatestPosts.tsx / .css   — home "From the blog" section; renders nothing with no posts
    Seo.tsx                  — takes a prebuilt PageMeta; applies it to <head> on client navigation
    GoogleAnalytics.tsx      — optional GA4 loader
    ScrollToTop.tsx          — on navigation, scrolls to the #hash target if present, else to top
  seo/
    meta.ts                  — PageMeta builders (home, package, blog index, post, 404) — single source of truth
scripts/
  sync-packages.js           — npm sync + sitemap/llms.txt/OG generation
  prerender.js               — writes static HTML per route
  lib/posts.js               — front-matter parser/validator shared by vite.config.ts and sync
    head.ts                  — serializes PageMeta to static head tags for prerender
```

There are no tests or linter; `tsc -b` (part of `bun run build`) is the only check.

## CSS conventions
- Global variables in `src/index.css` under `:root` — use them (`var(--accent)`, `var(--font-mono)`, etc.), don't hardcode values
- Accent color: `#cb3837` (npm red) via `var(--accent)`
- Each component has its own `.css` file — no shared utility classes
- `color-mix()` used for derived colors (card borders, icon backgrounds) — this requires a modern browser, which is fine for this portfolio

## SEO / AEO

The site is a CSR React app that is **prerendered to static HTML at build time**.
This matters: answer engines (GPTBot, ClaudeBot, PerplexityBot) and social
unfurlers do not execute JavaScript, so without prerendering they see an empty
`<div id="root">`.

**One source of truth for metadata:** `src/seo/meta.ts` builds a `PageMeta`
(title, description, canonical, OG, JSON-LD) per route. It is consumed twice:

- `scripts/prerender.js` → `src/seo/head.ts` serializes it into static `<head>`
  tags, written between the `<!--seo-head-->` markers in `index.html`
- `src/components/Seo.tsx` → applies the same object to the DOM during
  client-side navigation

Never hand-edit head tags in `index.html` or in `dist/` — change `meta.ts`.

**Build pipeline:**
1. `vite build` → client bundle + `dist/index.html` template
2. `vite build --ssr src/entry-server.tsx` → `.ssr-build/` (gitignored, deleted after)
3. `scripts/prerender.js` → renders every route to static HTML:
   `dist/index.html`, `dist/packages/<id>/index.html`, `dist/blog/index.html`,
   `dist/blog/<slug>/index.html`, `dist/404.html`

`main.tsx` uses `createRoot`, not `hydrateRoot` — the prerendered markup is for
crawlers, and React re-renders it on the client. That is deliberate: the
prerender step strips Framer Motion's `initial` (`opacity:0`) state so the static
HTML is readable without JS, which would otherwise cause a hydration mismatch.

**Generated by `bun run sync` — do not hand-edit:**
- `public/sitemap.xml` — rebuilt from `packages.json` + blog posts, so it can never drift
- `public/llms.txt` — plain-text package + post summary for answer engines
- `public/llms-full.txt` — full text of every post
- `public/blog/rss.xml` — blog feed (linked from every page's head)
- `public/blog/covers/*` — post covers (`bun run covers`); commit the PNGs
- `public/og.png` — the real social card. **OG images must be PNG**; SVG is
  rejected by X, LinkedIn, Facebook, Slack, and Discord. Regenerated from
  `og.svg` via `rsvg-convert` when available, otherwise the committed PNG is kept
  (Vercel's build image has no SVG rasteriser, which is why it is committed).

Structured data: `Person` + `WebSite` + `CollectionPage` + `ItemList` of
`SoftwareSourceCode` (with `InteractionCounter` download stats) + `FAQPage` on
the home page; `SoftwareSourceCode` + `BreadcrumbList` on each package page;
`Blog` on `/blog`; `BlogPosting` + related `SoftwareSourceCode` + `BreadcrumbList` on each post.
FAQ copy lives in `src/data/faqs.ts` and feeds both the rendered accordion and
the `FAQPage` schema — edit it in one place.

## Analytics
Google Analytics 4 loads only if `VITE_GA_ID` is defined (format `G-XXXXXXXXXX`). The `GoogleAnalytics` component (`src/components/GoogleAnalytics.tsx`) injects the gtag.js loader + init script at runtime. If the env var is unset, no GA code is added at all.

Vite requires the `VITE_` prefix to expose env vars to the client. Plain `GA_ID` will not work.

- Local dev: `.env.local` (gitignored)
- Production: Vercel dashboard → Environment Variables → `VITE_GA_ID`

## Deployment
Hosted on Vercel. Config is in `vercel.json`:
- **Build command:** `bun run deploy` — runs the npm sync script then builds. This means every Vercel deployment pulls fresh download counts and versions from the npm registry automatically, and reprerenders every route.
- **Output directory:** `dist/`
- **Install command:** `bun install`

`dist/` is gitignored — Vercel builds from source, never commit the built files.

There is **no SPA catch-all rewrite**. Every real route is a real file on disk, so
unknown URLs return a genuine HTTP 404 (`dist/404.html`) instead of a soft 404.
If you add a route to the app, add it to `routes()` in `src/entry-server.tsx` or
it will not be prerendered and will 404 on direct navigation.

**Caching** (`vercel.json`): hashed `/assets/*` are immutable for a year; images (png/jpg/webp/avif/gif/svg/ico) are cached 30 days, so any image URL that can change must carry a `?v=` content hash (covers do); `xml`/`txt` (sitemap, RSS, llms) revalidate daily. HTML uses Vercel's default (always revalidated), which is what makes the `?v=` hashes take effect immediately.

`vercel.json` also sets a strict **Content-Security-Policy** (plus HSTS, X-Frame-Options, etc.).
Only `'self'`, Google Fonts and Google Analytics are allowed (images may load from any `https:`).
Any new external script, stylesheet, font or fetch target must be added to the CSP or it will be
blocked in production.

To deploy: push to `main` → Vercel picks it up automatically.

## What NOT to do
- Do not add Three.js or heavy 3D libraries — they were removed intentionally (bundle size)
- Do not add a backend or runtime API calls — keep it fully static
- Do not remove the prerender step — it is the only reason non-JS crawlers and answer engines can read this site
- Do not use Tailwind or CSS-in-JS — plain CSS only
- Do not hardcode download counts or version numbers — they come from `packages.json`, kept fresh by the sync script
