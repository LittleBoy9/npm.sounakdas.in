import { Link } from 'react-router-dom'
import { coverArtUrl, formatDate } from '../blog/posts'
import type { Post } from '../types'
import './PostCard.css'

interface PostCardProps {
  post: Post
  /** h2 on the blog index, h3 where the card sits under a section heading */
  headingLevel?: 'h2' | 'h3'
  /** 'row' puts the cover beside the text (blog index); 'stacked' above it (grids) */
  layout?: 'stacked' | 'row'
}

export function PostCard({ post, headingLevel = 'h2', layout = 'stacked' }: PostCardProps) {
  const Heading = headingLevel

  return (
    <article className={`post-card post-card-${layout}`}>
      <div className="post-card-cover">
        <img src={coverArtUrl(post.slug)} alt="" width={1200} height={630} loading="lazy" decoding="async" />
      </div>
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
