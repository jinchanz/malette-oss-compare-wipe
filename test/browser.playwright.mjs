import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startDemoServer } from '../scripts/serve-demo.mjs';

const STEP_TIMEOUT_MS = 15_000;
const TOTAL_TIMEOUT_MS = 60_000;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPTURE_DIR = process.env.CAPTURE_SCREENSHOTS_DIR
  ? path.resolve(process.env.CAPTURE_SCREENSHOTS_DIR)
  : '';

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_MODULE) {
    return import(process.env.PLAYWRIGHT_MODULE);
  }
  try {
    return await import('playwright');
  } catch {
    const searchBases = [path.resolve(ROOT, '..'), path.resolve(ROOT, '..', '..')];
    for (const base of searchBases) {
      let entries = [];
      try {
        entries = fs.readdirSync(base, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const candidate = path.join(base, entry.name, 'node_modules', 'playwright', 'index.mjs');
        if (fs.existsSync(candidate)) {
          return import(pathToFileURL(candidate).href);
        }
      }
    }
    throw new Error('Playwright not found. Install playwright or set PLAYWRIGHT_MODULE.');
  }
}

const { chromium } = await loadPlaywright();
const { server, port } = await startDemoServer(0);
const origin = `http://127.0.0.1:${port}`;
const baseUrl = `${origin}/demo/`;

if (CAPTURE_DIR) fs.mkdirSync(CAPTURE_DIR, { recursive: true });

let browser = null;
let watchdog = null;

async function runLayoutAndA11yChecks(page, label, isDesktop) {
  const result = await page.evaluate(() => {
    const parseRgb = (str) => {
      const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return null;
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    };
    const relLum = ([r, g, b]) => {
      const ch = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const contrast = (fg, bg) => {
      const l1 = relLum(fg);
      const l2 = relLum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const resolveBg = (el) => {
      let cur = el;
      while (cur) {
        const rgba = parseRgb(getComputedStyle(cur).backgroundColor);
        if (rgba && rgba[3] >= 0.95) return rgba;
        cur = cur.parentElement;
      }
      return parseRgb(getComputedStyle(document.body).backgroundColor) || [11, 13, 18, 1];
    };

    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const header = document.querySelector('header.topbar');
    const hStyle = header ? getComputedStyle(header) : null;
    const hBg = hStyle ? parseRgb(hStyle.backgroundColor) : null;
    const hRect = header?.getBoundingClientRect();
    const viewerRect = document.querySelector('#viewer')?.getBoundingClientRect();
    const footerRect = document.querySelector('footer.site-footer')?.getBoundingClientRect();
    const exportRect = document.querySelector('#export-png-btn')?.getBoundingClientRect();

    const smallButtons = [];
    for (const el of document.querySelectorAll('button, label.file-btn, footer a')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.height < 43.5) smallButtons.push(`${el.textContent?.trim()}:${Math.round(r.height)}px`);
    }

    const lowContrast = [];
    for (const el of document.querySelectorAll('h1, .lead, button, .status-strip span, .label-row label, .label-row output, .field-title, .field-hint, footer a')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const fg = parseRgb(getComputedStyle(el).color);
      const bg = resolveBg(el);
      if (fg && bg) {
        const ratio = contrast(fg, bg);
        if (ratio < 4.45) lowContrast.push(`${el.textContent?.trim()}:${ratio.toFixed(2)}`);
      }
    }

    const posInput = document.querySelector('#pos-input');
    const posOut = document.querySelector('#pos-out')?.textContent?.trim();
    const viewerPos = Math.round(document.querySelector('#viewer')?.position ?? -1);
    const viewerEl = document.querySelector('#viewer');
    const sr = viewerEl?.shadowRoot;
    const badgeInBeforePane = Boolean(sr?.querySelector('.before-pane .badge-before'));
    const badgeInAfterPane = Boolean(sr?.querySelector('.after-pane .badge-after'));

    const pressedAspect = document.querySelector('#aspect-buttons button[aria-pressed="true"]');
    const idleAspect = document.querySelector('#aspect-buttons button[aria-pressed="false"]');
    const pressedBg = pressedAspect ? parseRgb(getComputedStyle(pressedAspect).backgroundColor) : null;
    const idleBg = idleAspect ? parseRgb(getComputedStyle(idleAspect).backgroundColor) : null;
    const pressedStateContrast = pressedBg && idleBg ? contrast(pressedBg, idleBg) : 99;
    const pressedBorder = pressedAspect ? parseRgb(getComputedStyle(pressedAspect).borderColor) : null;
    const pressedBorderContrast = pressedBorder && idleBg ? contrast(pressedBorder, idleBg) : 99;

    const embedRect = document.querySelector('.embed-block')?.getBoundingClientRect();

    return {
      overflow,
      headerSticky: Boolean(hStyle && hStyle.position === 'sticky'),
      headerOpaque: Boolean(hBg && hBg[3] >= 0.95),
      headerHeight: hRect ? hRect.height : 0,
      viewerTop: viewerRect ? viewerRect.top : 9999,
      viewerBottom: viewerRect ? viewerRect.bottom : 9999,
      viewerWidth: viewerRect ? viewerRect.width : 0,
      exportBottom: exportRect ? exportRect.bottom : 9999,
      embedTop: embedRect ? embedRect.top : 9999,
      footerBottom: footerRect ? footerRect.bottom : 9999,
      viewportHeight: window.innerHeight,
      bannedTags: document.querySelectorAll('select, details').length,
      smallButtons,
      lowContrast,
      badgeInBeforePane,
      badgeInAfterPane,
      pressedStateContrast: Math.max(pressedStateContrast, pressedBorderContrast),
      sliderSyncOk: posInput && posOut === `${posInput.value}%` && Number(posInput.value) === viewerPos,
    };
  });

  assert.equal(result.overflow, 0, `${label}: overflowX=${result.overflow}`);
  assert.equal(result.headerSticky, true, `${label}: header must be sticky`);
  assert.equal(result.headerOpaque, true, `${label}: header must be opaque`);
  assert.ok(result.headerHeight <= 60, `${label}: header <= 60px, got ${result.headerHeight}`);
  assert.ok(result.viewerTop < result.viewportHeight * 0.55, `${label}: stage must appear above the fold`);
  assert.equal(result.badgeInBeforePane, true, `${label}: before-label must be clipped inside .before-pane`);
  assert.equal(result.badgeInAfterPane, true, `${label}: after-label must be clipped inside .after-pane`);
  if (label.endsWith('light')) {
    assert.ok(result.pressedStateContrast >= 3.0, `${label}: light active pill contrast >=3:1, got ${result.pressedStateContrast.toFixed(2)}`);
  }
  if (isDesktop) {
    assert.ok(result.footerBottom <= result.viewportHeight + 1, `${label}: footer must fit <=900px, got ${result.footerBottom}`);
  } else {
    assert.ok(result.viewerWidth >= 220, `${label}: mobile 4:5 stage must stay >=220px wide, got ${result.viewerWidth}`);
    assert.ok(result.exportBottom <= result.viewportHeight + 1, `${label}: primary export CTA must fit <=844px, got ${result.exportBottom}`);
    assert.ok(result.embedTop >= result.viewportHeight - 1, `${label}: HTML Embed must sit cleanly below 844px fold, got ${result.embedTop}`);
  }
  assert.equal(result.sliderSyncOk, true, `${label}: slider thumb/readout/component must stay synced`);
  assert.equal(result.bannedTags, 0, `${label}: zero <select>/<details> allowed`);
  assert.deepEqual(result.smallButtons, [], `${label}: undersized targets=${result.smallButtons.join(',')}`);
  assert.deepEqual(result.lowContrast, [], `${label}: lowContrast=${result.lowContrast.join(',')}`);
}

async function verifyViewportAndTheme(viewport, colorScheme, extended) {
  const context = await browser.newContext({ viewport, colorScheme });
  const page = await context.newPage();
  page.setDefaultTimeout(STEP_TIMEOUT_MS);

  const consoleErrors = [];
  const externalRequests = [];
  const httpFailures = [];

  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.status() >= 400) httpFailures.push(`${res.status()} ${res.url()}`);
  });
  await page.route('**/*', (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith(origin) || reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
      return route.continue();
    }
    externalRequests.push(reqUrl);
    return route.abort();
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: STEP_TIMEOUT_MS });
  await page.waitForFunction(
    () => {
      const el = document.querySelector('#viewer');
      const st = el?.getState?.();
      return Boolean(st && st.hasBeforeImage && st.hasAfterImage);
    },
    null,
    { timeout: STEP_TIMEOUT_MS },
  );

  const label = `${viewport.width}x${viewport.height}-${colorScheme}`;
  assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme);
  await runLayoutAndA11yChecks(page, label, viewport.width >= 1024);

  if (CAPTURE_DIR) {
    await page.screenshot({ path: path.join(CAPTURE_DIR, `${label}.png`), fullPage: false });
  }

  // Verify theme toggle flips and restores cleanly
  await page.click('#theme-toggle');
  assert.notEqual(await page.locator('html').getAttribute('data-theme'), colorScheme);
  await page.click('#theme-toggle');
  assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme);

  // Zero-reflow pointermove drag test with getBoundingClientRect spy
  const box = await page.locator('#viewer').boundingBox();
  assert.ok(box && box.width > 120 && box.height > 150, `${label}: viewer collapsed (${JSON.stringify(box)})`);
  const dragReport = await page.evaluate(
    async ({ bx, by, bw, bh }) => {
      const el = document.querySelector('#viewer');
      const stage = el.shadowRoot.querySelector('.stage');
      const handle = el.shadowRoot.querySelector('.handle-wrap');
      const events = [];
      const onChange = (ev) => events.push(ev.detail);
      el.addEventListener('wipechange', onChange);

      const origRect = Element.prototype.getBoundingClientRect;
      let moveRectCalls = 0;
      const fire = (target, type, x, y) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            pointerId: 7,
            isPrimary: true,
            pointerType: 'touch',
            button: 0,
            clientX: x,
            clientY: y,
          }),
        );

      fire(handle, 'pointerdown', bx + bw * 0.5, by + bh * 0.5);
      Element.prototype.getBoundingClientRect = function patchedRect() {
        moveRectCalls++;
        return origRect.call(this);
      };
      try {
        for (let i = 1; i <= 8; i++) {
          const t = i / 8;
          fire(stage, 'pointermove', bx + bw * (0.5 - t * 0.28), by + bh * 0.5);
        }
      } finally {
        Element.prototype.getBoundingClientRect = origRect;
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      fire(stage, 'pointerup', bx + bw * 0.22, by + bh * 0.5);
      el.removeEventListener('wipechange', onChange);

      return {
        moveRectCalls,
        eventCount: events.length,
        lastEvent: events.at(-1) || null,
        ariaNow: handle.getAttribute('aria-valuenow'),
        ariaText: handle.getAttribute('aria-valuetext'),
      };
    },
    { bx: box.x, by: box.y, bw: box.width, bh: box.height },
  );

  assert.equal(dragReport.moveRectCalls, 0, `${label}: pointermove must trigger 0 getBoundingClientRect() reflows`);
  assert.ok(dragReport.eventCount >= 1, `${label}: drag must dispatch wipechange`);
  assert.ok(dragReport.lastEvent.position >= 18 && dragReport.lastEvent.position <= 26, `${label}: expected ~22%, got ${dragReport.lastEvent.position}`);
  assert.equal(dragReport.ariaNow, String(Math.round(dragReport.lastEvent.position)));
  assert.match(dragReport.ariaText || '', /Flat Raw/);

  // Keyboard WCAG slider checks
  const kbReport = await page.evaluate(() => {
    const el = document.querySelector('#viewer');
    const handle = el.shadowRoot.querySelector('.handle-wrap');
    el.setPosition(50, { silent: true });
    const fired = [];
    const onChange = (ev) => fired.push(ev.detail.position);
    el.addEventListener('wipechange', onChange);
    handle.focus();
    const press = (key, shiftKey = false) =>
      handle.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));

    press('ArrowRight');
    const afterRight = el.position;
    press('ArrowLeft', true);
    const afterShiftLeft = el.position;
    press('Home');
    const afterHome = el.position;
    press('End');
    const afterEnd = el.position;
    el.removeEventListener('wipechange', onChange);
    return { afterRight, afterShiftLeft, afterHome, afterEnd, firedCount: fired.length };
  });
  assert.deepEqual(kbReport, {
    afterRight: 52,
    afterShiftLeft: 42,
    afterHome: 0,
    afterEnd: 100,
    firedCount: 4,
  });

  if (extended) {
    // Hold-to-peek via Space key + hold button restores original split position
    const peekCheck = await page.evaluate(() => {
      const el = document.querySelector('#viewer');
      const handle = el.shadowRoot.querySelector('.handle-wrap');
      const stage = el.shadowRoot.querySelector('.stage');
      el.setPosition(38, { silent: true });
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
      const duringPeek = { peeking: el.peeking, pos: el.position, cssPos: stage.style.getPropertyValue('--wipe-pos') };
      handle.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
      const afterPeek = { peeking: el.peeking, pos: el.position, cssPos: stage.style.getPropertyValue('--wipe-pos') };
      return { duringPeek, afterPeek };
    });
    assert.deepEqual(peekCheck.duringPeek, { peeking: true, pos: 38, cssPos: '100%' });
    assert.deepEqual(peekCheck.afterPeek, { peeking: false, pos: 38, cssPos: '38%' });

    // Swap A/B flips images & labels cleanly
    const swapCheck = await page.evaluate(() => {
      const el = document.querySelector('#viewer');
      const b0 = el.beforeSrc;
      const a0 = el.afterSrc;
      el.swap({ swapLabels: true });
      const swapped = el.beforeSrc === a0 && el.afterSrc === b0 && el.beforeLabel === 'Relit 3400K';
      el.swap({ swapLabels: true });
      return swapped && el.beforeSrc === b0 && el.beforeLabel === 'Flat Raw';
    });
    assert.equal(swapCheck, true, 'swap({ swapLabels: true }) must invert both images and labels');

    // exportSplitBlob produces valid PNG magic bytes & distinct left vs right halves
    await page.evaluate(() => document.querySelector('#viewer').setPosition(50, { silent: true }));
    const pngCheck = await page.evaluate(async () => {
      const el = document.querySelector('#viewer');
      const blob = await el.exportSplitBlob({ aspect: '4:5', maxSide: 1000, type: 'image/png' });
      const sig = [...new Uint8Array(await blob.slice(0, 8).arrayBuffer())];
      const bmp = await createImageBitmap(blob);
      const probe = document.createElement('canvas');
      probe.width = bmp.width;
      probe.height = bmp.height;
      const ctx = probe.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      bmp.close();

      const meanPatch = (u0, v0, u1, v1) => {
        const x0 = Math.floor(u0 * probe.width);
        const y0 = Math.floor(v0 * probe.height);
        const w = Math.floor((u1 - u0) * probe.width);
        const h = Math.floor((v1 - v0) * probe.height);
        const data = ctx.getImageData(x0, y0, w, h).data;
        let r = 0, g = 0, b = 0;
        const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        return [r / n, g / n, b / n];
      };
      const left = meanPatch(0.12, 0.25, 0.40, 0.70);
      const right = meanPatch(0.60, 0.25, 0.88, 0.70);
      const diff = Math.abs(left[0] - right[0]) + Math.abs(left[1] - right[1]) + Math.abs(left[2] - right[2]);
      return { type: blob.type, size: blob.size, sig, width: probe.width, height: probe.height, left, right, diff };
    });
    assert.equal(pngCheck.type, 'image/png');
    assert.deepEqual(pngCheck.sig, [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(pngCheck.width, 800);
    assert.equal(pngCheck.height, 1000);
    assert.ok(pngCheck.size > 10_000, `Expected PNG >10KB, got ${pngCheck.size}`);
    assert.ok(pngCheck.diff > 25, `Left vs right halves must differ significantly (diff=${pngCheck.diff.toFixed(1)})`);

    // Structured MEDIA_RECORDER_UNSUPPORTED error when MediaRecorder is absent
    const unsupportedErr = await page.evaluate(async () => {
      const el = document.querySelector('#viewer');
      const saved = window.MediaRecorder;
      Object.defineProperty(window, 'MediaRecorder', { value: undefined, configurable: true, writable: true });
      try {
        await el.exportSweepVideo({ aspect: '9:16', durationMs: 600, fps: 30, maxSide: 640 });
        return null;
      } catch (err) {
        return { name: err.name, code: err.code, message: err.message };
      } finally {
        Object.defineProperty(window, 'MediaRecorder', { value: saved, configurable: true, writable: true });
      }
    });
    assert.equal(unsupportedErr?.name, 'BeforeAfterWipeError');
    assert.equal(unsupportedErr?.code, 'MEDIA_RECORDER_UNSUPPORTED');

    // Switch to 9:16 and record real 3s sweep video via Demo UI button & verify playback card
    await page.click('#aspect-buttons button[data-aspect="9:16"]');
    await page.click('#record-video-btn');
    await page.waitForFunction(
      () => {
        const card = document.querySelector('#video-card');
        const video = document.querySelector('#sweep-preview-video');
        return Boolean(card && !card.hidden && video && video.src.startsWith('blob:') && video.readyState >= 1);
      },
      null,
      { timeout: 12_000 },
    );
    const videoInfo = await page.evaluate(() => {
      const video = document.querySelector('#sweep-preview-video');
      const meta = document.querySelector('#video-meta')?.textContent || '';
      const note = document.querySelector('#export-note')?.textContent || '';
      const sceneRowBottom = document.querySelector('#scene-buttons')?.getBoundingClientRect().bottom ?? 9999;
      return {
        src: video.src,
        poster: video.getAttribute('poster') || '',
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        duration: video.duration,
        sceneRowBottom,
        meta,
        note,
      };
    });
    assert.ok(videoInfo.poster.startsWith('data:image/jpeg;base64,'), 'Recorded video must attach non-black frame-0 poster');
    assert.ok(videoInfo.sceneRowBottom <= 900, `Desktop 9:16 video playback must keep scene pills above 900px fold, got ${videoInfo.sceneRowBottom}`);
    assert.ok(videoInfo.videoWidth % 2 === 0 && videoInfo.videoHeight % 2 === 0, 'Video encoder dimensions must be even');
    assert.ok(videoInfo.videoHeight > videoInfo.videoWidth, `9:16 video must be portrait (${videoInfo.videoWidth}x${videoInfo.videoHeight})`);
    assert.ok(videoInfo.duration >= 1.5, `Expected recorded sweep duration >=1.5s, got ${videoInfo.duration}`);
    assert.match(videoInfo.meta, /^(MP4|WEBM) · 9:16/);
    if (CAPTURE_DIR) {
      await page.screenshot({ path: path.join(CAPTURE_DIR, '1440x900-9x16-video-playback.png'), fullPage: false });
    }
    await page.click('#dismiss-video-btn');

    // Check disconnectedCallback cleanup while peeking AND while recording sweep video (must abort cleanly with 0 unhandled rejections)
    const reattach = await page.evaluate(async () => {
      const unhandled = [];
      const onRej = (e) => unhandled.push(String(e.reason));
      window.addEventListener('unhandledrejection', onRej);

      const el = document.querySelector('#viewer');
      const parent = el.parentElement;
      el.setPeeking(true, 'api');
      const exportPromise = el.exportSweepVideo({ aspect: '9:16', durationMs: 3000, fps: 30, maxSide: 640 });
      await new Promise((r) => setTimeout(r, 120));
      el.remove();

      let abortCode = '';
      try {
        await exportPromise;
      } catch (err) {
        abortCode = err?.code || '';
      }
      await new Promise((r) => setTimeout(r, 80));
      window.removeEventListener('unhandledrejection', onRej);

      const detached = el.getState();
      const detachedPeekAttr = el.shadowRoot.querySelector('.stage').dataset.peeking;
      parent.append(el);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const handleOpacity = Number(getComputedStyle(el.shadowRoot.querySelector('.handle-wrap')).opacity);
      return { abortCode, unhandled, detached, detachedPeekAttr, handleOpacity, attached: el.getState() };
    });
    assert.equal(reattach.abortCode, 'EXPORT_ABORTED', 'disconnect during recording must reject with EXPORT_ABORTED');
    assert.deepEqual(reattach.unhandled, [], `disconnect abort must trigger 0 unhandled rejections, got ${reattach.unhandled.join('; ')}`);
    assert.equal(reattach.detached.exportingVideo, false);
    assert.equal(reattach.detached.rafActive, false);
    assert.equal(reattach.detachedPeekAttr, 'false', 'disconnect while peeking must clear data-peeking');
    assert.ok(reattach.handleOpacity > 0.9, `handle must be visible after reconnect, got opacity=${reattach.handleOpacity}`);
    assert.equal(reattach.attached.hasBeforeImage, true);

    // Standalone minified dist bundle mount check
    const distPage = await context.newPage();
    distPage.setDefaultTimeout(STEP_TIMEOUT_MS);
    distPage.on('pageerror', (err) => consoleErrors.push(String(err)));
    distPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    await distPage.route(`${origin}/__min__.html`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><link rel="icon" href="data:,"><script type="module" src="/dist/before-after-wipe.min.js"></script><before-after-wipe id="m" aspect="1:1" style="width:240px"></before-after-wipe>`,
      }),
    );
    await distPage.goto(`${origin}/__min__.html`, { waitUntil: 'domcontentloaded', timeout: STEP_TIMEOUT_MS });
    await distPage.waitForFunction(() => Boolean(customElements.get('before-after-wipe')));
    const minPos = await distPage.evaluate(() => {
      const el = document.querySelector('#m');
      return el.setPosition(64);
    });
    assert.equal(minPos, 64);
    await distPage.close();
  }

  if (CAPTURE_DIR && viewport.width < 500 && colorScheme === 'dark') {
    await page.click('#aspect-buttons button[data-aspect="9:16"]');
    await page.evaluate(() => document.querySelector('#viewer').setPosition(50, { silent: true }));
    await page.click('#record-video-btn');
    await page.waitForFunction(
      () => {
        const card = document.querySelector('#video-card');
        const video = document.querySelector('#sweep-preview-video');
        return Boolean(card && !card.hidden && video && video.src.startsWith('blob:') && video.readyState >= 1);
      },
      null,
      { timeout: 12_000 },
    );
    await page.locator('#video-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAPTURE_DIR, '390x844-video-playback.png'), fullPage: false });
    await page.click('#dismiss-video-btn');
  }

  assert.deepEqual(consoleErrors, [], `${label}: console/page errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(httpFailures, [], `${label}: HTTP >=400: ${httpFailures.join('; ')}`);
  assert.deepEqual(externalRequests, [], `${label}: external requests: ${externalRequests.join(', ')}`);

  await context.close();
  console.log(`PASS ${label}`);
}

try {
  const launchOpts = { headless: true, timeout: STEP_TIMEOUT_MS };
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  } else if (process.env.PLAYWRIGHT_CHANNEL) {
    launchOpts.channel = process.env.PLAYWRIGHT_CHANNEL;
  } else if (!fs.existsSync(chromium.executablePath())) {
    launchOpts.channel = 'chrome';
  }
  browser = await chromium.launch(launchOpts);

  const deadline = new Promise((_, reject) => {
    watchdog = setTimeout(() => reject(new Error('Playwright suite exceeded 60s bound')), TOTAL_TIMEOUT_MS);
  });

  await Promise.race([
    (async () => {
      await verifyViewportAndTheme({ width: 1440, height: 900 }, 'dark', true);
      await verifyViewportAndTheme({ width: 1440, height: 900 }, 'light', false);
      await verifyViewportAndTheme({ width: 390, height: 844 }, 'dark', false);
      await verifyViewportAndTheme({ width: 390, height: 844 }, 'light', false);
    })(),
    deadline,
  ]);
} finally {
  clearTimeout(watchdog);
  if (browser) await browser.close();
  server.close();
}
