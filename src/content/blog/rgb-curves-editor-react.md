---
title: "How to Build a Lightroom-Style RGB Curves Editor in React"
description: "Add a Photoshop/Lightroom-style tone curve editor to a React app, then apply the 256-value lookup tables it produces to an image on a canvas."
date: 2026-12-04
updated: 2026-12-08
packages: [rgb-curve]
tags: [react, color-grading, canvas, image-editing]
tldr: "Render <RGBCurve onChange={…} /> to get a Lightroom-style curves editor; every change gives you the control points and a 256-entry lookup table per channel. Run each pixel through those tables with applyLUT to grade an image on a canvas. Use rgb-curve 1.1.0 or later."
---

Render `<RGBCurve />` from the rgb-curve package. You get a curves editor with Master, Red, Green and Blue channels, and its `onChange` hands you both the control points and a 256-entry lookup table (LUT) per channel. Running each pixel of an image through those tables applies the grade.

This guide uses [rgb-curve](/packages/rgb-curve) to build the editor, wire it to a photo on a `<canvas>`, add presets and a histogram, and restyle it.

## How a curves editor works

A tone curve maps every input brightness (0–255) to an output brightness. The diagonal line from (0, 0) to (255, 255) changes nothing. Drag the middle up and the image gets brighter; make an S-shape and it gains contrast.

rgb-curve keeps a list of control points for each channel and fits a smooth spline through them. From that spline it builds a **LUT**: a `Uint8Array` of 256 values where `lut.red[100]` is the new red value for an input of 100. Applying a curve to a pixel is then just three array lookups, which is why it’s practical to run on every pixel of a photo.

The bundled `applyLUT(r, g, b, lut)` helper runs each value through its own channel’s curve first, then through the master curve.

## Install

```bash
npm install rgb-curve
```

React and React DOM 18 or newer are peer dependencies; there are no other dependencies. All styling is done with inline styles, so there’s no CSS file to import.

> [!IMPORTANT]
> Make sure you get **1.1.0 or later**. Version 1.0.2 was published without its compiled files, so importing it fails with a “module not found” error. If your lockfile pins it, run `npm install rgb-curve@latest`.

## Render the editor

```tsx
import { RGBCurve } from 'rgb-curve';

export function CurvesPanel() {
  return (
    <RGBCurve
      width={280}
      height={280}
      onChange={({ points, lut, activeChannel }) => {
        console.log(activeChannel, points[activeChannel]);
        console.log('mid-grey now maps to', lut.master[128]);
      }}
    />
  );
}
```

`width` and `height` are in CSS pixels and default to 300. The canvas is scaled by `devicePixelRatio`, so lines stay sharp on high-density screens.

How the editor behaves, verified against the published code:

- **Click** (or tap) anywhere on the graph to add a point there. Clicks within 5 units of an existing point’s x position are ignored.
- **Drag** a point to move it, with a mouse, finger or pen. The drag keeps tracking if you move outside the graph. Points can’t be dragged past their neighbours, and the two end points stay pinned to x = 0 and x = 255 (you can still move them up and down).
- **Double-click** a point to remove it. The end points can’t be removed.
- **Use the keyboard** (1.2.0 and later). Tab moves through the channel tabs and the points, each of which is a slider for screen readers. The arrow keys move the focused point by 1, or by 10 with Shift. Delete or Backspace removes it, and Insert or `+` adds a new point halfway to the next one.
- **Tabs** switch between Master, Red, Green and Blue. Hide them with `showTabs={false}`, or drive them yourself with `activeChannel` and `onChannelChange`.

One detail that catches people out: **`onChange` only fires when the curve changes**, either from an edit or from a ref method. It doesn’t fire on mount. If you need the starting LUT, build it yourself with `generateLUT`, as in the next section.

## Apply the curve to an image

The cleanest setup is to keep the points in your own state (controlled mode), derive the LUT from them with `generateLUT`, and re-apply it in an effect. That way presets and reset buttons update the image too, not only mouse edits:

```tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { RGBCurve, applyLUT, generateLUT, getDefaultChannelPoints, type ChannelPoints } from 'rgb-curve';

const contrast: ChannelPoints = {
  ...getDefaultChannelPoints(),
  master: [
    { x: 0, y: 0 },
    { x: 64, y: 48 },
    { x: 192, y: 208 },
    { x: 255, y: 255 },
  ],
};

export function PhotoCurves({ src }: { src: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [original, setOriginal] = useState<ImageData | null>(null);
  const [points, setPoints] = useState<ChannelPoints>(getDefaultChannelPoints);
  const lut = useMemo(() => generateLUT(points), [points]);

  // Load the photo once and keep a copy of its untouched pixels.
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      setOriginal(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };
    img.src = src;
  }, [src]);

  // Re-apply the curves to the original pixels whenever they change.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !original) return;

    const out = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height);
    const px = out.data;
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = applyLUT(px[i], px[i + 1], px[i + 2], lut);
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
    }
    ctx.putImageData(out, 0, 0);
  }, [original, lut]);

  return (
    <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
      <div>
        <RGBCurve points={points} onChange={(data) => setPoints(data.points)} />
        <button onClick={() => setPoints(contrast)}>Contrast</button>
        <button onClick={() => setPoints(getDefaultChannelPoints())}>Reset</button>
      </div>
      <canvas ref={canvasRef} style={{ maxWidth: '100%' }} />
    </div>
  );
}
```

Tested against a grey ramp, the Contrast preset mapped input values 64, 128 and 192 to 48, 128 and 208, and Reset restored them.

```demo rgb-curve-editor title="Curves editor grading a live image"
The rgb-curve editor wired to a test image on a canvas: drag the Master, Red, Green or Blue curve and the lookup table is applied to every pixel as you edit. Try the Contrast, Fade, Warm and Cool presets, compare against the original, and watch where mid-grey 128 ends up.
```

A few notes:

- **Always start from the original pixels.** Applying a LUT to an already-graded image compounds the changes.
- **Cross-origin images** need CORS headers from their server, or `getImageData` throws because the canvas is “tainted”.
- **Large photos** mean millions of lookups per change, on the main thread. If dragging feels sluggish, grade a downscaled preview while editing and apply the curve to the full-size image on export.
- If you pass `interpolation="catmullRom"` to the editor, pass the same value to `generateLUT(points, 'catmullRom')` so the image matches the curve on screen.

## Presets and reset without controlled state

If you’d rather let the component own its state, use `defaultPoints` for the starting curve and a ref for the actions:

```tsx
import { useRef } from 'react';
import { RGBCurve, type RGBCurveRef } from 'rgb-curve';

export function UncontrolledCurves() {
  const curveRef = useRef<RGBCurveRef>(null);

  return (
    <>
      <RGBCurve
        ref={curveRef}
        defaultPoints={{ master: [{ x: 0, y: 0 }, { x: 128, y: 150 }, { x: 255, y: 255 }] }}
        onChange={({ lut }) => console.log(lut.master[128])}
      />
      <button onClick={() => curveRef.current?.resetChannel('red')}>Reset red</button>
      <button onClick={() => curveRef.current?.reset()}>Reset all</button>
    </>
  );
}
```

The ref also has `getLUT()`, `getPoints()` and `setPoints(points)`. Calls that change the curve fire `onChange` as well.

## Show a histogram behind the curve

Pass `showHistogram` and 256 counts in `histogramData`, one per brightness level. The editor scales the bars so the largest count fills the height, so you can pass raw pixel counts straight in. Any array of numbers works; use a `Uint32Array` or a plain `number[]`, because an 8-bit `Uint8Array` would wrap around above 255:

```tsx
export function histogramFrom(image: ImageData): Uint32Array {
  const counts = new Uint32Array(256);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const luma = Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
    counts[luma]++;
  }
  return counts;
}
```

Then render `<RGBCurve showHistogram histogramData={histogramFrom(original)} />`. You can also turn the histogram on with `styles.histogram.show`, next to its `opacity` and `fillColor`; if you set both, the `showHistogram` prop wins.

## Change the look

The default theme is dark. Everything visual goes through the `styles` prop, which is merged over the defaults, so you only pass what you change. Here’s a light theme:

```tsx
<RGBCurve
  styles={{
    container: { background: '#f5f5f5', padding: 12 },
    canvasWrapper: { background: '#ffffff', border: '1px solid #e0e0e0' },
    grid: { color: '#e0e0e0', diagonalColor: '#d0d0d0', subdivisions: 4 },
    curve: { master: { color: '#333333', width: 2, shadowBlur: 0 } },
    controlPoint: { fill: '#ffffff', stroke: '#333333', activeFill: '#ffca28' },
    tabs: { background: '#e0e0e0', tab: { color: '#666666', activeColor: '#000000', activeBackground: '#ffffff' } },
  }}
/>
```

`container` and `canvasWrapper` take any React `CSSProperties`. `grid`, `curve` (one entry per channel), `controlPoint`, `tabs` and `histogram` take the options shown above, and `className` is applied to the outer container.

## When to use something else

- **Fluid layouts:** the editor is a fixed pixel size. To fill a resizable panel, measure the panel and pass `width` and `height` yourself.
- **Video or very large images in real time:** apply the LUT on the GPU, for example as a WebGL texture lookup, instead of a JavaScript loop. You can still use rgb-curve for the UI and pass its LUT to the shader.
- **Just brightness or contrast:** CSS `filter: brightness() contrast()` needs no editor at all.

## FAQ

### Does it work with Next.js?

Yes, in a client component. The package uses React state and effects and doesn’t ship a `'use client'` directive, so add `'use client'` to the file that renders `<RGBCurve>`. It server-renders without errors; the canvas is drawn once it mounts in the browser.

### Does it work on touch screens?

Yes, from 1.1.0. The editor uses pointer events, so adding and dragging points works with a finger or a pen, and the page doesn’t scroll while you drag on the graph. Removing a point is a double-click, which touch browsers don’t reliably send, so give touch users a way out such as a Reset button that calls `curveRef.current?.reset()`.

### What’s the difference between monotone and Catmull-Rom interpolation?

`monotone` (the default) is a monotone cubic spline, so the curve never overshoots between your points. `catmullRom` gives a slightly looser curve that can overshoot; the output is clamped to 0–255 either way.

### Does it include TypeScript types?

Yes. `RGBCurveProps`, `RGBCurveRef`, `ChannelPoints`, `CurvePoint`, `LUTData`, `CurveChangeData` and the style interfaces are all exported.

### Can I use the LUT without the component?

Yes. `generateLUT`, `generateChannelLUT`, `applyLUT` and `getDefaultChannelPoints` are plain functions, so you can apply a saved curve on export, or in a Web Worker, without rendering the editor.

---

Install it with `npm install rgb-curve`. There’s a [live demo](https://littleboy9.github.io/rgb-curve/), and the source is on [GitHub](https://github.com/LittleBoy9/rgb-curve).
