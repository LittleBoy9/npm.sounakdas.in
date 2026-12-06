---
title: "How to Add Colored Log Levels to Node.js Console Output"
description: "Get colored [INFO], [WARN] and [ERROR] prefixes, timestamps, custom levels and level filtering in Node.js with one createLogger() call and zero dependencies."
date: 2026-12-04
updated: 2026-12-06
packages: [logpaint]
tags: [logging, nodejs, terminal, typescript]
tldr: "createLogger() gives you log.info, success, warn, error and debug with coloured [LEVEL] prefixes, optional timestamps, custom levels and minLevel filtering, with no dependencies. From 1.1.0, warn and error go to stderr and colours are only added when the output is a terminal."
---

Install logpaint, call `createLogger()` once, and log with `log.info()`, `log.success()`, `log.warn()`, `log.error()` and `log.debug()`. Each line gets a colored, bracketed level prefix like `[WARN]`, and you can add timestamps, your own levels (`log.http()`, `log.db()`) and a minimum level with a few options. There are no runtime dependencies, and it ships ESM, CommonJS and TypeScript types.

This guide covers the basic setup, filtering and runtime level switching, custom levels, and the handful of behaviours worth knowing before you adopt it.

## Why not plain console.log or a full logger?

Plain `console.log` gives every line the same weight, so warnings and errors are easy to miss in a busy terminal. You can paste ANSI escape codes or use a color library, but then you’re writing your own level prefixes, timestamp formatting and “hide debug output unless I ask for it” logic.

Full logging libraries such as pino and winston solve a different problem. They produce structured output, ship logs to files or services, and are built for production. For a CLI tool, a script, or a dev server where the reader is a person looking at a terminal, that is often more than you need.

[logpaint](/packages/logpaint) is the small layer in between: readable, colored, leveled lines on the console, configured in one place.

## What you need

- **Node.js 14 or newer.**
- Works with both `import` and `require()`.

```bash
npm install logpaint
```

## Basic usage

```js
import { createLogger } from 'logpaint'

const log = createLogger()

log.info('Server started on port 3000')
log.success('Database connected')
log.warn('Deprecated API endpoint used')
log.error('Failed to read config file')
log.debug('Cache miss for key', 'user:42')
```

In a terminal it prints:

```terminal title="node app.js"
$ node app.js
[[cyan|[INFO]]] Server started on port 3000
[[green|[SUCCESS]]] Database connected
[[yellow|[WARN]]] Deprecated API endpoint used
[[red|[ERROR]]] Failed to read config file
[[magenta|[DEBUG]]] Cache miss for key user:42
```

The prefix is followed by a single space and is not padded, so messages don’t line up in a column. Multiple arguments are joined with spaces, as in the last line.

With CommonJS, the only difference is the import:

```js
const { createLogger } = require('logpaint')
```

## Add timestamps

Pass `timestamp: true` to prefix every line with the local date and time (to the second), shown in a dimmed color:

```js
const log = createLogger({ timestamp: true })
log.info('Request received')
```

```terminal title="node app.js"
[[dim|2026-12-04 08:29:31]] [[cyan|[INFO]]] Request received
```

## Filter by level, and change it at runtime

Each level has a priority, and `minLevel` hides everything below the one you pick:

| Level     | Color   | Priority |
|-----------|---------|----------|
| `debug`   | magenta | 0        |
| `info`    | cyan    | 1        |
| `success` | green   | 1        |
| `warn`    | yellow  | 2        |
| `error`   | red     | 3        |

`createLogger({ minLevel: 'warn' })` shows only warnings and errors. Because `info` and `success` share priority 1, `minLevel: 'success'` also shows `info`.

`log.setLevel()` changes the threshold on the fly. That makes it easy to switch on debug output in a running server without restarting it. Here a signal flips it:

```js
const { createLogger } = require('logpaint')

const log = createLogger({ timestamp: true, minLevel: 'info' })

let verbose = false
process.on('SIGUSR2', () => {
  verbose = !verbose
  log.setLevel(verbose ? 'debug' : 'info')
  log.info(`debug logging ${verbose ? 'on' : 'off'}`)
})
```

Running that with a timer calling `log.debug()` every 100 ms, then sending `kill -USR2 <pid>` twice, printed only the ticks logged while verbose mode was on:

```terminal title="node server.js  (kill -USR2 sent twice)"
[[dim|2026-12-04 08:35:37]] [[cyan|[INFO]]] debug logging on
[[dim|2026-12-04 08:35:37]] [[magenta|[DEBUG]]] tick 3
[[dim|2026-12-04 08:35:37]] [[magenta|[DEBUG]]] tick 4
[[dim|2026-12-04 08:35:37]] [[cyan|[INFO]]] debug logging off
```

## Add your own log levels

`levels` adds methods alongside the built-in ones. Give each a color name, or an object with `color`, an optional `prefix` and an optional `priority`:

```ts
import { createLogger } from 'logpaint'

export const log = createLogger({
  timestamp: true,
  levels: {
    http: 'brightBlue',                                   // shorthand
    db: { color: 'brightMagenta', prefix: 'DATABASE' },   // custom label
    audit: { color: 'brightYellow', priority: 3 },        // survives minLevel: 'warn'
  },
})

log.http('GET /api/users 200 12ms')
log.db('SELECT * FROM users took 4ms')
log.audit('admin deleted user 42')
```

```terminal title="node app.js"
[[dim|2026-12-04 08:29:31]] [[blue|[HTTP]]] GET /api/users 200 12ms
[[dim|2026-12-04 08:29:31]] [[magenta|[DATABASE]]] SELECT * FROM users took 4ms
[[dim|2026-12-04 08:29:31]] [[yellow|[AUDIT]]] admin deleted user 42
```

Available colors are `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan` and `white`, plus a `bright` variant of each (`brightBlue`, `brightRed` and so on).

Custom levels **default to priority 1**, the same as `info`. If you set `minLevel: 'warn'`, `log.http()` goes quiet too. Give a level an explicit `priority` when it needs to stay visible, as `audit` does above.

In TypeScript, the custom methods are typed. `log.http()` autocompletes, a typo such as `log.htp()` is a compile error, and an unknown color name is rejected. One quirk (still present in 1.1.0): if the same `createLogger` call sets `minLevel` to a **built-in** level and also defines custom `levels`, TypeScript infers the wrong type and reports the custom levels as unknown. It happens in both TypeScript 5.9 and 7.0. Passing the level names explicitly fixes it:

```ts
const log = createLogger<'http' | 'db'>({
  minLevel: 'debug',
  levels: { http: 'brightBlue', db: 'brightMagenta' },
})
```

## Errors go to stderr, and colors only reach a terminal

From version 1.1.0, `debug`, `info` and `success` are written to stdout and `warn` and `error` to stderr, the same split as `console.log` and `console.error`. So `node app.js 2> errors.log` captures only the problems. Custom levels follow their priority: 2 (warn) and above go to stderr, so the `audit` level above does too. Set `stream: 'stdout'` or `stream: 'stderr'` on a level to choose yourself.

Colors are only written when the output is a terminal. Piped into a file, `grep`, CI or a log collector, lines come out as plain text with no escape codes. Each stream is checked on its own, so `node app.js > out.log` gives you a plain file while errors still show in color in your terminal. `FORCE_COLOR=1` turns colors on anyway, `NO_COLOR` turns them off, and the `colors` option (`true`, `false` or `'auto'`) overrides both:

```js
const log = createLogger({ colors: false }) // never color, e.g. for test snapshots
```

```demo stream-split title="stdout, stderr and when colors apply"
From logpaint 1.1.0, debug, info and success are written to stdout and warn and error to stderr, and each stream is colored only if it is a terminal. With `node app.js > out.log` the file gets plain [INFO]/[SUCCESS]/[DEBUG] lines with no escape codes while [WARN] and [ERROR] still appear in color in the terminal; `2> errors.log` captures only the warnings and errors, as plain text.
```

## Things to know before you adopt it

These come from running version 1.1.0 and reading its source:

- **Objects are converted with `String()`.** `log.info('user', { id: 42 })` prints `[INFO] user [object Object]`. Wrap them yourself with `JSON.stringify(obj)` or `util.inspect(obj)`. An `Error` prints as `Error: message` without its stack, so log `err.stack` when you need the trace.
- **Overriding a built-in level resets its priority.** `levels: { error: 'brightRed' }` recolors errors but gives them priority 1, so `minLevel: 'warn'` would hide them. Pass `{ color: 'brightRed', priority: 3 }` to keep the original behaviour.

## When to use something else

- **Production services** that ship logs to files, aggregators or observability tools: use [pino](https://getpino.io) or [winston](https://github.com/winstonjs/winston). Both write structured logs and support transports. Add `pino-pretty` if you also want readable output in development.
- **Library debug output** that users switch on per module: the [debug](https://www.npmjs.com/package/debug) package and its `DEBUG=app:*` namespaces are the long-standing convention.
- **Coloring a single string**: recent Node.js versions include `util.styleText()`, so you may not need a dependency at all.

## FAQ

### How do I log objects with logpaint?

Turn them into strings first. `log.info('payload', JSON.stringify(data))` gives compact one-line output, and `util.inspect(data, { depth: null })` gives Node’s usual pretty form. Passing the object directly prints `[object Object]`.

### Does logpaint write errors to stderr?

Yes, from version 1.1.0: `warn` and `error` go to stderr, everything else to stdout. Earlier versions wrote every level to stdout, so upgrade if `2>` isn’t catching your errors.

### How do I turn colors off?

You usually don’t need to: they’re only added when the output is a terminal. To force it either way, set `NO_COLOR=1` or `FORCE_COLOR=1`, or pass `colors: false` / `colors: true` to `createLogger`.

### Can I change the color or label of a built-in level?

Yes. Define it under `levels` with the same name, for example `levels: { info: { color: 'blue', prefix: 'NOTE' } }`. Include `priority` if you filter by level, because an override without one falls back to priority 1.

### Does it work with TypeScript?

Yes. It ships its own declarations for both the ESM and CommonJS builds, and custom levels become typed methods on the logger. See the `minLevel` note above for the one case that needs an explicit type parameter.

---

Install it with `npm install logpaint`. Docs are at [littleboy9.github.io/logpaint](https://littleboy9.github.io/logpaint/), and source and issues are on [GitHub](https://github.com/LittleBoy9/logpaint).
