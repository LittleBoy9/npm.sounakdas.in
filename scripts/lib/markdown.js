import { Marked } from 'marked'
import { createHighlighter } from 'shiki'

/**
 * Markdown → HTML for blog posts, at build time (used by the blog-posts plugin in
 * vite.config.ts). Nothing here ships to the browser.
 *
 * Besides standard GFM it renders:
 *   - code blocks highlighted with Shiki, inside a header with a language label
 *     and a copy button (wired up by src/blog/enhance.ts)
 *   - callouts:  > [!NOTE] / [!TIP] / [!WARNING] / [!IMPORTANT] / [!CAUTION]
 *   - ```terminal [title="…"]  — an animated terminal. Lines starting with "$ " are
 *     commands; everything else is output. [[cyan|text]] colours a span.
 *   - ```demo <name> [title="…"] — a live demo or animated diagram, mounted in the
 *     browser from src/blog/demos/<name>.tsx. The block body is its caption.
 * Every one of these is fully readable in the prerendered HTML, without JavaScript.
 */

const THEME = 'github-dark-default'
const LANGS = ['bash', 'js', 'ts', 'tsx', 'jsx', 'json', 'yaml', 'css', 'html', 'markdown']
const ALIASES = {
  sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash',
  javascript: 'js', mjs: 'js', cjs: 'js', typescript: 'ts',
  yml: 'yaml', md: 'markdown', text: 'text', txt: 'text', plaintext: 'text', '': 'text',
}
const LABELS = {
  bash: 'Shell', js: 'JavaScript', ts: 'TypeScript', tsx: 'TSX', jsx: 'JSX', json: 'JSON',
  yaml: 'YAML', css: 'CSS', html: 'HTML', markdown: 'Markdown', text: 'Output',
}
const CALLOUTS = { NOTE: 'Note', TIP: 'Tip', WARNING: 'Watch out', IMPORTANT: 'Important', CAUTION: 'Caution' }
const TERMINAL_COLORS = new Set(['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'gray', 'bold', 'dim'])

let highlighter
function getHighlighter() {
  highlighter ??= createHighlighter({ themes: [THEME], langs: LANGS })
  return highlighter
}

export function slugify(text) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;|&#\d+;/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** `terminal title="x y"` → { kind: 'terminal', arg: undefined, title: 'x y' } */
function parseInfo(info = '') {
  const [kind = '', ...rest] = info.trim().split(/\s+/)
  const restStr = rest.join(' ')
  const title = restStr.match(/title="([^"]*)"/)?.[1]
  const arg = restStr.replace(/title="[^"]*"/, '').trim() || undefined
  return { kind: kind.toLowerCase(), arg, title }
}

function renderCode(hl, text, lang) {
  const resolved = ALIASES[lang] ?? (LANGS.includes(lang) ? lang : 'text')
  const html = hl
    .codeToHtml(text, { lang: resolved, theme: THEME })
    // The block's own CSS sets the background; keep Shiki's token colours.
    .replace(/(<pre[^>]*?) style="[^"]*"/, '$1')
  const label = LABELS[resolved] ?? resolved
  return (
    `<div class="code-block" data-lang="${resolved}">` +
    `<div class="code-block-head"><span class="code-block-lang">${label}</span>` +
    `<button type="button" class="code-copy" aria-label="Copy code">Copy</button></div>` +
    `${html}</div>\n`
  )
}

function renderTerminal(text, title) {
  const lines = text.replace(/\n$/, '').split('\n')
  const body = lines
    .map((line, i) => {
      if (line.startsWith('$ ')) {
        const cmd = line.slice(2)
        return (
          `<span class="t-line t-cmd" style="--i:${i}"><span class="t-prompt" aria-hidden="true">$</span> ` +
          `<span class="t-typed" style="--chars:${cmd.length}">${escapeHtml(cmd)}</span></span>`
        )
      }
      const colored = escapeHtml(line).replace(/\[\[([a-z]+)\|(.*?)\]\](?!\])/g, (m, color, inner) =>
        TERMINAL_COLORS.has(color) ? `<span class="t-${color}">${inner}</span>` : inner
      )
      return `<span class="t-line t-out" style="--i:${i}">${colored || ' '}</span>`
    })
    // No newlines between lines: each .t-line is display:block, and inside <pre>
    // a newline text node between blocks would render as an extra blank row.
    .join('')
  const commands = lines.filter((l) => l.startsWith('$ ')).map((l) => l.slice(2))
  return (
    `<figure class="terminal" data-terminal>` +
    `<div class="terminal-head"><span class="terminal-dots" aria-hidden="true"><i></i><i></i><i></i></span>` +
    `<span class="terminal-title">${escapeHtml(title || 'Terminal')}</span>` +
    `<span class="terminal-actions">` +
    `<button type="button" class="terminal-replay" hidden>Replay</button>` +
    (commands.length
      ? `<button type="button" class="code-copy" data-copy="${escapeHtml(commands.join('\n'))}" aria-label="Copy commands">Copy</button>`
      : '') +
    `</span></div><pre class="terminal-body">${body}</pre></figure>\n`
  )
}

function renderDemo(marked, name, caption, title) {
  if (!name || !/^[a-z0-9-]+$/.test(name)) {
    throw new Error(`demo block needs a lowercase-kebab-case name, got "${name}"`)
  }
  const captionHtml = caption.trim() ? marked.parseInline(caption.trim()) : ''
  const label = title ? escapeHtml(title) : 'Interactive example'
  return (
    `<figure class="post-demo" data-demo="${name}">` +
    `<div class="post-demo-label">${label}</div>` +
    `<div class="post-demo-stage"><p class="post-demo-fallback">${captionHtml || label}</p></div>` +
    (captionHtml ? `<figcaption>${captionHtml}</figcaption>` : '') +
    `</figure>\n`
  )
}

/** Render a post body. Returns the HTML and its h2 headings (for the table of contents). */
export async function renderMarkdown(body) {
  const hl = await getHighlighter()
  const headings = []

  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens)
        const anchor = slugify(text)
        if (depth === 2) headings.push({ id: anchor, text: inner.replace(/<[^>]+>/g, '') })
        return `<h${depth} id="${anchor}"><a class="heading-anchor" href="#${anchor}">${inner}</a></h${depth}>\n`
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens)
        const external = /^https?:\/\//.test(href)
        const attrs = [
          `href="${href}"`,
          title ? `title="${title}"` : '',
          external ? 'target="_blank" rel="noopener noreferrer"' : '',
        ].filter(Boolean)
        return `<a ${attrs.join(' ')}>${inner}</a>`
      },
      code({ text, lang }) {
        const info = parseInfo(lang)
        if (info.kind === 'terminal') return renderTerminal(text, info.title)
        if (info.kind === 'demo') return renderDemo(marked, info.arg, text, info.title)
        return renderCode(hl, text, info.kind)
      },
      blockquote({ tokens }) {
        const inner = this.parser.parse(tokens)
        const m = inner.match(/^<p>\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*/)
        if (!m) return `<blockquote>${inner}</blockquote>\n`
        const type = m[1]
        const rest = inner.slice(m[0].length)
        const content = rest.startsWith('</p>') ? rest.slice(4) : `<p>${rest}`
        return (
          `<aside class="callout callout-${type.toLowerCase()}" role="note">` +
          `<div class="callout-title">${CALLOUTS[type]}</div>${content}</aside>\n`
        )
      },
    },
  })

  const html = marked.parse(body, { async: false })
  return { html, headings, faq: extractFaq(marked, body) }
}

/** Markdown → plain text (for structured data), via the inline renderer. */
function toPlainText(marked, markdown) {
  return marked
    .parseInline(markdown)
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The question/answer pairs under a post's `## FAQ` heading: each `###` heading
 * is a question, and the paragraphs/lists after it (up to the next heading) are
 * its answer. Feeds the post's FAQPage structured data in src/seo/meta.ts.
 */
export function extractFaq(marked, body) {
  const tokens = marked.lexer(body)
  const faq = []
  let inFaq = false
  let current = null

  for (const token of tokens) {
    if (token.type === 'heading' && token.depth <= 2) {
      inFaq = token.depth === 2 && /^(faq|frequently asked questions)$/i.test(token.text.trim())
      current = null
      continue
    }
    if (!inFaq) continue
    if (token.type === 'heading' && token.depth === 3) {
      current = { question: toPlainText(marked, token.text), answer: '' }
      faq.push(current)
      continue
    }
    if (!current) continue
    if (token.type === 'paragraph') {
      current.answer += (current.answer ? ' ' : '') + toPlainText(marked, token.text)
    } else if (token.type === 'list') {
      const items = token.items.map((item) => toPlainText(marked, item.text))
      current.answer += (current.answer ? ' ' : '') + items.join('; ')
    } else if (token.type === 'hr') {
      inFaq = false
    }
  }

  return faq.filter((f) => f.question && f.answer)
}
