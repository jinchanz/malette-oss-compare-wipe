export type WipeFormatPreset = 'landscape' | 'widescreen' | 'portrait' | 'vertical' | 'square';
export type WipeAspectPreset = 'auto' | '16:10' | '16:9' | '4:5' | '9:16' | '1:1' | WipeFormatPreset | (string & {});
export type WipeImageFormatShorthand = 'png' | 'jpeg' | 'jpg' | 'webp';
export type WipeChangeSource = 'drag' | 'keyboard' | 'api' | 'attribute' | 'swap';
export type PeekChangeSource = 'hold' | 'keyboard' | 'api';
export type BeforeAfterWipeErrorCode =
  | 'MEDIA_RECORDER_UNSUPPORTED'
  | 'IMAGE_NOT_READY'
  | 'EXPORT_ABORTED'
  | 'EXPORT_FAILED'
  | 'IMAGE_LOAD_ERROR';

export interface CoverCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: 0;
  dy: 0;
  dw: number;
  dh: number;
  scale: number;
}

export interface ExportDimensionsInput {
  format?: WipeFormatPreset | WipeImageFormatShorthand;
  aspect?: WipeAspectPreset;
  maxSide?: number;
  naturalWidth?: number;
  naturalHeight?: number;
  even?: boolean;
  minSide?: number;
  maxCap?: number;
}

export interface ExportDimensions {
  width: number;
  height: number;
  ratio: number;
}

export interface SweepTimelineOptions {
  startPosition?: number;
  minPosition?: number;
  maxPosition?: number;
}

export interface KeyboardStepOptions {
  shiftKey?: boolean;
  rtl?: boolean;
}

export interface VideoMimeInfo {
  mimeType: string;
  containerMime: 'video/mp4' | 'video/webm';
  extension: 'mp4' | 'webm';
}

export interface WipeChangeDetail {
  position: number;
  previousPosition: number;
  source: WipeChangeSource;
}

export interface PeekChangeDetail {
  peeking: boolean;
  position: number;
  source: PeekChangeSource;
}

export interface WipeReadyDetail {
  side: 'before' | 'after';
  naturalWidth: number;
  naturalHeight: number;
  aspect: string;
}

export interface WipeErrorDetail {
  side: 'before' | 'after';
  code: BeforeAfterWipeErrorCode;
  message: string;
}

export interface BeforeAfterWipeState {
  position: number;
  aspect: string;
  resolvedAspect: number;
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
  holdToPeek: boolean;
  peeking: boolean;
  interactive: boolean;
  disabled: boolean;
  hasBeforeImage: boolean;
  hasAfterImage: boolean;
  naturalWidth: number;
  naturalHeight: number;
  exportingVideo: boolean;
  rafActive: boolean;
}

export interface RenderFrameOptions {
  width: number;
  height: number;
  position?: number;
  withHandle?: boolean;
  withLabels?: boolean;
  beforeImage?: HTMLImageElement;
  afterImage?: HTMLImageElement;
}

export interface ExportSplitBlobOptions {
  format?: WipeFormatPreset | WipeImageFormatShorthand;
  aspect?: WipeAspectPreset;
  maxSide?: number;
  type?: 'image/png' | 'image/jpeg' | 'image/webp' | string;
  quality?: number;
  position?: number;
  withHandle?: boolean;
  withLabels?: boolean;
}

export interface SweepVideoProgress {
  frame: number;
  totalFrames: number;
  position: number;
}

export interface ExportSweepVideoOptions extends SweepTimelineOptions {
  aspect?: WipeAspectPreset;
  format?: WipeFormatPreset;
  durationMs?: number;
  fps?: number;
  maxSide?: number;
  withHandle?: boolean;
  withLabels?: boolean;
  onProgress?: (progress: number, info: SweepVideoProgress) => void;
}

export interface ExportSweepVideoResult extends VideoMimeInfo {
  blob: Blob;
  width: number;
  height: number;
  durationMs: number;
  fps: number;
  posterDataUrl: string;
}

export declare const DEFAULT_POSITION: 50;
export declare const DEFAULT_ASPECT: 'auto';
export declare const DEFAULT_MAX_SIDE: 1920;
export declare const DEFAULT_VIDEO_DURATION_MS: 3000;
export declare const DEFAULT_VIDEO_FPS: 60;
export declare const DEFAULT_VIDEO_MAX_SIDE: 1280;
export declare const MAX_EXPORT_SIDE: 4096;
export declare const MAX_VIDEO_EXPORT_SIDE: 1920;
export declare const ASPECT_PRESETS: Readonly<Record<'16:10' | '16:9' | '4:5' | '9:16' | '1:1', number>>;
export declare const FORMAT_PRESETS: Readonly<Record<WipeFormatPreset, '16:10' | '16:9' | '4:5' | '9:16' | '1:1'>>;
export declare const VIDEO_MIME_CANDIDATES: readonly string[];

export declare class BeforeAfterWipeError extends Error {
  code: BeforeAfterWipeErrorCode;
  constructor(message: string, code?: BeforeAfterWipeErrorCode, cause?: unknown);
}

export declare function clamp(value: number, min: number, max: number): number;
export declare function clamp01(value: number): number;
export declare function clampPosition(value: number | string | null | undefined, fallback?: number): number;
export declare function resolveAspectRatio(aspect: string | null | undefined, naturalWidth?: number, naturalHeight?: number): number;
export declare function normalizeAspectToken(aspect: string | null | undefined): string;
export declare function resolveExportDimensions(options?: ExportDimensionsInput): ExportDimensions;
export declare function computeCoverCrop(srcWidth: number, srcHeight: number, destWidth: number, destHeight: number): CoverCropRect;
export declare function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number, t: number): number;
export declare function computeSweepTimeline(progress: number, options?: SweepTimelineOptions): number;
export declare function stepPositionByKey(position: number, key: string, options?: KeyboardStepOptions): number | null;
export declare function pickSupportedVideoMime(isTypeSupported?: (mime: string) => boolean): string | null;
export declare function parseVideoMimeInfo(mimeType: string): VideoMimeInfo;

export declare class BeforeAfterWipeElement extends HTMLElement {
  static observedAttributes: string[];
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
  position: number;
  aspect: string;
  holdToPeek: boolean;
  crossOrigin: string;
  disabled: boolean;
  interactive: boolean;
  readonly peeking: boolean;
  setPosition(pct: number, options?: { source?: WipeChangeSource; silent?: boolean }): number;
  setPeeking(active: boolean, source?: PeekChangeSource): void;
  swap(options?: { swapLabels?: boolean }): void;
  getState(): BeforeAfterWipeState;
  renderFrameToCanvas(ctx: CanvasRenderingContext2D, options: RenderFrameOptions): void;
  exportSplitBlob(options?: ExportSplitBlobOptions): Promise<Blob>;
  exportSweepVideo(options?: ExportSweepVideoOptions): Promise<ExportSweepVideoResult>;
}

export declare function registerBeforeAfterWipe(tagName?: string): boolean;

declare global {
  interface HTMLElementTagNameMap {
    'before-after-wipe': BeforeAfterWipeElement;
  }
  interface HTMLElementEventMap {
    wipechange: CustomEvent<WipeChangeDetail>;
    peekchange: CustomEvent<PeekChangeDetail>;
    'wipe-ready': CustomEvent<WipeReadyDetail>;
    'wipe-error': CustomEvent<WipeErrorDetail>;
  }
}
