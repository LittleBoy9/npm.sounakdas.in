import { useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { enhancePost } from '../blog/enhance'
import './BlogPage.css'

/**
 * Development only (registered in App.tsx behind import.meta.env.DEV, so it is
 * tree-shaken from production and never prerendered): renders one demo at
 * /__demo/<name> inside the same frame and article styles a post uses, so a
 * demo can be built and checked without editing a post.
 */
export function DemoPlayground() {
  const { name = '' } = useParams<{ name: string }>()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current) return
    return enhancePost(ref.current)
  }, [name])

  return (
    <main className="blog-page">
      <article className="blog-post">
        <h1 className="blog-post-title" style={{ fontSize: '1.4rem' }}>Demo: {name}</h1>
        <div
          ref={ref}
          key={name}
          className="blog-prose"
          dangerouslySetInnerHTML={{
            __html:
              `<p>Text before the demo, to check spacing.</p>` +
              `<figure class="post-demo" data-demo="${name.replace(/[^a-z0-9-]/g, '')}">` +
              `<div class="post-demo-label">Interactive example</div>` +
              `<div class="post-demo-stage"><p class="post-demo-fallback">Loading ${name}…</p></div>` +
              `<figcaption>Caption text goes here.</figcaption></figure>` +
              `<p>Text after the demo.</p>`,
          }}
        />
      </article>
    </main>
  )
}
