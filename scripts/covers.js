/**
 * Generates blog cover images into public/blog/covers/:
 *
 *   <slug>.svg      artwork without the title — post cards and the post banner
 *   <slug>-og.svg   1200×630 social card with the title
 *   <slug>-og.png   the same, rasterised; OG images must be PNG (X, LinkedIn,
 *                   Slack, Discord reject SVG)
 *
 * PNGs need `rsvg-convert` and are compressed with `pngquant` (see lib/images.js).
 * Vercel's build image has neither, so the PNGs are committed and only regenerated
 * on machines that do.
 *
 * src/data/covers.json maps each slug to a short content hash of its art SVG and
 * its PNG (null if there is no PNG). The hashes become ?v= cache-busters, because
 * images are cached for 30 days (vercel.json); meta.ts only points og:image at a
 * PNG listed there.
 *
 * Run: `bun run covers` (also part of `bun run sync`).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs'
import { execFileSync } from 'child_process'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { loadPosts } from './lib/posts.js'
import { compressPng, fileHash } from './lib/images.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public/blog/covers')
const W = 1200
const H = 630

// ─── Colour helpers ───────────────────────────────────────────

const hexToRgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t))

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// ─── Motifs: a small illustration of what each package does ───
// Each returns SVG drawn inside a box of width w, height h at the origin.

const bar = (x, y, w, h, fill, rx = h / 2, op = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" opacity="${op}"/>`

function windowFrame(w, h, { dark = true, title = '' } = {}) {
  const bg = dark ? '#0b0f14' : '#ffffff'
  const head = dark ? '#161b22' : '#f1f5f9'
  return (
    `<rect width="${w}" height="${h}" rx="18" fill="${bg}" stroke="rgba(255,255,255,0.12)"/>` +
    `<path d="M18 0 H${w - 18} A18 18 0 0 1 ${w} 18 V44 H0 V18 A18 18 0 0 1 18 0 Z" fill="${head}"/>` +
    `<circle cx="24" cy="22" r="6" fill="#ff5f57"/><circle cx="44" cy="22" r="6" fill="#febc2e"/><circle cx="64" cy="22" r="6" fill="#28c840"/>` +
    (title ? `<text x="${w / 2}" y="27" text-anchor="middle" font-family="Menlo, monospace" font-size="13" fill="${dark ? '#8b949e' : '#64748b'}">${esc(title)}</text>` : '')
  )
}

const motifs = {
  // git-vision: hotspot treemap — bigger, hotter tiles = riskier files
  'git-vision': (w, h, c) => {
    const tiles = [
      [0, 0, 0.5, 0.62, 1], [0.5, 0, 0.3, 0.38, 0.75], [0.8, 0, 0.2, 0.38, 0.45],
      [0.5, 0.38, 0.22, 0.24, 0.55], [0.72, 0.38, 0.28, 0.24, 0.3],
      [0, 0.62, 0.3, 0.38, 0.4], [0.3, 0.62, 0.25, 0.38, 0.25], [0.55, 0.62, 0.45, 0.38, 0.6],
    ]
    return tiles
      .map(([x, y, tw, th, heat]) =>
        `<rect x="${x * w + 4}" y="${y * h + 4}" width="${tw * w - 8}" height="${th * h - 8}" rx="12" fill="${mix('#1e293b', heat > 0.7 ? '#ef4444' : heat > 0.45 ? '#f97316' : c, heat)}"/>`
      )
      .join('') +
      `<text x="${w * 0.04}" y="${h * 0.12}" font-family="Menlo, monospace" font-size="18" font-weight="700" fill="#fff" opacity="0.92">invoice.js</text>`
  },
  // changelog-from-commits: commits on the left become a grouped changelog
  'changelog-from-commits': (w, h, c) => {
    const commit = (y, color, len) =>
      `<circle cx="18" cy="${y}" r="7" fill="${color}"/>` + bar(36, y - 6, len, 12, 'rgba(255,255,255,0.75)')
    const left = [0, 1, 2, 3, 4].map((i) => commit(40 + i * 62, [c, '#7ee787', c, '#ff7b72', '#7ee787'][i], [150, 120, 170, 110, 140][i])).join('')
    const arrow = `<path d="M${w * 0.45} ${h * 0.45} h${w * 0.08}" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.7"/><path d="M${w * 0.53 - 4} ${h * 0.45 - 12} l14 12 -14 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.7"/>`
    const docX = w * 0.6
    const doc =
      `<g transform="translate(${docX},0)"><rect width="${w * 0.4}" height="${h}" rx="16" fill="#ffffff"/>` +
      bar(24, 28, 150, 16, '#0f172a', 4) +
      bar(24, 66, 90, 10, c, 3) + bar(24, 88, 190, 8, '#cbd5e1', 4) + bar(24, 106, 160, 8, '#cbd5e1', 4) +
      bar(24, 140, 90, 10, '#16a34a', 3) + bar(24, 162, 180, 8, '#cbd5e1', 4) + bar(24, 180, 140, 8, '#cbd5e1', 4) +
      bar(24, 214, 110, 10, '#dc2626', 3) + bar(24, 236, 170, 8, '#cbd5e1', 4) + `</g>`
    return `<g>${left}</g>` + arrow + doc
  },
  // termiwatch: a terminal dashboard with sparkline panels
  termiwatch: (w, h, c) => {
    const panel = (x, y, pw, ph, color, pts) =>
      `<rect x="${x}" y="${y}" width="${pw}" height="${ph}" rx="10" fill="none" stroke="rgba(255,255,255,0.18)"/>` +
      bar(x + 14, y + 14, pw * 0.35, 9, color, 4) +
      `<polyline points="${pts.map((p, i) => `${x + 14 + (i * (pw - 28)) / (pts.length - 1)},${y + ph - 16 - p * (ph - 50)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>`
    return (
      windowFrame(w, h, { title: 'termiwatch' }) +
      panel(20, 60, w / 2 - 30, h / 2 - 40, '#56d4dd', [0.2, 0.3, 0.25, 0.5, 0.45, 0.7, 0.6, 0.8]) +
      panel(w / 2 + 10, 60, w / 2 - 30, h / 2 - 40, '#7ee787', [0.6, 0.55, 0.58, 0.5, 0.62, 0.6, 0.65, 0.63]) +
      panel(20, h / 2 + 30, w / 2 - 30, h / 2 - 50, c, [0.1, 0.15, 0.1, 0.9, 0.2, 0.15, 0.12, 0.2]) +
      panel(w / 2 + 10, h / 2 + 30, w / 2 - 30, h / 2 - 50, '#e3b341', [0.3, 0.4, 0.35, 0.45, 0.4, 0.5, 0.48, 0.55])
    )
  },
  // logpaint: coloured level prefixes in a terminal
  logpaint: (w, h) => {
    const rows = [['#56d4dd', 62], ['#7ee787', 100], ['#e3b341', 62], ['#ff7b72', 76], ['#d2a8ff', 76], ['#56d4dd', 62]]
    return (
      windowFrame(w, h, { title: 'node app.js' }) +
      rows.map(([color, pw], i) => bar(28, 72 + i * 44, pw, 18, color, 4) + bar(40 + pw, 72 + i * 44, [210, 160, 240, 190, 150, 220][i], 18, 'rgba(255,255,255,0.55)', 4)).join('')
    )
  },
  // dev-log-monitor: a browser log viewer with level filters and rows
  'dev-log-monitor': (w, h, c) => {
    const levels = ['#38bdf8', '#38bdf8', '#f59e0b', '#38bdf8', '#ef4444', '#38bdf8']
    return (
      windowFrame(w, h, { dark: false, title: 'localhost:3333' }) +
      ['#38bdf8', '#f59e0b', '#ef4444'].map((col, i) => bar(24 + i * 78, 62, 64, 24, col, 12, 0.85)).join('') +
      levels.map((col, i) =>
        `<g transform="translate(24,${104 + i * 40})">` + bar(0, 0, w - 48, 30, i === 4 ? '#fef2f2' : '#f8fafc', 8) + bar(10, 10, 10, 10, col, 5) + bar(32, 10, 70, 10, '#94a3b8', 5) + bar(112, 10, [160, 210, 140, 190, 230, 170][i], 10, '#334155', 5, 0.75) + `</g>`
      ).join('') +
      bar(w - 130, 62, 106, 24, c, 12, 0.9)
    )
  },
  // quickfuzz: a search box with fuzzy-matched results
  quickfuzz: (w, h, c) => {
    const box = `<rect width="${w}" height="64" rx="16" fill="#ffffff"/><circle cx="34" cy="32" r="11" fill="none" stroke="${c}" stroke-width="4"/><path d="M42 40 l9 9" stroke="${c}" stroke-width="4" stroke-linecap="round"/><text x="64" y="41" font-family="Menlo, monospace" font-size="24" fill="#0f172a">opn</text><rect x="114" y="18" width="3" height="28" fill="${c}"/>`
    const result = (y, hits) =>
      `<g transform="translate(0,${y})"><rect width="${w}" height="52" rx="12" fill="rgba(255,255,255,${y === 84 ? 0.95 : 0.14})"/>` +
      hits.map(([x, hw, on]) => bar(20 + x, 18, hw, 16, on ? c : y === 84 ? '#cbd5e1' : 'rgba(255,255,255,0.5)', 4)).join('') + `</g>`
    return box + result(84, [[0, 16, 1], [20, 16, 1], [40, 14, 0], [58, 16, 1], [78, 120, 0]]) + result(148, [[0, 16, 1], [20, 16, 1], [40, 14, 0], [58, 16, 1], [78, 160, 0]]) + result(212, [[0, 120, 0], [124, 60, 0]]) + result(276, [[0, 90, 0], [94, 100, 0]])
  },
  // instaskeleton: a card next to its skeleton
  instaskeleton: (w, h, c) => {
    const card = (x, real) => {
      const fill = (col) => (real ? col : '#e2e8f0')
      return (
        `<g transform="translate(${x},0)"><rect width="${w * 0.46}" height="${h}" rx="18" fill="#ffffff"/>` +
        `<circle cx="56" cy="62" r="30" fill="${fill(c)}"/>` +
        bar(104, 44, 140, 16, fill('#0f172a'), 8) + bar(104, 72, 100, 12, fill('#94a3b8'), 6) +
        bar(26, 120, w * 0.46 - 52, 110, fill('#cbd5e1'), 12) +
        bar(26, 248, w * 0.46 - 80, 12, fill('#64748b'), 6) + bar(26, 270, w * 0.46 - 120, 12, fill('#64748b'), 6) +
        bar(26, h - 58, 110, 36, fill(c), 10) + `</g>`
      )
    }
    return card(0, false) + card(w * 0.54, true)
  },
  // smart-masonry-grid: tiles of different heights packed into columns
  'smart-masonry-grid': (w, h, c) => {
    const cols = [[0.28, 0.42, 0.3], [0.45, 0.25, 0.3], [0.22, 0.38, 0.4]]
    const gap = 12
    const cw = (w - gap * 2) / 3
    const shades = [c, mix(c, '#ffffff', 0.35), mix(c, '#0f172a', 0.3), mix(c, '#ffffff', 0.6)]
    let k = 0
    return cols
      .map((col, ci) => {
        let y = 0
        return col.map((frac) => {
          const th = frac * (h - gap * 2)
          const r = `<rect x="${ci * (cw + gap)}" y="${y}" width="${cw}" height="${th}" rx="14" fill="${shades[k++ % shades.length]}"/>`
          y += th + gap
          return r
        }).join('')
      })
      .join('')
  },
  // rgb-curve: red, green and blue tone curves over a grid
  'rgb-curve': (w, h) => {
    const grid = [1, 2, 3].map((i) => `<path d="M${(w * i) / 4} 0 V${h} M0 ${(h * i) / 4} H${w}" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>`).join('')
    const curve = (color, a, b) => `<path d="M0 ${h} C${w * a} ${h * (1 - b)}, ${w * (1 - b)} ${h * a}, ${w} 0" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`
    const dot = (x, y, color) => `<circle cx="${x}" cy="${y}" r="10" fill="#0b0f14" stroke="${color}" stroke-width="4"/>`
    return (
      `<rect width="${w}" height="${h}" rx="18" fill="#0b0f14"/>` + grid +
      `<path d="M0 ${h} L${w} 0" stroke="rgba(255,255,255,0.25)" stroke-width="2" stroke-dasharray="8 8"/>` +
      curve('#ff5c5c', 0.35, 0.15) + curve('#4ade80', 0.25, 0.3) + curve('#60a5fa', 0.15, 0.45) +
      dot(w * 0.3, h * 0.72, '#ff5c5c') + dot(w * 0.62, h * 0.3, '#60a5fa')
    )
  },
  // motionchart: animated bars, a line and a donut
  motionchart: (w, h, c) => {
    const bars = [0.35, 0.6, 0.45, 0.8, 0.65].map((v, i) => {
      const bw = (w * 0.55) / 5 - 12
      return `<rect x="${i * (bw + 12)}" y="${h - v * h}" width="${bw}" height="${v * h}" rx="10" fill="${mix(c, '#ffffff', i * 0.12)}"/>`
    }).join('')
    const pts = [0.3, 0.5, 0.42, 0.7, 0.62].map((v, i) => `${(i * (w * 0.55 - 40)) / 4 + 20},${h - v * h - 30}`).join(' ')
    const cx = w * 0.82, cy = h * 0.5, r = Math.min(w * 0.15, h * 0.32)
    const arc = (from, to, color) => {
      const a0 = (from * 2 - 0.5) * Math.PI, a1 = (to * 2 - 0.5) * Math.PI
      return `<path d="M${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}" fill="none" stroke="${color}" stroke-width="${r * 0.45}"/>`
    }
    return bars + `<polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>` +
      arc(0, 0.42, c) + arc(0.44, 0.7, '#f472b6') + arc(0.72, 0.98, '#fbbf24')
  },
  // onyxkit: a few UI components
  onyxkit: (w, h, c) =>
    `<rect width="${w}" height="${h}" rx="18" fill="#0f0f11" stroke="rgba(255,255,255,0.1)"/>` +
    bar(28, 28, 180, 18, '#f4f4f5', 6) + bar(28, 58, 260, 12, '#71717a', 6) +
    `<rect x="28" y="92" width="${w - 56}" height="48" rx="10" fill="#18181b" stroke="#3f3f46"/>` + bar(44, 110, 150, 12, '#52525b', 6) +
    `<rect x="28" y="160" width="140" height="46" rx="10" fill="${c}"/>` + bar(56, 178, 84, 10, '#ffffff', 5) +
    `<rect x="184" y="160" width="120" height="46" rx="10" fill="none" stroke="#3f3f46"/>` + bar(212, 178, 64, 10, '#a1a1aa', 5) +
    `<rect x="28" y="230" width="64" height="34" rx="17" fill="${c}"/><circle cx="74" cy="247" r="12" fill="#fff"/>` +
    `<rect x="112" y="234" width="74" height="26" rx="13" fill="${mix(c, '#0f0f11', 0.6)}"/>` + bar(124, 243, 50, 8, mix(c, '#ffffff', 0.4), 4) +
    `<rect x="${w - 210}" y="160" width="182" height="104" rx="12" fill="#18181b" stroke="#3f3f46"/>` +
    bar(w - 190, 180, 90, 10, '#e4e4e7', 5) + bar(w - 190, 202, 140, 8, '#71717a', 4) + bar(w - 190, 220, 120, 8, '#71717a', 4),
  // ghostbug: a page with an error and the captured bug report
  ghostbug: (w, h, c) =>
    windowFrame(w, h, { dark: false, title: 'shop.example.com/checkout' }) +
    bar(28, 70, 200, 16, '#0f172a', 6) + bar(28, 100, 300, 10, '#94a3b8', 5) +
    `<rect x="28" y="130" width="160" height="40" rx="10" fill="${c}"/>` + bar(56, 146, 104, 8, '#ffffff', 4) +
    `<g transform="translate(${w - 300},120)"><rect width="272" height="${h - 150}" rx="14" fill="#0f172a"/>` +
    bar(18, 18, 120, 12, '#ff7b72', 5) +
    [0, 1, 2, 3].map((i) => bar(18, 48 + i * 30, [200, 170, 220, 150][i], 10, ['#56d4dd', '#e3b341', '#56d4dd', '#ff7b72'][i], 5, 0.85)).join('') +
    `</g>` + `<circle cx="${w - 300}" cy="120" r="22" fill="#ef4444"/><text x="${w - 300}" y="128" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="22" fill="#fff">!</text>`,
}

// ─── Layouts ─────────────────────────────────────────────────

function background(color, id) {
  const deep = mix(color, '#0b1020', 0.78)
  const mid = mix(color, '#0b1020', 0.55)
  let grid = ''
  for (let x = 40; x < W; x += 40) grid += `M${x} 0V${H}`
  for (let y = 40; y < H; y += 40) grid += `M0 ${y}H${W}`
  return (
    `<defs><linearGradient id="bg-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset="1" stop-color="${mid}"/></linearGradient>` +
    `<radialGradient id="glow-${id}" cx="0.78" cy="0.3" r="0.6"><stop offset="0" stop-color="${color}" stop-opacity="0.55"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#bg-${id})"/><rect width="${W}" height="${H}" fill="url(#glow-${id})"/>` +
    `<path d="${grid}" stroke="#ffffff" stroke-opacity="0.045" stroke-width="1"/>`
  )
}

function badge(pkg, x, y) {
  return (
    `<g transform="translate(${x},${y})"><rect width="76" height="76" rx="20" fill="#ffffff"/>` +
    `<text x="38" y="49" text-anchor="middle" font-family="Menlo, monospace" font-weight="700" font-size="28" fill="${pkg.color}">${esc(pkg.icon)}</text>` +
    `<text x="96" y="47" font-family="Menlo, monospace" font-size="26" font-weight="700" fill="#ffffff">${esc(pkg.name)}</text></g>`
  )
}

/** Greedy word wrap into at most `maxLines`, shrinking the font until it fits. */
function wrapTitle(title, maxWidth, maxLines) {
  for (let size = 60; size >= 34; size -= 2) {
    const charW = size * 0.54
    const perLine = Math.floor(maxWidth / charW)
    const lines = []
    let line = ''
    for (const word of title.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (next.length > perLine && line) {
        lines.push(line)
        line = word
      } else line = next
    }
    if (line) lines.push(line)
    if (lines.length <= maxLines) return { size, lines }
  }
  return { size: 34, lines: [title] }
}

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>\n`

// Everything sits between y≈110 and y≈520 so the post banner's 12:5 crop
// (y 65–565) keeps the badge, the motif and the URL.
function artCover(pkg, slug) {
  const motif = (motifs[pkg.id] ?? motifs.quickfuzz)(560, 360, pkg.color)
  return svg(
    background(pkg.color, slug) +
    badge(pkg, 80, 120) +
    `<g transform="translate(560,135) rotate(-3 280 180)">${motif}</g>` +
    `<text x="80" y="508" font-family="Menlo, monospace" font-size="20" fill="#ffffff" opacity="0.6">npm.sounakdas.in/blog</text>`
  )
}

function ogCover(pkg, post, slug) {
  const { size, lines } = wrapTitle(post.title, 600, 4)
  const lineH = size * 1.15
  const startY = 210 + Math.max(0, (4 - lines.length) * lineH) / 2
  const text = lines
    .map((l, i) => `<text x="72" y="${startY + i * lineH}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="${size}" fill="#ffffff">${esc(l)}</text>`)
    .join('')
  const motif = (motifs[pkg.id] ?? motifs.quickfuzz)(420, 300, pkg.color)
  return svg(
    background(pkg.color, `${slug}-og`) +
    badge(pkg, 72, 64) +
    text +
    `<g transform="translate(730,180) rotate(-3 210 150)">${motif}</g>` +
    `<text x="72" y="${H - 56}" font-family="Menlo, monospace" font-size="22" fill="#ffffff" opacity="0.65">npm.sounakdas.in/blog</text>`
  )
}

function rasterise(svgPath, pngPath) {
  try {
    execFileSync('rsvg-convert', ['-w', String(W), '-h', String(H), svgPath, '-o', pngPath], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

export function generateCovers() {
  const packages = JSON.parse(readFileSync(join(root, 'src/data/packages.json'), 'utf8'))
  const posts = loadPosts(root)
  mkdirSync(outDir, { recursive: true })

  const manifest = {}
  let rasterised = 0
  let before = 0
  let after = 0
  let compressor = true
  for (const post of posts) {
    const pkg = packages.find((p) => p.id === post.packages[0]) ?? {
      id: 'blog', name: 'npm.sounakdas.in', icon: 'SD', color: '#cb3837',
    }
    const artSvg = join(outDir, `${post.slug}.svg`)
    writeFileSync(artSvg, artCover(pkg, post.slug))
    const ogSvg = join(outDir, `${post.slug}-og.svg`)
    const ogPng = join(outDir, `${post.slug}-og.png`)
    writeFileSync(ogSvg, ogCover(pkg, post, post.slug))
    if (rasterise(ogSvg, ogPng)) {
      rasterised++
      const saved = compressPng(ogPng)
      if (saved) {
        before += saved.before
        after += saved.after
      } else compressor = false
    }
    const hasPng = existsSync(ogPng)
    if (!hasPng) console.warn(`  ! ${post.slug}-og.png missing — run \`bun run covers\` on a machine with rsvg-convert`)
    manifest[post.slug] = { art: fileHash(artSvg), og: hasPng ? fileHash(ogPng) : null }
  }

  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(join(root, 'src/data/covers.json'), JSON.stringify(sorted, null, 2) + '\n')
  const withPng = Object.values(manifest).filter((m) => m.og).length
  console.log(`  → covers            ${posts.length} posts, ${rasterised} PNGs rendered, ${withPng} with og:image`)
  if (rasterised && compressor) {
    console.log(`  → covers            PNGs compressed ${(before / 1024).toFixed(0)} KB → ${(after / 1024).toFixed(0)} KB`)
  } else if (rasterised) {
    console.warn('  ! pngquant not found — cover PNGs left uncompressed (brew install pngquant)')
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) generateCovers()
