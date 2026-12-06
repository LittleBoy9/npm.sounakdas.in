import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import packagesData from './data/packages.json'
import siteData from './data/site.json'
import type { Package, PostBody, SiteData } from './types'
import {
  buildBlogIndexMeta,
  buildHomeMeta,
  buildNotFoundMeta,
  buildPackageMeta,
  buildPostMeta,
} from './seo/meta'
import { posts, findPost, getPostBody, postsForPackage, registerPostBodies } from './blog/posts'
import { renderHead } from './seo/head'

// renderToString is synchronous, so every post body must be available up front.
registerPostBodies(
  import.meta.glob<PostBody>('./content/blog/*.md', { import: 'default', eager: true })
)

const packages = packagesData as Package[]
const site = siteData as SiteData

export interface Route {
  /** URL path the app should render. */
  url: string
  /** Path of the HTML file to emit, relative to the output dir. */
  out: string
}

export function routes(): Route[] {
  return [
    { url: '/', out: 'index.html' },
    ...packages.map((pkg) => ({
      url: `/packages/${pkg.id}`,
      out: `packages/${pkg.id}/index.html`,
    })),
    { url: '/blog', out: 'blog/index.html' },
    ...posts.map((post) => ({
      url: `/blog/${post.slug}`,
      out: `blog/${post.slug}/index.html`,
    })),
    { url: '/__not-found__', out: '404.html' },
  ]
}

export function render(url: string): { body: string; head: string } {
  const body = renderToString(
    <StrictMode>
      <MemoryRouter initialEntries={[url]}>
        <App />
      </MemoryRouter>
    </StrictMode>
  )

  return { body, head: renderHead(metaFor(url)) }
}

function metaFor(url: string) {
  if (url === '/') return buildHomeMeta(packages, site)
  if (url === '/blog') return buildBlogIndexMeta(posts, site)

  if (url.startsWith('/packages/')) {
    const pkg = packages.find((p) => p.id === url.slice('/packages/'.length))
    if (pkg) return buildPackageMeta(pkg, site, postsForPackage(pkg.id))
  }

  if (url.startsWith('/blog/')) {
    const post = findPost(url.slice('/blog/'.length))
    if (post) return buildPostMeta(post, packages, site, getPostBody(post.slug))
  }

  return buildNotFoundMeta()
}
