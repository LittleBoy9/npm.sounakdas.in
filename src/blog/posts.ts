import type { Post, PostBody } from '../types'

// Both globs are compiled by the blog-posts plugin in vite.config.ts.
// Metadata is small and needed everywhere (lists, package pages, SEO), so it is eager.
const metas = import.meta.glob<Post>('../content/blog/*.md', {
  query: '?meta',
  import: 'default',
  eager: true,
})

// Bodies are code-split: each post's HTML is its own chunk, fetched only on its page.
const bodyLoaders = import.meta.glob<PostBody>('../content/blog/*.md', { import: 'default' })
const bodies = new Map<string, PostBody>()

const bodyPath = (slug: string) => `../content/blog/${slug}.md`

/** Published posts, newest first. */
export const posts: Post[] = Object.values(metas)
  .filter((post) => !post.draft)
  .sort((a, b) => b.date.localeCompare(a.date))

export function findPost(slug: string | undefined): Post | undefined {
  return posts.find((post) => post.slug === slug)
}

export function postsForPackage(packageId: string): Post[] {
  return posts.filter((post) => post.packages.includes(packageId))
}

/** The post's body if it has been loaded (always, during prerendering). */
export function getPostBody(slug: string): PostBody | undefined {
  return bodies.get(slug)
}

/** Fetches a post's body chunk. Resolves immediately if it is already loaded. */
export async function loadPostBody(slug: string): Promise<void> {
  if (bodies.has(slug)) return
  const load = bodyLoaders[bodyPath(slug)]
  if (load) bodies.set(slug, await load())
}

/** Used by entry-server.tsx, which needs every body synchronously for renderToString. */
export function registerPostBodies(modules: Record<string, PostBody>) {
  for (const [path, body] of Object.entries(modules)) {
    bodies.set(path.slice(path.lastIndexOf('/') + 1, -'.md'.length), body)
  }
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}
