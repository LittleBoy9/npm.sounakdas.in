---
title: "How to Automatically Capture Console Errors and Failed Requests for Bug Reports"
description: "Record JavaScript errors, console errors, failed fetch/XHR calls and the clicks before them in the browser, then export a Markdown bug report. No backend."
date: 2026-12-04
updated: 2026-12-08
packages: [ghostbug]
tags: [debugging, javascript, frontend, qa, error-tracking]
tldr: "Call ghostbug.init() in the browser and it records uncaught errors, console.error calls and failed fetch or XHR requests, each with the clicks and requests that led up to it. Export everything as a Markdown bug report; nothing is sent to a server."
---

Install ghostbug and call `ghostbug.init()` when your app loads. From then on it records uncaught errors, unhandled promise rejections, `console.error` calls and failed `fetch`/`XMLHttpRequest` requests in the page. Each one comes with a trail of the clicks, inputs, navigation and requests that came before it. Call `ghostbug.toMarkdown()`, or click *Copy MD* in its optional widget, to get a bug report you can paste straight into an issue. Nothing is sent to a server.

This guide covers what it captures, how to cut the noise, and how to get the reports out.

## Why capture bug context automatically?

Most “can’t reproduce” tickets aren’t missing effort. They’re missing context. The person who hit the bug saw a broken screen. The useful facts were in DevTools, which they didn’t have open: the 500 from `/api/orders`, the `TypeError` two seconds later, and the button they clicked first.

[ghostbug](/packages/ghostbug) keeps a rolling record of those signals in the page. When something breaks, the report already holds the error, the steps that led to it, and the page details (URL, browser, viewport). It is built for development, staging and QA sessions, where you want that context without setting up an account or a server.

## Install and initialise

```bash
npm install ghostbug
```

```js
import ghostbug from "ghostbug";

ghostbug.init();
```

Call `init()` once, as early as you can, so the breadcrumb trail starts at page load. Calling it a second time does nothing until you call `ghostbug.destroy()`. The package has ESM and CommonJS builds, type declarations, and no dependencies. Importing it is safe during server-side rendering, but `init()` touches `window` and `document`, so call it only in the browser.

Without a bundler, load the IIFE build. It exposes a global `ghostbug` object whose API lives under `.default`:

```html
<script src="https://unpkg.com/ghostbug/dist/index.iife.js"></script>
<script>
  ghostbug.default.init({ widget: true });
</script>
```

## What gets captured

ghostbug keeps two kinds of records. **Reports** are the bugs themselves. **Breadcrumbs** are the trail of events, and each new report takes a copy of the most recent breadcrumbs (20 by default).

| Source | Becomes a report | Kept as a breadcrumb |
|---|---|---|
| Uncaught errors (`window.onerror`) and unhandled rejections | Yes, with message, stack, file and line | Yes |
| `console.error` | Yes, with every argument serialised to JSON | Yes |
| `console.warn` | No | Yes |
| `fetch` / XHR | Only on status 400+ or a failed request | Every completed request, with its status |
| Clicks | No | CSS selector and up to 100 characters of the element’s text |
| Typing (`input`/`change`) | No | Element tag, `id` and `type`, one breadcrumb per field however many keys are pressed (0.2.1 and later). **Never the value.** |
| Scroll, resize, back/forward, hash changes, tab visibility | No | Yes |
| Long tasks of 50 ms or more | Yes, where the browser supports the Long Tasks API | Yes |
| FCP, LCP, layout shifts above 0.1 | No | Yes |
| Heap usage (Chromium’s `performance.memory`), every 10 s | When usage reaches 90% of the limit, or has grown 50% since `init()` | Yes |

Every report also gets a `context` snapshot: URL, referrer, user agent, language, viewport, screen size and device pixel ratio.

The wrappers it installs pass everything through. Your `console.error` still prints, and `fetch` still resolves with the same `Response` or rejects with the same error. `destroy()` puts the original functions back, or, if other code has wrapped them since, leaves that code’s wrapper in place (0.2.1 and later).

## What a report looks like

Here is real output from a small test checkout page. The user typed an email, clicked *Pay now*, the `POST /api/orders` call returned a 500, and the app logged the failure. The events were scripted in jsdom, so they all share one timestamp. The excerpt shows the second of the two reports, with the browser line and the user and tag sections trimmed:

````markdown
## 2. Console error: "Payment failed"

- **Type:** console
- **Time:** 2026-12-04T03:07:21.612Z
- **Occurrences:** 1
- **URL:** https://shop.example.com/checkout
- **Viewport:** 1024x768

### Console Output

```
"Payment failed"
{"code":"card_declined"}
```

### Breadcrumbs

| Time | Category | Event |
|------|----------|-------|
| 03:07:21 | interaction | Input on input#email[type="email"] |
| 03:07:21 | click | Clicked button "Pay now" |
| 03:07:21 | network | POST /api/orders -> 500 |
| 03:07:21 | console | console.error: "Payment failed", {"code":"card_declined"} |
````

The failed request became its own report (`POST /api/orders → 500`). The input breadcrumb names the field but not what was typed into it.

```demo ghostbug-live title="ghostbug capturing a broken checkout"
The real ghostbug package running in this page: type an email, click Pay now (a request that fails with a 4xx), log a console error or throw an uncaught TypeError, and watch each one appear as a report with its breadcrumb trail, then copy the Markdown bug report that ghostbug.toMarkdown() generates. Reports stay in memory in this tab and nothing is sent anywhere.
```


## Add user and release context

`setUser` attaches an object to every report. `setTags` merges key–value pairs into the tags already set:

```js
ghostbug.setUser({ id: "user-42", plan: "pro" });
ghostbug.setTags({ environment: "staging", release: "2.1.0" });
```

Both appear in the JSON and in the Markdown export, so only put things there that you’re happy to see pasted into an issue tracker.

## Cut the noise

Three things keep a long session readable.

**Deduplication.** A repeat of the same error, console message or failed request doesn’t create a new report. It increments that report’s `count` instead. Errors match on name, message and top stack frame. Console messages match on level and arguments. Requests match on method, URL and status.

**Rate limiting.** By default ghostbug accepts at most 10 captured events per second, so an error inside an animation loop can’t flood the store. Repeats count towards that limit, and events over it are dropped completely. Adjust it with `rateLimit: { maxEvents, windowMs }`. Separately, `maxReports` (default 50) caps storage, and the oldest reports drop off first.

**`beforeReport`.** It runs on every *new* report before it is stored. Return `false` or `null` to drop the report, or return a modified report to store that instead:

```js
ghostbug.init({
  beforeReport(report) {
    // Benign browser noise
    if (report.payload.kind === "console" &&
        report.payload.args.some((a) => a.includes("ResizeObserver loop"))) {
      return false;
    }
    // Expected when a session times out
    if (report.payload.kind === "network" && report.payload.status === 401) {
      return false;
    }
    return report;
  },
});
```

`report.payload.kind` tells you which payload you have (`"error"`, `"console"`, `"network"`, `"performance"` or `"memory"`), and TypeScript narrows the type when you check it. You can also turn whole collectors off, for example `collectors: { performance: false, memory: false }`.

## Get the reports out

```js
ghostbug.getReports();          // array of report objects
ghostbug.toMarkdown();          // one Markdown document covering every report
ghostbug.download();            // saves ghostbug-report.json
ghostbug.download("bugs.json"); // custom file name
```

For testers, the widget is usually easier. It is a floating button with a live count. Clicking it opens a panel listing each report, with *Copy MD* and *Export* buttons. It renders inside a closed Shadow DOM, so your CSS and its CSS don’t affect each other:

```js
ghostbug.init({
  widget: { position: "bottom-left", collapsed: true },
});
```

To forward bugs somewhere as they happen, subscribe with `onBug`. It fires once per new report, not on repeats, and returns an unsubscribe function:

```js
const stop = ghostbug.onBug((report) => {
  navigator.sendBeacon("/internal/qa-bugs", JSON.stringify(report));
});
```

`sendBeacon` is a good fit here because ghostbug only wraps `fetch` and XHR, so your own reporting call never appears in the reports. If you forward to a third party, check what the report contains first.

### React and Next.js

Initialise in an effect and tear down in its cleanup. Register `onBug`, `setUser` and `setTags` inside the same effect, after `init()`, because `destroy()` clears them:

```tsx
"use client";
import { useEffect } from "react";
import ghostbug from "ghostbug";

export function Ghostbug() {
  useEffect(() => {
    ghostbug.init({ widget: process.env.NODE_ENV !== "production" });
    return () => ghostbug.destroy();
  }, []);
  return null;
}
```

That pattern also survives React Strict Mode’s double-run of effects in development: `destroy()` resets everything, so the second `init()` starts cleanly.

## When to use something else

ghostbug keeps everything in the current tab, in memory. A reload clears it, and it never sees what happened in anyone else’s browser. That is the point for QA and staging, but it isn’t production monitoring.

- **For errors from real users in production**, use a hosted error tracker such as [Sentry](https://sentry.io). It collects events on a server, groups them across users and releases, alerts you, and resolves minified stack traces with source maps.
- **To watch what the user saw**, use a session-replay tool such as [LogRocket](https://logrocket.com). Replays show the screen. ghostbug records text breadcrumbs.

## FAQ

### Does ghostbug send data anywhere?

No. Reports live in memory in the page and leave only when you call `toMarkdown()`, `getReports()` or `download()`, use the widget, or forward them yourself from `onBug`. The SDK doesn’t make network requests or use `localStorage`.

### Does it record what users type?

Not the values. Input and change events record the element’s tag, `id` and `type`, for example `input#email[type="email"]`. Click breadcrumbs do include up to 100 characters of the clicked element’s text, and console reports include whatever you passed to `console.error`. Don’t log secrets.

### Why don’t `console.warn` calls show up as reports?

By design. Warnings are kept as breadcrumbs, so they appear in the trail of the next real report without each one becoming a bug of its own. Only `console.error` creates a report.

### Will it interfere with my fetch calls or other error handlers?

It wraps `fetch`, `XMLHttpRequest.prototype.open`/`send`, `console.error`/`console.warn` and `window.onerror`. Responses, rejections and console output pass through unchanged, and an `onerror` handler you set before `init()` is still called. `destroy()` restores the originals, except where other code has wrapped them after `init()`: from 0.2.1 it leaves those wrappers in place, so tearing ghostbug down doesn’t break another tool.

---

Install it with `npm install ghostbug`. Docs are at [littleboy9.github.io/ghostbug](https://littleboy9.github.io/ghostbug/), and the source is on [GitHub](https://github.com/LittleBoy9/ghostbug).
