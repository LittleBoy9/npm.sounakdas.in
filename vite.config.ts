import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { parsePost } from './scripts/lib/posts.js'
import { renderMarkdown } from './scripts/lib/markdown.js'

/**
 * Compiles src/content/blog/*.md at build time (scripts/lib/markdown.js), so no
 * markdown parser or highlighter ships to the browser. Each post is exposed as two modules:
 *   `post.md?meta` → front matter only (small; loaded eagerly for lists and SEO)
 *   `post.md`      → `{ html, headings }` (code-split; loaded per post page)
 * Used by both the client and SSR builds, so prerendered and client output match.
 */
function blogPosts(): Plugin {
  let isBuild = false

  return {
    name: 'blog-posts',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build'
    },
    async transform(source, id) {
      const [file, query = ''] = id.split('?')
      if (!file.endsWith('.md')) return null

      const { body, ...meta } = parsePost(source, file)

      if (query === 'meta') {
        return { code: `export default ${JSON.stringify(meta)}`, map: null }
      }

      // Drafts are filtered out of every route, but their body chunk would still be
      // emitted — so in production builds, never ship a draft's text.
      if (meta.draft && isBuild) {
        return { code: `export default ${JSON.stringify({ html: '', headings: [], faq: [] })}`, map: null }
      }

      const { html, headings, faq } = await renderMarkdown(body)
      return { code: `export default ${JSON.stringify({ html, headings, faq })}`, map: null }
    },
  }
}

export default defineConfig({
  plugins: [blogPosts(), react()],
})
