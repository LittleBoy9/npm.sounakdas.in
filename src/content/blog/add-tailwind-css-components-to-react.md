---
title: "How to Add Ready-Made Tailwind CSS Components to a React App"
description: "Set up onyxkit in a Tailwind CSS 3 project: the preset and content glob it needs, the token stylesheet, theming with CSS variables, light mode and Next.js."
date: 2026-12-04
updated: 2026-12-08
packages: [onyxkit]
tags: [react, tailwindcss, ui-components, theming, nextjs]
tldr: "Install onyxkit, add presets: [onyxkit] and onyxkit’s dist files to your Tailwind CSS 3 config, and import onyxkit/styles once. You get 72 typed React components, themed with CSS variables and working with React 18 or 19."
---

Install `onyxkit`, add its Tailwind preset and its files to your Tailwind CSS 3 config, and import `onyxkit/styles` once at your app entry. After that, `import { Button, Card, Dialog } from 'onyxkit'` gives you styled, typed React components whose styling is plain Tailwind class strings, with no CSS-in-JS runtime.

The Tailwind config step is the one that trips people up. If you get it wrong, the components render with almost no styling and nothing warns you. This guide covers it in full, then moves on to using, restyling and theming the components.

## What onyxkit is

[onyxkit](/packages/onyxkit) is a React component library built on Tailwind CSS. It has 72 components: buttons, inputs, cards, dialogs, sheets, menus, tabs, a data table, date picker, command palette, toasts and more. All of them are exported from a single entry point.

A few design decisions shape how you use it:

- **Styles are static Tailwind classes.** Each component builds its class string with a `cn()` helper (`clsx` plus `tailwind-merge`). Nothing injects a stylesheet at render time.
- **Every colour, radius and duration is a CSS variable** (`--onyx-accent`, `--onyx-radius` and so on). You theme it by overriding variables, not by editing component code.
- **It’s dark-first.** Light mode is one attribute away.
- **Every internal part can be restyled** through a typed `classNames` prop or a `data-slot` attribute.

## Requirements

- **React 18 or 19.** The peer range is `^18.0.0 || ^19.0.0` from onyxkit 0.3.0, so Next.js 15 and later work too.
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
2. The name maps to something in your theme. `onyx-accent` is not a Tailwind default colour, so something has to define it.

onyxkit ships a preset that covers the second point, so your config needs both pieces:

```js
// tailwind.config.js
import onyxkit from 'onyxkit/tailwind-preset';

/** @type {import('tailwindcss').Config} */
export default {
  presets: [onyxkit],
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
    './node_modules/onyxkit/dist/**/*.js',
  ],
};
```

> [!WARNING]
> If you leave out the preset, Tailwind finds the class names in onyxkit’s files but has nothing to map them to, so it generates none of the `onyx-*` utilities and the components come out unstyled. If you leave out the `node_modules` glob, Tailwind never sees the classes at all. The preset is the same token config onyxkit builds itself against, so your output matches the library’s.

In a CommonJS config, use `presets: [require('onyxkit/tailwind-preset')]`. The preset ships with onyxkit 0.2.2 and later. On an older version, upgrade first.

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

Overlays are controlled components. `Dialog` takes `open` and `onClose`. It renders into a portal on `<body>`, traps focus, takes its accessible name from `DialogTitle`, and closes on Escape or an overlay click. Use 0.4.0 or later: it added a `container` prop for portalling somewhere else, and fixed a bug where focus wasn’t moved into a dialog that opened after the page had rendered.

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

Hover and pressed states, the focus ring, the secondary accent (from 0.4.0) and the smaller radii are derived from these values, so one change cascades. For light mode, set `data-theme="light"` on `<html>` (or on any wrapper). The neutrals flip and your accent carries over.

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

Two things to know. `ThemeProvider` renders a wrapper `<div>` with **every** token written as an inline variable, merged with the dark defaults. Inside it, a `data-theme="light"` on `<html>` no longer applies, so put the attribute on an element inside the provider instead. And overlays like `Dialog` portal to `<body>`, outside that `<div>`, so they keep the root theme. To make a `Dialog` follow the subtree’s theme, pass it a `container` element inside the provider (0.4.0 and later). For app-wide theming, the CSS-variable approach is simpler.

```demo onyxkit-playground title="Theme onyxkit with CSS variables"
Real onyxkit components (Card, Input, Badge, Tabs, Switch, Button and a Dialog) inside a wrapper whose --onyx-accent and --onyx-radius you change with the swatches and slider, plus a data-theme="light" toggle. Every component, including hover states, focus rings and the portaled dialog, restyles live from those variables, and the panel shows the exact attributes applied.
```


## Next.js App Router

The interactive components (`Dialog`, `Tabs`, `Select`, `ThemeProvider`, `Card` and others) ship with a `"use client"` directive already in the built files. Purely presentational ones like `Badge` and `Input` don’t have it, so they stay on the server. You can import from `onyxkit` directly in a Server Component. Event handlers like `onClick` still need a Client Component, as with any React code.

Import the stylesheet in `app/layout.tsx` (`import 'onyxkit/styles'` before `import './globals.css'`), and add `./app/**/*.{ts,tsx}` and `./components/**/*.{ts,tsx}` to the `content` array above.

## When to use something else

- **You want to own and edit the component source.** [shadcn/ui](https://ui.shadcn.com) copies components into your repo instead of installing a package.
- **You want behaviour without any styling.** [Headless UI](https://headlessui.com) and [Radix Primitives](https://www.radix-ui.com/primitives) give you accessible, unstyled building blocks to style yourself.
- **You’re on Tailwind 4.** onyxkit declares Tailwind `^3.0.0` as its peer and its preset is a v3 config, so on Tailwind 4 pick a library built for it.

## FAQ

### Does onyxkit work with React 19 or Next.js 15?

Yes, from version 0.3.0, which declares React `^18.0.0 || ^19.0.0` and runs its full test suite on both. Earlier versions only allowed React 18, so `npm install` in a React 19 project failed with an `ERESOLVE` error. If you see that, upgrade with `npm install onyxkit@latest`.

### Does it work with Tailwind CSS v4?

The package declares Tailwind `^3.0.0` as its peer, and the setup in this guide is for v3’s `tailwind.config.js`. Tailwind 4 isn’t a supported target.

### Why do my onyxkit components look unstyled?

Almost always, the Tailwind config is missing `presets: [onyxkit]` from Step 2, or the `content` glob doesn’t reach `node_modules/onyxkit`. Also check that `onyxkit/styles` is imported, since without it every `var(--onyx-*)` is undefined, and that you’re on onyxkit 0.2.2 or later, which is where the preset first shipped.

### How do I add a dark/light mode toggle?

Toggle `data-theme="light"` on `<html>`. Dark is the default, so removing the attribute switches back. Native controls follow too, because the stylesheet sets `color-scheme` for each mode.

---

Install it with `npm install onyxkit`. Every component has live examples and a full API reference in the [onyxkit docs](https://onyxkit.vercel.app), and the source is on [GitHub](https://github.com/LittleBoy9/onyxkit).
