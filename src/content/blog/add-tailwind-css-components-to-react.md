---
title: "How to Add Ready-Made Tailwind CSS Components to a React App"
description: "Set up onyxkit in a Tailwind CSS 3 project: the config it needs, the token stylesheet, theming with CSS variables, light mode and Next.js."
date: 2026-12-04
packages: [onyxkit]
tags: [react, tailwindcss, ui-components, theming, nextjs]
---

Install `onyxkit`, add its `onyx-*` design tokens and its files to your Tailwind CSS 3 config, and import `onyxkit/styles` once at your app entry. After that, `import { Button, Card, Dialog } from 'onyxkit'` gives you styled, typed React components whose styling is plain Tailwind class strings, with no CSS-in-JS runtime.

The Tailwind config step is the one that trips people up. If you skip it, the components render with almost no styling and nothing warns you. This guide covers it in full, then moves on to using, restyling and theming the components.

## What onyxkit is

[onyxkit](/packages/onyxkit) is a React component library built on Tailwind CSS. It has 72 components: buttons, inputs, cards, dialogs, sheets, menus, tabs, a data table, date picker, command palette, toasts and more. All of them are exported from a single entry point.

A few design decisions shape how you use it:

- **Styles are static Tailwind classes.** Each component builds its class string with a `cn()` helper (`clsx` plus `tailwind-merge`). Nothing injects a stylesheet at render time.
- **Every colour, radius and duration is a CSS variable** (`--onyx-accent`, `--onyx-radius` and so on). You theme it by overriding variables, not by editing component code.
- **It’s dark-first.** Light mode is one attribute away.
- **Every internal part can be restyled** through a typed `classNames` prop or a `data-slot` attribute.

## Requirements

- **React 18.** The peer range is `^18.0.0`.
- **Tailwind CSS 3.** The peer range is `^3.0.0`, and the setup below uses a v3 `tailwind.config.js`.
- **A browser with `color-mix()`:** Chrome and Edge 111+, Safari 16.2+, Firefox 113+. Every colour token is read through `color-mix()`, which is what lets opacity modifiers like `bg-onyx-accent/10` work on any colour format.

## Step 1: Install the package

```bash
npm install onyxkit
```

`clsx`, `tailwind-merge` and `class-variance-authority` come with it as regular dependencies, so there is nothing else to install.

## Step 2: Configure Tailwind (don’t skip this)

The components use utilities such as `bg-onyx-surface`, `text-onyx-text-primary`, `rounded-onyx-lg`, `shadow-onyx-overlay` and `duration-onyx-fast`. Tailwind only generates a class if two things are true:

1. It finds the class name in a file it scans, which is what `content` is for.
2. The name maps to something in your theme. `onyx-accent` is not a Tailwind default colour, so you have to define it.

Pointing `content` at the package covers the first point but not the second. With `content` alone, Tailwind emits none of the `onyx-*` utilities and the components come out unstyled. onyxkit 0.2.1 doesn’t ship a Tailwind preset, so add the theme extension yourself:

```js
// tailwind.config.js
const token = (name) =>
  `color-mix(in srgb, var(--onyx-${name}) calc(<alpha-value> * 100%), transparent)`;

const colors = [
  'ink', 'surface', 'surface-elevated', 'surface-2', 'surface-3',
  'text-primary', 'text-secondary', 'text-muted', 'text-placeholder',
  'accent', 'accent-hover', 'accent-active', 'accent-secondary', 'accent-ink',
  'danger', 'success', 'warning', 'info',
  'border', 'border-strong', 'border-subtle', 'border-focus', 'ring',
  'overlay', 'overlay-strong', 'overlay-heavy',
];

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
    './node_modules/onyxkit/dist/esm/**/*.js',
  ],
  theme: {
    extend: {
      colors: Object.fromEntries(colors.map((c) => [`onyx-${c}`, token(c)])),
      borderRadius: {
        onyx: 'var(--onyx-radius)',
        'onyx-xs': 'var(--onyx-radius-xs)',
        'onyx-sm': 'var(--onyx-radius-sm)',
        'onyx-md': 'var(--onyx-radius-md)',
        'onyx-lg': 'var(--onyx-radius-lg)',
        'onyx-xl': 'var(--onyx-radius-xl)',
        'onyx-full': 'var(--onyx-radius-full)',
      },
      boxShadow: {
        'onyx-surface': 'var(--onyx-shadow-surface)',
        'onyx-overlay': 'var(--onyx-shadow-overlay)',
        'onyx-field': 'var(--onyx-shadow-field)',
      },
      opacity: {
        'onyx-disabled': 'var(--onyx-disabled-opacity)',
      },
      transitionDuration: {
        'onyx-fast': 'var(--onyx-transition-fast)',
        'onyx-base': 'var(--onyx-transition-base)',
        'onyx-slow': 'var(--onyx-transition-slow)',
      },
    },
  },
};
```

These are the same token aliases onyxkit uses in its own Tailwind config. Built against the library’s files, this config produces byte-for-byte the same CSS as the library’s own config. If your config is CommonJS, swap `export default` for `module.exports =`.

## Step 3: Import the tokens

The `--onyx-*` variables live in a small stylesheet that ships with the package. Import it once, before your own CSS, so your overrides win:

```tsx
// src/main.tsx
import 'onyxkit/styles';
import './index.css'; // your @tailwind base/components/utilities
```

The same stylesheet also defines the light theme, a reduced-motion rule that collapses the transition tokens, and a few component styles (skeleton shimmer, scrollbar theming, indeterminate progress) that don’t depend on your Tailwind config.

## Use your first components

```tsx
import {
  Badge, Button, Card, CardContent, CardDescription,
  CardFooter, CardHeader, CardTitle, Input, Label,
} from 'onyxkit';

export function InviteCard() {
  return (
    <Card>
      <CardHeader action={<Badge variant="success">Live</Badge>}>
        <CardTitle>Invite your team</CardTitle>
        <CardDescription>They’ll get an email with a sign-in link.</CardDescription>
      </CardHeader>
      <CardContent>
        <Label htmlFor="email" required>Email</Label>
        <Input id="email" type="email" placeholder="you@example.com" />
      </CardContent>
      <CardFooter>
        <Button variant="ghost">Cancel</Button>
        <Button>Send invite</Button>
      </CardFooter>
    </Card>
  );
}
```

`Button` takes `variant` (`default`, `outline`, `ghost`, `destructive`), `size` (`sm`, `md`, `lg`) and `radius`. `Badge` variants are `default`, `secondary`, `outline`, `success`, `warning` and `destructive`. `Input` uses `inputSize` rather than `size`, so it doesn’t clash with the native attribute.

Overlays are controlled components. `Dialog` takes `open` and `onClose`. It renders into a portal on `<body>`, traps focus, and closes on Escape or an overlay click:

```tsx
import { useState } from 'react';
import { Button, Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'onyxkit';

export function DeleteProject() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>Delete project</Button>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogHeader>
          <DialogTitle>Delete this project?</DialogTitle>
          <DialogDescription>This can’t be undone.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" onClick={() => setOpen(false)}>Delete</Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
```

## Restyle any internal part

`className` styles a component’s root. To reach the parts inside, most components take a `classNames` map keyed by slot, and the slot names are typed (`ButtonSlot`, `InputSlot`, `DialogSlot` and so on):

```tsx
<Input
  inputSize="sm"
  placeholder="Search projects"
  startContent={<SearchIcon />}
  classNames={{ base: 'w-64', input: 'font-mono' }}
/>
```

Because the classes go through `tailwind-merge`, yours replace conflicting defaults instead of fighting them on specificity. Every slot also renders a `data-slot` attribute, so you can target parts from plain CSS, for example `[data-slot='startContent'] { opacity: 0.7; }`.

One Tailwind gotcha applies to your own classes too. Opacity modifiers on the `onyx-*` colours must be on Tailwind’s scale (steps of 5). `bg-onyx-accent/10` works, but `bg-onyx-accent/12` silently generates nothing. Use `bg-onyx-accent/[0.12]` for off-scale values.

## Theme it: CSS variables, light mode and ThemeProvider

For an app-wide brand, override the variables in your CSS. Any colour format works:

```css
:root {
  --onyx-accent: #cb3837;
  --onyx-radius: 8px;
}
```

Hover and pressed states, the focus ring and the smaller radii are derived from these values, so one change cascades. For light mode, set `data-theme="light"` on `<html>` (or on any wrapper). The neutrals flip and your accent carries over.

To theme a single subtree at runtime, use `ThemeProvider`:

```tsx
import { Button, ThemeProvider, createTheme } from 'onyxkit';

const brand = createTheme({
  colors: { accent: '#cb3837' },
  radius: { base: '4px', lg: '8px' },
});

export function BrandedSection() {
  return (
    <ThemeProvider theme={brand}>
      <Button>Uses the red accent</Button>
    </ThemeProvider>
  );
}
```

Two things to know. `ThemeProvider` renders a wrapper `<div>` with **every** token written as an inline variable, merged with the dark defaults. Inside it, a `data-theme="light"` on `<html>` no longer applies, so put the attribute on an element inside the provider instead. And overlays like `Dialog` portal to `<body>`, outside that `<div>`, so they keep the root theme. For app-wide theming, the CSS-variable approach is simpler.

## Next.js App Router

The interactive components (`Dialog`, `Tabs`, `Select`, `ThemeProvider`, `Card` and others) ship with a `"use client"` directive already in the built files. Purely presentational ones like `Badge` and `Input` don’t have it, so they stay on the server. You can import from `onyxkit` directly in a Server Component. Event handlers like `onClick` still need a Client Component, as with any React code.

Import the stylesheet in `app/layout.tsx` (`import 'onyxkit/styles'` before `import './globals.css'`), and add `./app/**/*.{ts,tsx}` and `./components/**/*.{ts,tsx}` to the `content` array above.

## When to use something else

- **You want to own and edit the component source.** [shadcn/ui](https://ui.shadcn.com) copies components into your repo instead of installing a package.
- **You want behaviour without any styling.** [Headless UI](https://headlessui.com) and [Radix Primitives](https://www.radix-ui.com/primitives) give you accessible, unstyled building blocks to style yourself.
- **You aren’t on Tailwind 3 and React 18.** Those are onyxkit’s declared peer ranges. On Tailwind 4 or React 19, pick a library that supports them.

## FAQ

### Does onyxkit work with React 19 or Next.js 15?

Not officially. The peer range is React `^18.0.0`, so `npm install onyxkit` in a React 19 project (which includes Next.js 15 and later) fails with an `ERESOLVE` peer-dependency error. You can force it with `--legacy-peer-deps`, but you’d be outside the declared support range.

### Does it work with Tailwind CSS v4?

The package declares Tailwind `^3.0.0` as its peer, and the setup in this guide is for v3’s `tailwind.config.js`. Tailwind 4 isn’t a supported target.

### Why do my onyxkit components look unstyled?

Almost always, the Tailwind config is missing the `onyx-*` theme extension from Step 2, or the `content` glob doesn’t reach `node_modules/onyxkit`. Also check that `onyxkit/styles` is imported, since without it every `var(--onyx-*)` is undefined.

### How do I add a dark/light mode toggle?

Toggle `data-theme="light"` on `<html>`. Dark is the default, so removing the attribute switches back. Native controls follow too, because the stylesheet sets `color-scheme` for each mode.

---

Install it with `npm install onyxkit`. Every component has live examples and a full API reference in the [onyxkit docs](https://onyxkit.vercel.app), and the source is on [GitHub](https://github.com/LittleBoy9/onyxkit).
