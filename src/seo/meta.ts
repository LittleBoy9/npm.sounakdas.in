import type { Package, Post, SiteData } from '../types'
import { faqs } from '../data/faqs'

export const SITE_URL = 'https://npm.sounakdas.in'
export const OG_IMAGE = `${SITE_URL}/og.png`

const HOME_TITLE = 'Sounak Das · npm Packages & Developer Tools'
const HOME_DESCRIPTION =
  'Open source npm packages by Sounak Das — CLI tools, React libraries, Node.js utilities, and TypeScript packages. MIT licensed, zero-dependency.'

export interface PageMeta {
  title: string
  description: string
  canonical: string
  ogType: string
  imageAlt: string
  robots: string
  jsonLd: Record<string, unknown>
}

function personNode(site: SiteData) {
  return {
    '@type': 'Person',
    '@id': `${SITE_URL}/#person`,
    name: site.author.name,
    url: site.author.website,
    sameAs: [site.author.github, site.author.npm, site.author.website],
    knowsAbout: [
      'JavaScript',
      'TypeScript',
      'React',
      'Node.js',
      'Open Source Software',
      'npm',
    ],
  }
}

function packageNode(pkg: Package, canonical: string) {
  return {
    '@type': 'SoftwareSourceCode',
    '@id': canonical,
    name: pkg.name,
    description: pkg.description,
    url: canonical,
    codeRepository: pkg.github,
    version: pkg.version,
    datePublished: pkg.publishedAt,
    license: 'https://opensource.org/licenses/MIT',
    programmingLanguage: { '@type': 'ComputerLanguage', name: 'TypeScript' },
    runtimePlatform: 'Node.js',
    author: { '@id': `${SITE_URL}/#person` },
    keywords: pkg.tags.join(', '),
    installUrl: pkg.npm,
    interactionStatistic: [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/DownloadAction',
        userInteractionCount: pkg.totalDownloads,
        description: 'Total npm downloads',
      },
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/DownloadAction',
        userInteractionCount: pkg.weeklyDownloads,
        description: 'Weekly npm downloads',
      },
    ],
    ...(pkg.homepage ? { sameAs: pkg.homepage } : {}),
  }
}

export function buildHomeMeta(packages: Package[], site: SiteData): PageMeta {
  return {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    canonical: `${SITE_URL}/`,
    ogType: 'website',
    imageAlt: 'npm.sounakdas.in — Open source packages by Sounak Das',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': `${SITE_URL}/#website`,
          url: `${SITE_URL}/`,
          name: 'npm.sounakdas.in',
          description: HOME_DESCRIPTION,
          author: { '@id': `${SITE_URL}/#person` },
          publisher: { '@id': `${SITE_URL}/#person` },
          inLanguage: 'en-US',
        },
        personNode(site),
        {
          '@type': 'CollectionPage',
          '@id': `${SITE_URL}/#webpage`,
          url: `${SITE_URL}/`,
          name: HOME_TITLE,
          description: HOME_DESCRIPTION,
          isPartOf: { '@id': `${SITE_URL}/#website` },
          about: { '@id': `${SITE_URL}/#person` },
          mainEntity: { '@id': `${SITE_URL}/#packages` },
        },
        {
          '@type': 'ItemList',
          '@id': `${SITE_URL}/#packages`,
          name: 'npm packages by Sounak Das',
          description:
            'Open source JavaScript and TypeScript packages published by Sounak Das on npm.',
          numberOfItems: packages.length,
          itemListOrder: 'https://schema.org/ItemListUnordered',
          itemListElement: packages.map((pkg, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            item: packageNode(pkg, `${SITE_URL}/packages/${pkg.id}`),
          })),
        },
        {
          '@type': 'FAQPage',
          '@id': `${SITE_URL}/#faq`,
          mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        },
      ],
    },
  }
}

export function buildPackageMeta(pkg: Package, site: SiteData): PageMeta {
  const canonical = `${SITE_URL}/packages/${pkg.id}`
  return {
    title: `${pkg.name} — npm package by ${site.author.name}`,
    description: pkg.description,
    canonical,
    ogType: 'article',
    imageAlt: `${pkg.name} — npm package by ${site.author.name}`,
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        packageNode(pkg, canonical),
        personNode(site),
        {
          '@type': 'BreadcrumbList',
          '@id': `${canonical}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Packages', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: pkg.name, item: canonical },
          ],
        },
      ],
    },
  }
}

const BLOG_TITLE = 'Blog · npm packages by Sounak Das'
const BLOG_DESCRIPTION =
  'Tutorials, guides, and deep dives on the open source npm packages by Sounak Das — how to use them, how they work, and why they were built.'

function postSummaryNode(post: Post, site: SiteData) {
  const url = `${SITE_URL}/blog/${post.slug}`
  return {
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    url,
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated,
    author: { '@id': `${SITE_URL}/#person`, name: site.author.name },
  }
}

export function buildBlogIndexMeta(posts: Post[], site: SiteData): PageMeta {
  const url = `${SITE_URL}/blog`
  return {
    title: BLOG_TITLE,
    description: BLOG_DESCRIPTION,
    canonical: url,
    ogType: 'website',
    imageAlt: 'npm.sounakdas.in blog — guides for open source npm packages',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Blog',
          '@id': `${url}#blog`,
          url,
          name: BLOG_TITLE,
          description: BLOG_DESCRIPTION,
          inLanguage: 'en-US',
          author: { '@id': `${SITE_URL}/#person` },
          publisher: { '@id': `${SITE_URL}/#person` },
          isPartOf: { '@id': `${SITE_URL}/#website` },
          blogPost: posts.map((post) => postSummaryNode(post, site)),
        },
        personNode(site),
        {
          '@type': 'BreadcrumbList',
          '@id': `${url}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Packages', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: url },
          ],
        },
      ],
    },
  }
}

export function buildPostMeta(post: Post, packages: Package[], site: SiteData): PageMeta {
  const url = `${SITE_URL}/blog/${post.slug}`
  const related = packages.filter((pkg) => post.packages.includes(pkg.id))

  return {
    title: `${post.title} · ${site.author.name}`,
    description: post.description,
    canonical: url,
    ogType: 'article',
    imageAlt: post.title,
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          ...postSummaryNode(post, site),
          mainEntityOfPage: url,
          image: OG_IMAGE,
          inLanguage: 'en-US',
          keywords: post.tags.join(', '),
          timeRequired: `PT${post.readingMinutes}M`,
          publisher: { '@id': `${SITE_URL}/#person` },
          isPartOf: { '@id': `${SITE_URL}/blog#blog` },
          about: related.map((pkg) => ({ '@id': `${SITE_URL}/packages/${pkg.id}` })),
        },
        ...related.map((pkg) => packageNode(pkg, `${SITE_URL}/packages/${pkg.id}`)),
        personNode(site),
        {
          '@type': 'BreadcrumbList',
          '@id': `${url}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Packages', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
            { '@type': 'ListItem', position: 3, name: post.title, item: url },
          ],
        },
      ],
    },
  }
}

export function buildNotFoundMeta(): PageMeta {
  return {
    title: 'Page not found · npm.sounakdas.in',
    description: 'The page you are looking for does not exist.',
    canonical: `${SITE_URL}/`,
    ogType: 'website',
    imageAlt: 'npm.sounakdas.in — Open source packages by Sounak Das',
    robots: 'noindex, follow',
    jsonLd: { '@context': 'https://schema.org', '@graph': [] },
  }
}
