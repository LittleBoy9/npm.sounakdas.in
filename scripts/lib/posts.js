import { readdirSync, readFileSync } from 'fs'
import { basename, join } from 'path'

/**
 * Shared by the Vite markdown plugin (vite.config.ts) and the sync script, so the
 * blog pages, sitemap, and llms.txt are all built from the same parsed posts.
 *
 * Front matter is a deliberately tiny YAML subset — `key: value` lines, where a
 * value is a bare string, a "quoted string", or a [comma, separated, list].
 * Anything fancier should fail loudly rather than parse into something surprising.
 */

const REQUIRED = ['title', 'description', 'date']
const DATE = /^\d{4}-\d{2}-\d{2}$/
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function parseValue(raw) {
  const value = raw.trim()
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map((item) => parseValue(item))
      .filter(Boolean)
  }
  if (value.startsWith('"') && value.endsWith('"')) return JSON.parse(value)
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1)
  return value
}

export function parseFrontmatter(source, file) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) throw new Error(`${file}: missing --- front matter block`)

  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const colon = line.indexOf(':')
    if (colon === -1) throw new Error(`${file}: cannot parse front matter line "${line}"`)
    data[line.slice(0, colon).trim()] = parseValue(line.slice(colon + 1))
  }

  return { data, body: match[2] }
}

/** Parses one post file and validates its front matter. Returns metadata + raw markdown body. */
export function parsePost(source, file) {
  const slug = basename(file, '.md')
  if (!SLUG.test(slug)) throw new Error(`${file}: file name must be a lowercase-kebab-case slug`)

  const { data, body } = parseFrontmatter(source, file)

  for (const key of REQUIRED) {
    if (typeof data[key] !== 'string' || !data[key]) {
      throw new Error(`${file}: front matter "${key}" is required`)
    }
  }
  for (const key of ['date', 'updated']) {
    if (data[key] !== undefined && !DATE.test(data[key])) {
      throw new Error(`${file}: "${key}" must be YYYY-MM-DD`)
    }
  }

  const words = body.split(/\s+/).filter(Boolean).length

  return {
    slug,
    title: data.title,
    description: data.description,
    date: data.date,
    updated: data.updated ?? data.date,
    packages: Array.isArray(data.packages) ? data.packages : [],
    tags: Array.isArray(data.tags) ? data.tags : [],
    readingMinutes: Math.max(1, Math.round(words / 220)),
    wordCount: words,
    // Optional one- or two-sentence answer shown in a box at the top of the post
    tldr: typeof data.tldr === 'string' && data.tldr ? data.tldr : undefined,
    draft: data.draft === 'true',
    body,
  }
}

/** Every post in src/content/blog, newest first. Drafts (`draft: true`) are excluded. */
export function loadPosts(root) {
  const dir = join(root, 'src/content/blog')
  let files
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.md'))
  } catch {
    return []
  }

  return files
    .map((f) => parsePost(readFileSync(join(dir, f), 'utf8'), f))
    .filter((post) => !post.draft)
    .sort((a, b) => b.date.localeCompare(a.date))
}
