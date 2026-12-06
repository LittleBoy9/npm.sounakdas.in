---
title: "How to Monitor Node.js CPU, Memory and Event Loop Lag in the Terminal"
description: "Add one import and get a live terminal dashboard of CPU, memory, event loop, GC and HTTP traffic for your Node.js app. No agent, no browser, no account."
date: 2026-12-04
updated: 2026-12-06
packages: [termiwatch]
tags: [nodejs, monitoring, performance, event-loop, cli]
tldr: "Add import 'termiwatch/auto' or run npx termiwatch app.js to get a live terminal dashboard of CPU, memory, event loop, GC and HTTP traffic, using only Node’s built-in APIs. Watch event loop utilisation: the delay figure includes a 20 ms sampling floor."
---

Put `import "termiwatch/auto"` at the top of your entry file (or run `npx termiwatch server.js`), and when the app runs in a terminal it switches to a full-screen dashboard of CPU, memory, event loop delay and utilisation, GC pauses, HTTP requests and your own log output. It uses only Node.js built-in APIs, has zero dependencies, and needs no external service.

The rest of this guide covers the three ways to start it, how to read the numbers it shows (two of them are easy to misread), how to collect the same metrics without the dashboard, and a couple of gotchas worth knowing before you rely on it.

## Why watch Node.js metrics in the terminal?

Most performance questions during development are small ones. Is memory climbing on every request? Did that new JSON transform block the event loop? Is the error count going up while I click around? Setting up a metrics backend to answer those is overkill, and `console.log(process.memoryUsage())` sprinkled through the code doesn’t show you a trend.

[termiwatch](/packages/termiwatch) sits in the middle. It reads Node’s own instrumentation (`process.cpuUsage()`, `process.memoryUsage()`, `perf_hooks.monitorEventLoopDelay()`, `performance.eventLoopUtilization()`, GC performance entries and `v8.getHeapSpaceStatistics()`), counts HTTP requests by wrapping `http.createServer` and `https.createServer`, and draws it all with sparklines in the terminal you already have open.

## What you need

- **Node.js 16 or newer.**
- **A terminal with Unicode support**, since the charts are drawn with box-drawing and braille characters.

```bash
npm install termiwatch
```

## Start the dashboard

There are three ways in. Pick whichever needs the fewest changes to your project.

**One import.** Make it the first import in your entry file, so it is loaded before your HTTP server is created:

```js
import "termiwatch/auto" // or: require("termiwatch/auto")
import express from "express"

const app = express()
app.get("/", (req, res) => res.send("ok"))
app.listen(3000, () => console.log("listening on :3000"))
```

**No code changes.** The CLI preloads termiwatch with `node --require` and passes any extra arguments through to your script:

```bash
npx termiwatch server.js --port 3000
```

**Manual API.** If you want to change the defaults, start it yourself:

```js
import { startTermiwatch, stopTermiwatch } from "termiwatch"

const tw = startTermiwatch({
  refreshInterval: 1000, // ms between updates (default 1000)
  historySize: 60,       // points kept for each sparkline (default 60)
  patchHttp: true,       // count HTTP requests (default true)
  patchConsole: true,    // capture stdout/stderr for the Logs view (default true)
  showDashboard: true,   // draw the terminal UI (default true)
})

// later, if you need to: restores stdout/stderr and stops collecting
stopTermiwatch()
```

Here is part of a real frame from an Express 5 app that had just served 41 successful requests and 40 deliberate 500s (the CPU and memory panels above it are trimmed):

```terminal title="node server.js — termiwatch dashboard"
$ node server.js
 ⚡ termiwatch │ [[green|● RUNNING]] │ PID 31072 │ v24.22.2 │ ↑ 4s │ express 5.3.0  ✔ 0 er…
 Overview   Memory & GC   HTTP   Network & Workers   Logs  ← Tab →
┌──────────── EVENT LOOP ─────────────┐┌───────────────── GC ──────────────────┐
│ 20.91ms p99:21.12ms  min:20.15ms  … ││ 5 pauses  avg:0.32ms  max:0.45ms  0/s │
│ ELU 1% ░░░░░░░░░░░░░░░░░░░░ (0%=id… ││ minor:5                               │
│                                     ││                                       │
│                               ▁▇▇▇█ ││                                 ▁▇▇██ │
└─────────────────────────────────────┘└───────────────────────────────────────┘
┌─────────────── HTTP ────────────────┐┌─────────────── SYSTEM ────────────────┐
│ 0 req/s  total:81  active:0  avg:2… ││ Handles 3 ~ stable  WriteStream:2 Se… │
│ 200:41 500:40                       ││ Heap 18.5 MB/4.2 GB malloc:416.1 KB   │
│                                     ││ █████████████████████████████████████ │
│                               ▁▁▁█▁ ││ ■new ■old ■code ■trusted              │
└─────────────────────────────────────┘└───────────────────────────────────────┘
┌──────────────────────────────────── LOGS ────────────────────────────────────┐
│ 08:27:23 LOG listening on :3000                                              │
```

Press **Tab** (and **Shift+Tab**) to move between the five views: Overview, Memory & GC, HTTP, Network & Workers, and Logs. While the dashboard is up, your app’s stdout and stderr are captured into the Logs panel instead of scrolling past, and normal output comes back when termiwatch stops.

> [!WARNING]
> **`q` quits your app, not just the dashboard.** The dashboard puts the terminal in raw mode and handles `q` and Ctrl+C itself by calling `process.exit(0)`. That is usually what you want in development, but don’t expect the server to keep running after you close the view.

## How to read the numbers

Two of the panels are easy to misread the first time.

**CPU is a share of the whole machine.** The headline percentage is divided by the number of cores. On an 8-core laptop, a process pinning a single core reads about 12.5%. In a test where a timer blocked the loop for 80 ms out of every 100 ms, termiwatch reported CPU at 11.7% while event loop utilisation was 0.93. The `usr` and `sys` figures next to it are not divided.

**Event loop delay includes the 20 ms sampling interval.** termiwatch uses `monitorEventLoopDelay({ resolution: 20 })`, and that histogram measures the full time between samples. So an idle process reads about 20 ms, as in the frame above. Treat 20 ms as the floor and watch how far above it the mean and p99 climb. In the blocking test, the mean jumped to 54 ms and p99 to about 101 ms.

For a plain “is my event loop busy?” number, **ELU** (event loop utilisation, 0–100%) is the clearer signal: it has no baseline to subtract.

```demo event-loop-delay title="Why an idle app reads ~20 ms"
termiwatch's event loop delay is the time between samples taken every 20 ms, so an idle process reads about 20 ms (20.91 ms mean, 21.12 ms p99) while ELU is 1%. When a task blocks 80 ms of every 100 ms, the next sample waits for it to finish: the mean jumps to 54 ms and p99 to about 101 ms, and ELU rises to 0.93 — a clearer signal with no 20 ms baseline to subtract.
```

The **Handles** line shows how many active handles (servers, sockets, streams and so on) the process holds, plus a trend (`stable`, `rising` or `falling`). A count that keeps rising across identical requests is a cheap early hint of a leak.

## Collect metrics without the dashboard

Set `showDashboard: false` and read a snapshot whenever you like:

```js
const { startTermiwatch } = require("termiwatch")
const http = require("http")

const tw = startTermiwatch({ showDashboard: false, patchConsole: false })

const server = http.createServer((req, res) => {
  res.statusCode = req.url === "/missing" ? 404 : 200
  res.end("ok")
})

server.listen(3001, async () => {
  for (let i = 0; i < 50; i++) await fetch("http://localhost:3001/")
  for (let i = 0; i < 5; i++) await fetch("http://localhost:3001/missing")

  const m = tw.collectMetrics()
  console.log({
    cpu: m.cpu.usage,
    heapUsedMB: +(m.memory.heapUsed / 1024 / 1024).toFixed(1),
    eventLoopP99: m.eventLoop.p99,
    gcMaxPause: m.gc.maxPauseMs,
    totalRequests: m.http.totalRequests,
    statusCodes: m.http.statusCodes,
    handlesTrend: m.handles.trend,
  })
  server.close()
})
```

Real output from that script:

```terminal title="node metrics.js"
$ node metrics.js
{
  cpu: 16.3,
  heapUsedMB: 11.3,
  eventLoopP99: 19.91,
  gcMaxPause: 0.45,
  totalRequests: 55,
  statusCodes: { '200': 50, '404': 5 },
  handlesTrend: 'stable'
}
```

The process exits normally once the server closes, because termiwatch’s timers are `unref()`’d and never keep Node alive on their own.

Two things to know when polling. First, counters such as req/s, CPU and the event loop histogram measure the window **since the previous collection**, and termiwatch also collects internally every `refreshInterval`. Polling every 5 seconds gives you roughly the last second, not the last five. Second, when stdout is not a TTY (CI, Docker logs, output piped to a file), the dashboard is skipped automatically and your output passes through untouched, even with `showDashboard` left on.

## Gotchas

- **ESM named imports of `createServer` aren’t counted.** termiwatch replaces `createServer` on the `http` module object. `import http from "node:http"` and frameworks that call `http.createServer()` (Express’s `app.listen()` does) are tracked. But `import { createServer } from "node:http"` binds the original function, so those requests are never counted. In a test, the first form counted 10 of 10 requests and the second counted 0.
- **Import it first.** The HTTP and worker-thread hooks only see servers and workers created after termiwatch loads, which is why `termiwatch/auto` belongs at the very top.
- **Worker threads are tracked from the main thread.** Workers created with `new Worker()` after termiwatch loads show up with their own event loop utilisation and heap. You don’t need to change any code inside the workers.

## When to use something else

termiwatch is a live view for development. It doesn’t profile, store history or alert.

- To find *which function* is slow, use a profiler: `node --inspect` with Chrome DevTools, or [Clinic.js](https://clinicjs.org/) for its Doctor and Flame tools.
- If your app already runs under PM2, `pm2 monit` gives you a per-process CPU and memory view without adding anything.
- For production monitoring with retention and alerts, export metrics to a real backend, for example with [prom-client](https://github.com/siimon/prom-client) for Prometheus or [OpenTelemetry](https://opentelemetry.io/docs/languages/js/).

## FAQ

### Does termiwatch slow down my app?

It reads counters that Node already maintains, wraps each HTTP request handler once, and redraws at most once per `refreshInterval`. The package describes the overhead as minimal. If you plan to leave it on in a hot path, measure it in your own app first.

### Does it work in Docker or CI?

Yes. Without a TTY the dashboard is skipped automatically and your logs are written as usual. Metrics are still collected, so `collectMetrics()` works there too.

### Can I use it in production?

The dashboard is meant for an interactive terminal. In production, use `startTermiwatch({ showDashboard: false })` and send `collectMetrics()` snapshots to your own logger or metrics pipeline. Remember that each snapshot covers only the latest interval.

### Which frameworks does it support?

Any server created through Node’s `http.createServer` or `https.createServer`, which is what Express’s `app.listen()` calls. The header badge shows the framework it detected (Express, Fastify, Koa, Hapi, NestJS or Next.js) and runners such as nodemon, PM2, tsx and `node --watch`.

---

Install it with `npm install termiwatch`, or try `npx termiwatch your-server.js` without touching any code. Docs are at [littleboy9.github.io/termiwatch](https://littleboy9.github.io/termiwatch), and source and issues are on [GitHub](https://github.com/LittleBoy9/termiwatch).
