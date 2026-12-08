import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'fs'
import { execFileSync } from 'child_process'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { loadPosts } from './lib/posts.js'
import { generateCovers } from './covers.js'
import { compressPng } from './lib/images.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * npm's downloads API sits behind Cloudflare and starts returning 429 well before
 * a full sync finishes if every request is fired at once. Retry those with a
 * widening backoff; anything else fails fast.
 */
async function fetchJson(url, attempt = 0) {
  const res = await fetch(url)

  if (res.status === 429 && attempt < 4) {
    await sleep(500 * 2 ** attempt)
    return fetchJson(url, attempt + 1)
  }

  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Returns null instead of throwing, so one dead endpoint can't sink the others. */
async function fetchJsonOrNull(url) {
  try {
    return await fetchJson(url)
  } catch {
    return null
  }
}

async function syncPackage(pkg) {
  const today = new Date().toISOString().split('T')[0]

  // Fetched independently on purpose. The downloads API has no record of a
  // package for roughly a day after it is first published, so a brand-new
  // package 404s there while its registry entry is already live — bundling
  // these into one Promise.all would throw away the good registry data too.
  const [weekly, total, registry] = await Promise.all([
    fetchJsonOrNull(`https://api.npmjs.org/downloads/point/last-week/${pkg.name}`),
    fetchJsonOrNull(`https://api.npmjs.org/downloads/point/2010-01-01:${today}/${pkg.name}`),
    fetchJsonOrNull(`https://registry.npmjs.org/${pkg.name}`),
  ])

  if (!registry) {
    console.warn(`  ✗ ${pkg.name.padEnd(24)} registry unreachable — keeping existing data`)
    return pkg
  }

  const latestVersion = registry['dist-tags']?.latest ?? pkg.version
  const publishedAt = registry.time?.[latestVersion]?.split('T')[0] ?? pkg.publishedAt

  const updated = {
    ...pkg,
    version: latestVersion,
    weeklyDownloads: weekly?.downloads ?? pkg.weeklyDownloads,
    totalDownloads: total?.downloads ?? pkg.totalDownloads,
    publishedAt,
  }

  const noStats = weekly === null || total === null
  const badge = noStats
    ? '  (no download stats yet)'
    : updated.weeklyDownloads !== pkg.weeklyDownloads
      ? ' *'
      : ''

  console.log(`  ${noStats ? '~' : '✓'} ${pkg.name.padEnd(24)} v${updated.version.padEnd(16)} ${updated.weeklyDownloads} weekly / ${updated.totalDownloads} total${badge}`)
  return updated
}

const SITE_URL = 'https://npm.sounakdas.in'

/**
 * Rebuilt from packages.json on every sync so it can never drift from the set of
 * pages the prerender step actually emits. Package `lastmod` uses the package's
 * own publish date rather than today's — a sitemap where every URL claims to have
 * changed today is a spam signal, not a freshness one.
 */
function buildSitemap(packages, posts, today) {
  const url = (loc, lastmod, priority, changefreq) =>
    `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n` +
    `    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`

  const entries = [
    url(`${SITE_URL}/`, today, '1.0', 'weekly'),
    ...packages.map((pkg) =>
      url(`${SITE_URL}/packages/${pkg.id}`, pkg.publishedAt, '0.8', 'monthly')
    ),
    ...(posts.length
      ? [
          url(`${SITE_URL}/blog`, posts[0].updated, '0.7', 'weekly'),
          ...posts.map((post) =>
            url(`${SITE_URL}/blog/${post.slug}`, post.updated, '0.7', 'monthly')
          ),
        ]
      : []),
  ]

  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${entries.join('\n')}\n</urlset>\n`
}

/**
 * https://llmstxt.org/ — a plain-text summary for answer engines that never
 * execute JavaScript. Cheap to emit and kept exact by regenerating it here.
 */
function buildLlmsTxt(packages, posts, site, today) {
  const lines = [
    `# npm.sounakdas.in`,
    ``,
    `> Open source npm packages by ${site.author.name} — CLI tools, React libraries,`,
    `> Node.js utilities, and TypeScript packages. All MIT licensed.`,
    ``,
    `Author: ${site.author.name}`,
    `npm profile: ${site.author.npm}`,
    `GitHub: ${site.author.github}`,
    `Portfolio: ${site.author.website}`,
    `Package data verified: ${today}`,
    ``,
    `## Packages (${packages.length})`,
    ``,
  ]

  for (const pkg of packages) {
    lines.push(
      `- [${pkg.name}](${SITE_URL}/packages/${pkg.id}): ${pkg.description} ` +
        `Version ${pkg.version}, ${pkg.license} licensed, ` +
        `${pkg.weeklyDownloads} weekly / ${pkg.totalDownloads} total downloads. ` +
        `Install with \`npm install ${pkg.name}\`. ` +
        `Tags: ${pkg.tags.join(', ')}.${pkg.github ? ` Source: ${pkg.github}` : ''}`
    )
  }

  if (posts.length) {
    lines.push(``, `## Blog (${posts.length})`, ``)
    for (const post of posts) {
      lines.push(
        `- [${post.title}](${SITE_URL}/blog/${post.slug}): ${post.tldr ?? post.description} ` +
          `Published ${post.date}${post.updated !== post.date ? `, updated ${post.updated}` : ''}.`
      )
    }
  }

  lines.push(
    ``,
    `## Optional`,
    ``,
    `- [Full text of every blog post](${SITE_URL}/llms-full.txt)`,
    `- [Blog RSS feed](${SITE_URL}/blog/rss.xml)`,
    `- [npm profile](${site.author.npm})`,
    ``
  )
  return lines.join('\n')
}

/**
 * Every post's full text as Markdown, for answer engines that read llms.txt and
 * follow its links. Terminal colour markers are stripped and each ```demo block
 * becomes its caption, so it reads like the article does without JavaScript.
 */
function buildLlmsFull(posts, site) {
  const clean = (body) =>
    body
      .replace(/```demo [^\n]*\n([\s\S]*?)```/g, (m, caption) => `> ${caption.trim()}\n`)
      .replace(/```terminal[^\n]*\n/g, '```text\n')
      .replace(/\[\[[a-z]+\|(.*?)\]\](?!\])/g, '$1')
      .replace(/^> \[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\n/gm, '')
      .trim()

  const parts = [
    `# npm.sounakdas.in blog — full text`,
    ``,
    `> Guides for the open source npm packages by ${site.author.name}. Each post below is the complete article.`,
    ``,
  ]
  for (const post of posts) {
    parts.push(
      `---`,
      ``,
      `# ${post.title}`,
      ``,
      `URL: ${SITE_URL}/blog/${post.slug}`,
      `Published: ${post.date}${post.updated !== post.date ? ` · Updated: ${post.updated}` : ''}`,
      `Packages: ${post.packages.join(', ')}`,
      ``,
      ...(post.tldr ? [`**In short:** ${post.tldr}`, ``] : []),
      clean(post.body),
      ``
    )
  }
  return parts.join('\n')
}

const xmlEsc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** RSS 2.0 feed of the blog, newest first. */
function buildRss(posts, site) {
  const items = posts
    .map((post) => {
      const url = `${SITE_URL}/blog/${post.slug}`
      return [
        `    <item>`,
        `      <title>${xmlEsc(post.title)}</title>`,
        `      <link>${url}</link>`,
        `      <guid isPermaLink="true">${url}</guid>`,
        `      <pubDate>${new Date(`${post.date}T00:00:00Z`).toUTCString()}</pubDate>`,
        `      <description>${xmlEsc(post.tldr ?? post.description)}</description>`,
        ...post.tags.map((t) => `      <category>${xmlEsc(t)}</category>`),
        ...(existsSync(join(root, `public/blog/covers/${post.slug}-og.png`))
          ? [`      <enclosure url="${SITE_URL}/blog/covers/${post.slug}-og.png" type="image/png" length="${statSync(join(root, `public/blog/covers/${post.slug}-og.png`)).size}" />`]
          : []),
        `    </item>`,
      ].join('\n')
    })
    .join('\n')
  const updated = posts.reduce((max, p) => (p.updated > max ? p.updated : max), posts[0]?.updated ?? '')
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n` +
    `    <title>npm.sounakdas.in blog</title>\n` +
    `    <link>${SITE_URL}/blog</link>\n` +
    `    <atom:link href="${SITE_URL}/blog/rss.xml" rel="self" type="application/rss+xml" />\n` +
    `    <description>Guides for the open source npm packages by ${xmlEsc(site.author.name)}.</description>\n` +
    `    <language>en-us</language>\n` +
    (updated ? `    <lastBuildDate>${new Date(`${updated}T00:00:00Z`).toUTCString()}</lastBuildDate>\n` : '') +
    `${items}\n  </channel>\n</rss>\n`
  )
}

/**
 * The social card bakes the package count into the artwork. Vercel's build image
 * has no SVG rasteriser, so the PNG is committed and only regenerated on machines
 * that have rsvg-convert — the count in the SVG is always corrected either way.
 */
function syncOgImage(count) {
  const svgPath = join(root, 'public/og.svg')
  const pngPath = join(root, 'public/og.png')

  const svg = readFileSync(svgPath, 'utf8')
  const updated = svg.replace(
    /(<text[^>]*id="pkg-count"[^>]*>)[^<]*(<\/text>)/,
    `$1${count}$2`
  )

  if (updated !== svg) writeFileSync(svgPath, updated)

  if (!existsSync(pngPath)) {
    console.warn(`  ! og.png missing — regenerate with: rsvg-convert -w 1200 -h 630 public/og.svg -o public/og.png`)
    return
  }

  try {
    execFileSync('rsvg-convert', ['-w', '1200', '-h', '630', svgPath, '-o', pngPath], {
      stdio: 'ignore',
    })
    const saved = compressPng(pngPath)
    const size = saved ? `, ${(saved.after / 1024).toFixed(0)} KB` : ' — pngquant not found, left uncompressed'
    console.log(`  → og.png            regenerated (${count} packages${size})`)
  } catch {
    console.log(`  → og.png            kept (no rsvg-convert on this machine)`)
  }
}

async function main() {
  const packagesPath = join(root, 'src/data/packages.json')
  const sitePath = join(root, 'src/data/site.json')
  const sitemapPath = join(root, 'public/sitemap.xml')

  const packages = JSON.parse(readFileSync(packagesPath, 'utf8'))
  const site = JSON.parse(readFileSync(sitePath, 'utf8'))

  console.log(`\nSyncing ${packages.length} packages from npm registry...\n`)

  // Sequential by package (its three requests still go in parallel). Fanning all
  // of them out at once reliably trips npm's rate limiter, which used to show up
  // as packages silently keeping stale download counts.
  const updated = []
  for (const pkg of packages) {
    updated.push(await syncPackage(pkg))
  }
  const today = new Date().toISOString().split('T')[0]

  writeFileSync(packagesPath, JSON.stringify(updated, null, 2) + '\n')

  site.meta.verifiedAt = today
  writeFileSync(sitePath, JSON.stringify(site, null, 2) + '\n')

  const posts = loadPosts(root)
  const sitemapCount = updated.length + 1 + (posts.length ? posts.length + 1 : 0)

  writeFileSync(sitemapPath, buildSitemap(updated, posts, today))
  console.log(`  → sitemap.xml       ${sitemapCount} URLs`)

  writeFileSync(join(root, 'public/llms.txt'), buildLlmsTxt(updated, posts, site, today))
  console.log(`  → llms.txt          ${updated.length} packages, ${posts.length} posts`)

  writeFileSync(join(root, 'public/llms-full.txt'), buildLlmsFull(posts, site))
  console.log(`  → llms-full.txt     ${posts.length} posts`)

  syncOgImage(updated.length)
  // Before the feed: RSS enclosures carry each cover PNG's byte size.
  generateCovers()

  mkdirSync(join(root, 'public/blog'), { recursive: true })
  writeFileSync(join(root, 'public/blog/rss.xml'), buildRss(posts, site))
  console.log(`  → blog/rss.xml      ${posts.length} items`)

  console.log(`\nDone. verifiedAt → ${today}\n`)
}

main().catch(e => { console.error('\n', e.message); process.exit(1) })
