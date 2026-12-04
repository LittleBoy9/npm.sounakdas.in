import { Link } from 'react-router-dom'
import { formatDate } from '../blog/posts'
import type { Post } from '../types'
import './PostCard.css'

interface PostCardProps {
  post: Post
  /** h2 on the blog index, h3 where the card sits under a section heading */
  headingLevel?: 'h2' | 'h3'
}

export function PostCard({ post, headingLevel = 'h2' }: PostCardProps) {
  const Heading = headingLevel

  return (
    <article className="post-card">
      <div className="post-card-meta">
        <time dateTime={post.date}>{formatDate(post.date)}</time>
        <span aria-hidden="true">·</span>
        <span>{post.readingMinutes} min read</span>
      </div>
      <Heading className="post-card-title">
        <Link to={`/blog/${post.slug}`} className="post-card-link">
          {post.title}
        </Link>
      </Heading>
      <p className="post-card-description">{post.description}</p>
      {post.packages.length > 0 && (
        <div className="post-card-packages">
          {post.packages.map((id) => (
            <span key={id} className="post-card-package">{id}</span>
          ))}
        </div>
      )}
    </article>
  )
}
