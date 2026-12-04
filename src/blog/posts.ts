import type { Post } from '../types'

// Each .md file is compiled to a Post by the blog-posts plugin in vite.config.ts.
const modules = import.meta.glob<Post>('../content/blog/*.md', { eager: true, import: 'default' })

/** Published posts, newest first. */
export const posts: Post[] = Object.values(modules)
  .filter((post) => !post.draft)
  .sort((a, b) => b.date.localeCompare(a.date))

export function findPost(slug: string | undefined): Post | undefined {
  return posts.find((post) => post.slug === slug)
}

export function postsForPackage(packageId: string): Post[] {
  return posts.filter((post) => post.packages.includes(packageId))
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}
