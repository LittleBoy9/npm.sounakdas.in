import { Link, useParams } from 'react-router-dom'
import { Seo } from '../components/Seo'
import { NotFoundPage } from './NotFoundPage'
import { findPost, formatDate } from '../blog/posts'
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

  if (!post) return <NotFoundPage />

  const related = packages.filter((pkg) => post.packages.includes(pkg.id))

  return (
    <>
      <Seo meta={buildPostMeta(post, packages, site)} />
      <main className="blog-page">
        <article className="blog-post">
          <Link to="/blog" className="blog-back-link">
            ← All posts
          </Link>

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

          {post.headings.length > 2 && (
            <nav className="blog-toc" aria-label="On this page">
              <span className="blog-toc-label">On this page</span>
              <ol>
                {post.headings.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`}>{h.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <div className="blog-prose" dangerouslySetInnerHTML={{ __html: post.html }} />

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
