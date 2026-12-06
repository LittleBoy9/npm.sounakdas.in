---
title: "How to Build Animated Charts in React (Bar, Line and Donut)"
description: "Add spring-animated SVG charts to a React app with motionchart: bar, line and donut examples, themes, animation tuning, export and Next.js setup."
date: 2026-12-04
updated: 2026-12-06
packages: [motionchart]
tags: [react, charts, animation, data-visualization, svg]
tldr: "Install motionchart and motion, then render <MotionBar>, <MotionLine> or <MotionPie> with plain data arrays: the charts are SVG and animate in with spring physics by default. Tune the motion with the animation prop, pick one of eight themes, and import the charts from a Client Component in Next.js."
---

Install `motionchart` and its animation engine with `npm install motionchart motion`, then render `<MotionBar data={...} />` with an array of `{ label, value }` objects. Every chart is plain SVG, and its bars, lines and slices animate in on mount with spring physics by default. You don’t need a CSS file, a canvas or any config.

This guide walks through a bar chart, a line chart and a donut chart, then covers how to tune the motion, theme the charts, and use them in Next.js.

## What motionchart is (and what you need)

[motionchart](/packages/motionchart) is a React chart library built on [Motion](https://motion.dev) (the library formerly called Framer Motion). It ships 14 chart components: `MotionBar`, `MotionLine`, `MotionPie`, `MotionRadar`, `MotionScatter`, `MotionCandlestick`, `MotionGantt`, `MotionTree`, `MotionTreemap`, `MotionRadialTree`, `MotionDendrogram`, `MotionHeatmap`, `MotionFunnel` and `MotionSunburst`.

It is built for charts people *watch*: dashboards, landing pages, slides and reports where the entrance animation is part of the point.

Requirements:

- **React 18 or newer**, plus `react-dom`.
- **`motion` 11 or newer** as a peer dependency. motionchart imports from `motion/react`, so install it next to the chart library.
- **No stylesheet.** Charts render with inline SVG attributes and styles, so there is nothing to import besides the components.

```bash
npm install motionchart motion
```

## Your first animated bar chart

```tsx
import { MotionBar, type BarDataPoint } from "motionchart";

const revenue: BarDataPoint[] = [
  { label: "Jan", value: 42 },
  { label: "Feb", value: 68 },
  { label: "Mar", value: 55 },
  { label: "Apr", value: 91 },
  { label: "May", value: 73 },
];

export function RevenueChart() {
  return (
    <MotionBar
      data={revenue}
      theme="ocean"
      showValues
      yAxisLabel="Revenue ($k)"
      ariaLabel="Monthly revenue, January to May"
    />
  );
}
```

On mount, each bar grows from the axis one after another (the default stagger is 0.05 s between elements). Hovering a bar scales and brightens it and shows a tooltip. The chart renders at 600 × 400 px unless you pass `width` and `height`.

To make it fill its container instead, use `responsive`. Pass an object to lock an aspect ratio so the height follows the width:

```tsx
<div style={{ width: "100%" }}>
  <MotionBar data={revenue} responsive={{ enabled: true, aspectRatio: 16 / 9 }} />
</div>
```

Responsive mode measures the parent with a `ResizeObserver`, so the parent needs a real width.

## Line charts and donut charts

`MotionLine` takes one series or an array of series. Each point is `{ x, y }`, and a `y` of `null` leaves a visible gap rather than drawing through missing data. With more than one series, a legend appears automatically, and a crosshair with a multi-series tooltip is on by default.

```tsx
import { MotionLine, formatCompact, type LineSeries } from "motionchart";

const traffic: LineSeries[] = [
  {
    label: "Visitors",
    data: [
      { x: "Mon", y: 1200 },
      { x: "Tue", y: 1850 },
      { x: "Wed", y: null },
      { x: "Thu", y: 2100 },
      { x: "Fri", y: 2600 },
    ],
  },
  {
    label: "Sign-ups",
    data: [
      { x: "Mon", y: 300 },
      { x: "Tue", y: 420 },
      { x: "Wed", y: 380 },
      { x: "Thu", y: 510 },
      { x: "Fri", y: 640 },
    ],
  },
];

export function TrafficChart() {
  return (
    <MotionLine
      data={traffic}
      curve="smooth"
      showArea
      drawSpeed={1.2}
      yTickFormat={formatCompact({ locale: "en-US" })}
      responsive
    />
  );
}
```

`drawSpeed` is how long, in seconds, the line takes to draw itself (1.5 by default). `curve` can be `"smooth"`, `"linear"` or `"step"`.

`formatCompact` is one of the built-in formatter factories (`formatNumber`, `formatCompact`, `formatCurrency`, `formatPercent`, `formatScientific`, `formatDate`), all thin wrappers around `Intl`. They use the runtime’s default locale unless you pass one. Pinning `locale` keeps axis labels identical on the server and in every visitor’s browser.

For a donut, give `MotionPie` an `innerRadius` between 0 and 1 (a fraction of the outer radius) and a center label:

```tsx
import { MotionPie } from "motionchart";

export function TrafficSources() {
  return (
    <MotionPie
      data={[
        { label: "Direct", value: 42 },
        { label: "Organic", value: 28 },
        { label: "Referral", value: 18 },
        { label: "Social", value: 12 },
      ]}
      theme="sunset"
      innerRadius={0.6}
      padAngle={2}
      cornerRadius={4}
      centerLabel="12.4k"
      centerSubLabel="sessions"
      legend={{ position: "right" }}
    />
  );
}
```

```demo motionchart-gallery title="Bar, line and donut charts with themes"
The bar, line and donut charts from this guide rendered live with motionchart. Switch between chart types and built-in themes, and press Replay to watch the spring entrance animation again. Each chart resizes to fit its container.
```

## Tune the animation

The `animation` prop controls entrance motion on every chart. The default is a spring (`stiffness: 120`, `damping: 14`). Lower stiffness and damping give a slower, bouncier entrance. A tween gives you a fixed duration and easing instead:

```tsx
// Softer, bouncier spring with a longer stagger
<MotionBar
  data={revenue}
  animation={{ type: "spring", stiffness: 80, damping: 10, staggerDelay: 0.08 }}
/>

// Fixed-duration tween
<MotionBar
  data={revenue}
  animation={{ type: "tween", duration: 0.5, ease: "easeInOut", staggerDelay: 0.03 }}
/>

// No entrance animation at all
<MotionBar data={revenue} animation={{ disabled: true }} />
```

Hover effects are separate. `hover={{ scale: 1.02, brightness: 1.1 }}` tones them down, and `hover={{ enabled: false }}` turns them off.

## Theme your charts

There are eight built-in themes: `midnight` (the default), `sunset`, `ocean`, `forest`, `neon`, `rose`, `ember` and `arctic`. All of them are dark except `arctic`. For your own brand, pass a full `Theme` object:

```tsx
import { MotionBar, type Theme } from "motionchart";

const brand: Theme = {
  name: "brand",
  background: "#ffffff",
  gridColor: "rgba(15, 23, 42, 0.08)",
  textColor: "#334155",
  colors: ["#cb3837", "#2563eb", "#16a34a"],
  gradients: [{ from: "#cb3837", to: "#f97316" }],
  tooltipBackground: "#0f172a",
  tooltipText: "#f8fafc",
  tooltipBorder: "rgba(15, 23, 42, 0.2)",
  glowColor: "rgba(203, 56, 55, 0.35)",
};

export const BrandedChart = () => <MotionBar data={revenue} theme={brand} />;
```

For one-off tweaks, keep a built-in theme and override pieces of it: `backgroundColor="transparent"`, `textColor`, `gridColor`, `color` (one colour for everything), `colors` (cycled by index) or `gradient={{ from, to, angle }}`. Built-in themes fill bars, slices and funnel stages with gradients. Passing `color` or `colors`, or a `color` on an individual data point, switches those elements to solid fills. That works the same way across the charts as of 0.3.0.

## Add targets, custom tooltips and export

Three props turn a pretty chart into a useful one. `referenceLines` draws goal or threshold lines, `tooltip.render` replaces the built-in tooltip content, and `toolbar` adds a download menu for CSV, SVG and PNG:

```tsx
<MotionBar
  data={revenue}
  referenceLines={[{ value: 60, axis: "y", label: "Target", color: "#22c55e" }]}
  tooltip={{
    render: ({ label, value, color }) => (
      <div>
        <strong style={{ color }}>{label}</strong>: ${value}k
      </div>
    ),
  }}
  toolbar={{ enabled: true, png: false, filename: "monthly-revenue" }}
  onBarClick={(params) => console.log(params)}
/>
```

For long series, pass `viewport` to `MotionBar` (vertical bars), `MotionLine`, `MotionCandlestick`, `MotionScatter`, `MotionGantt` or `MotionHeatmap`. Once the data has more than `threshold` points (20 by default), the chart shows a window of it, with scroll-wheel zoom, drag-to-pan and pinch on touch devices. Smaller datasets render normally. Use `true` for the defaults, or an object to add a minimap strip or set the starting window:

```tsx
<MotionBar data={dailyData} viewport />

<MotionBar data={dailyData} viewport={{ minimap: true, defaultRange: [0, 30] }} />
```

## Use it in Next.js

The published build has no `"use client"` directive, and the components use hooks. In the App Router, import them from a Client Component. Keep data fetching in the Server Component and pass the data down:

```tsx
// app/dashboard/revenue-chart.tsx
"use client";

import { useReducedMotion } from "motion/react";
import { MotionBar, type BarDataPoint } from "motionchart";

export function RevenueChart({ data }: { data: BarDataPoint[] }) {
  const reduceMotion = useReducedMotion();

  return (
    <MotionBar
      data={data}
      responsive
      animation={reduceMotion ? { disabled: true } : undefined}
    />
  );
}
```

```tsx
// app/dashboard/page.tsx (a Server Component)
import { RevenueChart } from "./revenue-chart";

export default async function DashboardPage() {
  const data = [
    { label: "Q1", value: 120 },
    { label: "Q2", value: 185 },
  ];
  return <RevenueChart data={data} />;
}
```

Server rendering works too. The charts produce valid SVG with `renderToString`, including axis labels and the `aria-label`. Bars and lines start at their pre-animation state in the server HTML and animate once React takes over in the browser.

## When to use something else

motionchart is young (0.3.x) and built around presentation. If you need a long-established, widely used React charting library with a large community, look at [Recharts](https://recharts.org) or [Nivo](https://nivo.rocks). If you are plotting many thousands of points, a canvas-based library such as [Chart.js](https://www.chartjs.org) will usually cope better than any SVG renderer, because every SVG mark is a DOM node. For fully custom visualizations, [D3](https://d3js.org) gives you the low-level building blocks.

## FAQ

### Does motionchart work with the Next.js App Router?

Yes, from a Client Component. Put `"use client"` at the top of the file that imports the chart, and render that component from your server page. The Pages Router, Remix and other SSR setups can import the charts directly.

### Is it written in TypeScript?

Yes. Every component’s props and every data shape are exported from the package root (`MotionBarProps`, `BarDataPoint`, `LineSeries`, `Theme`, `ViewportConfig` and so on). From 0.3.0, `tooltip` and `viewport` accept booleans as well as config objects, so `tooltip={false}` and `viewport` both type-check.

### Does it respect prefers-reduced-motion?

Not automatically. motionchart doesn’t read the setting itself, so pair Motion’s `useReducedMotion()` hook with `animation={{ disabled: true }}`, as in the Next.js example above.

### How do I make charts match a light or dark UI?

Use `arctic` for light backgrounds and any of the other seven themes for dark ones, or switch the `theme` prop based on your app’s colour mode. If your page already has a background, `backgroundColor="transparent"` lets the chart sit on it.

---

Install it with `npm install motionchart motion`. The full prop reference for all 14 charts is in the [README on npm](https://www.npmjs.com/package/motionchart).
