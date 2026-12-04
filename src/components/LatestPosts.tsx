import { Link } from 'react-router-dom'
import { posts } from '../blog/posts'
import { PostCard } from './PostCard'
import './LatestPosts.css'

const LIMIT = 3

/** Home-page teaser for the blog. Renders nothing until the first post exists. */
export function LatestPosts() {
  if (posts.length === 0) return null

  return (
    <section className="latest-posts" aria-labelledby="latest-posts-title">
      <div className="latest-posts-header">
        <h2 id="latest-posts-title" className="latest-posts-title">From the blog</h2>
        <Link to="/blog" className="latest-posts-all">
          All posts →
        </Link>
      </div>
      <div className="latest-posts-grid">
        {posts.slice(0, LIMIT).map((post) => (
          <PostCard key={post.slug} post={post} headingLevel="h3" />
        ))}
      </div>
    </section>
  )
}
