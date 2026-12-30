# `<before-after-wipe>`

A **zero-dependency, MIT-licensed, <15 KB gzipped** Custom Element (`<before-after-wipe>`) for **zero-reflow `60fps` before/after image comparison**, hold-to-peek original reveal, **offscreen high-resolution split PNG export**, and **client-side `60fps` MP4/WebM sweep video synthesis** — running **Airplane Mode offline** with **no cloud upload**.

- **Zero-reflow `60fps` pointer & touch drag** — caches stage bounds in `ResizeObserver` and once on `pointerdown` (`0` `getBoundingClientRect()` calls during `pointermove`), coalescing clip-path, handle position, ARIA updates, and `wipechange` events inside `requestAnimationFrame`.
- **Offscreen Split PNG synthesis (no DOM screenshot library)** — `exportSplitBlob()` composites centered `object-fit: cover` slices, an anti-aliased divider hairline, chevron handle, and frosted corner pills directly on a high-res Canvas 2D surface up to `4096 px`.
- **Client-side `60fps` sweep video export for Reels / Shorts / social feeds** — `exportSweepVideo()` probes `video/mp4;codecs=avc1` → `video/mp4` → `video/webm;codecs=vp9` → `video/webm`, drives a deterministic cubic-bezier back-and-forth sweep (`50% -> 14% -> 88% -> 50%`) through `captureStream` + `MediaRecorder`, guarantees even encoder dimensions, and returns `{ blob, mimeType, extension }`.
- **Hold-to-peek & full WCAG slider accessibility** — press and hold on the stage (or `Space` when focused) to inspect 100% original without losing your split position; `role="slider"` supports `ArrowLeft/Right` (`±2%`), `Shift+Arrow` (`±10%`), `Home` (`0%`), `End` (`100%`), `aria-valuetext`, RTL direction awareness, and `prefers-reduced-motion`.
- **100% private & leak-free** — runs completely locally (`no cloud upload`), revokes owned `ObjectURL`s, cancels timers/RAF loops, and aborts active `MediaStream` tracks inside `disconnectedCallback`.

> **Want to drop in photos and export a `9:16` / `4:5` / `16:10` comparison card or 3-second wipe video right now?**  
> Try the free, no-sign-up browser studio (runs locally on your device, no cloud upload) at **[malette.app/compare/](https://malette.app/compare/)**.  
> Explore our four sister zero-dependency MIT client-side media packages:
> - **`<relight-portrait>`** — WebGL 2.5D depth-to-normal portrait relighting & Kelvin color temperature (**[malette.app/relight/](https://malette.app/relight/)**)
> - **`<depth-parallax-photo>`** — WebGL 3D depth-map camera parallax with gyro & pointer damping (**[malette.app/3d-photo/](https://malette.app/3d-photo/)**)
> - **`<optical-lens-blur>`** — WebGL1 dual-pass optical bokeh & `60fps` touch drag-to-refocus (**[malette.app/lens-blur/](https://malette.app/lens-blur/)**)
> - **`malette-exif-cleaner`** — Lossless binary JPEG/PNG/WebP EXIF, GPS & C2PA metadata stripper (**[malette.app/exif-cleaner/](https://malette.app/exif-cleaner/)**)

## Comparison vs. Traditional DOM Sliders

| Capability | `img-comparison-slider` | `react-compare-image` | **`<before-after-wipe>`** |
| :--- | :--- | :--- | :--- |
| **Framework & runtime dependencies** | Vanilla Web Component (`0` deps) | Requires React (`react` + `react-dom`) | **Pure ES Module Web Component (`0` deps)** |
| **Bundle size (minified gzip)** | ~`4–6 KB` | ~`10 KB` (+ React runtime) | **`<15 KB` gzip** (includes full export compositor) |
| **`pointermove` layout reflows** | Reads element geometry on move / layout-dependent | Reads bounding rect during move/drag events | **`0` `getBoundingClientRect()` calls during `pointermove`** (`ResizeObserver` + `rAF` coalesced) |
| **Hold-to-peek original** | Not built in | Not built in | **Built in** (`hold-to-peek` attr, `Space` key, `setPeeking()`) |
| **Offscreen Split PNG export** | Not built in (requires `html2canvas`/custom code) | Not built in | **Built in** (`exportSplitBlob()`, pure `object-fit: cover` Canvas 2D) |
| **`60fps` MP4/WebM sweep video export** | Not built in | Not built in | **Built in** (`exportSweepVideo()`, codec priority probe + even dims) |
| **Deterministic Node-testable math** | N/A | N/A | **Yes** (`computeCoverCrop`, `computeSweepTimeline`, `stepPositionByKey`) |

*Capabilities reflect typical published DOM-only slider packages vs. this component's built-in offscreen synthesis API.*

## Quick Start

### 1. HTML + ES Module

```html
<script type="module" src="./dist/before-after-wipe.min.js"></script>

<before-after-wipe
  before-src="./before.jpg"
  after-src="./after.jpg"
  before-label="Original"
  after-label="Graded"
  position="50"
  aspect="4:5"
  hold-to-peek
  alt="Original vs. graded comparison"
></before-after-wipe>
```

### 2. JavaScript / TypeScript API

```js
import 'before-after-wipe';

const el = document.querySelector('before-after-wipe');

el.addEventListener('wipechange', (ev) => {
  console.log(ev.detail); // { position, previousPosition, source }
});

el.setPosition(35);
el.swap({ swapLabels: true });

// Export high-res offscreen split PNG (no DOM screenshot library)
const pngBlob = await el.exportSplitBlob({
  aspect: '4:5',
  maxSide: 1920,
  type: 'image/png',
});

// Synthesize a 3-second 60fps MP4/WebM sweep video locally
const { blob, mimeType, extension, width, height } = await el.exportSweepVideo({
  aspect: '9:16',
  durationMs: 3000,
  fps: 60,
  maxSide: 1080,
  onProgress: (p) => console.log(`${Math.round(p * 100)}%`),
});
```

## Attributes & Properties

| Attribute | Property | Default | Description |
| :--- | :--- | :--- | :--- |
| `before-src` | `beforeSrc` | `""` | Source URL, blob URL, or data URL for the left ("before") image. |
| `after-src` | `afterSrc` | `""` | Source URL, blob URL, or data URL for the right ("after") image. |
| `before-label` | `beforeLabel` | `"Before"` | Corner pill text on the left side (empty hides badge). |
| `after-label` | `afterLabel` | `"After"` | Corner pill text on the right side (empty hides badge). |
| `position` | `position` | `50` | Split divider percentage clamped to `0..100`. |
| `aspect` | `aspect` | `"auto"` | Container & default export ratio (`"auto"`, `"16:10"`, `"16:9"`, `"4:5"`, `"9:16"`, `"1:1"`, or `"W:H"`). |
| `hold-to-peek` | `holdToPeek` | `false` | Boolean attribute enabling press-and-hold (180ms) or `Space` to peek 100% original without changing `position`. |
| `crossorigin` | `crossOrigin` | `""` | CORS mode for remote assets (`"anonymous"` or `"use-credentials"`). |
| `interactive` | `interactive` | `true` | Set `interactive="false"` to lock controls and restore `touch-action: auto`. |
| `disabled` | `disabled` | `false` | Disables pointer/keyboard interaction and removes from tab order. |
| `alt` | — | `"Before and after image comparison slider"` | Accessible `aria-label` applied to the slider handle. |

## Methods, Pure Math & Styling Hooks

- `setPosition(pct, { source, silent })` — Clamps to `0..100`, updates visual CSS var + ARIA, and dispatches `wipechange`.
- `setPeeking(active, source)` — Temporarily reveals 100% before image without mutating `position`; dispatches `peekchange`.
- `swap({ swapLabels })` — Swaps `beforeSrc` and `afterSrc` (and optionally labels); dispatches `wipechange` with `source: 'swap'`.
- `exportSplitBlob({ format, aspect, maxSide, type, quality, position, withHandle, withLabels })` — Returns a `Promise<Blob>`.
- `exportSweepVideo({ aspect, format, durationMs, fps, maxSide, startPosition, minPosition, maxPosition, onProgress })` — Returns `{ blob, mimeType, containerMime, extension, width, height, durationMs, fps }`; throws `BeforeAfterWipeError` with `code: 'MEDIA_RECORDER_UNSUPPORTED'` if unsupported.
- `getState()` — Snapshot of current position, aspect, image readiness, peeking, and export status.
- **Pure exports (`before-after-wipe/math`)**: `computeCoverCrop`, `computeSweepTimeline`, `cubicBezier`, `stepPositionByKey`, `resolveAspectRatio`, `resolveExportDimensions`, `pickSupportedVideoMime`, `parseVideoMimeInfo`.
- **Events**: `wipechange`, `peekchange`, `wipe-ready`, `wipe-error`.

```css
before-after-wipe {
  max-width: 480px;
  --baw-radius: 12px;
  --baw-line-color: #ffffff;
  --baw-line-width: 2px;
  --baw-handle-bg: #ffffff;
  --baw-handle-fg: #111318;
  --baw-focus-color: #f6c453;
  --baw-badge-bg: rgba(10, 12, 18, 0.78);
  --baw-badge-fg: #f9fafb;
}

before-after-wipe::part(handle) {
  cursor: grab;
}
```

## Five-Tool Client-Side Media Matrix

| Free Browser Tool | URL | What Runs Locally (No Cloud Upload) |
| :--- | :--- | :--- |
| **Before/After Compare & Video Export** | **[malette.app/compare/](https://malette.app/compare/)** | Drag comparison, hold-to-peek, high-res split PNG card & 3s `9:16` / `4:5` / `16:10` sweep video export. |
| **3D Portrait Relighting** | **[malette.app/relight/](https://malette.app/relight/)** | Client-side 2.5D surface normal reconstruction & interactive 3D studio light rig. |
| **3D Photo Depth Parallax** | **[malette.app/3d-photo/](https://malette.app/3d-photo/)** | Interactive 3D camera parallax & `9:16` vertical loop export. |
| **Optical Lens Blur (Neural Depth)** | **[malette.app/lens-blur/](https://malette.app/lens-blur/)** | Client-side monocular depth estimation + dual-pass bokeh + lossless PNG export. |
| **Lossless EXIF / C2PA Cleaner** | **[malette.app/exif-cleaner/](https://malette.app/exif-cleaner/)** | Binary container metadata inspection & byte-preserving stripping for JPEG/PNG/WebP. |

## Local Build, Tests & Offline Demo

```bash
npm run build         # Bundles dist/before-after-wipe.min.js and enforces <15 KB gzip limit
npm test              # Runs Node unit, cover-crop, bezier timeline, keyboard & hygiene tests
npm run test:browser  # Runs offline Playwright checks across 1440x900 & 390x844 light/dark
npm run demo          # Serves the offline interactive demo at http://127.0.0.1:4177/demo/
```

## License

MIT — see [LICENSE](./LICENSE).
