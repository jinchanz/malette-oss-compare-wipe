// before-after-wipe (MIT License) — zero-dependency 60fps wipe slider & sweep video exporter
export const DEFAULT_POSITION = 50;
export const DEFAULT_ASPECT = 'auto';
export const DEFAULT_MAX_SIDE = 1920;
export const DEFAULT_VIDEO_DURATION_MS = 3000;
export const DEFAULT_VIDEO_FPS = 60;
export const DEFAULT_VIDEO_MAX_SIDE = 1280;
export const MAX_EXPORT_SIDE = 4096;
export const MAX_VIDEO_EXPORT_SIDE = 1920;

export const ASPECT_PRESETS = Object.freeze({
  '16:10': 16 / 10,
  '16:9': 16 / 9,
  '4:5': 4 / 5,
  '9:16': 9 / 16,
  '1:1': 1,
});

export const FORMAT_PRESETS = Object.freeze({
  landscape: '16:10',
  widescreen: '16:9',
  portrait: '4:5',
  vertical: '9:16',
  square: '1:1',
});

export const VIDEO_MIME_CANDIDATES = Object.freeze([
  'video/mp4;codecs=avc1',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm',
]);

export function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return num < min ? min : num > max ? max : num;
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}

export function clampPosition(value, fallback = DEFAULT_POSITION) {
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
    return clamp(fallback, 0, 100);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return clamp(fallback, 0, 100);
  const clamped = num < 0 ? 0 : num > 100 ? 100 : num;
  return Math.round(clamped * 100) / 100;
}

export function resolveAspectRatio(aspect, naturalWidth = 1600, naturalHeight = 1000) {
  const fallback =
    Number.isFinite(naturalWidth) &&
    naturalWidth > 0 &&
    Number.isFinite(naturalHeight) &&
    naturalHeight > 0
      ? naturalWidth / naturalHeight
      : 16 / 10;

  if (aspect === null || aspect === undefined) return fallback;
  const raw = String(aspect).trim().toLowerCase();
  if (!raw || raw === 'auto') return fallback;

  const presetKey = Object.prototype.hasOwnProperty.call(FORMAT_PRESETS, raw)
    ? FORMAT_PRESETS[raw]
    : raw;
  if (Object.prototype.hasOwnProperty.call(ASPECT_PRESETS, presetKey)) {
    return ASPECT_PRESETS[presetKey];
  }

  const ratioMatch = presetKey.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/);
  if (ratioMatch) {
    const w = Number(ratioMatch[1]);
    const h = Number(ratioMatch[2]);
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      return clamp(w / h, 0.2, 5);
    }
  }

  return fallback;
}

export function normalizeAspectToken(aspect) {
  const raw = String(aspect ?? DEFAULT_ASPECT).trim().toLowerCase();
  if (!raw || raw === 'auto') return 'auto';
  if (Object.prototype.hasOwnProperty.call(FORMAT_PRESETS, raw)) {
    return FORMAT_PRESETS[raw];
  }
  if (Object.prototype.hasOwnProperty.call(ASPECT_PRESETS, raw)) return raw;
  const m = raw.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/);
  if (m && Number(m[1]) > 0 && Number(m[2]) > 0) return `${m[1]}:${m[2]}`;
  return 'auto';
}

export function resolveExportDimensions(options = {}) {
  const {
    format,
    aspect,
    maxSide = DEFAULT_MAX_SIDE,
    naturalWidth = 1600,
    naturalHeight = 1000,
    even = false,
    minSide = 64,
    maxCap = MAX_EXPORT_SIDE,
  } = options;

  const ratioInput =
    aspect && String(aspect).trim() !== ''
      ? aspect
      : format && Object.prototype.hasOwnProperty.call(FORMAT_PRESETS, String(format).toLowerCase())
        ? FORMAT_PRESETS[String(format).toLowerCase()]
        : 'auto';

  const ratio = resolveAspectRatio(ratioInput, naturalWidth, naturalHeight);
  const targetMax = clamp(maxSide, minSide, maxCap);

  let width;
  let height;
  if (ratio >= 1) {
    width = targetMax;
    height = targetMax / ratio;
  } else {
    height = targetMax;
    width = targetMax * ratio;
  }

  if (even) {
    width = Math.max(2, Math.round(width / 2) * 2);
    height = Math.max(2, Math.round(height / 2) * 2);
  } else {
    width = Math.max(1, Math.round(width));
    height = Math.max(1, Math.round(height));
  }

  return { width, height, ratio };
}

/**
 * Pure centered `object-fit: cover` crop rectangle matching CanvasRenderingContext2D.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh).
 */
export function computeCoverCrop(srcWidth, srcHeight, destWidth, destHeight) {
  if (
    !Number.isFinite(srcWidth) ||
    !Number.isFinite(srcHeight) ||
    !Number.isFinite(destWidth) ||
    !Number.isFinite(destHeight) ||
    srcWidth <= 0 ||
    srcHeight <= 0 ||
    destWidth <= 0 ||
    destHeight <= 0
  ) {
    throw new RangeError('computeCoverCrop requires positive finite source and destination dimensions');
  }

  const scale = Math.max(destWidth / srcWidth, destHeight / srcHeight);
  const sw = destWidth / scale;
  const sh = destHeight / scale;
  const sx = (srcWidth - sw) / 2;
  const sy = (srcHeight - sh) / 2;

  return {
    sx,
    sy,
    sw,
    sh,
    dx: 0,
    dy: 0,
    dw: destWidth,
    dh: destHeight,
    scale,
  };
}

function sampleBezier(a, b, t) {
  const c = 3 * a;
  const d = 3 * (b - a) - c;
  const e = 1 - c - d;
  return ((e * t + d) * t + c) * t;
}

function sampleBezierSlope(a, b, t) {
  const c = 3 * a;
  const d = 3 * (b - a) - c;
  const e = 1 - c - d;
  return (3 * e * t + 2 * d) * t + c;
}

/**
 * Evaluates a CSS-compatible cubic-bezier(p1x, p1y, p2x, p2y) curve at normalized time `t` in [0, 1].
 */
export function cubicBezier(p1x, p1y, p2x, p2y, t) {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  const x1 = clamp01(p1x);
  const x2 = clamp01(p2x);

  // Newton-Raphson with bounded bisection fallback guarantees convergence to 1e-7.
  let u = x;
  for (let i = 0; i < 8; i++) {
    const err = sampleBezier(x1, x2, u) - x;
    if (Math.abs(err) < 1e-7) return sampleBezier(p1y, p2y, u);
    const slope = sampleBezierSlope(x1, x2, u);
    if (Math.abs(slope) < 1e-6) break;
    u = clamp01(u - err / slope);
  }

  let lo = 0;
  let hi = 1;
  u = x;
  for (let i = 0; i < 20; i++) {
    const err = sampleBezier(x1, x2, u) - x;
    if (Math.abs(err) < 1e-7) break;
    if (err < 0) lo = u;
    else hi = u;
    u = (lo + hi) * 0.5;
  }
  return sampleBezier(p1y, p2y, u);
}

/**
 * Deterministic back-and-forth cubic-bezier wipe sweep:
 * startPosition (50%) -> minPosition (14%) -> maxPosition (88%) -> startPosition (50%).
 */
export function computeSweepTimeline(progress, options = {}) {
  const p = clamp01(progress);
  const start = clampPosition(options.startPosition, 50);
  const rawMin = clampPosition(options.minPosition, 14);
  const rawMax = clampPosition(options.maxPosition, 88);
  const low = Math.min(rawMin, rawMax);
  const high = Math.max(rawMin, rawMax);

  const ease = (t) => cubicBezier(0.65, 0, 0.35, 1, t);

  if (p <= 0.3) {
    const local = ease(p / 0.3);
    return start + (low - start) * local;
  }
  if (p <= 0.72) {
    const local = ease((p - 0.3) / 0.42);
    return low + (high - low) * local;
  }
  const local = ease((p - 0.72) / 0.28);
  return high + (start - high) * local;
}

/**
 * Computes the next slider position for WCAG keyboard interactions.
 * Returns null for unhandled keys.
 */
export function stepPositionByKey(position, key, options = {}) {
  const current = clampPosition(position, DEFAULT_POSITION);
  const step = options.shiftKey ? 10 : 2;
  const dir = options.rtl ? -1 : 1;

  switch (key) {
    case 'ArrowLeft':
      return clampPosition(current - step * dir);
    case 'ArrowRight':
      return clampPosition(current + step * dir);
    case 'ArrowDown':
      return clampPosition(current - step);
    case 'ArrowUp':
      return clampPosition(current + step);
    case 'Home':
      return 0;
    case 'End':
      return 100;
    default:
      return null;
  }
}

export function pickSupportedVideoMime(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return null;
  for (const mime of VIDEO_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // Continue probing fallback codecs if browser throws on codec string.
    }
  }
  return null;
}

export function parseVideoMimeInfo(mimeType) {
  const raw = String(mimeType || '').trim();
  const isMp4 = raw.toLowerCase().includes('mp4');
  return {
    mimeType: raw || (isMp4 ? 'video/mp4' : 'video/webm'),
    containerMime: isMp4 ? 'video/mp4' : 'video/webm',
    extension: isMp4 ? 'mp4' : 'webm',
  };
}

export class BeforeAfterWipeError extends Error {
  constructor(message, code = 'EXPORT_FAILED', cause) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = 'BeforeAfterWipeError';
    this.code = code;
  }
}

const IMAGE_MIME_BY_SHORT = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

const STYLES = `
:host {
  display: block;
  position: relative;
  box-sizing: border-box;
  contain: layout style;
  width: 100%;
  --_radius: var(--baw-radius, 12px);
  --_bg: var(--baw-bg, #0d1017);
  --_line-color: var(--baw-line-color, #ffffff);
  --_line-width: var(--baw-line-width, 2px);
  --_handle-bg: var(--baw-handle-bg, #ffffff);
  --_handle-fg: var(--baw-handle-fg, #111318);
  --_focus-color: var(--baw-focus-color, #f6c453);
  --_badge-bg: var(--baw-badge-bg, rgba(10, 12, 18, 0.78));
  --_badge-fg: var(--baw-badge-fg, #f9fafb);
}

:host([hidden]) {
  display: none !important;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.stage {
  position: relative;
  width: 100%;
  height: 100%;
  max-height: inherit;
  aspect-ratio: var(--_aspect, 16 / 10);
  overflow: hidden;
  border-radius: var(--_radius);
  background: var(--_bg);
  isolation: isolate;
  transform: translateZ(0);
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
  --wipe-pos: 50%;
}

.stage[data-interactive="false"] {
  touch-action: auto;
}

.pane {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.after-pane {
  z-index: 1;
  clip-path: inset(0 0 0 var(--wipe-pos));
  will-change: clip-path;
}

.before-pane {
  z-index: 2;
  clip-path: inset(0 calc(100% - var(--wipe-pos)) 0 0);
  will-change: clip-path;
}

.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  display: block;
}

.stage[data-peeking="true"] .before-pane,
.stage[data-peeking="true"] .after-pane,
.stage[data-peeking="true"] .divider,
.stage[data-peeking="true"] .handle-wrap {
  transition: clip-path 120ms ease-out, left 120ms ease-out, opacity 120ms ease-out;
}

.badge {
  position: absolute;
  top: 10px;
  z-index: 3;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--_badge-bg);
  color: var(--_badge-fg);
  font: 600 11px/1.15 ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  letter-spacing: 0.02em;
  pointer-events: none;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: opacity 150ms ease;
  white-space: nowrap;
}

.badge-before {
  left: 10px;
}

.badge-after {
  right: 10px;
}

.badge[hidden] {
  display: none;
}

.divider {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--wipe-pos);
  width: var(--_line-width);
  transform: translateX(-50%);
  background: var(--_line-color);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.24), 0 0 14px rgba(0, 0, 0, 0.36);
  pointer-events: none;
  z-index: 4;
  will-change: left;
  transition: opacity 100ms ease;
}

.handle-wrap {
  position: absolute;
  top: 50%;
  left: var(--wipe-pos);
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  padding: 0;
  margin: 0;
  background: transparent;
  cursor: ew-resize;
  touch-action: none;
  will-change: left;
}

.stage[data-interactive="false"] .handle-wrap {
  cursor: default;
  pointer-events: none;
}

.handle-wrap:focus-visible {
  outline: 3px solid var(--_focus-color);
  outline-offset: 2px;
  border-radius: 999px;
}

.handle-disc {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  background: var(--_handle-bg);
  color: var(--_handle-fg);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.36), 0 0 0 1px rgba(0, 0, 0, 0.14);
  transition: transform 140ms ease;
}

.handle-wrap:hover .handle-disc,
.stage[data-dragging="true"] .handle-disc {
  transform: scale(1.06);
}

.peek-pill {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--_badge-bg);
  color: var(--_badge-fg);
  font: 600 12px/1.1 ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  pointer-events: none;
  opacity: 0;
  transition: opacity 120ms ease;
}

.stage[data-peeking="true"] .peek-pill {
  opacity: 1;
}

.stage[data-peeking="true"] .divider,
.stage[data-peeking="true"] .handle-wrap {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .stage[data-peeking="true"] .before-pane,
  .stage[data-peeking="true"] .after-pane,
  .stage[data-peeking="true"] .divider,
  .stage[data-peeking="true"] .handle-wrap,
  .divider,
  .badge,
  .handle-disc,
  .peek-pill {
    transition: none !important;
  }
}
`;

const BaseElement = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};

function createMediaRecorderWithFallback(stream, mimeType) {
  const optionsList = [
    { mimeType, videoBitsPerSecond: 6_000_000 },
    { mimeType },
    {},
  ];
  let lastError;
  for (const opts of optionsList) {
    try {
      return new MediaRecorder(stream, opts);
    } catch (err) {
      lastError = err;
    }
  }
  throw new BeforeAfterWipeError(
    'Unable to initialize MediaRecorder with supported video codec.',
    'MEDIA_RECORDER_UNSUPPORTED',
    lastError,
  );
}

function drawRoundedPill(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class BeforeAfterWipeElement extends BaseElement {
  static observedAttributes = [
    'before-src',
    'after-src',
    'before-label',
    'after-label',
    'position',
    'aspect',
    'hold-to-peek',
    'crossorigin',
    'disabled',
    'interactive',
    'alt',
  ];

  #position = DEFAULT_POSITION;
  #aspect = DEFAULT_ASPECT;
  #beforeSrc = '';
  #afterSrc = '';
  #beforeLabel = 'Before';
  #afterLabel = 'After';
  #holdToPeek = false;
  #crossOrigin = '';
  #disabled = false;
  #interactive = true;
  #peeking = false;
  #alt = 'Before and after image comparison slider';

  #stageLeft = 0;
  #stageWidth = 0;
  #activePointerId = null;
  #pointerDownX = 0;
  #pointerDownY = 0;
  #dragging = false;
  #pendingPos = DEFAULT_POSITION;
  #hasPendingPos = false;
  #dragRaf = 0;
  #peekTimer = 0;
  #spacePeeking = false;
  #resizeObserver = null;
  #resizeListener = null;
  #activeExports = new Set();
  #ownedUrls = new Set();
  #reflectingAttr = false;

  #stage = null;
  #beforeImg = null;
  #afterImg = null;
  #beforeBadge = null;
  #afterBadge = null;
  #divider = null;
  #handle = null;
  #peekPill = null;

  constructor() {
    super();
    if (typeof this.attachShadow === 'function') {
      this.#buildShadow();
    }
  }

  #buildShadow() {
    const root = this.attachShadow({ mode: 'open', delegatesFocus: true });
    const style = document.createElement('style');
    style.textContent = STYLES;

    const stage = document.createElement('div');
    stage.className = 'stage';
    stage.setAttribute('part', 'stage');

    const afterPane = document.createElement('div');
    afterPane.className = 'pane after-pane';
    afterPane.setAttribute('part', 'after-pane');

    const afterImg = document.createElement('img');
    afterImg.className = 'layer after-img';
    afterImg.setAttribute('part', 'after-image');
    afterImg.decoding = 'async';
    afterImg.draggable = false;

    const afterBadge = document.createElement('span');
    afterBadge.className = 'badge badge-after';
    afterBadge.setAttribute('part', 'after-label');
    afterBadge.setAttribute('aria-hidden', 'true');
    afterPane.append(afterImg, afterBadge);

    const beforePane = document.createElement('div');
    beforePane.className = 'pane before-pane';
    beforePane.setAttribute('part', 'before-pane');

    const beforeImg = document.createElement('img');
    beforeImg.className = 'layer before-img';
    beforeImg.setAttribute('part', 'before-image');
    beforeImg.decoding = 'async';
    beforeImg.draggable = false;

    const beforeBadge = document.createElement('span');
    beforeBadge.className = 'badge badge-before';
    beforeBadge.setAttribute('part', 'before-label');
    beforeBadge.setAttribute('aria-hidden', 'true');
    beforePane.append(beforeImg, beforeBadge);

    const divider = document.createElement('div');
    divider.className = 'divider';
    divider.setAttribute('part', 'divider');
    divider.setAttribute('aria-hidden', 'true');

    const handle = document.createElement('div');
    handle.className = 'handle-wrap';
    handle.setAttribute('part', 'handle');
    handle.setAttribute('role', 'slider');
    handle.setAttribute('tabindex', '0');
    handle.setAttribute('aria-valuemin', '0');
    handle.setAttribute('aria-valuemax', '100');
    handle.setAttribute('aria-orientation', 'horizontal');
    handle.innerHTML =
      '<span class="handle-disc" aria-hidden="true">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="9 18 3 12 9 6"></polyline>' +
      '<polyline points="15 6 21 12 15 18"></polyline>' +
      '</svg></span>';

    const peekPill = document.createElement('span');
    peekPill.className = 'peek-pill';
    peekPill.setAttribute('part', 'peek-label');
    peekPill.setAttribute('aria-hidden', 'true');

    stage.append(afterPane, beforePane, divider, handle, peekPill);
    root.append(style, stage);

    this.#stage = stage;
    this.#beforeImg = beforeImg;
    this.#afterImg = afterImg;
    this.#beforeBadge = beforeBadge;
    this.#afterBadge = afterBadge;
    this.#divider = divider;
    this.#handle = handle;
    this.#peekPill = peekPill;

    const onImgLoad = (side) => {
      if (this.#aspect === 'auto') this.#syncAspect();
      if (this.#beforeImg?.naturalWidth > 0 && this.#afterImg?.naturalWidth > 0) {
        this.#dispatch('wipe-ready', {
          side,
          naturalWidth: this.#afterImg.naturalWidth || this.#beforeImg.naturalWidth,
          naturalHeight: this.#afterImg.naturalHeight || this.#beforeImg.naturalHeight,
          aspect: this.#aspect,
        });
      }
    };
    const onImgError = (side) => {
      this.#dispatch('wipe-error', {
        side,
        code: 'IMAGE_LOAD_ERROR',
        message: `Failed to load ${side} image.`,
      });
    };

    beforeImg.addEventListener('load', () => onImgLoad('before'));
    afterImg.addEventListener('load', () => onImgLoad('after'));
    beforeImg.addEventListener('error', () => onImgError('before'));
    afterImg.addEventListener('error', () => onImgError('after'));

    stage.addEventListener('pointerdown', this.#onPointerDown);
    stage.addEventListener('pointermove', this.#onPointerMove);
    stage.addEventListener('pointerup', (ev) => this.#onPointerEnd(ev, true));
    stage.addEventListener('pointercancel', (ev) => this.#onPointerEnd(ev, false));
    stage.addEventListener('lostpointercapture', (ev) => this.#onPointerEnd(ev, false));
    handle.addEventListener('keydown', this.#onKeyDown);
    handle.addEventListener('keyup', this.#onKeyUp);
    handle.addEventListener('blur', this.#onBlur);
  }

  get beforeSrc() {
    return this.#beforeSrc;
  }
  set beforeSrc(value) {
    this.#setAttrSafe('before-src', value ? String(value) : null);
  }

  get afterSrc() {
    return this.#afterSrc;
  }
  set afterSrc(value) {
    this.#setAttrSafe('after-src', value ? String(value) : null);
  }

  get beforeLabel() {
    return this.#beforeLabel;
  }
  set beforeLabel(value) {
    const next = value === null || value === undefined ? '' : String(value);
    this.#beforeLabel = next;
    this.#setAttrSafe('before-label', next);
    this.#syncLabels();
    this.#syncAria();
  }

  get afterLabel() {
    return this.#afterLabel;
  }
  set afterLabel(value) {
    const next = value === null || value === undefined ? '' : String(value);
    this.#afterLabel = next;
    this.#setAttrSafe('after-label', next);
    this.#syncLabels();
    this.#syncAria();
  }

  get position() {
    return this.#position;
  }
  set position(value) {
    this.setPosition(value, { source: 'api' });
  }

  get aspect() {
    return this.#aspect;
  }
  set aspect(value) {
    const next = normalizeAspectToken(value);
    this.#aspect = next;
    this.#setAttrSafe('aspect', next);
    this.#syncAspect();
  }

  get holdToPeek() {
    return this.#holdToPeek;
  }
  set holdToPeek(on) {
    this.#holdToPeek = Boolean(on);
    this.toggleAttribute('hold-to-peek', this.#holdToPeek);
    if (!this.#holdToPeek) this.setPeeking(false, 'api');
  }

  get crossOrigin() {
    return this.#crossOrigin;
  }
  set crossOrigin(value) {
    this.#setAttrSafe('crossorigin', value ? String(value) : null);
  }

  get disabled() {
    return this.#disabled;
  }
  set disabled(on) {
    this.#disabled = Boolean(on);
    this.toggleAttribute('disabled', this.#disabled);
    this.#syncInteractive();
  }

  get interactive() {
    return this.#interactive && !this.#disabled;
  }
  set interactive(on) {
    this.#interactive = Boolean(on);
    this.#setAttrSafe('interactive', this.#interactive ? null : 'false');
    this.#syncInteractive();
  }

  get peeking() {
    return this.#peeking;
  }

  connectedCallback() {
    this.#syncFromAttributes();
    this.#syncAspect();
    this.#syncLabels();
    this.#syncInteractive();
    this.#applyVisualPosition(this.#peeking ? 100 : this.#position);
    this.#syncAria();
    this.#measureBounds();

    if (typeof ResizeObserver === 'function' && this.#stage) {
      this.#resizeObserver?.disconnect();
      this.#resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const box = entry.borderBoxSize?.[0];
        const nextWidth = box ? box.inlineSize : entry.contentRect.width;
        if (nextWidth > 0) this.#stageWidth = nextWidth;
      });
      this.#resizeObserver.observe(this.#stage);
    }

    if (typeof window !== 'undefined') {
      this.#resizeListener = () => this.#measureBounds();
      window.addEventListener('resize', this.#resizeListener, { passive: true });
    }
  }

  disconnectedCallback() {
    this.#cancelTimersAndRaf();
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
    if (this.#resizeListener && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.#resizeListener);
      this.#resizeListener = null;
    }
    this.#activePointerId = null;
    this.#dragging = false;
    this.#spacePeeking = false;
    this.#peeking = false;
    this.#setStageDragging(false);
    if (this.#stage) this.#stage.dataset.peeking = 'false';

    for (const job of Array.from(this.#activeExports)) {
      job.abort();
    }
    this.#activeExports.clear();

    for (const url of this.#ownedUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    this.#ownedUrls.clear();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (this.#reflectingAttr || oldVal === newVal) return;

    switch (name) {
      case 'before-src':
        this.#beforeSrc = newVal ?? '';
        this.#syncImage('before');
        break;
      case 'after-src':
        this.#afterSrc = newVal ?? '';
        this.#syncImage('after');
        break;
      case 'before-label':
        this.#beforeLabel = newVal === null ? 'Before' : newVal;
        this.#syncLabels();
        this.#syncAria();
        break;
      case 'after-label':
        this.#afterLabel = newVal === null ? 'After' : newVal;
        this.#syncLabels();
        this.#syncAria();
        break;
      case 'position':
        this.setPosition(newVal === null ? DEFAULT_POSITION : Number(newVal), { source: 'attribute', silent: !this.isConnected });
        break;
      case 'aspect':
        this.#aspect = normalizeAspectToken(newVal);
        this.#syncAspect();
        break;
      case 'hold-to-peek':
        this.#holdToPeek = newVal !== null;
        if (!this.#holdToPeek && this.#peeking) this.setPeeking(false, 'api');
        break;
      case 'crossorigin':
        this.#crossOrigin = newVal ?? '';
        this.#syncCrossOrigin();
        break;
      case 'disabled':
        this.#disabled = newVal !== null;
        this.#syncInteractive();
        break;
      case 'interactive':
        this.#interactive = newVal !== 'false';
        this.#syncInteractive();
        break;
      case 'alt':
        this.#alt = newVal || 'Before and after image comparison slider';
        this.#syncLabels();
        this.#syncAria();
        break;
    }
  }

  setPosition(pct, options = {}) {
    const prev = this.#position;
    const next = clampPosition(pct, prev);
    const source = options.source || 'api';
    this.#position = next;

    this.#reflectAttr('position', String(next));
    if (!this.#peeking) {
      this.#applyVisualPosition(next);
    }
    this.#syncAria();

    if (!options.silent && next !== prev) {
      this.#dispatch('wipechange', {
        position: next,
        previousPosition: prev,
        source,
      });
    }
    return next;
  }

  setPeeking(active, source = 'api') {
    const next = Boolean(active);
    if (this.#peeking === next) return;
    this.#peeking = next;
    if (this.#stage) {
      this.#stage.dataset.peeking = next ? 'true' : 'false';
    }
    this.#applyVisualPosition(next ? 100 : this.#position);
    this.#syncAria();
    this.#dispatch('peekchange', {
      peeking: next,
      position: this.#position,
      source,
    });
  }

  swap(options = {}) {
    const prevBefore = this.#beforeSrc;
    const prevAfter = this.#afterSrc;
    this.#beforeSrc = prevAfter;
    this.#afterSrc = prevBefore;
    this.#reflectAttr('before-src', this.#beforeSrc || null);
    this.#reflectAttr('after-src', this.#afterSrc || null);
    this.#syncImage('before');
    this.#syncImage('after');

    if (options.swapLabels) {
      const prevBL = this.#beforeLabel;
      this.#beforeLabel = this.#afterLabel;
      this.#afterLabel = prevBL;
      this.#reflectAttr('before-label', this.#beforeLabel);
      this.#reflectAttr('after-label', this.#afterLabel);
      this.#syncLabels();
    }
    this.#syncAria();
    this.#dispatch('wipechange', {
      position: this.#position,
      previousPosition: this.#position,
      source: 'swap',
    });
  }

  getState() {
    const nw = this.#afterImg?.naturalWidth || this.#beforeImg?.naturalWidth || 0;
    const nh = this.#afterImg?.naturalHeight || this.#beforeImg?.naturalHeight || 0;
    return {
      position: this.#position,
      aspect: this.#aspect,
      resolvedAspect: resolveAspectRatio(this.#aspect, nw || 1600, nh || 1000),
      beforeSrc: this.#beforeSrc,
      afterSrc: this.#afterSrc,
      beforeLabel: this.#beforeLabel,
      afterLabel: this.#afterLabel,
      holdToPeek: this.#holdToPeek,
      peeking: this.#peeking,
      interactive: this.interactive,
      disabled: this.#disabled,
      hasBeforeImage: Boolean(this.#beforeImg?.complete && this.#beforeImg.naturalWidth > 0),
      hasAfterImage: Boolean(this.#afterImg?.complete && this.#afterImg.naturalWidth > 0),
      naturalWidth: nw,
      naturalHeight: nh,
      exportingVideo: this.#activeExports.size > 0,
      rafActive: this.#dragRaf !== 0,
    };
  }

  async #ensureImagesReady() {
    const imgs = [this.#beforeImg, this.#afterImg];
    if (!imgs[0] || !imgs[1] || !this.#beforeSrc || !this.#afterSrc) {
      throw new BeforeAfterWipeError('Both before-src and after-src must be set before export.', 'IMAGE_NOT_READY');
    }
    const undecoded = imgs.filter((img) => !(img.complete && img.naturalWidth > 0));
    if (undecoded.length > 0) {
      try {
        await Promise.all(undecoded.map((img) => img.decode()));
      } catch (err) {
        throw new BeforeAfterWipeError('Images failed to decode for export.', 'IMAGE_NOT_READY', err);
      }
    }
    if (imgs.some((img) => !img.naturalWidth || !img.naturalHeight)) {
      throw new BeforeAfterWipeError('Images are missing natural dimensions.', 'IMAGE_NOT_READY');
    }
    return { beforeImg: imgs[0], afterImg: imgs[1] };
  }

  renderFrameToCanvas(ctx, options = {}) {
    const {
      width,
      height,
      position = this.#position,
      withHandle = true,
      withLabels = true,
    } = options;
    const beforeImg = options.beforeImage || this.#beforeImg;
    const afterImg = options.afterImage || this.#afterImg;
    const pos = clampPosition(position, this.#position);
    const cutX = (width * pos) / 100;

    ctx.fillStyle = '#0d1017';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const drawSide = (img, clipX, clipW) => {
      if (clipW <= 0 || !img || !img.naturalWidth || !img.naturalHeight) return;
      const crop = computeCoverCrop(img.naturalWidth, img.naturalHeight, width, height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(clipX, 0, clipW, height);
      ctx.clip();
      ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, crop.dx, crop.dy, crop.dw, crop.dh);
      ctx.restore();
    };

    drawSide(beforeImg, 0, cutX);
    drawSide(afterImg, cutX, width - cutX);

    const minDim = Math.min(width, height);
    const scaleUnit = Math.max(0.75, minDim / 720);
    const lineW = Math.max(2, Math.round(3.5 * scaleUnit));

    if (pos > 0.5 && pos < 99.5) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(cutX - lineW / 2 - 1, 0, lineW + 2, height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cutX - lineW / 2, 0, lineW, height);
      ctx.restore();
    }

    if (withHandle && pos > 1.5 && pos < 98.5) {
      const cy = height * 0.5;
      const r = Math.round(Math.max(18, Math.min(34, minDim * 0.044)));
      const clampedCx = clamp(cutX, r + 2, width - r - 2);
      ctx.save();
      ctx.shadowBlur = Math.round(14 * scaleUnit);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(clampedCx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#111318';
      ctx.lineWidth = Math.max(2, r * 0.115);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const gap = r * 0.2;
      const arm = r * 0.25;
      ctx.beginPath();
      ctx.moveTo(clampedCx - gap, cy - arm);
      ctx.lineTo(clampedCx - gap - arm * 0.85, cy);
      ctx.lineTo(clampedCx - gap, cy + arm);
      ctx.moveTo(clampedCx + gap, cy - arm);
      ctx.lineTo(clampedCx + gap + arm * 0.85, cy);
      ctx.lineTo(clampedCx + gap, cy + arm);
      ctx.stroke();
      ctx.restore();
    }

    if (withLabels) {
      const fontSize = Math.round(Math.max(16, Math.min(38, minDim * 0.042)));
      const padX = Math.round(fontSize * 0.72);
      const pillH = Math.round(fontSize * 1.9);
      const margin = Math.round(Math.max(16, minDim * 0.036));
      ctx.save();
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      const drawLabel = (text, side) => {
        if (!text) return;
        const textW = Math.ceil(ctx.measureText(text).width);
        const pillW = textW + padX * 2;
        const x = side === 'before' ? margin : width - margin - pillW;
        if (side === 'before' && x + pillW + 8 > cutX) return;
        if (side === 'after' && x - 8 < cutX) return;

        ctx.fillStyle = 'rgba(10, 12, 18, 0.82)';
        ctx.beginPath();
        drawRoundedPill(ctx, x, margin, pillW, pillH, pillH / 2);
        ctx.fill();
        ctx.fillStyle = '#f9fafb';
        ctx.fillText(text, x + pillW / 2, margin + pillH / 2 + 0.5);
      };

      drawLabel(this.#beforeLabel, 'before');
      drawLabel(this.#afterLabel, 'after');
      ctx.restore();
    }
  }

  async exportSplitBlob(options = {}) {
    const { beforeImg, afterImg } = await this.#ensureImagesReady();
    const rawFormat = typeof options.format === 'string' ? options.format.toLowerCase() : '';
    const formatIsMime = Object.prototype.hasOwnProperty.call(IMAGE_MIME_BY_SHORT, rawFormat);
    const mimeType = options.type || (formatIsMime ? IMAGE_MIME_BY_SHORT[rawFormat] : 'image/png');
    const quality = clamp(options.quality ?? 0.92, 0.1, 1);
    const dims = resolveExportDimensions({
      format: formatIsMime ? undefined : options.format,
      aspect: options.aspect ?? this.#aspect,
      maxSide: options.maxSide ?? DEFAULT_MAX_SIDE,
      naturalWidth: afterImg.naturalWidth || beforeImg.naturalWidth,
      naturalHeight: afterImg.naturalHeight || beforeImg.naturalHeight,
      maxCap: MAX_EXPORT_SIDE,
    });

    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new BeforeAfterWipeError('Canvas 2D context unavailable.', 'EXPORT_FAILED');
      this.renderFrameToCanvas(ctx, {
        width: dims.width,
        height: dims.height,
        position: options.position ?? this.#position,
        withHandle: options.withHandle ?? true,
        withLabels: options.withLabels ?? true,
        beforeImage: beforeImg,
        afterImage: afterImg,
      });

      const blob = await new Promise((resolve, reject) => {
        try {
          canvas.toBlob(
            (res) => (res ? resolve(res) : reject(new BeforeAfterWipeError('Canvas toBlob returned empty output.', 'EXPORT_FAILED'))),
            mimeType,
            quality,
          );
        } catch (err) {
          reject(new BeforeAfterWipeError('Canvas export failed (check CORS tainting).', 'EXPORT_FAILED', err));
        }
      });
      return blob;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async exportSweepVideo(options = {}) {
    if (
      typeof MediaRecorder === 'undefined' ||
      typeof MediaRecorder.isTypeSupported !== 'function' ||
      typeof HTMLCanvasElement === 'undefined' ||
      typeof HTMLCanvasElement.prototype.captureStream !== 'function'
    ) {
      throw new BeforeAfterWipeError(
        'MediaRecorder or canvas.captureStream is not supported in this browser.',
        'MEDIA_RECORDER_UNSUPPORTED',
      );
    }

    const chosenMime = pickSupportedVideoMime((m) => MediaRecorder.isTypeSupported(m));
    if (!chosenMime) {
      throw new BeforeAfterWipeError(
        'No supported MP4 or WebM video codec found for MediaRecorder.',
        'MEDIA_RECORDER_UNSUPPORTED',
      );
    }

    const { beforeImg, afterImg } = await this.#ensureImagesReady();
    const durationMs = clamp(options.durationMs ?? DEFAULT_VIDEO_DURATION_MS, 500, 15_000);
    const fps = Math.round(clamp(options.fps ?? DEFAULT_VIDEO_FPS, 15, 60));
    const dims = resolveExportDimensions({
      format: options.format,
      aspect: options.aspect ?? this.#aspect,
      maxSide: options.maxSide ?? DEFAULT_VIDEO_MAX_SIDE,
      naturalWidth: afterImg.naturalWidth || beforeImg.naturalWidth,
      naturalHeight: afterImg.naturalHeight || beforeImg.naturalHeight,
      even: true,
      maxCap: MAX_VIDEO_EXPORT_SIDE,
    });
    const sweepOpts = {
      startPosition: options.startPosition ?? this.#position,
      minPosition: options.minPosition ?? 14,
      maxPosition: options.maxPosition ?? 88,
    };

    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      throw new BeforeAfterWipeError('Canvas 2D context unavailable.', 'EXPORT_FAILED');
    }

    let stream = null;
    let recorder = null;
    let timer = 0;
    let settled = false;
    let abortReject = null;
    let loopReject = null;

    const failJob = (err) => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearInterval(timer);
        timer = 0;
      }
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      } catch {}
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
      }
      loopReject?.(err);
      abortReject?.(err);
    };

    const job = {
      abort: () => {
        failJob(
          new BeforeAfterWipeError(
            'Sweep video export aborted because element disconnected.',
            'EXPORT_ABORTED',
          ),
        );
      },
    };
    this.#activeExports.add(job);

    try {
      const renderAt = (progress) => {
        const pos = computeSweepTimeline(progress, sweepOpts);
        this.renderFrameToCanvas(ctx, {
          width: dims.width,
          height: dims.height,
          position: pos,
          withHandle: options.withHandle ?? true,
          withLabels: options.withLabels ?? true,
          beforeImage: beforeImg,
          afterImage: afterImg,
        });
        return pos;
      };

      const startPos = renderAt(0);
      let posterDataUrl = '';
      try {
        posterDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      } catch {}

      stream = canvas.captureStream(fps);
      recorder = createMediaRecorderWithFallback(stream, chosenMime);
      const resolvedMime = recorder.mimeType || chosenMime;
      const mimeInfo = parseVideoMimeInfo(resolvedMime);
      const chunks = [];
      const totalFrames = Math.max(2, Math.round((durationMs / 1000) * fps));
      const frameIntervalMs = Math.max(16, Math.round(1000 / fps));

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const recordedPromise = new Promise((resolve, reject) => {
        abortReject = reject;
        recorder.onerror = (ev) => {
          failJob(new BeforeAfterWipeError('MediaRecorder failed during sweep capture.', 'EXPORT_FAILED', ev?.error));
        };
        recorder.onstop = () => {
          if (settled) return;
          const blob = new Blob(chunks, { type: mimeInfo.containerMime });
          if (blob.size > 0) resolve(blob);
          else reject(new BeforeAfterWipeError('Recorded sweep video blob was empty.', 'EXPORT_FAILED'));
        };
      });
      recordedPromise.catch(() => {});

      options.onProgress?.(0, { frame: 0, totalFrames, position: startPos });
      recorder.start(100);

      const startedAt = performance.now();
      let frame = 0;

      await new Promise((resolve, reject) => {
        loopReject = reject;
        timer = window.setInterval(() => {
          if (settled) {
            clearInterval(timer);
            timer = 0;
            reject(new BeforeAfterWipeError('Sweep video export aborted.', 'EXPORT_ABORTED'));
            return;
          }
          try {
            const elapsed = performance.now() - startedAt;
            const progress = clamp(elapsed / durationMs, 0, 1);
            frame = Math.min(totalFrames, Math.max(frame + 1, Math.round(progress * totalFrames)));
            const pos = renderAt(progress);
            options.onProgress?.(progress, { frame, totalFrames, position: pos });
            if (progress >= 1) {
              clearInterval(timer);
              timer = 0;
              if (recorder && recorder.state !== 'inactive') recorder.stop();
              resolve();
            }
          } catch (err) {
            failJob(new BeforeAfterWipeError('Failed rendering sweep video frame.', 'EXPORT_FAILED', err));
          }
        }, frameIntervalMs);
      });

      const blob = await recordedPromise;
      settled = true;
      return {
        blob,
        mimeType: mimeInfo.mimeType,
        containerMime: mimeInfo.containerMime,
        extension: mimeInfo.extension,
        width: dims.width,
        height: dims.height,
        durationMs,
        fps,
        posterDataUrl,
      };
    } finally {
      this.#activeExports.delete(job);
      if (timer) clearInterval(timer);
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
      }
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  #onPointerDown = (ev) => {
    if (!this.interactive || !ev.isPrimary) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;

    this.#cancelTimersAndRaf();
    this.#measureBounds();
    if (this.#stageWidth <= 0) return;

    this.#activePointerId = ev.pointerId;
    this.#pointerDownX = ev.clientX;
    this.#pointerDownY = ev.clientY;
    const hitHandle = ev.target === this.#handle || this.#handle?.contains(ev.target);

    try {
      this.#stage?.setPointerCapture(ev.pointerId);
    } catch {}

    if (this.#holdToPeek && !hitHandle) {
      this.#dragging = false;
      this.#peekTimer = window.setTimeout(() => {
        this.#peekTimer = 0;
        if (this.#activePointerId !== null && !this.#dragging) {
          this.setPeeking(true, 'hold');
        }
      }, 180);
      return;
    }

    this.#dragging = true;
    this.#setStageDragging(true);
    this.#commitDragPosition(this.#positionFromClientX(ev.clientX));
  };

  #onPointerMove = (ev) => {
    if (!this.interactive || this.#activePointerId !== ev.pointerId || this.#stageWidth <= 0) return;

    if (!this.#dragging) {
      const moved = Math.hypot(ev.clientX - this.#pointerDownX, ev.clientY - this.#pointerDownY);
      if (moved < 5) return;
      if (this.#peekTimer) {
        clearTimeout(this.#peekTimer);
        this.#peekTimer = 0;
      }
      if (this.#peeking) this.setPeeking(false, 'hold');
      this.#dragging = true;
      this.#setStageDragging(true);
    }

    this.#pendingPos = this.#positionFromClientX(ev.clientX);
    this.#hasPendingPos = true;
    if (!this.#dragRaf) {
      this.#dragRaf = requestAnimationFrame(() => {
        this.#dragRaf = 0;
        if (this.#hasPendingPos) {
          this.#hasPendingPos = false;
          this.#commitDragPosition(this.#pendingPos);
        }
      });
    }
  };

  #onPointerEnd(ev, fromPointerUp) {
    if (this.#activePointerId === null || ev.pointerId !== this.#activePointerId) return;
    if (this.#peekTimer) {
      clearTimeout(this.#peekTimer);
      this.#peekTimer = 0;
    }
    if (this.#dragRaf) {
      cancelAnimationFrame(this.#dragRaf);
      this.#dragRaf = 0;
    }

    if (this.#peeking) {
      this.setPeeking(false, 'hold');
    } else if (this.#dragging) {
      if (fromPointerUp && this.#stageWidth > 0) {
        this.#pendingPos = this.#positionFromClientX(ev.clientX);
        this.#hasPendingPos = true;
      }
      if (this.#hasPendingPos) {
        this.#hasPendingPos = false;
        this.#commitDragPosition(this.#pendingPos);
      }
    } else if (fromPointerUp && this.#stageWidth > 0) {
      this.#commitDragPosition(this.#positionFromClientX(ev.clientX));
    }

    this.#dragging = false;
    this.#setStageDragging(false);
    this.#activePointerId = null;
    this.#hasPendingPos = false;
    try {
      if (this.#stage?.hasPointerCapture(ev.pointerId)) {
        this.#stage.releasePointerCapture(ev.pointerId);
      }
    } catch {}
  }

  #onKeyDown = (ev) => {
    if (!this.interactive) return;
    if (ev.key === ' ' && this.#holdToPeek) {
      ev.preventDefault();
      if (!this.#spacePeeking) {
        this.#spacePeeking = true;
        this.setPeeking(true, 'keyboard');
      }
      return;
    }
    const rtl = typeof getComputedStyle === 'function' && getComputedStyle(this).direction === 'rtl';
    const next = stepPositionByKey(this.#position, ev.key, { shiftKey: ev.shiftKey, rtl });
    if (next !== null) {
      ev.preventDefault();
      this.setPosition(next, { source: 'keyboard' });
    }
  };

  #onKeyUp = (ev) => {
    if (ev.key === ' ' && this.#spacePeeking) {
      this.#spacePeeking = false;
      this.setPeeking(false, 'keyboard');
    }
  };

  #onBlur = () => {
    if (this.#spacePeeking) {
      this.#spacePeeking = false;
      this.setPeeking(false, 'keyboard');
    }
  };

  #commitDragPosition(pos) {
    this.setPosition(pos, { source: 'drag' });
  }

  #positionFromClientX(clientX) {
    return clampPosition(((clientX - this.#stageLeft) / this.#stageWidth) * 100, this.#position);
  }

  #measureBounds() {
    if (!this.#stage) return;
    const rect = this.#stage.getBoundingClientRect();
    if (rect.width > 0) {
      this.#stageLeft = rect.left;
      this.#stageWidth = rect.width;
    }
  }

  #applyVisualPosition(pos) {
    if (!this.#stage) return;
    this.#stage.style.setProperty('--wipe-pos', `${pos}%`);
    if (this.#divider) {
      this.#divider.style.opacity = pos <= 0.5 || pos >= 99.5 ? '0' : '1';
    }
    if (this.#beforeBadge) {
      this.#beforeBadge.hidden = !this.#beforeLabel;
      this.#beforeBadge.style.opacity = pos < 16 ? '0' : '1';
    }
    if (this.#afterBadge) {
      this.#afterBadge.hidden = !this.#afterLabel;
      this.#afterBadge.style.opacity = pos > 84 ? '0' : '1';
    }
  }

  #syncAria() {
    if (!this.#handle) return;
    const rounded = Math.round(this.#position);
    this.#handle.setAttribute('aria-valuenow', String(rounded));
    this.#handle.setAttribute('aria-label', this.#alt);
    this.#handle.setAttribute('aria-disabled', this.interactive ? 'false' : 'true');
    const bLabel = this.#beforeLabel || 'Before';
    const aLabel = this.#afterLabel || 'After';
    const valueText = this.#peeking
      ? `Peeking original: 100% ${bLabel}`
      : `${rounded}% ${bLabel}, ${100 - rounded}% ${aLabel}`;
    this.#handle.setAttribute('aria-valuetext', valueText);
  }

  #syncLabels() {
    if (this.#beforeBadge) {
      this.#beforeBadge.textContent = this.#beforeLabel;
      this.#beforeBadge.hidden = !this.#beforeLabel;
    }
    if (this.#afterBadge) {
      this.#afterBadge.textContent = this.#afterLabel;
      this.#afterBadge.hidden = !this.#afterLabel;
    }
    if (this.#peekPill) {
      this.#peekPill.textContent = this.#beforeLabel || 'Original';
    }
    if (this.#beforeImg) this.#beforeImg.alt = this.#beforeLabel || 'Before image';
    if (this.#afterImg) this.#afterImg.alt = this.#afterLabel || 'After image';
  }

  #syncAspect() {
    if (!this.#stage) return;
    const nw = this.#afterImg?.naturalWidth || this.#beforeImg?.naturalWidth || 1600;
    const nh = this.#afterImg?.naturalHeight || this.#beforeImg?.naturalHeight || 1000;
    const ratio = resolveAspectRatio(this.#aspect, nw, nh);
    this.#stage.style.setProperty('--_aspect', String(ratio));
    this.style.aspectRatio = String(ratio);
  }

  #syncInteractive() {
    const active = this.interactive;
    if (this.#stage) this.#stage.dataset.interactive = active ? 'true' : 'false';
    if (this.#handle) this.#handle.tabIndex = active ? 0 : -1;
    if (!active) {
      this.#cancelTimersAndRaf();
      this.setPeeking(false, 'api');
      this.#activePointerId = null;
      this.#dragging = false;
      this.#setStageDragging(false);
    }
    this.#syncAria();
  }

  #syncCrossOrigin() {
    const apply = (img) => {
      if (!img) return;
      if (this.#crossOrigin) img.crossOrigin = this.#crossOrigin;
      else img.removeAttribute('crossorigin');
    };
    apply(this.#beforeImg);
    apply(this.#afterImg);
  }

  #syncImage(side) {
    const img = side === 'before' ? this.#beforeImg : this.#afterImg;
    const src = side === 'before' ? this.#beforeSrc : this.#afterSrc;
    if (!img) return;
    if (this.#crossOrigin) img.crossOrigin = this.#crossOrigin;
    else img.removeAttribute('crossorigin');
    if (src) {
      if (img.getAttribute('src') !== src) img.src = src;
    } else {
      img.removeAttribute('src');
    }
  }

  #syncFromAttributes() {
    if (this.hasAttribute('before-src')) this.#beforeSrc = this.getAttribute('before-src') ?? '';
    if (this.hasAttribute('after-src')) this.#afterSrc = this.getAttribute('after-src') ?? '';
    if (this.hasAttribute('before-label')) this.#beforeLabel = this.getAttribute('before-label') ?? '';
    if (this.hasAttribute('after-label')) this.#afterLabel = this.getAttribute('after-label') ?? '';
    if (this.hasAttribute('position')) this.#position = clampPosition(this.getAttribute('position'), DEFAULT_POSITION);
    if (this.hasAttribute('aspect')) this.#aspect = normalizeAspectToken(this.getAttribute('aspect'));
    this.#holdToPeek = this.hasAttribute('hold-to-peek');
    this.#crossOrigin = this.getAttribute('crossorigin') ?? '';
    this.#disabled = this.hasAttribute('disabled');
    this.#interactive = this.getAttribute('interactive') !== 'false';
    if (this.hasAttribute('alt')) this.#alt = this.getAttribute('alt') || this.#alt;
    this.#syncImage('before');
    this.#syncImage('after');
  }

  #setStageDragging(on) {
    if (this.#stage) this.#stage.dataset.dragging = on ? 'true' : 'false';
  }

  #cancelTimersAndRaf() {
    if (this.#dragRaf) {
      cancelAnimationFrame(this.#dragRaf);
      this.#dragRaf = 0;
    }
    if (this.#peekTimer) {
      clearTimeout(this.#peekTimer);
      this.#peekTimer = 0;
    }
    this.#hasPendingPos = false;
  }

  #setAttrSafe(name, value) {
    if (value === null || value === undefined) this.removeAttribute(name);
    else this.setAttribute(name, value);
  }

  #reflectAttr(name, value) {
    this.#reflectingAttr = true;
    try {
      if (value === null || value === undefined) {
        if (this.hasAttribute(name)) this.removeAttribute(name);
      } else if (this.getAttribute(name) !== value) {
        this.setAttribute(name, value);
      }
    } finally {
      this.#reflectingAttr = false;
    }
  }

  #dispatch(name, detail) {
    if (typeof CustomEvent !== 'function' || typeof this.dispatchEvent !== 'function') return;
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }
}

export function registerBeforeAfterWipe(tagName = 'before-after-wipe') {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, BeforeAfterWipeElement);
  }
  return true;
}

registerBeforeAfterWipe();
