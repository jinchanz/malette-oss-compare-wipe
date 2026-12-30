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
