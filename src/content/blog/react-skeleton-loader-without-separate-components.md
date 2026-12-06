---
title: "How to Add Skeleton Loading Screens in React Without Writing Separate Skeleton Components"
description: "Wrap a React component in InstaSkeleton and get a shimmer placeholder inferred from its JSX, or describe the exact shape yourself. Setup, gotchas and styling."
date: 2026-12-04
updated: 2026-12-06
packages: [instaskeleton]
tags: [react, skeleton, loading-state, ui]
tldr: "Wrap a component in <InstaSkeleton loading={…}> and it draws a shimmer placeholder inferred from the JSX you pass, so there is no separate skeleton component to maintain. Import instaskeleton/styles.css, use optional chaining while data loads, and pass a schema when you need an exact shape."
---

Wrap the component in `<InstaSkeleton loading={isLoading}>`. While `loading` is true, it reads the JSX you passed as children and draws matching placeholder bars and blocks; when it turns false, it renders your children untouched. You don’t write a second “skeleton version” of the component.

This guide uses [instaskeleton](/packages/instaskeleton) and covers what the inference actually produces, the two cases where it can’t see your layout, how to describe an exact shape when you need one, and how to restyle it for dark mode.

## Why not write a skeleton component for every card?

The usual approach is a hand-built `ProfileCardSkeleton` next to every `ProfileCard`. It works, but you now maintain two layouts. When someone adds a button to the card, the skeleton silently stops matching.

instaskeleton takes a different route. It walks the **React element tree** you pass it (not the rendered DOM), so there is no measuring, no `getBoundingClientRect`, and no layout work at runtime. When `loading` is false it returns your children straight away and skips all of that.

It’s also small. Version 0.1.4 comes to roughly 1.2 KB of JavaScript plus about 0.5 KB of CSS, minified and gzipped (measured by bundling the published `dist` with esbuild, React excluded, and running `gzip -9`).

## Install it and import the stylesheet

```bash
npm install instaskeleton
```

It needs React 18 or newer as a peer dependency and has no other dependencies. The shapes and animations live in a stylesheet you import once, for example in your app entry:

```tsx
import 'instaskeleton/styles.css';
```

> [!WARNING]
> Forget this import and the skeleton renders as invisible, unstyled `div`s. That’s the most common “it doesn’t work” moment.

## Infer a skeleton from your JSX

Here’s a profile card. The `user` prop is undefined until the data arrives:

```tsx
import { InstaSkeleton } from 'instaskeleton';
import 'instaskeleton/styles.css';

type User = { name: string; bio: string; avatarUrl: string };

export function ProfileCard({ user }: { user?: User }) {
  return (
    <InstaSkeleton loading={!user}>
      <article className="profile-card">
        <img src={user?.avatarUrl} alt="" width={64} height={64} />
        <h3>{user?.name}</h3>
        <p>{user?.bio}</p>
        <button>Follow</button>
      </article>
    </InstaSkeleton>
  );
}
```

While loading, that renders this markup (attributes trimmed slightly):

```html
<div class="isk-root" role="status" aria-live="polite" aria-busy="true">
  <div class="isk-group">
    <div class="isk-node isk-rect isk-anim-shimmer" style="height:8rem"></div>
    <div class="isk-node isk-line isk-anim-shimmer" style="width:70%;height:0.95rem"></div>
    <div class="isk-node isk-line isk-anim-shimmer" style="width:70%;height:0.95rem"></div>
    <div class="isk-node isk-rect isk-anim-shimmer" style="height:2.5rem;border-radius:0.5rem"></div>
  </div>
</div>
```

The rules behind that output are simple, and worth knowing so the result isn’t a surprise:

- **Text** (a string or number child) becomes a full-width line.
- **`img`, `video`, `svg` and `canvas`** become a full-width block 8rem tall.
- **`button`, `input`, `textarea` and `select`** become a 2.5rem block with rounded corners.
- **An element with nothing inside** — like `<h3>{undefined}</h3>` while data loads — becomes a line at 70% width.
- **An element with several children** becomes a group that stacks them.

Traversal stops at a depth of 6 and after 120 nodes by default. Change those, and the line height, with `inferOptions={{ maxDepth, maxNodes, textLineHeight }}`.

Notice the first block: the 64px avatar became a full-width 8rem rectangle, because inference uses fixed shapes rather than your CSS. For quick prototypes that’s fine. When it isn’t, use a schema (below).

## Two things inference can’t see

**1. Your JSX still runs while loading.** `InstaSkeleton` receives its children as already-created elements, so `{user.name}` throws if `user` is undefined, before the skeleton ever gets a chance. Use optional chaining (`user?.name`) or placeholder values in anything you wrap.

**2. Child components are opaque.** Inference reads the elements you write inline. It does not call your components to find out what they render, so this produces a single line, not a card:

```tsx
<InstaSkeleton loading={!user}>
  <ProfileCardBody user={user} />
</InstaSkeleton>
```

Either move `InstaSkeleton` inside `ProfileCardBody`, around the real markup, or give it a schema.

## Describe the exact shape with a schema

A schema is an array of nodes. There are four types — `line`, `rect`, `circle` and `group` — and each takes optional `width`, `height` and `radius`. Groups also take `gap`, `direction` (`'row'` or `'column'`) and `align`. Numbers become pixels; strings are used as-is.

Here’s the classic avatar-beside-text layout:

```tsx
import { InstaSkeleton, type SkeletonNode } from 'instaskeleton';

const profileSchema: SkeletonNode[] = [
  {
    type: 'group',
    direction: 'row',
    align: 'center',
    gap: '0.75rem',
    children: [
      { type: 'circle', width: 64, height: 64 },
      {
        type: 'group',
        width: 'calc(100% - 76px)',
        children: [
          { type: 'line', width: '40%' },
          { type: 'line', width: '85%' },
        ],
      },
    ],
  },
  { type: 'rect', width: '6rem', height: '2.5rem', radius: '0.5rem' },
];

export function ProfileCard({ user }: { user?: User }) {
  return (
    <InstaSkeleton loading={!user} schema={profileSchema}>
      <ProfileCardBody user={user} />
    </InstaSkeleton>
  );
}
```

With a schema, nothing is inferred from the children, so a child component like `ProfileCardBody` is fine here.

The `calc(100% - 76px)` (avatar plus gap) on the inner group matters. Groups are flex containers, and in a quick browser check, `width: '100%'` squeezed the 64px circle down to 53px wide, while leaving the width off collapsed the text lines to zero. Give the text column an explicit width and the circle stays round.

```demo instaskeleton-card title="Inferred skeleton vs explicit schema"
A profile card wrapped in InstaSkeleton. Turn loading on and off, and switch between the skeleton inferred from the JSX (a full-width block, two 70% lines and a button block) and the explicit schema, where a 64px circle sits beside two text lines above a 6rem button, matching the loaded card.
```


When `schema` is set it always wins over inference, so you don’t need `infer={false}` as well.

## Lists, caching and reusable components

For a list of identical rows, pass a `cacheKey`. The first row’s inferred schema is stored under that key, and every other row reuses it:

```tsx
<InstaSkeleton loading={!comments} cacheKey="comment-row">
  <div>
    <strong>{comment.author}</strong>
    <p>{comment.body}</p>
  </div>
</InstaSkeleton>
```

The cache is shared across your whole app and holds up to 100 keys. A cached key is used **as-is**, so if you change the row’s markup, change the key too (`comment-row-v2`) or call `clearInstaSkeletonCache('comment-row')`. `clearInstaSkeletonCache()` with no argument empties it.

If the same component appears in many places, `withInstaSkeleton` wraps it once and adds a `loading` prop:

```tsx
import { withInstaSkeleton } from 'instaskeleton';

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

const StatCardWithSkeleton = withInstaSkeleton(StatCard, {
  skeleton: [
    { type: 'line', width: '35%' },
    { type: 'rect', height: '3rem', radius: '0.75rem' },
  ],
  animation: 'pulse',
});

<StatCardWithSkeleton loading={downloads === undefined} label="Downloads" value={String(downloads ?? '')} />;
```

Give the HOC a `skeleton`. The wrapped component is exactly the kind of opaque child described above, so without one you get a single line.

## Styling, dark mode and reduced motion

Pick the animation with `animation="shimmer"` (default), `"pulse"` or `"none"`. Both animations are switched off automatically when the user has `prefers-reduced-motion: reduce` set.

The default placeholder colour is a light grey (`#e6e6e6`) with a white shimmer, which looks wrong on a dark background. Everything is plain CSS classes, so override them in your own stylesheet, scoped with the `className` prop if you like:

```css
.dark .isk-node {
  background: #2a2a2e;
}

.dark .isk-anim-shimmer::after {
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.08), transparent);
}
```

The classes are `isk-root`, `isk-group`, `isk-node`, `isk-line`, `isk-rect`, `isk-circle`, `isk-anim-shimmer` and `isk-anim-pulse`. The root also carries `role="status"` and `aria-busy="true"`, and each placeholder shape is `aria-hidden`.

## When to use something else

instaskeleton approximates your layout with fixed shapes. It doesn’t measure anything, which is why it’s cheap, but it also means the skeleton’s height can differ from the real content and you may see some shift when data arrives.

If you want each placeholder sized by your own markup and CSS, [react-loading-skeleton](https://github.com/dvtng/react-loading-skeleton) takes the opposite approach: you place `<Skeleton />` elements inside your component yourself. And if a skeleton has to match a design pixel for pixel, a hand-written skeleton component is still the most precise option.

## FAQ

### Does it work with Next.js and server rendering?

Yes. It renders with `react-dom/server`, and it uses no state or effects, only `memo` and `useMemo`. The `loading` flag usually comes from client state, though, so in the App Router you’ll typically use it inside a `'use client'` component.

### Is it written in TypeScript?

The package ships its own type declarations. `SkeletonNode`, `InstaSkeletonProps`, `InferOptions` and `WithInstaSkeletonProps` are exported, so schemas are type-checked as you write them.

### Why is my skeleton invisible?

Almost always because `instaskeleton/styles.css` isn’t imported. Without it the placeholders are empty `div`s with no size or colour.

### Can I show a skeleton for a list before I know how many items there are?

Render a fixed number of rows while loading. For example, map over three placeholder objects with a `cacheKey`, then switch to the real array once it arrives. Make sure the placeholder objects have the fields your JSX reads, or use optional chaining.

---

Install it with `npm install instaskeleton` and add `import 'instaskeleton/styles.css'` once. There’s a [docs site](https://littleboy9.github.io/instaskeleton/), and the source is on [GitHub](https://github.com/LittleBoy9/instaskeleton).
