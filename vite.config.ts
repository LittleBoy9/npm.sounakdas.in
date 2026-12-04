import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { Marked } from 'marked'
import { parsePost } from './scripts/lib/posts.js'

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;|&#\d+;/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

/**
 * Compiles src/content/blog/*.md into `{ ...frontMatter, html, headings }` modules at
 * build time, so no markdown parser ships to the browser. Used by both the client
 * and SSR builds, so prerendered and client-rendered posts are identical.
 */
function blogPosts(): Plugin {
  return {
    name: 'blog-posts',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('.md')) return null

      const { body, ...meta } = parsePost(source, id)
      const headings: { id: string; text: string }[] = []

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
        },
      })

      const html = marked.parse(body, { async: false })
      return { code: `export default ${JSON.stringify({ ...meta, html, headings })}`, map: null }
    },
  }
}

export default defineConfig({
  plugins: [blogPosts(), react()],
})
