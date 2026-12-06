/**
 * Builds src/blog/demos/onyxkit-playground.tailwind.css: the CSS that the
 * onyxkit blog demo (src/blog/demos/onyxkit-playground.tsx) needs, generated once
 * and committed. The site doesn't use Tailwind and must not; this keeps it that
 * way while letting a demo render real onyxkit components, which are styled by
 * Tailwind utility classes.
 *
 * What it does:
 *   1. Works out which onyxkit modules the demo imports (named imports from
 *      'onyxkit' → the component files that export them → their relative-import
 *      graph), so Tailwind scans only those, not all 72 components.
 *   2. Runs the Tailwind CSS 3 CLI via `npx -y tailwindcss@3` (not a project
 *      dependency) with onyxkit's preset, preflight off, and
 *      `important: '.onyx-demo.onyx-demo'`, so every utility only matches inside an
 *      element with class "onyx-demo". The class is doubled on purpose: it lifts
 *      utilities to specificity (0,3,0) so they beat the article's own element
 *      rules (e.g. `.blog-prose .post-demo-stage p`, which is (0,2,1)).
 *   3. Scopes the rest under .onyx-demo too, so nothing can reach the site:
 *        - Tailwind's base layer (only the `--tw-*` variable defaults, since
 *          preflight is off; transforms/rings/shadows break without them)
 *        - Tailwind's keyframes, renamed with an `onyx-demo-` prefix
 *        - onyxkit's token stylesheet (onyxkit/styles, with its @imports inlined):
 *          `:root` → `.onyx-demo`, `[data-theme="light"]` → `.onyx-demo[data-theme="light"]`
 *          (and a descendant form), every other selector → `.onyx-demo <selector>`.
 *          Its global reduced-motion `*` rule is scoped the same way.
 *   4. Adds a small hand-written reset (the parts of Tailwind's preflight the
 *      components rely on: solid zero-width borders, inherited fonts on form
 *      controls, transparent buttons, no heading/paragraph margins), scoped and
 *      kept below utility specificity.
 *
 * Dialog renders into a portal on <body>; the demo passes `classNames={{ base:
 * 'onyx-demo' }}` so the portal root carries the scope class as well.
 *
 * Run: `node scripts/onyx-demo-css.mjs` — needs network the first time (npx).
 * Rerun after upgrading onyxkit or using new components in the demo.
 */
import { execFileSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join, relative, resolve } from 'path'
import { fileURLToPath } from 'url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const demoFile = join(root, 'src/blog/demos/onyxkit-playground.tsx')
const outFile = join(root, 'src/blog/demos/onyxkit-playground.tailwind.css')
const onyxDir = join(root, 'node_modules/onyxkit')
const SCOPE = '.onyx-demo'
const IMPORTANT = `${SCOPE}${SCOPE}`
const TAILWIND = 'tailwindcss@3'

if (!existsSync(onyxDir)) throw new Error('onyxkit is not installed (node_modules/onyxkit missing)')
const onyxVersion = JSON.parse(readFileSync(join(onyxDir, 'package.json'), 'utf8')).version

// ─── 1. Content: the onyxkit modules the demo actually uses ───────────

function onyxkitContentFiles() {
  const source = readFileSync(demoFile, 'utf8')
  const names = new Set()
  for (const m of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]onyxkit['"]/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]
      if (name) names.add(name)
    }
  }
  if (names.size === 0) throw new Error('No named imports from "onyxkit" found in the demo')

  // Map each export name to the component module that exports it.
  const componentsDir = join(onyxDir, 'dist/esm/components')
  const entries = new Set()
  const unresolved = new Set(names)
  for (const dir of readdirSync(componentsDir)) {
    for (const file of readdirSync(join(componentsDir, dir))) {
      if (!file.endsWith('.js')) continue
      const path = join(componentsDir, dir, file)
      const exported = readFileSync(path, 'utf8').match(/export\s*\{([^}]*)\}/)
      if (!exported) continue
      const list = exported[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop())
      for (const name of names) {
        if (list.includes(name)) {
          entries.add(path)
          unresolved.delete(name)
        }
      }
    }
  }
  if (unresolved.size) throw new Error(`Couldn't find onyxkit modules exporting: ${[...unresolved].join(', ')}`)

  // Follow relative imports (styles files, shared utils, sub-components).
  const seen = new Set()
  const walk = (file) => {
    if (seen.has(file) || !existsSync(file)) return
    seen.add(file)
    const code = readFileSync(file, 'utf8')
    for (const m of code.matchAll(/from\s*['"](\.{1,2}\/[^'"]+)['"]/g)) walk(resolve(dirname(file), m[1]))
  }
  entries.forEach(walk)
  return { names: [...names], files: [...seen].filter((f) => !f.includes('/node_modules/onyxkit/dist/esm/node_modules/')) }
}

// ─── A tiny CSS block walker for scoping selectors ──────────────────

/**
 * Rewrites every style rule's selector list with `mapSelector`. Handles nested
 * at-rules (@media, @layer, @container, @supports, @starting-style); leaves
 * @keyframes bodies and @font-face alone; passes comments through. Enough for
 * the small, well-formed stylesheets it is fed here, not a general CSS parser.
 */
function scopeCss(css, mapSelector) {
  let out = ''
  let i = 0
  const n = css.length

  const readUntilBrace = () => {
    let j = i
    let depth = 0
    while (j < n) {
      const ch = css[j]
      if (ch === '/' && css[j + 1] === '*') {
        j = css.indexOf('*/', j + 2) + 2
        continue
      }
      if (ch === '"' || ch === "'") {
        j = css.indexOf(ch, j + 1) + 1
        continue
      }
      if (ch === '(' || ch === '[') depth++
      else if (ch === ')' || ch === ']') depth--
      else if (depth === 0 && (ch === '{' || ch === ';' || ch === '}')) break
      j++
    }
    return j
  }

  const copyBlock = () => {
    // css[i] === '{' — copy through the matching '}'
    let depth = 0
    const start = i
    while (i < n) {
      const ch = css[i]
      if (ch === '/' && css[i + 1] === '*') { i = css.indexOf('*/', i + 2) + 2; continue }
      if (ch === '"' || ch === "'") { i = css.indexOf(ch, i + 1) + 1; continue }
      if (ch === '{') depth++
      else if (ch === '}') { depth--; if (depth === 0) { i++; break } }
      i++
    }
    return css.slice(start, i)
  }

  const walk = (stopAtClose) => {
    while (i < n) {
      // whitespace and comments
      const ws = css.slice(i).match(/^(\s+|\/\*[\s\S]*?\*\/)/)
      if (ws) { out += ws[0]; i += ws[0].length; continue }
      if (css[i] === '}') {
        if (stopAtClose) { out += '}'; i++; return }
        throw new Error('Unbalanced } in CSS')
      }
      const end = readUntilBrace()
      const prelude = css.slice(i, end).trim()
      const term = css[end]
      if (term === ';' || term === undefined) {
        // at-rule statement (@import handled earlier, @layer a, b;) or stray declaration
        out += css.slice(i, end + 1)
        i = end + 1
        continue
      }
      if (term === '}') throw new Error(`Unexpected } after "${prelude}"`)
      // term === '{'
      i = end
      if (prelude.startsWith('@')) {
        const name = prelude.slice(1).split(/[\s(]/)[0].toLowerCase()
        if (['keyframes', '-webkit-keyframes', 'font-face', 'property', 'page'].includes(name)) {
          out += prelude + ' ' + copyBlock()
        } else {
          out += prelude + ' {'
          i++
          walk(true)
        }
      } else {
        out += splitSelectors(prelude).map(mapSelector).join(',\n') + ' '
        out += copyBlock()
      }
    }
  }

  walk(false)
  return out
}

/** Split a selector list on top-level commas. */
function splitSelectors(list) {
  const parts = []
  let depth = 0
  let cur = ''
  for (const ch of list) {
    if (ch === '(' || ch === '[') depth++
    if (ch === ')' || ch === ']') depth--
    if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

/** Scope one selector under SCOPE (see the header for the rules). */
function scopeSelector(sel) {
  if (sel === SCOPE || sel.startsWith(`${SCOPE} `) || sel.startsWith(`${SCOPE}.`) || sel.startsWith(`${SCOPE}[`) || sel.startsWith(`${SCOPE}:`)) return sel
  if (sel === ':root' || sel === 'html' || sel === ':host') return SCOPE
  if (sel.startsWith(':root')) return `${SCOPE}${sel.slice(':root'.length)}`
  // A theme attribute selector applies to the wrapper itself or to an element inside it.
  if (/^\[data-theme[^\]]*\]$/.test(sel)) return `${SCOPE}${sel}, ${SCOPE} ${sel}`
  return `${SCOPE} ${sel}`
}

// ─── onyxkit's token stylesheet, @imports inlined ────────────────────

function inlineImports(file, seen = new Set()) {
  if (seen.has(file)) return ''
  seen.add(file)
  return readFileSync(file, 'utf8').replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, spec) =>
    inlineImports(resolve(dirname(file), spec), seen)
  )
}

// ─── 4. Scoped reset (subset of Tailwind's preflight) ───────────────

// Specificity (0,2,x): above the article's element rules like `.blog-prose h3`
// (0,1,1), below the utilities (0,3,0), so component classes always win.
// (Pseudo-elements can't go inside :where(), so those rules are spelled out.)
const R = `${SCOPE}${SCOPE}`
const reset = `
${R} *, ${R} ::before, ${R} ::after {
  box-sizing: border-box;
  border-width: 0;
  border-style: solid;
  border-color: var(--onyx-border, currentColor);
}
${R} {
  line-height: 1.5;
  -webkit-tap-highlight-color: transparent;
}
${R} :where(h1, h2, h3, h4, h5, h6, p, figure, blockquote, dl, dd) {
  margin: 0;
  font-size: inherit;
  font-weight: inherit;
  letter-spacing: inherit;
}
${R} :where(ol, ul) { list-style: none; margin: 0; padding: 0; }
${R} :where(button, input, optgroup, select, textarea) {
  font-family: inherit;
  font-feature-settings: inherit;
  font-size: 100%;
  font-weight: inherit;
  line-height: inherit;
  letter-spacing: inherit;
  color: inherit;
  margin: 0;
  padding: 0;
}
${R} :where(button, [type='button'], [type='reset'], [type='submit']) {
  -webkit-appearance: button;
  background-color: transparent;
  background-image: none;
  cursor: pointer;
}
${R} input::placeholder, ${R} textarea::placeholder { opacity: 1; color: var(--onyx-text-placeholder); }
${R} :where(:disabled) { cursor: default; }
${R} :where(svg, img) { display: block; vertical-align: middle; }
${R} :where([hidden]:not([hidden='until-found'])) { display: none; }
`

// ─── 2. Run Tailwind ───────────────────────────────────────────────

const { names, files } = onyxkitContentFiles()
const tmp = mkdtempSync(join(tmpdir(), 'onyx-demo-css-'))
try {
  const config = join(tmp, 'tailwind.config.cjs')
  const input = join(tmp, 'input.css')
  const output = join(tmp, 'output.css')
  writeFileSync(
    config,
    `module.exports = ${JSON.stringify(
      {
        content: [...files, demoFile],
        corePlugins: { preflight: false },
        important: IMPORTANT,
        // Matched by words in comments/copy, not used by any component.
        blocklist: ['container', '!container'],
      },
      null,
      2
    ).replace(/^\{/, `{\n  presets: [require(${JSON.stringify(join(onyxDir, 'tailwind-preset.cjs'))})],`)}\n`
  )
  writeFileSync(input, '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n')
  execFileSync('npx', ['-y', TAILWIND, '-c', config, '-i', input, '-o', output], {
    cwd: tmp,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  const tailwindVersion = execFileSync('npx', ['-y', TAILWIND, '--help'], { cwd: tmp, encoding: 'utf8' })
    .match(/tailwindcss v([\d.]+)/)?.[1] ?? '3'

  let tw = readFileSync(output, 'utf8').replace(/\/\*! tailwindcss[^*]*\*\/\s*/, '')

  // Keyframe names are global: prefix Tailwind's (spin, ping, pulse, bounce…).
  const keyframes = [...tw.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])
  for (const name of keyframes) {
    tw = tw
      .replace(new RegExp(`@keyframes\\s+${name}\\b`, 'g'), `@keyframes onyx-demo-${name}`)
      .replace(new RegExp(`(animation(?:-name)?\\s*:\\s*)${name}\\b`, 'g'), `$1onyx-demo-${name}`)
  }

  const tokens = scopeCss(inlineImports(join(onyxDir, 'dist/styles/index.css')), scopeSelector)
  const utilities = scopeCss(tw, scopeSelector)

  // Safety net: every style rule must be scoped.
  const leaks = []
  scopeCss(tokens + utilities + reset, (sel) => {
    if (!sel.startsWith(SCOPE)) leaks.push(sel)
    return sel
  })
  if (leaks.length) throw new Error(`Unscoped selectors in output:\n  ${leaks.join('\n  ')}`)

  const header = `/*
 * GENERATED by scripts/onyx-demo-css.mjs — do not edit by hand.
 * Regenerate: node scripts/onyx-demo-css.mjs
 *
 * Tailwind CSS v${tailwindVersion} output + onyxkit ${onyxVersion} tokens for the onyxkit blog demo,
 * every rule scoped under .onyx-demo so nothing applies outside the demo.
 * Components scanned: ${names.join(', ')}
 * Files scanned: ${files.length} onyxkit modules + ${relative(root, demoFile)}
 */
`
  const css =
    header +
    '\n/* ── onyxkit/styles (tokens, light theme, reduced motion, component extras) ── */\n' +
    tokens.trim() +
    '\n\n/* ── Scoped reset (subset of Tailwind preflight) ── */\n' +
    reset.trim() +
    '\n\n/* ── Tailwind base (variable defaults), components, utilities ── */\n' +
    utilities.trim() +
    '\n'
  writeFileSync(outFile, css)
  console.log(`Wrote ${relative(root, outFile)} (${(css.length / 1024).toFixed(1)} KB, ${files.length} onyxkit modules scanned)`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
