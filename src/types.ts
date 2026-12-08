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
  /** Omit while the repository is private, so the site never links to a 404. */
  github?: string
  homepage?: string
  publishedAt: string
  color: string
  icon: string
}

/** Blog post metadata, from the front matter of src/content/blog/<slug>.md (see vite.config.ts). */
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
  wordCount: number
  draft: boolean
  /** Short answer shown in the "In short" box at the top of the post */
  tldr?: string
}

/** A post's rendered content — code-split from its metadata, loaded per post page. */
export interface PostBody {
  html: string
  /** h2 headings, for the table of contents */
  headings: { id: string; text: string }[]
  /** Question/answer pairs from the post's "## FAQ" section, for FAQPage structured data */
  faq: { question: string; answer: string }[]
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
