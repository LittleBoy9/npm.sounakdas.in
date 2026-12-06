import { execFileSync } from 'child_process'
import { createHash } from 'crypto'
import { readFileSync, statSync } from 'fs'

/**
 * Compresses a PNG in place with pngquant (palette quantisation with dithering —
 * typically 60–75% smaller for these flat, gradient-backed cards, with no visible
 * change). Like rsvg-convert, pngquant is a local tool (`brew install pngquant`);
 * where it's missing (e.g. Vercel's build image) the PNG is left as it is, which
 * is fine because the committed PNGs were already compressed when generated.
 *
 * Returns { before, after } in bytes, or null if pngquant isn't available.
 */
export function compressPng(path) {
  const before = statSync(path).size
  try {
    execFileSync(
      'pngquant',
      ['--quality=70-95', '--speed=1', '--strip', '--skip-if-larger', '--force', '--output', path, path],
      { stdio: 'ignore' }
    )
  } catch (err) {
    // ENOENT: not installed. Exit 98/99: already smaller than pngquant could make it,
    // or the quality floor couldn't be met — keep the original either way.
    if (err.code === 'ENOENT') return null
  }
  return { before, after: statSync(path).size }
}

/** Short content hash, used as a ?v= cache-buster on long-cached image URLs. */
export function fileHash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 8)
}
