import '../src/index.js';
import { resolveExportDimensions } from '../src/math.js';
import { createOfflineSamples } from './samples.js';

const viewer = document.getElementById('viewer');
const themeBtn = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');
const themeIcon = document.getElementById('theme-icon');
const sceneGroup = document.getElementById('scene-buttons');
const aspectGroup = document.getElementById('aspect-buttons');
const statusPos = document.getElementById('status-pos');
const statusMeta = document.getElementById('status-meta');
const posInput = document.getElementById('pos-input');
const posOut = document.getElementById('pos-out');
const exportDimsHint = document.getElementById('export-dims-hint');
const peekBtn = document.getElementById('peek-btn');
const swapBtn = document.getElementById('swap-btn');
const beforeUpload = document.getElementById('upload-before');
const afterUpload = document.getElementById('upload-after');
const exportPngBtn = document.getElementById('export-png-btn');
const recordVideoBtn = document.getElementById('record-video-btn');
const videoCard = document.getElementById('video-card');
const videoThumbWrap = document.getElementById('video-thumb-wrap');
const videoMeta = document.getElementById('video-meta');
const previewVideo = document.getElementById('sweep-preview-video');
const saveVideoBtn = document.getElementById('save-video-btn');
const dismissVideoBtn = document.getElementById('dismiss-video-btn');
const snippetPre = document.getElementById('snippet');
const copyBtn = document.getElementById('copy-snippet');
const exportNote = document.getElementById('export-note');

const SUN_SVG =
  '<circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="5"></line><line x1="12" y1="19" x2="12" y2="22"></line><line x1="4.9" y1="4.9" x2="7.1" y2="7.1"></line><line x1="16.9" y1="16.9" x2="19.1" y2="19.1"></line><line x1="2" y1="12" x2="5" y2="12"></line><line x1="19" y1="12" x2="22" y2="12"></line><line x1="4.9" y1="19.1" x2="7.1" y2="16.9"></line><line x1="16.9" y1="7.1" x2="19.1" y2="4.9"></line>';
const MOON_SVG = '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"></path>';

const schemeMql = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeLabel.textContent = theme === 'light' ? 'Light' : 'Dark';
  themeIcon.innerHTML = theme === 'light' ? SUN_SVG : MOON_SVG;
}
applyTheme(schemeMql.matches ? 'light' : 'dark');
schemeMql.addEventListener('change', (ev) => applyTheme(ev.matches ? 'light' : 'dark'));
themeBtn.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
});

const samples = createOfflineSamples();
let activeAspect = '4:5';
let customBeforeUrl = '';
let customAfterUrl = '';
let readyVideoUrl = '';
let readyVideoExt = 'webm';
let recording = false;

function setNote(msg) {
  exportNote.textContent = msg;
  exportNote.hidden = !msg;
}

function clearVideoPreview() {
  if (readyVideoUrl) {
    previewVideo.pause();
    previewVideo.removeAttribute('src');
    previewVideo.removeAttribute('poster');
    previewVideo.load();
    URL.revokeObjectURL(readyVideoUrl);
    readyVideoUrl = '';
  }
  videoCard.hidden = true;
}

function setBusy(busy) {
  recording = busy;
  exportPngBtn.disabled = busy;
  recordVideoBtn.disabled = busy;
  swapBtn.disabled = busy;
  peekBtn.disabled = busy;
  posInput.disabled = busy;
  for (const btn of aspectGroup.querySelectorAll('button')) btn.disabled = busy;
  for (const btn of sceneGroup.querySelectorAll('button')) btn.disabled = busy;
  if (!busy) recordVideoBtn.textContent = 'Record 3s Sweep';
}

function renderSnippet(st) {
  snippetPre.textContent = '';
  const open = document.createElement('span');
  open.className = 'tok-tag';
  open.textContent = '<before-after-wipe';
  snippetPre.append(open);
  const attrs = [
    ['before-src', './before.jpg'],
    ['after-src', './after.jpg'],
    ['before-label', st.beforeLabel],
    ['after-label', st.afterLabel],
    ['position', String(Math.round(st.position))],
    ['aspect', st.aspect],
    ['hold-to-peek', null],
  ];
  for (const [k, v] of attrs) {
    snippetPre.append('\n  ');
    const attr = document.createElement('span');
    attr.className = 'tok-attr';
    attr.textContent = v === null ? k : `${k}="${v}"`;
    snippetPre.append(attr);
  }
  const close = document.createElement('span');
  close.className = 'tok-tag';
  close.textContent = '\n></before-after-wipe>';
  snippetPre.append(close);
}

function syncUI() {
  const st = viewer.getState();
  const rounded = Math.round(st.position);
  posInput.value = String(rounded);
  posInput.style.setProperty('--fill-pct', `${rounded}%`);
  posOut.value = `${rounded}%`;
  statusPos.textContent = st.peeking ? `Peeking: ${st.beforeLabel}` : `Split: ${rounded}%`;
  statusMeta.textContent = `${st.aspect} · Hold stage to peek`;

  const dims = resolveExportDimensions({ aspect: st.aspect, maxSide: 1500 });
  exportDimsHint.textContent = `${dims.width} × ${dims.height}`;

  for (const btn of aspectGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.aspect === activeAspect));
  }
  renderSnippet(st);
}

function selectSample(sample) {
  if (customBeforeUrl) {
    URL.revokeObjectURL(customBeforeUrl);
    customBeforeUrl = '';
  }
  if (customAfterUrl) {
    URL.revokeObjectURL(customAfterUrl);
    customAfterUrl = '';
  }
  activeAspect = sample.aspect;
  viewer.setAttribute('aspect', sample.aspect);
  viewer.setAttribute('before-label', sample.beforeLabel);
  viewer.setAttribute('after-label', sample.afterLabel);
  viewer.setAttribute('before-src', sample.beforeSrc);
  viewer.setAttribute('after-src', sample.afterSrc);
  viewer.setPosition(50, { silent: true });

  for (const btn of sceneGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sample === sample.id));
  }
  clearVideoPreview();
  setNote('');
  syncUI();
}

for (const sample of samples) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.sample = sample.id;
  btn.textContent = sample.label;
  btn.addEventListener('click', () => selectSample(sample));
  sceneGroup.append(btn);
}

for (const btn of aspectGroup.querySelectorAll('button')) {
  btn.addEventListener('click', () => {
    if (recording) return;
    activeAspect = btn.dataset.aspect || '4:5';
    viewer.aspect = activeAspect;
    clearVideoPreview();
    syncUI();
  });
}

posInput.addEventListener('input', () => {
  viewer.setPosition(Number(posInput.value), { source: 'api' });
});

viewer.addEventListener('wipechange', syncUI);
viewer.addEventListener('peekchange', syncUI);

const startHoldPeek = () => viewer.setPeeking(true, 'hold');
const stopHoldPeek = () => viewer.setPeeking(false, 'hold');
peekBtn.addEventListener('pointerdown', startHoldPeek);
peekBtn.addEventListener('pointerup', stopHoldPeek);
peekBtn.addEventListener('pointerleave', stopHoldPeek);
peekBtn.addEventListener('pointercancel', stopHoldPeek);
peekBtn.addEventListener('keydown', (ev) => {
  if (ev.key === ' ' || ev.key === 'Enter') {
    ev.preventDefault();
    startHoldPeek();
  }
});
peekBtn.addEventListener('keyup', (ev) => {
  if (ev.key === ' ' || ev.key === 'Enter') stopHoldPeek();
});
peekBtn.addEventListener('blur', stopHoldPeek);

swapBtn.addEventListener('click', () => {
  if (recording) return;
  viewer.swap({ swapLabels: true });
  clearVideoPreview();
  syncUI();
});

function bindUpload(input, side) {
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (side === 'before') {
      if (customBeforeUrl) URL.revokeObjectURL(customBeforeUrl);
      customBeforeUrl = url;
      viewer.beforeSrc = url;
    } else {
      if (customAfterUrl) URL.revokeObjectURL(customAfterUrl);
      customAfterUrl = url;
      viewer.afterSrc = url;
    }
    clearVideoPreview();
    setNote(`Loaded local ${side} image (stays on device).`);
    syncUI();
  });
}
bindUpload(beforeUpload, 'before');
bindUpload(afterUpload, 'after');

exportPngBtn.addEventListener('click', async () => {
  if (recording) return;
  setNote('');
  try {
    const blob = await viewer.exportSplitBlob({
      aspect: activeAspect,
      maxSide: 1500,
      type: 'image/png',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `before-after-wipe-${activeAspect.replace(':', 'x')}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote(`Exported split PNG (${Math.round(blob.size / 1024)} KB, offline).`);
  } catch (err) {
    setNote(err instanceof Error ? err.message : 'Split PNG export failed.');
  }
});

recordVideoBtn.addEventListener('click', async () => {
  if (recording) return;
  clearVideoPreview();
  setNote('');
  setBusy(true);
  recordVideoBtn.textContent = 'Recording 0%';
  try {
    const result = await viewer.exportSweepVideo({
      aspect: activeAspect,
      durationMs: 3000,
      fps: 60,
      maxSide: 1080,
      onProgress: (p) => {
        recordVideoBtn.textContent = `Recording ${Math.round(p * 100)}%`;
      },
    });
    readyVideoExt = result.extension;
    readyVideoUrl = URL.createObjectURL(result.blob);
    videoThumbWrap.dataset.aspect = activeAspect;
    if (result.posterDataUrl) previewVideo.poster = result.posterDataUrl;
    previewVideo.src = readyVideoUrl;
    await new Promise((resolve) => {
      const done = () => resolve();
      if (previewVideo.readyState >= 2) return done();
      previewVideo.addEventListener('loadeddata', done, { once: true });
      previewVideo.addEventListener('error', done, { once: true });
      setTimeout(done, 1200);
    });
    videoMeta.textContent = `${result.extension.toUpperCase()} · ${activeAspect} · ${result.width}×${result.height} · ${Math.round(result.blob.size / 1024)} KB`;
    videoCard.hidden = false;
    previewVideo.play().catch(() => {});
    setNote(`3s sweep video ready (${result.mimeType}).`);
  } catch (err) {
    setNote(err instanceof Error ? err.message : 'Sweep video export unavailable in this browser.');
  } finally {
    setBusy(false);
  }
});

saveVideoBtn.addEventListener('click', () => {
  if (!readyVideoUrl) return;
  const link = document.createElement('a');
  link.href = readyVideoUrl;
  link.download = `before-after-wipe-${activeAspect.replace(':', 'x')}.${readyVideoExt}`;
  document.body.append(link);
  link.click();
  link.remove();
});

dismissVideoBtn.addEventListener('click', () => {
  clearVideoPreview();
  setNote('');
});

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(snippetPre.textContent || '');
    copyBtn.textContent = 'Copied';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1400);
  } catch {
    setNote('Clipboard permission unavailable; select the snippet manually.');
  }
});

window.addEventListener('beforeunload', () => {
  clearVideoPreview();
  if (customBeforeUrl) URL.revokeObjectURL(customBeforeUrl);
  if (customAfterUrl) URL.revokeObjectURL(customAfterUrl);
});

selectSample(samples[0]);
