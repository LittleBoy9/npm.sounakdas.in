import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Seo } from '../components/Seo'
import { NotFoundPage } from './NotFoundPage'
import { coverArtUrl, findPost, formatDate, getPostBody, loadPostBody } from '../blog/posts'
import { enhancePost } from '../blog/enhance'
import { ReadingProgress } from '../components/ReadingProgress'
import { buildPostMeta } from '../seo/meta'
import type { Package, SiteData } from '../types'
import './BlogPage.css'

interface BlogPostPageProps {
  packages: Package[]
  site: SiteData
}

export function BlogPostPage({ packages, site }: BlogPostPageProps) {
  const { slug } = useParams<{ slug: string }>()
  const post = findPost(slug)
  const [, bodyLoaded] = useState(0)
  const articleRef = useRef<HTMLElement>(null)
  const proseRef = useRef<HTMLDivElement>(null)

  // On a direct visit, main.tsx loads the body before the first render. On
  // client-side navigation, fetch it here and re-render once it arrives.
  useEffect(() => {
    if (!post || getPostBody(post.slug)) return
    let active = true
    loadPostBody(post.slug).then(() => active && bodyLoaded((n) => n + 1))
    return () => {
      active = false
    }
  }, [post])

  const body = post ? getPostBody(post.slug) : undefined

  // Copy buttons, terminal animations and live demos, on top of the static HTML.
  useEffect(() => {
    if (!body || !proseRef.current) return
    return enhancePost(proseRef.current)
  }, [body])

  if (!post) return <NotFoundPage />

  const related = packages.filter((pkg) => post.packages.includes(pkg.id))

  return (
    <>
      <Seo meta={buildPostMeta(post, packages, site, body)} />
      <ReadingProgress target={articleRef} />
      <main className="blog-page">
        <article className="blog-post" ref={articleRef}>
          <Link to="/blog" className="blog-back-link">
            ← All posts
          </Link>

          <div className="blog-post-cover">
            <img src={coverArtUrl(post.slug)} alt="" width={1200} height={630} decoding="async" />
          </div>

          <header className="blog-post-header">
            <h1 className="blog-post-title">{post.title}</h1>
            <p className="blog-post-lead">{post.description}</p>
            <div className="blog-post-meta">
              <span>{site.author.name}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={post.date}>{formatDate(post.date)}</time>
              {post.updated !== post.date && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Updated <time dateTime={post.updated}>{formatDate(post.updated)}</time>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{post.readingMinutes} min read</span>
            </div>
          </header>

          {post.tldr && (
            <aside className="blog-tldr" aria-label="In short">
              <span className="blog-tldr-label">In short</span>
              <p>{post.tldr}</p>
            </aside>
          )}

          {body && body.headings.length > 2 && (
            <nav className="blog-toc" aria-label="On this page">
              <span className="blog-toc-label">On this page</span>
              <ol>
                {body.headings.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`}>{h.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {body ? (
            <div ref={proseRef} className="blog-prose" dangerouslySetInnerHTML={{ __html: body.html }} />
          ) : (
            <div className="blog-prose blog-prose-loading" aria-busy="true" />
          )}

          {related.length > 0 && (
            <aside className="blog-related" aria-label="Packages in this post">
              {related.map((pkg) => (
                <Link
                  key={pkg.id}
                  to={`/packages/${pkg.id}`}
                  className="blog-related-card"
                  style={{ '--pkg-color': pkg.color } as React.CSSProperties}
                >
                  <span className="blog-related-icon">{pkg.icon}</span>
                  <span className="blog-related-body">
                    <span className="blog-related-name">{pkg.name}</span>
                    <span className="blog-related-desc">{pkg.description}</span>
                  </span>
                  <span className="blog-related-arrow" aria-hidden="true">→</span>
                </Link>
              ))}
            </aside>
          )}
        </article>
      </main>
    </>
  )
}
