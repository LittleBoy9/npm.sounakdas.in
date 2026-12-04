---
title: "How to View and Search Node.js Logs in a Browser While You Develop"
description: "Add one import to an Express, NestJS or plain Node.js app to get a local web UI with live, searchable logs, per-request trace IDs and parsed stack traces."
date: 2026-12-04
packages: [dev-log-monitor]
tags: [logging, debugging, express, nestjs, nodejs]
---

Add `import 'dev-log-monitor/auto'` as the first line of your app’s entry file. In development it captures every `console.log`, `info`, `warn`, `error` and `debug` call, saves each one to `.dev-log/` as JSON Lines, and serves a live, filterable log viewer at `http://localhost:3333`. When `NODE_ENV=production` it does nothing.

This guide shows the setup for Express and NestJS, what you get for each error, how to configure it, and the limits of version 1.0.1 you should know about.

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

Install it as a regular dependency, not a dev dependency. The import stays in your entry file in every environment, and it simply does nothing in production. As a dev dependency, a production install that omits dev dependencies would fail at that import.

## Set it up in Express

```js
// server.mjs
import { ready, expressContextMiddleware } from 'dev-log-monitor/auto'
import express from 'express'

await ready // so startup logs are captured too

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

On startup it prints `[dev-log] UI available at http://localhost:3333`, and your own `console` output still appears in the terminal as normal. `expressContextMiddleware()` gives each request a trace ID, returns it in an `X-Trace-Id` response header, and attaches it to every console call made while handling that request. The context comes from `AsyncLocalStorage`, so it survives `await`.

Requesting `/orders/42` produced this error entry (from the UI’s `/api/logs` endpoint, trimmed):

```json
{
  "level": "error",
  "message": "order 42 has no line items",
  "source": "console",
  "traceId": "abf90c0f-6693-4d9a-bef9-a6cdda07436d",
  "breadcrumbs": [
    { "level": "info", "message": "fetching order", "msAgo": 0 }
  ],
  "parsedStack": [
    { "function": "anonymous", "file": "server.mjs", "line": 12, "isApp": true },
    { "function": "Layer.handleRequest", "file": "layer.js", "line": 169, "isApp": false }
  ]
}
```

The first stack frame is flagged as your code (`server.mjs:12`, the `throw`). The remaining framework frames are collapsed in the UI. Objects passed as the second argument to `console.log` are stored as structured metadata, so `{ id: '42' }` is searchable.

Two details in that file matter:

- **Import from one entry point.** In 1.0.1, `dev-log-monitor` and `dev-log-monitor/auto` are separate bundles. Importing from both creates two loggers, and you’ll see `Port 3333 is in use. UI server not started.` at startup. `dev-log-monitor/auto` exports everything you need here (`ready`, `devLogger`, `expressContextMiddleware`, `DevLogContextInterceptor`, `wrapLogger`, `configureMasking`), so import it all from there. In TypeScript, that subpath needs `moduleResolution` set to `node16`, `nodenext` or `bundler`.
- **`await ready`.** Setup is asynchronous, so console calls made before it finishes are printed but not captured. In CommonJS, where top-level `await` isn’t available, put your startup code in `ready.then(() => { ... })`.

## Set it up in NestJS

Route Nest’s own logger through dev-log-monitor and add the context interceptor:

```ts
// main.ts
import { ready, devLogger, DevLogContextInterceptor } from 'dev-log-monitor/auto';
import { NestFactory } from '@nestjs/core';
import type { NestInterceptor } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  await ready;
  const app = await NestFactory.create(AppModule, { logger: devLogger.nest() });
  app.useGlobalInterceptors(new DevLogContextInterceptor() as unknown as NestInterceptor);
  await app.listen(3000);
}
bootstrap();
```

The cast is there because, with Nest 11, the interceptor’s declared return type (`Promise<unknown>`) doesn’t satisfy `NestInterceptor`, so `tsc` rejects it even without `strict`. It works at runtime: requests get an `X-Trace-Id` header as in Express.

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
| `DEV_LOG_DIR` | `.dev-log` | Where log files go |
| `DEV_LOG_RETENTION` | `3` | Days of log files to keep |
| `DEV_LOG_CONSOLE` | `true` | Print `devLogger`/Nest entries to the terminal |
| `DEV_LOG_INTERCEPT` | `true` | Capture `console.*` calls |
| `DEV_LOG_STORAGE_LEVEL` | `debug` | Lowest level written to disk |
| `DEV_LOG_DISABLE` | `false` | Turn it off entirely |

Logs are written to one file per day (`logs-YYYY-MM-DD.jsonl`), capped by default at 50 MB per file and 100 MB in total. A small CLI ships with the package: run `npx dev-log status` to see files and sizes, and `npx dev-log clear` to delete them. It looks in `./.dev-log` in the current directory.

## Limits to know in 1.0.1

- **Masking doesn’t cover `console` calls.** The package advertises automatic masking of passwords, tokens and card numbers. In 1.0.1 it is applied only to metadata from loggers wrapped with `wrapLogger()`. `console.log('login', { password })` and `devLogger` calls are stored as written, so don’t rely on masking to keep real secrets out of `.dev-log/`.
- **The UI listens on all network interfaces, with no auth.** Other machines on your network can open it. On shared networks, set `DEV_LOG_DISABLE=true` or block the port.
- **Some entries appear twice.** With the default `DEV_LOG_CONSOLE=true`, lines printed for `devLogger` and Nest are captured again as `console` entries. Set the source filter to NestJS or Node.js to hide the copies, or set `DEV_LOG_CONSOLE=false` if you don’t need those lines in the terminal.
- **Caller locations are one frame off.** Each entry records a `file:line` caller, but it points at the code that called the function that logged, not at the logging line itself. For errors, the parsed stack trace is accurate. Breadcrumbs also skip the line logged immediately before the error: in the example above, the `inventory service slow` warning is missing.

## When to use something else

dev-log-monitor is a development tool. For production logging, use a structured logger such as [pino](https://getpino.io) or [winston](https://github.com/winstonjs/winston) and send the output to a log aggregation service. If you only want pino’s JSON to be readable in the terminal, `pino-pretty` covers that. To step through code or inspect objects interactively, run `node --inspect` and attach Chrome DevTools. And if you’re after CPU, memory and event loop numbers rather than log lines, [termiwatch](/packages/termiwatch) shows them in the terminal.

## FAQ

### Does dev-log-monitor run in production?

No. With `NODE_ENV=production`, or `DEV_LOG_DISABLE=true`, the auto-import doesn’t start the server or intercept the console. Your logs behave exactly as they would without it.

### Does it change what I see in the terminal?

Not for `console` calls: they are captured and then printed as usual. Entries created through `devLogger` (including Nest’s logger) are printed in dev-log’s own format, with level, context and timing delta.

### Can I use it with winston, pino or bunyan?

Yes. Pass your logger to `wrapLogger(logger, 'winston')` (or `'pino'`, `'bunyan'`) and its output is forwarded to the UI as well. This is also the only path where masking applies in 1.0.1.

### How do I change the port?

Set `DEV_LOG_PORT`, for example `DEV_LOG_PORT=4000 node server.mjs`. If the port is taken, it prints a warning and keeps running without the UI instead of crashing your app.

---

Install it with `npm install dev-log-monitor`. Docs are at [littleboy9.github.io/dev-log-monitor](https://littleboy9.github.io/dev-log-monitor/), and source and issues are on [GitHub](https://github.com/LittleBoy9/dev-log-monitor).
