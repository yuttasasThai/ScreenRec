export const MAX_RECORDING_SECONDS = 90;

export type CameraFacing = 'user' | 'environment';

export type FitMode = 'cover' | 'contain';

export type AspectPresetId = '16:9' | '1:1' | '9:16';

export type ClipSide = 'left' | 'right';

export type CameraResId = '360p' | '480p' | '720p' | '1080p';

export type VideoResId = '144p' | '240p' | '360p' | 'vga' | '720p' | '1080p';

export const VIDEO_RES_ORDER: VideoResId[] = ['144p', '240p', '360p', 'vga', '720p', '1080p'];

export type RecordingFps = 15 | 24 | 30;

export const MAX_VIDEO_CLIPS = 4;

export const MAX_TOTAL_SOURCES = 4;

export interface VideoCapBounds {
  maxW: number;
  maxH: number;
}

export const VIDEO_RES_CAP_HEIGHT: Record<VideoResId, number> = {
  '144p': 144,
  '240p': 240,
  '360p': 360,
  vga: 480,
  '720p': 720,
  '1080p': 1080,
};

export const VIDEO_RES_CAP_BOUNDS: Record<VideoResId, VideoCapBounds> = {
  '144p': { maxW: 256, maxH: 144 },
  '240p': { maxW: 426, maxH: 240 },
  '360p': { maxW: 640, maxH: 360 },
  vga: { maxW: 640, maxH: 480 },
  '720p': { maxW: 1280, maxH: 720 },
  '1080p': { maxW: 1920, maxH: 1080 },
};

export interface CameraResPreset {
  id: CameraResId;
  label: string;
  width: number;
  height: number;
  maxFps: number;
  hint: string;
}

export const CAMERA_RES_PRESETS: Record<CameraResId, CameraResPreset> = {
  '360p': {
    id: '360p',
    label: '360p',
    width: 640,
    height: 360,
    maxFps: 24,
    hint: 'เบาเครื่องสุด เหมาะกับเครื่องที่ค้างง่ายหรือเปิด 2 กล้อง',
  },
  '480p': {
    id: '480p',
    label: 'VGA',
    width: 640,
    height: 480,
    maxFps: 24,
    hint: 'ระดับ VGA (640×480) ลื่นไหล ไม่กระตุก แนะนำสำหรับมือถือและเปิดหลายหน้าต่าง',
  },
  '720p': {
    id: '720p',
    label: '720p',
    width: 1280,
    height: 720,
    maxFps: 30,
    hint: 'คมชัดมาตรฐาน',
  },
  '1080p': {
    id: '1080p',
    label: '1080p',
    width: 1920,
    height: 1080,
    maxFps: 30,
    hint: 'คมชัดสูงสุด (ใช้ทรัพยากรเครื่องมาก)',
  },
};

export interface VideoResPreset {
  id: VideoResId;
  label: string;
  bitrate: number;
  bitrateLabel: string;
  hint: string;
  dimensions: Record<AspectPresetId, { width: number; height: number }>;
}

export const VIDEO_RES_PRESETS: Record<VideoResId, VideoResPreset> = {
  '144p': {
    id: '144p',
    label: '144p',
    bitrate: 250_000,
    bitrateLabel: '0.25 Mbps',
    hint: 'ต่ำสุดที่ระบบรองรับ (256×144) ลื่นสุดสำหรับเล่นและบันทึก 4 วีดีโอพร้อมกัน',
    dimensions: {
      '16:9': { width: 256, height: 144 },
      '1:1': { width: 240, height: 240 },
      '9:16': { width: 144, height: 256 },
    },
  },
  '240p': {
    id: '240p',
    label: '240p',
    bitrate: 500_000,
    bitrateLabel: '0.5 Mbps',
    hint: 'เบาที่สุด เล่นพร้อมกัน 4 ไฟล์ได้ลื่นแม้เครื่องรุ่นเก่า',
    dimensions: {
      '16:9': { width: 426, height: 240 },
      '1:1': { width: 320, height: 320 },
      '9:16': { width: 240, height: 426 },
    },
  },
  '360p': {
    id: '360p',
    label: '360p',
    bitrate: 750_000,
    bitrateLabel: '0.75 Mbps',
    hint: 'เล็กและลื่นมาก เหมาะเมื่อเปิด 3–4 วีดีโอพร้อมกันบนมือถือ',
    dimensions: {
      '16:9': { width: 640, height: 360 },
      '1:1': { width: 480, height: 480 },
      '9:16': { width: 360, height: 640 },
    },
  },
  vga: {
    id: 'vga',
    label: 'VGA',
    bitrate: 900_000,
    bitrateLabel: '0.9 Mbps',
    hint: 'ระดับ VGA (ไม่เกิน 640×480) ค่าเริ่มต้นเพื่อลดการกระตุกเวลาเล่นพร้อมกัน',
    dimensions: {
      '16:9': { width: 640, height: 360 },
      '1:1': { width: 480, height: 480 },
      '9:16': { width: 480, height: 640 },
    },
  },
  '720p': {
    id: '720p',
    label: '720p',
    bitrate: 2_500_000,
    bitrateLabel: '2.5 Mbps',
    hint: 'ชัดกำลังดี เหมาะกับลงโซเชียล',
    dimensions: {
      '16:9': { width: 1280, height: 720 },
      '1:1': { width: 720, height: 720 },
      '9:16': { width: 720, height: 1280 },
    },
  },
  '1080p': {
    id: '1080p',
    label: '1080p',
    bitrate: 4_000_000,
    bitrateLabel: '4.0 Mbps',
    hint: 'คมชัดสูงสุด (แนะนำสำหรับคอมพิวเตอร์)',
    dimensions: {
      '16:9': { width: 1920, height: 1080 },
      '1:1': { width: 1080, height: 1080 },
      '9:16': { width: 1080, height: 1920 },
    },
  },
};

export interface AspectPreset {
  id: AspectPresetId;
  label: string;
  width: number;
  height: number;
  aspectClass: string;
}

export const ASPECT_PRESETS: Record<AspectPresetId, AspectPreset> = {
  '16:9': {
    id: '16:9',
    label: '16:9',
    width: 1280,
    height: 720,
    aspectClass: 'aspect-video',
  },
  '1:1': {
    id: '1:1',
    label: '1:1',
    width: 1080,
    height: 1080,
    aspectClass: 'aspect-square',
  },
  '9:16': {
    id: '9:16',
    label: '9:16',
    width: 720,
    height: 1280,
    aspectClass: 'aspect-[9/16]',
  },
};

export interface RecordedTake {
  id: string;
  url: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: Date;
}

export type CameraStatus = 'idle' | 'starting' | 'active' | 'error';

export type RecorderStatus = 'idle' | 'recording' | 'paused' | 'finalizing';

export type PrimaryCameraMode = 'split' | 'float';

export type PrimaryClipMode = 'base' | 'float';

export type FloatingLayerId =
  | 'primary-cam'
  | 'extra-cam'
  | 'clip-0'
  | 'clip-1'
  | 'clip-2'
  | 'clip-3';

export interface PipRect {
  /** Normalized 0..1 relative to stage width */
  x: number;
  /** Normalized 0..1 relative to stage height */
  y: number;
  /** Normalized width relative to stage width */
  w: number;
  /** Normalized height relative to stage height */
  h: number;
}

export interface VideoClipSlot {
  id: string;
  index: number; // 0..3
  url: string;
  name: string;
  dimensions: { width: number; height: number } | null;
  fit: FitMode;
  audioEnabled: boolean;
  volume: number; // 0..1 multiplier
  resolution: VideoResId; // per-window render/export resolution cap
  rect: PipRect;
}
