export interface Package {
  id: string
  name: string
  description: string
  version: string
  weeklyDownloads: number
  totalDownloads: number
  license: string
  tags: string[]
  npm: string
  github: string
  homepage?: string
  publishedAt: string
  color: string
  icon: string
}

/** A blog post, compiled from src/content/blog/<slug>.md by the plugin in vite.config.ts. */
export interface Post {
  slug: string
  title: string
  description: string
  /** YYYY-MM-DD */
  date: string
  /** YYYY-MM-DD — equals `date` unless front matter sets `updated` */
  updated: string
  /** Package ids (from packages.json) this post is about */
  packages: string[]
  tags: string[]
  readingMinutes: number
  draft: boolean
  html: string
  /** h2 headings, for the table of contents */
  headings: { id: string; text: string }[]
}

export interface SiteData {
  author: {
    name: string
    github: string
    website: string
    npm: string
    tagline: string
  }
  meta: {
    title: string
    description: string
    verifiedAt: string
  }
}
