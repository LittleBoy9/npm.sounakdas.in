import { Seo } from '../components/Seo'
import { PostCard } from '../components/PostCard'
import { posts } from '../blog/posts'
import { buildBlogIndexMeta } from '../seo/meta'
import type { SiteData } from '../types'
import './BlogPage.css'

interface BlogIndexPageProps {
  site: SiteData
}

export function BlogIndexPage({ site }: BlogIndexPageProps) {
  return (
    <>
      <Seo meta={buildBlogIndexMeta(posts, site)} />
      <main className="blog-page">
        <div className="blog-index-inner">
          <header className="blog-index-header">
            <span className="blog-eyebrow">Blog</span>
            <h1 className="blog-index-title">Guides for my npm packages</h1>
            <p className="blog-index-lead">
              Tutorials, deep dives, and the reasoning behind each package — how to use them,
              how they work, and when to reach for something else.
            </p>
          </header>

          {posts.length === 0 ? (
            <p className="blog-empty">The first post is on its way.</p>
          ) : (
            <div className="blog-index-list">
              {posts.map((post) => (
                <PostCard key={post.slug} post={post} layout="row" />
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  )
}
