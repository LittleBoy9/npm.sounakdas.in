---
title: "How to View and Search Node.js Logs in a Browser While You Develop"
description: "Add one import to an Express, NestJS or plain Node.js app to get a local web UI with live, searchable logs, per-request trace IDs and parsed stack traces."
date: 2026-12-04
updated: 2026-12-08
packages: [dev-log-monitor]
tags: [logging, debugging, express, nestjs, nodejs]
tldr: "Add import 'dev-log-monitor/auto' to your entry file to capture console and logger output in a local web UI at localhost:3333, with live search, per-request trace IDs, parsed stack traces and breadcrumbs. It masks secrets, listens on localhost only and does nothing in production."
---

Add `import 'dev-log-monitor/auto'` as the first line of your app’s entry file. In development it captures every `console.log`, `info`, `warn`, `error` and `debug` call, saves each one to `.dev-log/` as JSON Lines, and serves a live, filterable log viewer at `http://localhost:3333`. When `NODE_ENV=production` it does nothing.

This guide shows the setup for Express and NestJS, what you get for each error, how to configure it, and what it does with secrets in your logs. It’s written for version 1.2.0 or later, which hides sensitive values completely by default.

## Why look at dev logs in a browser?

Terminal output is fine until several requests interleave, a stack trace pushes the interesting line off-screen, or you need to know what happened just before an error. [dev-log-monitor](/packages/dev-log-monitor) keeps your terminal output as it is and adds a second view:

- **Live updates** over a WebSocket, with level buttons, a context and source filter, time ranges (5 min to 24 h) and search across message, context and metadata, with optional regex.
- **Per-request trace IDs**, so one request’s lines can be told apart from another’s.
- **Errors with context**: a parsed stack trace with your own frames highlighted and `node_modules` frames collapsed, plus “breadcrumbs” (the earlier log lines from the same request).
- **Export** of the filtered list as JSON, CSV or plain text.

## What you need

- **Node.js 18 or newer.**
- Express and `@nestjs/common` are optional peer dependencies, needed only for their integrations.

```bash
npm install dev-log-monitor
echo ".dev-log/" >> .gitignore
```

> [!IMPORTANT]
> Install it as a regular dependency, not a dev dependency. The import stays in your entry file in every environment, and it simply does nothing in production. As a dev dependency, a production install that omits dev dependencies would fail at that import.

## Set it up in Express

```js
// server.mjs
import { expressContextMiddleware } from 'dev-log-monitor/auto'
import express from 'express'

const app = express()
app.use(expressContextMiddleware())

app.get('/orders/:id', (req, res) => {
  console.log('fetching order', { id: req.params.id })
  console.warn('inventory service slow', { ms: 840 })
  if (req.params.id === '42') throw new Error('order 42 has no line items')
  res.json({ id: req.params.id })
})

app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: err.message })
})

app.listen(3012, () => console.log('API listening on http://localhost:3012'))
```

On startup it prints `[dev-log] UI available at http://localhost:3333`, and your own `console` output still appears in the terminal as normal. This is the real terminal output after one request to `/orders/42` (stack paths shortened):

```terminal title="node server.mjs"
$ node server.mjs
API listening on http://localhost:3012
[[cyan|[dev-log]]] UI available at http://localhost:3333
fetching order { id: '42' }
inventory service slow { ms: 840 }
[[red|Error: order 42 has no line items]]
[[dim|    at file:///…/server.mjs:10:37]]
[[dim|    at Layer.handleRequest (…/node_modules/router/lib/layer.js:169:33)]]
```

 Logs written while it’s still starting up are kept and stored once it’s ready, so there’s nothing to wait for. `expressContextMiddleware()` gives each request a trace ID, returns it in an `X-Trace-Id` response header, and attaches it to every console call made while handling that request. The context comes from `AsyncLocalStorage`, so it survives `await`.

Requesting `/orders/42` produced this error entry (from the UI’s `/api/logs` endpoint, trimmed):

```json
{
  "level": "error",
  "message": "order 42 has no line items",
  "source": "console",
  "traceId": "b13d0689-9d7e-4068-9d11-2b5d60ba960b",
  "caller": "server.mjs:16",
  "breadcrumbs": [
    { "level": "info", "message": "fetching order", "msAgo": 2 },
    { "level": "warn", "message": "inventory service slow", "msAgo": 1 }
  ],
  "parsedStack": [
    { "function": "anonymous", "file": "server.mjs", "line": 11, "isApp": true },
    { "function": "Layer.handleRequest", "file": "layer.js", "line": 169, "isApp": false }
  ]
}
```

`caller` is the line that logged the entry (the `console.error` in the error handler), and the breadcrumbs are the two lines the same request logged before failing. The first stack frame is flagged as your code (`server.mjs:11`, the `throw`). The remaining framework frames are collapsed in the UI. Objects passed as the second argument to `console.log` are stored as structured metadata, so `{ id: '42' }` is searchable.

You can import from either `dev-log-monitor/auto` or `dev-log-monitor`, or both: they share one logger, so the integrations line up and only one server starts. The bare `import 'dev-log-monitor/auto'` is what turns everything on.

## Set it up in NestJS

Route Nest’s own logger through dev-log-monitor and add the context interceptor:

```ts
// main.ts
import { devLogger, DevLogContextInterceptor } from 'dev-log-monitor/auto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: devLogger.nest() });
  app.useGlobalInterceptors(new DevLogContextInterceptor());
  await app.listen(3000);
}
bootstrap();
```

As with Express, each request gets an `X-Trace-Id` header, and every log line written while handling it, including inside your controllers and services, carries the same trace ID.

In services, create a scoped logger so entries carry a context name:

```ts
import { Injectable } from '@nestjs/common';
import { devLogger } from 'dev-log-monitor/auto';

@Injectable()
export class UsersService {
  private logger = devLogger.create('UsersService');

  find(id: string) {
    this.logger.info('Looking up user', { id });
    return { id };
  }
}
```

Nest’s built-in contexts (`NestFactory`, `RoutesResolver`, your controllers) and your own (`UsersService`) all show up in the UI’s context filter.

## Use the UI

Open `http://localhost:3333`. It loads the stored logs and then streams new ones as they arrive. The keyboard shortcuts:

| Key | Action |
|-----|--------|
| `/` | Focus search |
| `j` / `k` | Next / previous entry |
| `Enter` | Expand or collapse the selected entry |
| `1`–`4` | Show all / info / warn / error |
| `t` | Toggle dark/light theme |
| `m` | Toggle the metrics panel |
| `e` | Export |
| `c` | Clear logs |
| `?` | Show shortcuts |

## Configure it

Configuration is done with environment variables:

| Variable | Default | What it does |
|----------|---------|--------------|
| `DEV_LOG_PORT` | `3333` | UI port |
| `DEV_LOG_HOST` | `127.0.0.1` | Interface the UI listens on (this machine only by default) |
| `DEV_LOG_DIR` | `.dev-log` | Where log files go |
| `DEV_LOG_RETENTION` | `3` | Days of log files to keep |
| `DEV_LOG_CONSOLE` | `true` | Print `devLogger`/Nest entries to the terminal |
| `DEV_LOG_INTERCEPT` | `true` | Capture `console.*` calls |
| `DEV_LOG_STORAGE_LEVEL` | `debug` | Lowest level written to disk |
| `DEV_LOG_DISABLE` | `false` | Turn it off entirely |

Logs are written to one file per day (`logs-YYYY-MM-DD.jsonl`), capped by default at 50 MB per file and 100 MB in total. A small CLI ships with the package: run `npx dev-log status` to see files and sizes, and `npx dev-log clear` to delete them. It looks in `./.dev-log`, or in `DEV_LOG_DIR` if you’ve set it.

## Secrets and the UI

Two things matter once real data flows through your dev server.

**Masking is on by default** and applies to every entry, whatever wrote it: `console.*`, `devLogger`, the Nest logger and wrapped loggers. It looks at sensitive key names in metadata (`password`, `token`, `apiKey`, `authorization`, `cookie`, `cardNumber`, `ssn` and similar, in any casing style), at the same keys written inside strings (`password=…`, `?api_key=…` in a URL, `"token":"…"` in JSON), and at value patterns such as card numbers, JWTs, email addresses and `Bearer` or `Basic` credentials of any length. A value under a sensitive key is replaced with a fixed-length `********`, so not even its length is stored. If you’d rather see enough to tell values apart, `configureMasking({ fullMask: false })` keeps the first and last two characters instead, so `hunter2` is stored as `hu***r2`. Masking is pattern matching, not a guarantee, so treat `.dev-log/` as sensitive anyway.

```demo masking-pipeline title="What the masker stores"
dev-log-monitor masks every entry before it is stored and shown. A sensitive key like `password` is replaced with a fixed-length mask (`hunter2` → `********`, or `hu***r2` with the `fullMask: false` opt-in), a sensitive key inside a string is redacted (`?api_key=sk_live_123` → `?api_key=[REDACTED]`), value patterns catch credentials and emails (`Authorization: Bearer …` → `Authorization: [REDACTED_CREDENTIAL]`, `ada@example.com` → `ada***@example.com`), and non-sensitive fields such as `id: 7` are kept.
```

**The UI only listens on `127.0.0.1`.** It has no login and shows everything your app logs, so other machines can’t open it unless you set `DEV_LOG_HOST=0.0.0.0`. That’s useful when the app runs in a container you browse to from the host, but keep it on a trusted network.

## When to use something else

dev-log-monitor is a development tool. For production logging, use a structured logger such as [pino](https://getpino.io) or [winston](https://github.com/winstonjs/winston) and send the output to a log aggregation service. If you only want pino’s JSON to be readable in the terminal, `pino-pretty` covers that. To step through code or inspect objects interactively, run `node --inspect` and attach Chrome DevTools. And if you’re after CPU, memory and event loop numbers rather than log lines, [termiwatch](/packages/termiwatch) shows them in the terminal.

## FAQ

### Does dev-log-monitor run in production?

No. With `NODE_ENV=production`, or `DEV_LOG_DISABLE=true`, the auto-import doesn’t start the server or intercept the console. Your logs behave exactly as they would without it.

### Does it change what I see in the terminal?

Not for `console` calls: they are captured and then printed as usual. Entries created through `devLogger` (including Nest’s logger) are printed in dev-log’s own format, with level, context and timing delta.

### Can I use it with winston, pino or bunyan?

Yes. Pass your logger to `wrapLogger(logger, 'winston')` (or `'pino'`, `'bunyan'`) and its output is forwarded to the UI as well, masked like everything else.

### How do I change the port?

Set `DEV_LOG_PORT`, for example `DEV_LOG_PORT=4000 node server.mjs`. If the port is taken, it prints a warning and keeps running without the UI instead of crashing your app.

---

Install it with `npm install dev-log-monitor`. Docs are at [littleboy9.github.io/dev-log-monitor](https://littleboy9.github.io/dev-log-monitor/), and source and issues are on [GitHub](https://github.com/LittleBoy9/dev-log-monitor).
