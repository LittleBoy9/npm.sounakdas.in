---
title: "How to Build a Responsive Masonry Layout in React (and Virtualize It for Large Lists)"
description: "Lay out cards and photos of different heights in a Pinterest-style masonry grid in React, add infinite scroll, and virtualize it for thousands of items."
date: 2026-12-04
updated: 2026-12-08
packages: [smart-masonry-grid]
tags: [react, masonry, layout, virtualization, infinite-scroll]
tldr: "Wrap your items in <Masonry> from smart-masonry-grid/react: it measures each item and places it in the shortest column, with responsive column counts and infinite scroll through onReachEnd. Use <VirtualMasonry> for thousands of items, keeping only the visible ones in the DOM."
---

Wrap your items in `<Masonry>` from `smart-masonry-grid/react`. It measures each child, places it in whichever column is currently shortest, and positions it with a CSS transform, so items of different heights pack together without gaps. For thousands of items, switch to `<VirtualMasonry>`, which only mounts what’s near the visible area.

This guide uses [smart-masonry-grid](/packages/smart-masonry-grid) to build a responsive gallery, add infinite scroll, and then virtualize it, along with the few behaviours that are easy to trip over.

## Why not CSS columns or CSS grid?

Both get you part of the way:

- **CSS `column-count`** fills the first column top to bottom, then the second. Your newest items end up stacked down the left side instead of across the top, and appending items reshuffles everything.
- **CSS grid** aligns every row, so a short card leaves a gap under it until the tallest card in that row ends.

Native CSS masonry is still working its way through the standards process and browsers. Until it’s available everywhere you need it, a masonry layout means measuring items in JavaScript, which is what this library does. It has no dependencies of its own; it uses the browser’s `ResizeObserver` and `IntersectionObserver`.

```demo masonry-placement title="How shortest-column placement works"
Ten cards of different heights are placed one at a time into whichever of three columns is currently shortest, with each column's height shown below it, so the columns end up nearly level and the order runs left to right. Next to it, the same cards in CSS column-count: 3 run down the first column instead.
```

## Install

```bash
npm install smart-masonry-grid
```

React and React DOM 18 or newer are peer dependencies. There’s no stylesheet to import; positioning is done with inline styles. The React components are imported from the `/react` subpath, and that entry is already marked `'use client'`.

## A basic masonry gallery

```tsx
import { Masonry } from 'smart-masonry-grid/react';

type Photo = { id: string; src: string; alt: string; width: number; height: number };

export function Gallery({ photos }: { photos: Photo[] }) {
  return (
    <Masonry columns={{ 0: 1, 640: 2, 1024: 3 }} gap={16}>
      {photos.map((photo) => (
        <img
          key={photo.id}
          src={photo.src}
          alt={photo.alt}
          width={photo.width}
          height={photo.height}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
      ))}
    </Masonry>
  );
}
```

Each child is wrapped in an absolutely positioned `div` sized to the column width, and the container’s height is set to the tallest column. Every wrapper is watched with a `ResizeObserver`, so when an image without dimensions finishes loading and grows, the grid lays itself out again. In a test with unsized images there were no overlapping items once they loaded.

Still, give images `width` and `height` attributes (or an `aspect-ratio`) when you have them. The first layout is then correct straight away, instead of shuffling as images arrive.

## Choosing columns

The `columns` prop takes four shapes:

```tsx
// Always 4 columns
<Masonry columns={4}>{items}</Masonry>;

// As many columns of at least 250px as fit
<Masonry columns={{ type: 'auto', minColumnWidth: 250 }}>{items}</Masonry>;

// Named breakpoints
<Masonry columns={{ sm: 2, md: 3, lg: 4, xl: 5 }}>{items}</Masonry>;

// Pixel breakpoints: { minWidth: columns }
<Masonry columns={{ 480: 2, 768: 3, 1200: 4 }}>{items}</Masonry>;
```

If you leave it out, the default is `auto` with a 250px minimum column width. Two details matter when you pick breakpoints:

- **Breakpoints are measured against the container’s width, not the viewport.** A grid inside a 600px sidebar uses the 600px rule even on a wide screen. That’s usually what you want for a component.
- **Below the smallest breakpoint, the smallest breakpoint’s value still applies.** The named breakpoints are `sm` = 640, `md` = 768, `lg` = 1024 and `xl` = 1280, so `{ sm: 2, md: 3 }` still gives a 500px-wide container two columns. If you want a single column on phones, add a `0` breakpoint, as in `{ 0: 1, 640: 2, 1024: 3 }` above.

```demo masonry-grid title="Masonry with container-width breakpoints"
A real smart-masonry-grid layout of cards with different heights. Drag the container-width slider to see the pixel breakpoints switch between one and four columns based on the container, not the window. Append cards to the end or shuffle their heights and the grid re-packs itself.
```

## Add infinite scroll with onReachEnd

`onReachEnd` fires when the bottom of the grid comes within `reachEndThreshold` pixels (default 200) of the viewport:

```tsx
import { useCallback, useState } from 'react';
import { Masonry } from 'smart-masonry-grid/react';

type Photo = { id: string; src: string; alt: string };

export function InfiniteGallery({ loadPage }: { loadPage: (page: number) => Promise<Photo[]> }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [page, setPage] = useState(1);

  const loadMore = useCallback(async () => {
    const next = await loadPage(page);
    setPhotos((prev) => [...prev, ...next]);
    setPage((p) => p + 1);
  }, [loadPage, page]);

  return (
    <Masonry columns={{ type: 'auto', minColumnWidth: 240 }} gap={12} animate onReachEnd={loadMore}>
      {photos.map((photo) => (
        <img key={photo.id} src={photo.src} alt={photo.alt} style={{ display: 'block', width: '100%' }} />
      ))}
    </Masonry>
  );
}
```

It fires once, then re-arms when the number of children changes, so it won’t hammer your API while a page is loading. It also fires whenever the bottom of the grid is already in view, so starting from an empty array loads the first page, and pages keep loading until the screen is full. (That’s how it behaved in a browser test: three pages on load, then one more per scroll to the bottom.)

> [!TIP]
> Items are tracked by position, so **append** new items to the end. That’s also where the entry animation from `animate` is applied.

## Virtualize large lists with VirtualMasonry

`<Masonry>` mounts every child. That’s fine for a few hundred cards, but for thousands it means thousands of DOM nodes. `<VirtualMasonry>` takes a count and a render function instead, and only renders items inside (or near) its scroll area:

```tsx
import { VirtualMasonry } from 'smart-masonry-grid/react';

type Photo = { id: string; src: string; alt: string; width: number; height: number };

export function BigGallery({ photos }: { photos: Photo[] }) {
  return (
    <VirtualMasonry
      totalItems={photos.length}
      height={800}
      columns={{ type: 'auto', minColumnWidth: 220 }}
      gap={12}
      estimatedItemHeight={280}
      renderItem={(index) => {
        const photo = photos[index];
        return (
          <img
            src={photo.src}
            alt={photo.alt}
            style={{ display: 'block', width: '100%', aspectRatio: `${photo.width} / ${photo.height}` }}
          />
        );
      }}
    />
  );
}
```

Things to know:

- **`height` is required.** `VirtualMasonry` is its own scroll container with a fixed pixel height; it doesn’t virtualize against the window scroll.
- **Unmeasured items use `estimatedItemHeight`** (default 300) until they render and are measured. The closer the estimate, the less the layout moves as you scroll. An `aspect-ratio` on images gives each item its real height on the first render.
- **`overscan`** (default 600px) is how far above and below the visible area items are kept mounted. `placeholder` lets you show an element while an item is being measured.

In a quick test with 10,000 photos in an 800px-tall container, about 20 to 30 items were in the DOM at any time, and none of them overlapped.

## Animations and layout callbacks

`animate` fades and slides items in the first time they’re laid out. From 0.2.2 it’s skipped for visitors who have asked their system for reduced motion, so you don’t need to check that yourself. Pass `true` for the defaults (300ms, `ease-out`, 20px offset) or an object:

```tsx
<Masonry animate={{ duration: 400, easing: 'ease-out', offset: 24 }}>{items}</Masonry>
```

`onLayout` receives the computed positions, column heights and total height after each layout pass. Wrap it in `useCallback`: a new function on every render makes the grid run a fresh layout pass each time your component re-renders.

## When to use something else

- **Simple, static content where reading order doesn’t matter:** plain CSS `columns` needs no JavaScript and works before hydration.
- **When native CSS masonry ships in the browsers you support,** it will be the lighter option.
- **For a long-established React option,** [masonic](https://github.com/jaredLunde/masonic) is another virtualized masonry library.

smart-masonry-grid is a good fit when you want measured, left-to-right masonry, responsive columns, and virtualization from one small package with no dependencies.

## FAQ

### Does it work with Next.js and server rendering?

Yes, with a caveat. The `/react` entry is marked `'use client'`, so you can import it from a Server Component page. On the server there’s nothing to measure, though: `<Masonry>` renders its items with `visibility: hidden` and lays them out once JavaScript runs in the browser, and `<VirtualMasonry>` renders an empty scroll container. The CSS-columns fallback mentioned in the README (`getSSRStyles` and `ssrFallback`) belongs to the vanilla `MasonryGrid` class, not the React components.

### Can I use it without React?

Yes. The main entry, `smart-masonry-grid`, exports a framework-free `MasonryGrid` class that takes a container element and options such as `columns`, `gap` and `virtualize`.

### Does it include TypeScript types?

Yes. Both entry points ship declarations, including `MasonryProps`, `VirtualMasonryProps`, `ColumnsProp` and `LayoutOutput`.

### Why are my items squeezed into a narrow strip?

Columns are worked out from the container’s own width, and the items are absolutely positioned, so they don’t give the container any width. If `<Masonry>` sits inside something that shrinks to fit its content (a flex item, `inline-block`, an absolutely positioned box), the grid ends up almost zero pixels wide. Give that parent a width, for example `width: 100%` or `flex: 1`.

---

Install it with `npm install smart-masonry-grid` and import from `smart-masonry-grid/react`. The [docs site](https://littleboy9.github.io/smart-masonry-grid/) has a live demo, and the source is on [GitHub](https://github.com/LittleBoy9/smart-masonry-grid).
