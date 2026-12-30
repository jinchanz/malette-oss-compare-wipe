import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_POSITION,
  MAX_EXPORT_SIDE,
  MAX_VIDEO_EXPORT_SIDE,
  VIDEO_MIME_CANDIDATES,
  clamp,
  clamp01,
  clampPosition,
  computeCoverCrop,
  computeSweepTimeline,
  cubicBezier,
  normalizeAspectToken,
  parseVideoMimeInfo,
  pickSupportedVideoMime,
  resolveAspectRatio,
  resolveExportDimensions,
  stepPositionByKey,
} from '../src/math.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('clamp, clamp01, clampPosition, and aspect resolution handle edge inputs deterministically', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
  assert.equal(clamp(Number.NaN, 3, 8), 3);
  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(2.2), 1);

  assert.equal(clampPosition(-12), 0);
  assert.equal(clampPosition(145), 100);
  assert.equal(clampPosition('bad', 37), 37);
  assert.equal(clampPosition(null, 50), 50);
  assert.equal(clampPosition('', 37), 37);
  assert.equal(clampPosition('   ', 42), 42);
  assert.equal(clampPosition(33.337), 33.34);
  assert.equal(DEFAULT_POSITION, 50);

  assert.ok(Math.abs(resolveAspectRatio('16:10') - 1.6) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('4:5') - 0.8) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('9:16') - 9 / 16) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('1:1') - 1.0) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('auto', 1200, 800) - 1.5) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('portrait') - 0.8) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('vertical') - 9 / 16) < 1e-6);
  assert.ok(Math.abs(resolveAspectRatio('invalid', 1000, 500) - 2.0) < 1e-6);
  assert.equal(normalizeAspectToken('vertical'), '9:16');
  assert.equal(normalizeAspectToken('4:5'), '4:5');
  assert.equal(normalizeAspectToken('bogus'), 'auto');
});

test('resolveExportDimensions honors format/aspect presets, clamping, and even video encoder sizes', () => {
  const pngDims = resolveExportDimensions({ aspect: '4:5', maxSide: 1500 });
  assert.equal(pngDims.width, 1200);
  assert.equal(pngDims.height, 1500);

  const wideDims = resolveExportDimensions({ format: 'landscape', maxSide: 9999, maxCap: MAX_EXPORT_SIDE });
  assert.equal(wideDims.width, 4096);
  assert.equal(wideDims.height, 2560);

  const videoDims = resolveExportDimensions({
    aspect: '9:16',
    maxSide: 1081,
    even: true,
    maxCap: MAX_VIDEO_EXPORT_SIDE,
  });
  assert.equal(videoDims.width % 2, 0);
  assert.equal(videoDims.height % 2, 0);
  assert.equal(videoDims.height, 1082);
  assert.ok(Math.abs(videoDims.width / videoDims.height - 9 / 16) < 0.01);
});

test('computeCoverCrop produces distortion-free centered crops across aspect ratios', () => {
  const cases = [
    [1600, 1000, 1080, 1920], // landscape -> 9:16 vertical
    [1200, 1500, 1600, 1000], // portrait -> 16:10 landscape
    [1000, 1000, 1200, 1500], // square -> 4:5 portrait
    [1920, 1080, 1080, 1080], // 16:9 -> 1:1 square
    [800, 1000, 800, 1000],   // exact match
  ];

  for (const [sw0, sh0, dw, dh] of cases) {
    const crop = computeCoverCrop(sw0, sh0, dw, dh);
    assert.ok(Math.abs(crop.sw / crop.sh - dw / dh) < 1e-6, 'Crop ratio must match dest ratio with zero stretch');
    assert.equal(crop.dx, 0);
    assert.equal(crop.dy, 0);
    assert.equal(crop.dw, dw);
    assert.equal(crop.dh, dh);
    assert.ok(crop.sx >= -1e-6 && crop.sy >= -1e-6);
    assert.ok(crop.sx + crop.sw <= sw0 + 1e-6);
    assert.ok(crop.sy + crop.sh <= sh0 + 1e-6);
    assert.ok(Math.abs(crop.sx - (sw0 - crop.sw) / 2) < 1e-6, 'Horizontal crop must be centered');
    assert.ok(Math.abs(crop.sy - (sh0 - crop.sh) / 2) < 1e-6, 'Vertical crop must be centered');
  }

  assert.throws(() => computeCoverCrop(0, 100, 100, 100), RangeError);
  assert.throws(() => computeCoverCrop(100, -10, 100, 100), RangeError);
  assert.throws(() => computeCoverCrop(100, 100, Number.NaN, 100), RangeError);
});

test('cubicBezier and computeSweepTimeline form a closed loop with monotonic segments', () => {
  assert.equal(cubicBezier(0.65, 0, 0.35, 1, 0), 0);
  assert.equal(cubicBezier(0.65, 0, 0.35, 1, 1), 1);
  assert.ok(Math.abs(cubicBezier(0.65, 0, 0.35, 1, 0.5) - 0.5) < 1e-4);

  assert.equal(computeSweepTimeline(0), 50);
  assert.equal(computeSweepTimeline(1), 50);
  assert.equal(computeSweepTimeline(-0.2), 50);
  assert.equal(computeSweepTimeline(1.4), 50);
  assert.ok(Math.abs(computeSweepTimeline(0.3) - 14) < 1e-6);
  assert.ok(Math.abs(computeSweepTimeline(0.72) - 88) < 1e-6);

  // Segment 1: [0, 0.30] monotonically decreasing 50 -> 14
  let prev = computeSweepTimeline(0);
  for (let i = 1; i <= 30; i++) {
    const val = computeSweepTimeline(i / 100);
    assert.ok(val <= prev + 1e-9, `Segment 1 expected non-increasing at ${i}%, ${prev} -> ${val}`);
    assert.ok(val >= 14 - 1e-6 && val <= 50 + 1e-6);
    prev = val;
  }

  // Segment 2: [0.30, 0.72] monotonically increasing 14 -> 88
  prev = computeSweepTimeline(0.3);
  for (let i = 31; i <= 72; i++) {
    const val = computeSweepTimeline(i / 100);
    assert.ok(val >= prev - 1e-9, `Segment 2 expected non-decreasing at ${i}%, ${prev} -> ${val}`);
    assert.ok(val >= 14 - 1e-6 && val <= 88 + 1e-6);
    prev = val;
  }

  // Segment 3: [0.72, 1.00] monotonically decreasing 88 -> 50
  prev = computeSweepTimeline(0.72);
  for (let i = 73; i <= 100; i++) {
    const val = computeSweepTimeline(i / 100);
    assert.ok(val <= prev + 1e-9, `Segment 3 expected non-increasing at ${i}%, ${prev} -> ${val}`);
    assert.ok(val >= 50 - 1e-6 && val <= 88 + 1e-6);
    prev = val;
  }
});

test('stepPositionByKey implements WCAG slider stepping, Shift modifiers, Home/End, and RTL', () => {
  assert.equal(stepPositionByKey(50, 'ArrowLeft'), 48);
  assert.equal(stepPositionByKey(50, 'ArrowRight'), 52);
  assert.equal(stepPositionByKey(50, 'ArrowDown'), 48);
  assert.equal(stepPositionByKey(50, 'ArrowUp'), 52);
  assert.equal(stepPositionByKey(50, 'ArrowLeft', { shiftKey: true }), 40);
  assert.equal(stepPositionByKey(50, 'ArrowRight', { shiftKey: true }), 60);
  assert.equal(stepPositionByKey(1, 'ArrowLeft'), 0);
  assert.equal(stepPositionByKey(99, 'ArrowRight'), 100);
  assert.equal(stepPositionByKey(4, 'ArrowLeft', { shiftKey: true }), 0);
  assert.equal(stepPositionByKey(95, 'ArrowRight', { shiftKey: true }), 100);
  assert.equal(stepPositionByKey(42, 'Home'), 0);
  assert.equal(stepPositionByKey(42, 'End'), 100);
  assert.equal(stepPositionByKey(50, 'ArrowLeft', { rtl: true }), 52);
  assert.equal(stepPositionByKey(50, 'ArrowRight', { rtl: true }), 48);
  assert.equal(stepPositionByKey(50, 'Enter'), null);
});

test('pickSupportedVideoMime and parseVideoMimeInfo respect MP4-first codec priority', () => {
  assert.equal(VIDEO_MIME_CANDIDATES[0], 'video/mp4;codecs=avc1');
  assert.equal(
    pickSupportedVideoMime((m) => m === 'video/mp4;codecs=avc1' || m === 'video/webm'),
    'video/mp4;codecs=avc1',
  );
  assert.equal(
    pickSupportedVideoMime((m) => m === 'video/webm;codecs=vp9' || m === 'video/webm'),
    'video/webm;codecs=vp9',
  );
  assert.equal(
    pickSupportedVideoMime((m) => {
      if (m.includes('mp4')) throw new Error('codec check threw');
      return m === 'video/webm';
    }),
    'video/webm',
  );
  assert.equal(pickSupportedVideoMime(() => false), null);
  assert.equal(pickSupportedVideoMime(undefined), null);

  assert.deepEqual(parseVideoMimeInfo('video/mp4;codecs=avc1'), {
    mimeType: 'video/mp4;codecs=avc1',
    containerMime: 'video/mp4',
    extension: 'mp4',
  });
  assert.deepEqual(parseVideoMimeInfo('video/webm;codecs=vp9'), {
    mimeType: 'video/webm;codecs=vp9',
    containerMime: 'video/webm',
    extension: 'webm',
  });
});

test('dist/before-after-wipe.min.js stays <15 KB gzipped and imports cleanly in SSR Node', async () => {
  const minPath = path.join(ROOT, 'dist', 'before-after-wipe.min.js');
  const fullPath = path.join(ROOT, 'dist', 'before-after-wipe.js');
  const dtsPath = path.join(ROOT, 'dist', 'before-after-wipe.d.ts');
  assert.ok(fs.existsSync(minPath));
  assert.ok(fs.existsSync(fullPath));
  assert.ok(fs.existsSync(dtsPath));

  const gzBytes = zlib.gzipSync(fs.readFileSync(minPath), { level: 9 }).length;
  assert.ok(gzBytes < 15 * 1024, `Expected gzip < 15360 B, got ${gzBytes} B`);

  const mod = await import('../dist/before-after-wipe.min.js');
  assert.equal(typeof mod.BeforeAfterWipeElement, 'function');
  assert.equal(typeof mod.BeforeAfterWipeError, 'function');
  assert.equal(typeof mod.registerBeforeAfterWipe, 'function');
  assert.equal(typeof mod.computeCoverCrop, 'function');
  assert.equal(typeof mod.computeSweepTimeline, 'function');
  assert.equal(typeof mod.stepPositionByKey, 'function');
  assert.equal(mod.registerBeforeAfterWipe(), false);

  const err = new mod.BeforeAfterWipeError('no recorder', 'MEDIA_RECORDER_UNSUPPORTED');
  assert.equal(err.code, 'MEDIA_RECORDER_UNSUPPORTED');
  assert.equal(err.name, 'BeforeAfterWipeError');
});

test('MIT metadata, <=5 core src+test files, outbound links, and zero-secret/internal hygiene', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'before-after-wipe');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.homepage, 'https://' + 'malette' + '.app/compare/');
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);

  const license = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
  assert.match(license, /^MIT License[\s\S]*Permission is hereby granted/);

  const allFiles = [];
  function walk(relDir) {
    const absDir = path.join(ROOT, relDir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.DS_Store') continue;
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(rel);
      else allFiles.push(rel);
    }
  }
  walk('');

  const coreFiles = allFiles.filter((f) => f.startsWith('src/') || f.startsWith('test/')).sort();
  assert.ok(coreFiles.length <= 5, `Expected <=5 files in src/+test/, got ${coreFiles.length}`);
  assert.deepEqual(coreFiles, [
    'src/index.d.ts',
    'src/index.js',
    'src/math.js',
    'test/before-after-wipe.test.mjs',
    'test/browser.playwright.mjs',
  ]);

  const host = 'malette' + '.app';
  const expectedLinks = [
    `https://${host}/compare/`,
    `https://${host}/relight/`,
    `https://${host}/3d-photo/`,
    `https://${host}/lens-blur/`,
    `https://${host}/exif-cleaner/`,
  ];
  const linkAllowed = new Set(['README.md', 'SHOW-HN-DRAFT.md', 'demo/index.html']);
  for (const docFile of linkAllowed) {
    const text = fs.readFileSync(path.join(ROOT, docFile), 'utf8');
    for (const link of expectedLinks) {
      assert.ok(text.includes(link), `${docFile} must link to ${link}`);
    }
  }

  const bannedPatterns = [
    new RegExp('/' + '(?:Users|home)/[A-Za-z0-9._-]+'),
    new RegExp('AK' + 'IA[0-9A-Z]{16}'),
    new RegExp('LT' + 'AI[0-9A-Za-z]{12,}'),
    new RegExp('s' + 'k-[A-Za-z0-9]{20,}'),
    new RegExp('gh' + 'p_[A-Za-z0-9]{20,}'),
    new RegExp('github' + '_pat_[A-Za-z0-9_]{20,}'),
    new RegExp('AI' + 'za[0-9A-Za-z_-]{30,}'),
    new RegExp('-----BEGIN [A-Z ]*' + 'PRIVATE KEY-----'),
    new RegExp('ali' + 'yuncs\\.com', 'i'),
    new RegExp('oss-' + 'accelerate', 'i'),
    new RegExp('sd-' + 'online', 'i'),
  ];

  for (const rel of allFiles) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const isPkg = rel === 'package.json';
    for (const pat of bannedPatterns) {
      assert.doesNotMatch(text, pat, `Forbidden pattern ${pat} matched in ${rel}`);
    }
    if (!linkAllowed.has(rel) && !isPkg) {
      assert.ok(!text.includes(host), `External product link must not appear in ${rel}`);
    }
  }
});
