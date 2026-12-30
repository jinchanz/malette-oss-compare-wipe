# Show HN Draft

> **Scheduled Wave:** Wave 5 · `2027-01-19` (staggered 7 days after Wave 4 `<optical-lens-blur>` on `2027-01-12`; do not post automatically).

## Title Options

1. `Show HN: <before-after-wipe> – <15KB wipe slider with PNG and 60fps video export`
2. `Show HN: Zero-dependency MIT before/after slider that exports MP4/WebM sweeps`

## Post Body

Hey HN,

Before/after comparison sliders are usually a 50-line DOM demo — until you actually try to share the comparison on Reels, Shorts, or in a slide deck. Most people end up reaching for `html2canvas` (which breaks on cross-origin images or mismatched aspect ratios) or screen-recording the browser window while dragging a mouse unevenly.

I pulled the comparison stage and export pipeline from https://malette.app/compare/ into a standalone, zero-dependency, MIT-licensed Web Component (`<before-after-wipe>`, <15 KB gzipped minified) that handles both interaction and clean offscreen media synthesis locally:

```html
<script type="module" src="./dist/before-after-wipe.min.js"></script>
<before-after-wipe
  before-src="raw.jpg"
  after-src="graded.jpg"
  before-label="Flat Raw"
  after-label="Relit 3400K"
  aspect="4:5"
  hold-to-peek
></before-after-wipe>
```

Four engineering details worth sharing:

1. **Zero `getBoundingClientRect()` reflows during `pointermove`**: Stage width is cached via `ResizeObserver` and refreshed once on `pointerdown`. Every `pointermove` computes the percentage from cached numbers and coalesces CSS `--wipe-pos`, ARIA `aria-valuetext`, and `wipechange` events into a single `requestAnimationFrame`.
2. **Deterministic cubic-bezier sweep & pure cover-crop geometry**: Both `computeCoverCrop()` (matching `object-fit: cover` identically across `16:10`, `4:5`, `9:16`, and `1:1`) and `computeSweepTimeline()` (`50% -> 14% -> 88% -> 50%` with zero-slope reversal endpoints solved by Newton-Raphson + bisection fallback) are pure functions testable directly in Node with zero DOM.
3. **Codec-priority `MediaRecorder` export with even encoder dims**: `exportSweepVideo()` probes `video/mp4;codecs=avc1` → `video/mp4` → `video/webm;codecs=vp9` → `video/webm`, snaps canvas dimensions to even integers so H.264 encoders don't reject odd widths/heights, drives `captureStream(fps)` + `MediaRecorder`, and resolves `{ blob, mimeType, extension }`. When `MediaRecorder` is absent, it throws a typed `BeforeAfterWipeError` (`MEDIA_RECORDER_UNSUPPORTED`).
4. **Hold-to-peek & WCAG slider hygiene**: Pressing and holding stationary on the stage for `180ms` (or holding `Space` while focused) peeks 100% original without mutating `position`; moving `>=5px` cancels the hold timer and transitions cleanly into dragging. Arrow keys step `±2%` (`Shift+Arrow` `±10%`, `Home`/`End` `0%`/`100%`, RTL-aware), and `disconnectedCallback` aborts active recordings, clears timers/observers, and revokes owned `ObjectURL`s.

Tradeoffs / honest limitations:
- `MediaRecorder` records on a real-time wall clock, so exporting a 3-second `60fps` sweep video takes ~3 seconds (frame-accurate offline WebCodecs muxing would add significant complexity and bundle size).
- Remote images need CORS headers (`crossorigin="anonymous"`) or same-origin/blob/data URLs so the export canvas isn't tainted.
- Depending on browser/OS support, Chromium encodes WebM/VP9 more often than MP4/H.264, while Safari prefers MP4/AVC1.

Online no-signup studio: https://malette.app/compare/

Sister MIT zero-dependency client-side tools in the same family:
- https://malette.app/relight/ (`<relight-portrait>`)
- https://malette.app/3d-photo/ (`<depth-parallax-photo>`)
- https://malette.app/lens-blur/ (`<optical-lens-blur>`)
- https://malette.app/exif-cleaner/ (`malette-exif-cleaner`)

Happy to answer questions on zero-reflow pointer handling, `captureStream` quirks, or keeping Web Components tiny without a bundler runtime.
