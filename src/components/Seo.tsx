import { useEffect } from 'react'
import { OG_IMAGE } from '../seo/meta'
import type { PageMeta } from '../seo/meta'

interface SeoProps {
  /** Built by one of the builders in src/seo/meta.ts — the same object the prerender step uses. */
  meta: PageMeta
}

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/**
 * Keeps the head in sync during client-side navigation. The first paint of every
 * route is already correct thanks to the prerender step (scripts/prerender.js),
 * which serializes this same PageMeta into static HTML — so this only matters
 * once React Router takes over.
 */
function apply(meta: PageMeta) {
  document.title = meta.title

  setMeta('meta[name="description"]', 'name', 'description', meta.description)
  setMeta('meta[name="robots"]', 'name', 'robots', meta.robots)
  setLink('canonical', meta.canonical)

  setMeta('meta[property="og:type"]', 'property', 'og:type', meta.ogType)
  setMeta('meta[property="og:url"]', 'property', 'og:url', meta.canonical)
  setMeta('meta[property="og:title"]', 'property', 'og:title', meta.title)
  setMeta('meta[property="og:description"]', 'property', 'og:description', meta.description)
  setMeta('meta[property="og:image"]', 'property', 'og:image', meta.image ?? OG_IMAGE)
  setMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', meta.imageAlt)

  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title)
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description)
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', meta.image ?? OG_IMAGE)
  setMeta('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', meta.imageAlt)

  // article:* tags only exist on blog posts; drop stale ones when navigating away.
  document.head.querySelectorAll('meta[property^="article:"]').forEach((el) => el.remove())
  if (meta.article) {
    const add = (property: string, content: string) => {
      const el = document.createElement('meta')
      el.setAttribute('property', property)
      el.setAttribute('content', content)
      document.head.appendChild(el)
    }
    add('article:published_time', meta.article.publishedTime)
    add('article:modified_time', meta.article.modifiedTime)
    add('article:author', meta.article.author)
    if (meta.article.section) add('article:section', meta.article.section)
    meta.article.tags.forEach((tag) => add('article:tag', tag))
  }

  const script = document.createElement('script')
  script.type = 'application/ld+json'
  script.id = 'structured-data'
  script.textContent = JSON.stringify(meta.jsonLd)

  document.getElementById('structured-data')?.remove()
  document.head.appendChild(script)
}

export function Seo({ meta }: SeoProps) {
  // Keyed on the whole object: a post's FAQ structured data arrives with its body,
  // after the first render on client-side navigation.
  const key = JSON.stringify(meta)
  useEffect(() => {
    apply(meta)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return null
}
